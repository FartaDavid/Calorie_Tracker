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

    # Change the amount of a logged food, as servings or as a custom weight/volume.
    # Sending "measure_mode" switches between the two; the amount is converted if not given.
    @login_required({'status': 'unauthorized'})
    def update_portions(self, id_meal):
        data = request.json
        username = self.current_user()

        try:
            with self.db.session() as db:
                row = db.meals.get_portion_basis(id_meal, username)
                if not row:
                    return jsonify({'status': 'not_found'}), 404

                base_name, base_portion, u_kcal, u_p, u_f, u_c, u_fib, current_mode, current_portions = row
                mode = data.get('measure_mode', current_mode)
                if mode not in ('serving', 'weight'):
                    return jsonify({'status': 'error', 'message': 'Unknown measure mode'}), 400

                if mode == 'weight':
                    base_weight = self.nutrition.weight_from_portion(base_portion)
                    if not base_weight:
                        return jsonify({'status': 'error', 'message': 'This food has no weight to scale by'}), 400
                    base_amount, unit = base_weight

                    # Switching without a weight keeps the same amount, expressed in g/ml
                    new_weight = float(data['custom_weight']) if 'custom_weight' in data else current_portions * base_amount
                    if not 0 < new_weight < 100000:
                        return jsonify({'status': 'error', 'message': 'Weight must be > 0'}), 400

                    multiplier = new_weight / base_amount
                    nutrients = self.nutrition.scale_nutrients(u_kcal, u_p, u_f, u_c, u_fib, multiplier)
                    db.meals.update_by_weight(id_meal, username, base_name, nutrients,
                                              round(multiplier, 3), round(new_weight, 2), unit)
                else:
                    # Switching without a count converts the amount to whole servings (at least 1)
                    new_portions = float(data['portions']) if 'portions' in data else max(1, int(current_portions + 0.5))
                    if not 0 < new_portions < 10000:
                        return jsonify({'status': 'error', 'message': 'Servings must be > 0'}), 400

                    nutrients = self.nutrition.scale_nutrients(u_kcal, u_p, u_f, u_c, u_fib, new_portions)
                    db.meals.update_by_servings(id_meal, username, base_name, nutrients, round(new_portions, 3))
        except (TypeError, ValueError):
            return jsonify({'status': 'error', 'message': 'Invalid amount'}), 400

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
