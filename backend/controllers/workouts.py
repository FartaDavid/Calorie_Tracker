import re

from flask import request, jsonify

from .base import Controller, login_required


# Workout log: exercises performed per day, each with its own list of sets (reps and weight per set)
class WorkoutController(Controller):
    ROUTES = [
        ('/api/workouts', 'get_workouts', ['GET']),
        ('/api/workouts', 'add_workout', ['POST']),
        ('/api/workouts/previous', 'get_previous', ['GET']),
        ('/api/workouts/<int:id_workout>', 'delete_workout', ['DELETE']),
        ('/api/workout_sets/<int:id_set>', 'update_set', ['PATCH']),
    ]

    MAX_EXERCISE_LENGTH = 80
    MAX_SETS = 100
    # Relative image path from the exercise library, e.g. "Bench_Press/0.jpg"
    IMAGE_PATTERN = re.compile(r"^[\w\-.()'/]{1,200}$")

    @staticmethod
    def _format_number(val):
        rounded = round(float(val), 1)
        return int(rounded) if rounded.is_integer() else rounded

    @staticmethod
    def _align_last_sets(current_sets, prev_rows):
        """Pair the last N sets of each log, where N is the smaller set count.

        With 3 sets today and 4 last time, today's sets 1-3 are paired with last time's sets 2-4.
        Returns a list of (current_set, (prev_set_no, prev_reps, prev_weight_kg)).
        """
        count = min(len(current_sets), len(prev_rows))
        if count == 0:
            return []
        return list(zip(current_sets[-count:], prev_rows[-count:]))

    @classmethod
    def _compare_with_previous(cls, current_sets, prev_date, prev_rows):
        if not current_sets or not prev_rows:
            return None

        pairs = cls._align_last_sets(current_sets, prev_rows)

        curr_max_kg = max(cur['weight_kg'] for cur, _ in pairs)
        prev_max_kg = max(prev[2] for _, prev in pairs)

        if curr_max_kg != prev_max_kg:
            weight_diff = cls._format_number(curr_max_kg - prev_max_kg)
        else:
            # Dacă greutatea maximă a rămas aceeași, luăm diferența reală de pe seturile modificate (fără împărțire la 3)
            set_diffs = [
                cur['weight_kg'] - prev[2]
                for cur, prev in pairs
                if cur['weight_kg'] != prev[2]
            ]
            if set_diffs and all(d > 0 for d in set_diffs):
                weight_diff = cls._format_number(max(set_diffs))
            elif set_diffs and all(d < 0 for d in set_diffs):
                weight_diff = cls._format_number(min(set_diffs))
            else:
                weight_diff = 0

        curr_total_reps = sum(cur['reps'] for cur, _ in pairs)
        prev_total_reps = sum(prev[1] for _, prev in pairs)
        raw_reps_diff = curr_total_reps - prev_total_reps

        # Dacă a crescut greutatea, nu afișăm minus la repetări
        if weight_diff > 0 and raw_reps_diff < 0:
            reps_diff = 0
        else:
            reps_diff = raw_reps_diff

        return {
            'prev_date': prev_date,
            'prev_sets': cls._format_prev_sets(prev_rows),
            # Which previous set each current set is compared with (current set_no -> previous set_no)
            'set_map': {str(cur['set_no']): prev[0] for cur, prev in pairs},
            'weight_diff': weight_diff,
            'reps_diff': reps_diff,
        }

    @classmethod
    def _format_prev_sets(cls, prev_rows):
        return [
            {'set_no': r[0], 'reps': r[1], 'weight_kg': cls._format_number(r[2])}
            for r in prev_rows
        ]

    @staticmethod
    def _parse_set(raw, label):
        """Return (set, None) when valid, or (None, error message) otherwise. `label` prefixes errors."""
        try:
            reps = int(raw.get('reps') or 0)
            weight_kg = float(raw.get('weight_kg') or 0)
        except (ValueError, TypeError, AttributeError):
            return None, f'{label}reps and weight must be numbers.'

        if reps < 1 or reps > 1000:
            return None, f'{label}reps must be between 1 and 1000.'
        if weight_kg < 0 or weight_kg > 1000:
            return None, f'{label}weight must be between 0 and 1000 kg (use 0 for bodyweight).'
        return {'reps': reps, 'weight_kg': round(weight_kg, 2)}, None

    @classmethod
    def _parse_entry(cls, data):
        """Return (entry, None) when valid, or (None, error message) otherwise."""
        exercise = (data.get('exercise') or '').strip()
        if not exercise or len(exercise) > cls.MAX_EXERCISE_LENGTH:
            return None, f'Please enter an exercise name (1-{cls.MAX_EXERCISE_LENGTH} characters).'

        image = (data.get('image') or '').strip()
        if image and (not cls.IMAGE_PATTERN.match(image) or '..' in image):
            return None, 'Invalid exercise image.'

        raw_sets = data.get('sets')
        if not isinstance(raw_sets, list) or not 1 <= len(raw_sets) <= cls.MAX_SETS:
            return None, f'Add between 1 and {cls.MAX_SETS} sets.'

        sets = []
        for number, raw in enumerate(raw_sets, start=1):
            parsed, error = cls._parse_set(raw if isinstance(raw, dict) else {}, f'Set {number}: ')
            if error:
                return None, error
            sets.append(parsed)

        return {'exercise': exercise, 'image': image, 'sets': sets}, None

    @login_required([])
    def get_workouts(self):
        target_date = self.requested_date(request.args.get('date'))
        with self.db.session() as db:
            rows = db.workouts.list_for_day(self.current_user(), target_date)

            exercises = {}
            for exercise_id, name, image, set_no, reps, weight_kg, set_id in rows:
                entry = exercises.setdefault(exercise_id, {'id': exercise_id, 'exercise': name, 'image': image, 'sets': []})
                if set_no is not None:
                    entry['sets'].append({'id': set_id, 'set_no': set_no, 'reps': reps, 'weight_kg': weight_kg})

            for entry in exercises.values():
                prev_date, prev_rows = db.workouts.previous_sets(
                    self.current_user(), entry['exercise'], target_date, entry['id']
                )
                entry['comparison'] = self._compare_with_previous(entry['sets'], prev_date, prev_rows)

        return jsonify(list(exercises.values()))

    @login_required([])
    def get_previous(self):
        """Sets from the last time this exercise was logged, shown while filling in the add form."""
        exercise = (request.args.get('exercise') or '').strip()
        if not exercise or len(exercise) > self.MAX_EXERCISE_LENGTH:
            return jsonify(None)

        target_date = self.requested_date(request.args.get('date'))
        with self.db.session() as db:
            prev_date, prev_rows = db.workouts.previous_sets(self.current_user(), exercise, target_date)
        if not prev_rows:
            return jsonify(None)
        return jsonify({'prev_date': prev_date, 'prev_sets': self._format_prev_sets(prev_rows)})

    @login_required({'status': 'unauthorized'})
    def add_workout(self):
        data = request.json or {}
        entry, error = self._parse_entry(data)
        if error:
            return jsonify({'status': 'error', 'message': error}), 400

        target_date = self.requested_date(data.get('date'))
        with self.db.session() as db:
            exercise_id = db.workouts.add_exercise(self.current_user(), target_date, entry['exercise'], entry['image'])
            for set_no, s in enumerate(entry['sets'], start=1):
                db.workouts.add_set(exercise_id, set_no, s['reps'], s['weight_kg'])
        return jsonify({'status': 'succes'})

    @login_required({'status': 'unauthorized'})
    def delete_workout(self, id_workout):
        with self.db.session() as db:
            db.workouts.delete(id_workout, self.current_user())
        return jsonify({'status': 'deleted'})

    @login_required({'status': 'unauthorized'})
    def update_set(self, id_set):
        data = request.json or {}
        parsed, error = self._parse_set(data, '')
        if error:
            return jsonify({'status': 'error', 'message': error}), 400

        with self.db.session() as db:
            changed = db.workouts.update_set(id_set, self.current_user(), parsed['reps'], parsed['weight_kg'])
        if not changed:
            return jsonify({'status': 'not_found'}), 404
        return jsonify({'status': 'updated'})
