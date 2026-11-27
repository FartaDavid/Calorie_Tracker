import secrets
from datetime import datetime

from flask import request, jsonify

from .base import Controller, login_required


# Apple Health Sync (via iOS Shortcuts)
class HealthController(Controller):
    ROUTES = [
        ('/api/health_token', 'health_token', ['GET', 'POST']),
        ('/api/sync_health', 'sync_health', ['POST']),
        ('/api/health_calories', 'get_health_calories', ['GET']),
    ]

    @staticmethod
    def _new_token():
        return secrets.token_urlsafe(24)

    @staticmethod
    def _parse_active_kcal(value):
        # Shortcuts poate trimite un număr sau o listă de numere separate prin linie nouă
        raw_kcal = str(value).strip()
        if '\n' in raw_kcal:
            return round(sum(float(x) for x in raw_kcal.splitlines() if x.strip()))
        return round(float(raw_kcal))

    @login_required({'status': 'unauthorized'})
    def health_token(self):
        username = self.current_user()
        with self.db.session() as db:
            if request.method == 'POST':
                new_token = self._new_token()
                db.users.set_sync_token(username, new_token)
                return jsonify({'status': 'succes', 'token': new_token})

            row = db.users.get_sync_token_row(username)
            token = row[0] if row and row[0] else self._new_token()
            if not row or not row[0]:
                db.users.set_sync_token(username, token)
        return jsonify({'token': token})

    def sync_health(self):
        data = request.get_json(silent=True) or request.form or {}
        token = (data.get('token') or request.headers.get('X-Sync-Token') or '').strip()

        if not token:
            return jsonify({'status': 'error', 'message': 'Missing sync token'}), 401

        with self.db.session() as db:
            username = db.users.find_username_by_sync_token(token)
            if not username:
                return jsonify({'status': 'error', 'message': 'Invalid sync token'}), 403

            try:
                total_kcal = self._parse_active_kcal(data.get('active_kcal', 0))
            except (ValueError, TypeError):
                return jsonify({'status': 'error', 'message': 'Invalid active_kcal value'}), 400

            target_date = self.requested_date(data.get('date')).strip()[:10]
            db.health.upsert(username, max(0, total_kcal), target_date, datetime.now().strftime('%H:%M'))

        return jsonify({
            'status': 'succes',
            'user': username,
            'date': target_date,
            'active_kcal': max(0, total_kcal)
        })

    @login_required({'active_kcal': 0})
    def get_health_calories(self):
        target_date = self.requested_date(request.args.get('date'))
        with self.db.session() as db:
            row = db.health.get_for_day(self.current_user(), target_date)

        return jsonify({
            'active_kcal': row[0] if row else 0,
            'updated_at': row[1] if row else None
        })
