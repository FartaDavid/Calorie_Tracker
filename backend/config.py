from datetime import timedelta


class Config:
    """Application-wide settings and constants."""

    DATABASE_PATH = 'calories.db'
    SESSION_LIFETIME = timedelta(days=30)

    GEMINI_MODEL = 'gemini-3.5-flash-lite'
    MAX_AI_FOOD_RESULTS = 7

    DEFAULT_DAILY_GOAL = 2000
    THEME_MODES = ('light', 'dark')
    DEFAULT_THEME_MODE = 'light'
    DEFAULT_ACCENT_COLOR = '#4f46e5'

    VALID_MEAL_TYPES = {'breakfast', 'lunch', 'dinner', 'snack'}
    DEFAULT_MEAL_TYPE = 'breakfast'

    # Macro targets shown on the sign-in screen (no user loaded yet)
    GUEST_MACRO_TARGETS = {'protein': 125, 'carbs': 250, 'fat': 55, 'fiber': 28}

    HOST = '0.0.0.0'
    PORT = 5000
    DEBUG = True
