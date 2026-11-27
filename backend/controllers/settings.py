import re

from flask import request, jsonify

from ..config import Config
from .base import Controller, login_required


# Account appearance settings (theme_mode + accent_color)
class SettingsController(Controller):
    ROUTES = [('/api/settings', 'update_user_settings', ['POST'])]

    @login_required({'status': 'unauthorized'})
    def update_user_settings(self):
        data = request.json or {}
        theme_mode = (data.get('theme_mode') or 'light').strip().lower()
        accent_color = (data.get('accent_color') or Config.DEFAULT_ACCENT_COLOR).strip().lower()

        if theme_mode not in Config.THEME_MODES:
            theme_mode = Config.DEFAULT_THEME_MODE
        if not re.match(r'^#[0-9a-f]{6}$', accent_color):
            accent_color = Config.DEFAULT_ACCENT_COLOR

        with self.db.session() as db:
            db.users.set_appearance(self.current_user(), theme_mode, accent_color)

        return jsonify({
            'status': 'succes',
            'theme_mode': theme_mode,
            'accent_color': accent_color
        })
