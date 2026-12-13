import re
from dataclasses import dataclass
from datetime import date, datetime


@dataclass
class EnergyEstimate:
    bmr: float
    multiplier: float
    maintenance_kcal: int
    weight_loss_kcal: int
    muscle_gain_kcal: int


class NutritionCalculator:
    """Pure nutrition math: macro targets, age, BMR/TDEE, portion scaling."""

    ACTIVITY_MULTIPLIERS = {
        'sedentary': 1.2,
        'light': 1.375,
        'moderate': 1.55,
        'active': 1.725
    }
    DEFAULT_ACTIVITY_MULTIPLIER = 1.375

    # Compute clean daily macro targets based on calorie goal & latest weight
    @staticmethod
    def compute_macro_targets(daily_goal, weight_kg=None):
        if weight_kg and weight_kg > 0:
            protein_g = int(round((weight_kg * 1.8) / 5.0) * 5)
            max_prot = int((daily_goal * 0.40) / 4)
            protein_g = min(protein_g, max_prot)
        else:
            protein_g = int(round(((daily_goal * 0.25) / 4.0) / 5.0) * 5)

        fat_g = int(round(((daily_goal * 0.25) / 9.0) / 5.0) * 5)
        remaining_kcal = max(0, daily_goal - (protein_g * 4) - (fat_g * 9))
        carbs_g = int(round((remaining_kcal / 4.0) / 5.0) * 5)
        fiber_g = max(20, int(round((daily_goal / 1000.0) * 14)))

        return {
            'protein': protein_g,
            'carbs': carbs_g,
            'fat': fat_g,
            'fiber': fiber_g
        }

    @staticmethod
    def calculate_age(birth_date_str):
        if not birth_date_str:
            return None
        try:
            dob = datetime.strptime(birth_date_str, '%Y-%m-%d').date()
            today = date.today()
            return today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day))
        except ValueError:
            return None

    # Mifflin-St Jeor BMR -> TDEE -> goal targets
    @classmethod
    def estimate_energy(cls, weight_kg, height_cm, age, gender, activity_level):
        base_bmr = (10.0 * weight_kg) + (6.25 * height_cm) - (5.0 * age)
        if gender == 'male':
            bmr = base_bmr + 5.0
        elif gender == 'female':
            bmr = base_bmr - 161.0
        else:
            bmr = base_bmr - 78.0

        mult = cls.ACTIVITY_MULTIPLIERS.get(activity_level, cls.DEFAULT_ACTIVITY_MULTIPLIER)
        raw_tdee = bmr * mult

        maintenance_kcal = int(round(raw_tdee / 50.0) * 50)
        return EnergyEstimate(
            bmr=bmr,
            multiplier=mult,
            maintenance_kcal=maintenance_kcal,
            weight_loss_kcal=max(1200, maintenance_kcal - 500),
            muscle_gain_kcal=maintenance_kcal + 300,
        )

    @staticmethod
    def weight_from_portion(base_portion):
        """(amount, unit) found in a portion label like '1 cup (~240ml)', or None if it has no g/ml."""
        match = re.search(r'(\d+(?:\.\d+)?)\s*(g|ml)\b', base_portion or '', re.IGNORECASE)
        if not match:
            return None
        amount = float(match.group(1))
        return (amount, match.group(2).lower()) if amount > 0 else None

    @classmethod
    def base_weight_from_portion(cls, base_portion):
        """Grams/ml contained in a portion label like '1 cup (~240ml)'; defaults to 100."""
        found = cls.weight_from_portion(base_portion)
        return found[0] if found else 100.0

    @staticmethod
    def scale_nutrients(kcal, protein, fat, carbs, fiber, multiplier):
        """Return (kcal, protein, fat, carbs, fiber) scaled by multiplier."""
        return (
            round(kcal * multiplier),
            round(protein * multiplier, 1),
            round(fat * multiplier, 1),
            round(carbs * multiplier, 1),
            round(fiber * multiplier, 1),
        )
