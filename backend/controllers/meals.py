from flask import request, jsonify

from ..models import MealEntry, MealPresenter
from .base import Controller, login_required


# Daily meal log
class MealController(Controller):
    ROUTES = [
        ('/api/add', 'add_meal', ['POST']),
        ('/api/update_portions/<int:id_meal>', 'update_portions', ['PATCH']),
        ('/api/meals', 'get_meals', None),
        ('/api/logged_dates', 'get_logged_dates', None),
        ('/api/delete/<int:id_meal>', 'delete_meal', ['DELETE']),
    ]

    # Add meal for the selected date & meal category
    @login_required({'status': 'unauthorized'})
    def add_meal(self):
        data = request.json
        target_date = self.requested_date(data.get('date'))
        meal_type = MealPresenter.valid_meal_type((data.get('meal_type') or 'breakfast').strip().lower())
        entry = MealEntry.from_request(data, self.current_user(), meal_type, target_date)

        with self.db.session() as db:
            # Same food in the same category on the same day adds up in one row
            existing = db.meals.find_mergeable(entry)
            if existing:
                db.meals.add_amounts(existing, entry)
            else:
                db.meals.add(entry)

            # Cache the food locally so future searches find it instantly
            if data.get('base_name') and data.get('unit_kcal'):
                db.foods.add_if_missing(
                    data['base_name'],
                    data.get('base_portion', '1 serving'),
                    data['unit_kcal'],
                    data.get('unit_protein', 0),
                    data.get('unit_fat', 0),
                    data.get('unit_carbs', 0),
                    data.get('unit_fiber', 0)
                )

        return jsonify({'status': 'succes'})

    # Update servings OR custom weight/volume in the daily log
    @login_required({'status': 'unauthorized'})
    def update_portions(self, id_meal):
        data = request.json
        username = self.current_user()

        with self.db.session() as db:
            row = db.meals.get_portion_basis(id_meal, username)
            if not row:
                return jsonify({'status': 'not_found'}), 404

            base_name, base_portion, u_kcal, u_p, u_f, u_c, u_fib, measure_mode = row

            if 'custom_weight' in data and measure_mode == 'weight':
                new_weight = float(data.get('custom_weight', 0))
                if new_weight <= 0:
                    return jsonify({'status': 'error', 'message': 'Weight must be > 0'}), 400

                base_weight = self.nutrition.base_weight_from_portion(base_portion)
                multiplier = new_weight / base_weight
                nutrients = self.nutrition.scale_nutrients(u_kcal, u_p, u_f, u_c, u_fib, multiplier)
                db.meals.update_by_weight(id_meal, username, base_name, nutrients, round(multiplier, 3), new_weight)
            else:
                new_portions = float(data.get('portions', 1))
                if new_portions <= 0:
                    return jsonify({'status': 'error', 'message': 'Servings must be > 0'}), 400

                nutrients = self.nutrition.scale_nutrients(u_kcal, u_p, u_f, u_c, u_fib, new_portions)
                db.meals.update_by_servings(id_meal, username, base_name, nutrients, new_portions)

        return jsonify({'status': 'updated'})

    # Get meals for logged-in user and selected date
    @login_required([])
    def get_meals(self):
        target_date = self.requested_date(request.args.get('date'))
        with self.db.session() as db:
            lines = db.meals.list_for_day(self.current_user(), target_date)

        return jsonify([MealPresenter.own_meal(l) for l in lines])

    @login_required([])
    def get_logged_dates(self):
        # Days with food and days with workouts, so the calendar can show one dot for each
        with self.db.session() as db:
            food = db.meals.logged_dates(self.current_user())
            workouts = db.workouts.logged_dates(self.current_user())
        return jsonify({'food': food, 'workouts': workouts})

    @login_required({'status': 'unauthorized'})
    def delete_meal(self, id_meal):
        with self.db.session() as db:
            db.meals.delete(id_meal, self.current_user())
        return jsonify({'status': 'deleted'})
