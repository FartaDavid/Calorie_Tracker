import os

from dotenv import load_dotenv
from flask import Flask

from backend.config import Config
from backend.database import Database
from backend.services import GeminiService
from backend.controllers import (
    PageController,
    AuthController,
    SettingsController,
    FoodSearchController,
    MealController,
    WeightController,
    ProfileController,
    FriendsController,
    HealthController,
    WorkoutController,
)


class CalorieTrackerApp:
    """Builds the Flask app: config, database, AI service and all controllers."""

    def __init__(self, config=Config):
        self.config = config

        self.flask = Flask(__name__)
        self.flask.secret_key = os.environ.get("FLASK_SECRET_KEY")
        self.flask.permanent_session_lifetime = config.SESSION_LIFETIME

        load_dotenv(override=True)
        self.ai = GeminiService(os.environ.get("GEMINI_API_KEY"), config.GEMINI_MODEL)

        self.db = Database(config.DATABASE_PATH)
        self.db.initialize()

        self._register_controllers()

    def _register_controllers(self):
        controllers = [
            PageController(self.db),
            AuthController(self.db),
            SettingsController(self.db),
            FoodSearchController(self.db, self.ai),
            MealController(self.db),
            WeightController(self.db),
            ProfileController(self.db, self.ai),
            FriendsController(self.db),
            HealthController(self.db),
            WorkoutController(self.db),
        ]
        for controller in controllers:
            controller.register_routes(self.flask)

    def run(self):
        self.flask.run(host=self.config.HOST, port=self.config.PORT, debug=self.config.DEBUG)


calorie_tracker = CalorieTrackerApp()
app = calorie_tracker.flask

if __name__ == '__main__':
    calorie_tracker.run()
