from flask import render_template, session

from ..config import Config
from .base import Controller


# Home route
class PageController(Controller):
    ROUTES = [('/', 'acasa', None)]

    def acasa(self):
        if 'username' in session:
            with self.db.session() as db:
                row = db.users.get_appearance(session['username'])
                goal = row[0] if row else session.get('daily_goal', Config.DEFAULT_DAILY_GOAL)
                theme_mode = (row[1] if row and row[1] in Config.THEME_MODES else Config.DEFAULT_THEME_MODE)
                accent_color = (row[2] if row and row[2] else Config.DEFAULT_ACCENT_COLOR)
                latest_w = db.weights.latest(session['username'])

            session['daily_goal'] = goal
            macros = self.nutrition.compute_macro_targets(goal, latest_w)

            return render_template(
                'index.html',
                logged_in=True,
                username=session['username'],
                daily_goal=goal,
                macro_targets=macros,
                theme_mode=theme_mode,
                accent_color=accent_color
            )
        return render_template(
            'index.html',
            logged_in=False,
            username='',
            daily_goal=Config.DEFAULT_DAILY_GOAL,
            macro_targets=dict(Config.GUEST_MACRO_TARGETS),
            theme_mode=Config.DEFAULT_THEME_MODE,
            accent_color=Config.DEFAULT_ACCENT_COLOR
        )
