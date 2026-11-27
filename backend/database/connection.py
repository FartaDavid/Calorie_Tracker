import secrets
import sqlite3
from contextlib import contextmanager

from .repositories import (
    UserRepository,
    MealRepository,
    FoodRepository,
    WeightRepository,
    FriendshipRepository,
    HealthSyncRepository,
    WorkoutRepository,
)


class DatabaseSession:
    """One SQLite connection shared by all repositories for a single request."""

    def __init__(self, connection):
        self.connection = connection
        cursor = connection.cursor()
        self.users = UserRepository(cursor)
        self.meals = MealRepository(cursor)
        self.foods = FoodRepository(cursor)
        self.weights = WeightRepository(cursor)
        self.friendships = FriendshipRepository(cursor)
        self.health = HealthSyncRepository(cursor)
        self.workouts = WorkoutRepository(cursor)


class Database:
    """Opens connections and owns schema creation + automatic migrations."""

    INITIAL_FOODS = [
        ('Medium Banana', '1 piece (~120g)', 105, 1.3, 0.4, 27.0, 3.1),
        ('Boiled / Fried Egg', '1 large (~60g)', 78, 6.3, 5.3, 0.6, 0.0),
        ('Medium Apple', '1 piece (~150g)', 80, 0.4, 0.3, 21.0, 3.6),
        ('Whole Wheat Bread Slice', '1 slice (~35g)', 85, 3.6, 1.1, 15.0, 2.4),
        ('Grilled Chicken Breast', '1 portion (~150g)', 248, 46.5, 5.4, 0.0, 0.0),
        ('Coffee with Milk', '1 cup (~200ml)', 60, 3.2, 3.3, 4.8, 0.0),
        ('Sesame Bagel / Pretzel', '1 piece (~100g)', 280, 9.5, 3.0, 54.0, 2.5)
    ]

    USER_MIGRATIONS = {
        'height_cm': 'REAL DEFAULT NULL',
        'birth_date': 'TEXT DEFAULT NULL',
        'gender': "TEXT DEFAULT 'unspecified'",
        'activity_level': "TEXT DEFAULT 'moderate'",
        'sync_token': 'TEXT DEFAULT NULL'
    }

    MEAL_MIGRATIONS = {
        'protein': 'REAL NOT NULL DEFAULT 0',
        'fat': 'REAL NOT NULL DEFAULT 0',
        'carbs': 'REAL NOT NULL DEFAULT 0',
        'fiber': 'REAL NOT NULL DEFAULT 0',
        'portions': 'REAL NOT NULL DEFAULT 1',
        'unit_kcal': 'INTEGER NOT NULL DEFAULT 0',
        'unit_protein': 'REAL NOT NULL DEFAULT 0',
        'unit_fat': 'REAL NOT NULL DEFAULT 0',
        'unit_carbs': 'REAL NOT NULL DEFAULT 0',
        'unit_fiber': 'REAL NOT NULL DEFAULT 0',
        'base_name': "TEXT NOT NULL DEFAULT ''",
        'base_portion': "TEXT NOT NULL DEFAULT '1 serving'",
        'measure_mode': "TEXT NOT NULL DEFAULT 'serving'",
        'custom_weight': 'REAL NOT NULL DEFAULT 0',
        'weight_unit': "TEXT NOT NULL DEFAULT 'g'",
        'meal_type': "TEXT NOT NULL DEFAULT 'breakfast'"
    }

    LOCAL_FOOD_MIGRATIONS = {
        col: 'REAL NOT NULL DEFAULT 0' for col in ['protein', 'fat', 'carbs', 'fiber']
    }

    def __init__(self, path):
        self.path = path

    @contextmanager
    def session(self):
        """Yield a DatabaseSession; commit if the block succeeds, always close."""
        conn = sqlite3.connect(self.path)
        try:
            yield DatabaseSession(conn)
            conn.commit()
        finally:
            conn.close()

    # Database initialization + automatic migration
    def initialize(self):
        conn = sqlite3.connect(self.path)
        c = conn.cursor()
        self._create_tables(c)
        self._migrate_legacy_workouts(c)
        self._add_missing_columns(c, 'users', self.USER_MIGRATIONS)
        self._backfill_sync_tokens(c)
        self._add_missing_columns(c, 'meals', self.MEAL_MIGRATIONS)
        self._add_missing_columns(c, 'alimente_locale', self.LOCAL_FOOD_MIGRATIONS)
        self._seed_local_foods(c)
        conn.commit()
        conn.close()

    @staticmethod
    def _create_tables(c):
        c.execute('''
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            daily_goal INTEGER NOT NULL DEFAULT 2000,
            height_cm REAL DEFAULT NULL,
            birth_date TEXT DEFAULT NULL,
            gender TEXT DEFAULT 'unspecified',
            activity_level TEXT DEFAULT 'moderate',
            theme_mode TEXT NOT NULL DEFAULT 'light',
            accent_color TEXT NOT NULL DEFAULT '#4f46e5'
        )
    ''')

        c.execute('''
        CREATE TABLE IF NOT EXISTS meals (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user TEXT NOT NULL,
            aliment TEXT NOT NULL,
            calories INTEGER NOT NULL,
            protein REAL NOT NULL DEFAULT 0,
            fat REAL NOT NULL DEFAULT 0,
            carbs REAL NOT NULL DEFAULT 0,
            fiber REAL NOT NULL DEFAULT 0,
            portions REAL NOT NULL DEFAULT 1,
            unit_kcal INTEGER NOT NULL DEFAULT 0,
            unit_protein REAL NOT NULL DEFAULT 0,
            unit_fat REAL NOT NULL DEFAULT 0,
            unit_carbs REAL NOT NULL DEFAULT 0,
            unit_fiber REAL NOT NULL DEFAULT 0,
            base_name TEXT NOT NULL DEFAULT '',
            base_portion TEXT NOT NULL DEFAULT '1 serving',
            measure_mode TEXT NOT NULL DEFAULT 'serving',
            custom_weight REAL NOT NULL DEFAULT 0,
            weight_unit TEXT NOT NULL DEFAULT 'g',
            meal_type TEXT NOT NULL DEFAULT 'breakfast',
            data TEXT NOT NULL
        )
    ''')

        c.execute('''
        CREATE TABLE IF NOT EXISTS alimente_locale (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nume TEXT UNIQUE NOT NULL,
            portie TEXT NOT NULL,
            kcal_portie INTEGER NOT NULL,
            protein REAL NOT NULL DEFAULT 0,
            fat REAL NOT NULL DEFAULT 0,
            carbs REAL NOT NULL DEFAULT 0,
            fiber REAL NOT NULL DEFAULT 0
        )
    ''')

        c.execute('''
        CREATE TABLE IF NOT EXISTS weight_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user TEXT NOT NULL,
            weight_kg REAL NOT NULL,
            data TEXT NOT NULL,
            UNIQUE(user, data)
        )
    ''')

        c.execute('''
        CREATE TABLE IF NOT EXISTS friendships (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_from TEXT NOT NULL,
            user_to TEXT NOT NULL,
            created_at TEXT NOT NULL,
            UNIQUE(user_from, user_to)
        )
    ''')

        c.execute('''
        CREATE TABLE IF NOT EXISTS health_sync (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user TEXT NOT NULL,
            active_kcal INTEGER NOT NULL DEFAULT 0,
            data TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            UNIQUE(user, data)
        )
    ''')

        c.execute('''
        CREATE TABLE IF NOT EXISTS workout_exercises (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user TEXT NOT NULL,
            data TEXT NOT NULL,
            exercise TEXT NOT NULL,
            image TEXT NOT NULL DEFAULT ''
        )
    ''')

        c.execute('''
        CREATE TABLE IF NOT EXISTS workout_sets (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            exercise_id INTEGER NOT NULL,
            set_no INTEGER NOT NULL,
            reps INTEGER NOT NULL,
            weight_kg REAL NOT NULL DEFAULT 0
        )
    ''')

    # Older builds stored one row per exercise with a shared reps/weight. Expand each row
    # into one set row per set, then keep the old table under another name.
    @staticmethod
    def _migrate_legacy_workouts(c):
        c.execute("PRAGMA table_info(workouts)")
        if 'sets' not in [row[1] for row in c.fetchall()]:
            return
        c.execute('SELECT user, data, exercise, sets, reps, weight_kg FROM workouts ORDER BY id ASC')
        for user, day, exercise, sets, reps, weight_kg in c.fetchall():
            c.execute(
                'INSERT INTO workout_exercises (user, data, exercise, image) VALUES (?, ?, ?, ?)',
                (user, day, exercise, '')
            )
            exercise_id = c.lastrowid
            for set_no in range(1, max(1, sets) + 1):
                c.execute(
                    'INSERT INTO workout_sets (exercise_id, set_no, reps, weight_kg) VALUES (?, ?, ?, ?)',
                    (exercise_id, set_no, reps, weight_kg)
                )
        c.execute('ALTER TABLE workouts RENAME TO workouts_legacy')

    # Safe migrations for existing databases
    @staticmethod
    def _add_missing_columns(c, table, columns):
        c.execute(f"PRAGMA table_info({table})")
        existing = [row[1] for row in c.fetchall()]
        for col, col_type in columns.items():
            if col not in existing:
                c.execute(f"ALTER TABLE {table} ADD COLUMN {col} {col_type}")

    @staticmethod
    def _backfill_sync_tokens(c):
        c.execute("SELECT id FROM users WHERE sync_token IS NULL OR sync_token = ''")
        for (u_id,) in c.fetchall():
            c.execute("UPDATE users SET sync_token = ? WHERE id = ?", (secrets.token_urlsafe(24), u_id))

    def _seed_local_foods(self, c):
        c.execute('SELECT COUNT(*) FROM alimente_locale')
        if c.fetchone()[0] == 0:
            c.executemany(
                '''INSERT INTO alimente_locale 
                   (nume, portie, kcal_portie, protein, fat, carbs, fiber) 
                   VALUES (?, ?, ?, ?, ?, ?, ?)''',
                self.INITIAL_FOODS
            )
