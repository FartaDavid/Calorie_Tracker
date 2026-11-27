from flask import request, jsonify, session

from ..config import Config
from .base import Controller, login_required


# User Profile Settings & AI Calorie/Macro Recommendation
class ProfileController(Controller):
    ROUTES = [
        ('/api/profile', 'get_profile', ['GET']),
        ('/api/profile', 'update_profile', ['POST']),
        ('/api/ai_calorie_recommendation', 'ai_calorie_recommendation', ['POST']),
    ]

    def __init__(self, db, ai):
        super().__init__(db)
        self.ai = ai

    @login_required({})
    def get_profile(self):
        with self.db.session() as db:
            row = db.users.get_profile(self.current_user())
            latest_w = db.weights.latest(self.current_user())

        if not row:
            return jsonify({'status': 'not_found'}), 404

        daily_goal, height_cm, birth_date, gender, activity_level = row
        return jsonify({
            'daily_goal': daily_goal,
            'macro_targets': self.nutrition.compute_macro_targets(daily_goal, latest_w),
            'height_cm': height_cm,
            'birth_date': birth_date,
            'age': self.nutrition.calculate_age(birth_date),
            'gender': gender or 'unspecified',
            'activity_level': activity_level or 'moderate'
        })

    @login_required({'status': 'unauthorized'})
    def update_profile(self):
        data = request.json
        try:
            daily_goal = int(data.get('daily_goal') or Config.DEFAULT_DAILY_GOAL)
        except (ValueError, TypeError):
            return jsonify({'status': 'error', 'message': 'Invalid calorie goal.'}), 400

        if daily_goal < 800 or daily_goal > 8000:
            return jsonify({'status': 'error', 'message': 'Daily calorie goal must be between 800 and 8000 kcal.'}), 400

        height_raw = data.get('height_cm')
        height_cm = None
        if height_raw not in (None, ''):
            try:
                height_cm = round(float(height_raw), 1)
                if height_cm < 80 or height_cm > 250:
                    return jsonify({'status': 'error', 'message': 'Please enter a valid height between 80 and 250 cm.'}), 400
            except (ValueError, TypeError):
                return jsonify({'status': 'error', 'message': 'Invalid height value.'}), 400

        birth_date = (data.get('birth_date') or '').strip() or None
        if birth_date:
            age = self.nutrition.calculate_age(birth_date)
            if age is None or age < 10 or age > 120:
                return jsonify({'status': 'error', 'message': 'Please enter a valid birth date.'}), 400

        gender = data.get('gender') or 'unspecified'
        activity_level = data.get('activity_level') or 'moderate'

        with self.db.session() as db:
            db.users.update_profile(self.current_user(), daily_goal, height_cm, birth_date, gender, activity_level)
            latest_w = db.weights.latest(self.current_user())

        session['daily_goal'] = daily_goal
        return jsonify({
            'status': 'succes',
            'daily_goal': daily_goal,
            'macro_targets': self.nutrition.compute_macro_targets(daily_goal, latest_w),
            'age': self.nutrition.calculate_age(birth_date)
        })

    @login_required({'status': 'unauthorized'})
    def ai_calorie_recommendation(self):
        with self.db.session() as db:
            user_row = db.users.get_body_stats(self.current_user())
            latest_weight = db.weights.latest(self.current_user())

        height_cm = user_row[0] if user_row else None
        birth_date = user_row[1] if user_row else None
        gender = (user_row[2] if user_row else None) or 'unspecified'
        activity_level = (user_row[3] if user_row else None) or 'moderate'
        age = self.nutrition.calculate_age(birth_date)

        if not height_cm or not age or not latest_weight:
            missing = []
            if not latest_weight:
                missing.append("body weight")
            if not height_cm:
                missing.append("height")
            if not age:
                missing.append("date of birth")
            return jsonify({
                'status': 'error',
                'message': f"Please save your {', '.join(missing)} first so AI can calculate your personalized calorie needs."
            }), 400

        est = self.nutrition.estimate_energy(latest_weight, height_cm, age, gender, activity_level)

        advice_text = (
            f"Your estimated BMR is {round(est.bmr)} kcal/day, giving a Weight Maintenance TDEE of ~{est.maintenance_kcal} kcal/day. "
            f"Aim for ~{est.weight_loss_kcal} kcal/day for steady fat loss (~0.5 kg/week) or ~{est.muscle_gain_kcal} kcal/day for lean muscle gain."
        )

        try:
            rec = self.ai.calorie_advice(age, height_cm, latest_weight, gender, activity_level, est)
            if rec.get('advice'):
                advice_text = rec['advice']
        except Exception as e:
            print(f"--> AI Calorie Recommendation Error: {e}")

        return jsonify({
            'status': 'succes',
            'maintenance_kcal': est.maintenance_kcal,
            'weight_loss_kcal': est.weight_loss_kcal,
            'muscle_gain_kcal': est.muscle_gain_kcal,
            'macros_loss': self.nutrition.compute_macro_targets(est.weight_loss_kcal, latest_weight),
            'macros_maint': self.nutrition.compute_macro_targets(est.maintenance_kcal, latest_weight),
            'macros_gain': self.nutrition.compute_macro_targets(est.muscle_gain_kcal, latest_weight),
            'advice': advice_text
        })
