import re
from dataclasses import dataclass

from .config import Config
from .services.nutrition import NutritionCalculator


@dataclass
class MealEntry:
    """A food item being logged into the daily diary."""

    user: str
    food: str
    calories: int
    protein: float
    fat: float
    carbs: float
    fiber: float
    portions: float
    unit_kcal: int
    unit_protein: float
    unit_fat: float
    unit_carbs: float
    unit_fiber: float
    base_name: str
    base_portion: str
    measure_mode: str
    custom_weight: float
    weight_unit: str
    meal_type: str
    date: str

    @classmethod
    def from_request(cls, data, user, meal_type, target_date):
        return cls(
            user=user,
            food=data['food'],
            calories=data['calories'],
            protein=data.get('protein', 0),
            fat=data.get('fat', 0),
            carbs=data.get('carbs', 0),
            fiber=data.get('fiber', 0),
            portions=data.get('portions', 1),
            unit_kcal=data.get('unit_kcal', 0),
            unit_protein=data.get('unit_protein', 0),
            unit_fat=data.get('unit_fat', 0),
            unit_carbs=data.get('unit_carbs', 0),
            unit_fiber=data.get('unit_fiber', 0),
            base_name=data.get('base_name', data['food']),
            base_portion=data.get('base_portion', '1 serving'),
            measure_mode=data.get('measure_mode', 'serving'),
            custom_weight=data.get('custom_weight', 0),
            weight_unit=data.get('weight_unit', 'g'),
            meal_type=meal_type,
            date=target_date,
        )

    def as_row(self):
        return (
            self.user, self.food, self.calories, self.protein, self.fat, self.carbs, self.fiber,
            self.portions, self.unit_kcal, self.unit_protein, self.unit_fat, self.unit_carbs, self.unit_fiber,
            self.base_name, self.base_portion, self.measure_mode, self.custom_weight, self.weight_unit,
            self.meal_type, self.date,
        )


class MealPresenter:
    """Turns meal rows from the database into JSON-ready dicts."""

    @staticmethod
    def valid_meal_type(meal_type):
        return meal_type if meal_type in Config.VALID_MEAL_TYPES else Config.DEFAULT_MEAL_TYPE

    @classmethod
    def _stored_meal_type(cls, raw):
        return cls.valid_meal_type((raw or Config.DEFAULT_MEAL_TYPE).lower())

    @staticmethod
    def _clean_name(base_name, aliment):
        return base_name if base_name else re.sub(r'\s*\(.*?\)\s*$', '', aliment).strip()

    @classmethod
    def own_meal(cls, l):
        """Row from MealRepository.list_for_day."""
        weight = NutritionCalculator.weight_from_portion(l[14])
        return {
            'id': l[0],
            'name': cls._clean_name(l[9], l[1]),
            'calories': l[2],
            'protein': round(l[3], 1),
            'fat': round(l[4], 1),
            'carbs': round(l[5], 1),
            'fiber': round(l[6], 1),
            'portions': l[7],
            'can_edit': l[8] > 0,
            'measure_mode': l[10] or 'serving',
            'custom_weight': int(l[11]) if l[11] == int(l[11]) else l[11],
            # Only foods whose portion states a g/ml amount can be switched to a custom weight
            'has_weight': weight is not None,
            'weight_unit': weight[1] if weight else (l[12] or 'g'),
            'meal_type': cls._stored_meal_type(l[13])
        }

    @classmethod
    def shared_meal(cls, r):
        """Row from MealRepository.list_shared_for_day."""
        return {
            'id': r[0],
            'name': cls._clean_name(r[8], r[1]),
            'calories': r[2],
            'protein': round(r[3], 1),
            'fat': round(r[4], 1),
            'carbs': round(r[5], 1),
            'fiber': round(r[6], 1),
            'portions': r[7],
            'meal_type': cls._stored_meal_type(r[9])
        }
