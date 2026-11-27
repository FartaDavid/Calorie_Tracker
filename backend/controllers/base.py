from datetime import date
from functools import wraps

from flask import jsonify, session

from ..config import Config
from ..services.nutrition import NutritionCalculator


def login_required(unauthorized_body):
    """Return `unauthorized_body` with HTTP 401 when nobody is signed in."""
    def decorator(view):
        @wraps(view)
        def wrapper(*args, **kwargs):
            if 'username' not in session:
                return jsonify(unauthorized_body), 401
            return view(*args, **kwargs)
        return wrapper
    return decorator


class Controller:
    """Base class. Subclasses list ROUTES as (rule, method_name, http_methods).

    The method name is also used as the Flask endpoint name, so url_for()
    keeps working with the same names as before.
    """

    ROUTES = []

    def __init__(self, db, nutrition=NutritionCalculator):
        self.db = db
        self.nutrition = nutrition

    def register_routes(self, app):
        for rule, endpoint, methods in self.ROUTES:
            app.add_url_rule(rule, endpoint, getattr(self, endpoint), methods=methods)

    @staticmethod
    def current_user():
        return session['username']

    @staticmethod
    def requested_date(value):
        return value or str(date.today())

    def goal_and_macros(self, db, username):
        """Daily goal (falls back to the session value) and macro targets for a user."""
        goal = db.users.get_daily_goal(username)
        if goal is None:
            goal = session.get('daily_goal', Config.DEFAULT_DAILY_GOAL)
        latest_w = db.weights.latest(username)
        return goal, self.nutrition.compute_macro_targets(goal, latest_w)
