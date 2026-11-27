from flask import request, jsonify

from .base import Controller, login_required


# Body Weight Tracking
class WeightController(Controller):
    ROUTES = [
        ('/api/weight', 'get_weights', ['GET']),
        ('/api/weight', 'save_weight', ['POST']),
        ('/api/weight/<int:id_weight>', 'delete_weight', ['DELETE']),
    ]

    @login_required([])
    def get_weights(self):
        with self.db.session() as db:
            rows = db.weights.list_all(self.current_user())

        return jsonify([
            {'id': r[0], 'weight_kg': round(r[1], 1), 'date': r[2]}
            for r in rows
        ])

    @login_required({'status': 'unauthorized'})
    def save_weight(self):
        data = request.json
        try:
            weight_kg = round(float(data.get('weight_kg', 0)), 1)
        except (ValueError, TypeError):
            weight_kg = 0

        target_date = self.requested_date(data.get('date'))
        if weight_kg < 20 or weight_kg > 400:
            return jsonify({'status': 'error', 'message': 'Please enter a valid weight between 20 and 400 kg.'}), 400

        with self.db.session() as db:
            db.weights.upsert(self.current_user(), weight_kg, target_date)
            _, macros = self.goal_and_macros(db, self.current_user())

        return jsonify({
            'status': 'succes',
            'macro_targets': macros
        })

    @login_required({'status': 'unauthorized'})
    def delete_weight(self, id_weight):
        with self.db.session() as db:
            db.weights.delete(id_weight, self.current_user())
            _, macros = self.goal_and_macros(db, self.current_user())

        return jsonify({
            'status': 'deleted',
            'macro_targets': macros
        })
