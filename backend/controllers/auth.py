import sqlite3

from flask import request, jsonify, session, redirect, url_for
from werkzeug.security import generate_password_hash, check_password_hash

from ..config import Config
from .base import Controller


# Auth routes
class AuthController(Controller):
    ROUTES = [
        ('/api/register', 'register', ['POST']),
        ('/api/login', 'login', ['POST']),
        ('/logout', 'logout', None),
    ]

    @staticmethod
    def _start_session(username, daily_goal):
        session.permanent = True
        session['username'] = username
        session['daily_goal'] = daily_goal

    def register(self):
        data = request.json
        username = data.get('username', '').strip().lower()
        password = data.get('password', '').strip()
        daily_goal = int(data.get('daily_goal') or Config.DEFAULT_DAILY_GOAL)
        theme_mode = data.get('theme_mode', 'light')
        if theme_mode not in Config.THEME_MODES:
            theme_mode = Config.DEFAULT_THEME_MODE

        if len(username) < 3 or len(password) < 4:
            return jsonify({'status': 'error', 'message': 'Username must be at least 3 characters and password at least 4.'}), 400

        try:
            with self.db.session() as db:
                pw_hash = generate_password_hash(password)
                db.users.create(username, pw_hash, daily_goal, theme_mode, Config.DEFAULT_ACCENT_COLOR)
        except sqlite3.IntegrityError:
            return jsonify({'status': 'error', 'message': 'Username already exists. Choose another one or sign in.'}), 400

        self._start_session(username, daily_goal)
        return jsonify({'status': 'succes'})

    def login(self):
        data = request.json
        username = data.get('username', '').strip().lower()
        password = data.get('password', '').strip()
        theme_mode = (data.get('theme_mode') or '').strip().lower()

        with self.db.session() as db:
            row = db.users.get_credentials(username)

            if not row or not check_password_hash(row[0], password):
                return jsonify({'status': 'error', 'message': 'Invalid username or password.'}), 401

            if theme_mode in Config.THEME_MODES:
                db.users.set_theme_mode(username, theme_mode)

        self._start_session(username, row[1])
        return jsonify({'status': 'succes'})

    def logout(self):
        session.clear()
        return redirect(url_for('acasa'))
