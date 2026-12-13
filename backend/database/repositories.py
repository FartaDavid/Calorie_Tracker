class Repository:
    """Base class: every repository works on the cursor of the current DatabaseSession."""

    def __init__(self, cursor):
        self.c = cursor


class UserRepository(Repository):
    def get_appearance(self, username):
        self.c.execute(
            'SELECT daily_goal, theme_mode, accent_color FROM users WHERE username = ?',
            (username,)
        )
        return self.c.fetchone()

    def create(self, username, password_hash, daily_goal, theme_mode, accent_color):
        self.c.execute(
            'INSERT INTO users (username, password_hash, daily_goal, theme_mode, accent_color) VALUES (?, ?, ?, ?, ?)',
            (username, password_hash, daily_goal, theme_mode, accent_color)
        )

    def get_credentials(self, username):
        self.c.execute('SELECT password_hash, daily_goal FROM users WHERE username = ?', (username,))
        return self.c.fetchone()

    def set_theme_mode(self, username, theme_mode):
        self.c.execute('UPDATE users SET theme_mode = ? WHERE username = ?', (theme_mode, username))

    def set_appearance(self, username, theme_mode, accent_color):
        self.c.execute(
            'UPDATE users SET theme_mode = ?, accent_color = ? WHERE username = ?',
            (theme_mode, accent_color, username)
        )

    def get_daily_goal(self, username):
        """Return the user's daily goal, or None if the user does not exist."""
        self.c.execute('SELECT daily_goal FROM users WHERE username = ?', (username,))
        row = self.c.fetchone()
        return row[0] if row else None

    def get_profile(self, username):
        self.c.execute(
            'SELECT daily_goal, height_cm, birth_date, gender, activity_level FROM users WHERE username = ?',
            (username,)
        )
        return self.c.fetchone()

    def update_profile(self, username, daily_goal, height_cm, birth_date, gender, activity_level):
        self.c.execute(
            '''UPDATE users 
               SET daily_goal = ?, height_cm = ?, birth_date = ?, gender = ?, activity_level = ?
               WHERE username = ?''',
            (daily_goal, height_cm, birth_date, gender, activity_level, username)
        )

    def get_body_stats(self, username):
        self.c.execute(
            'SELECT height_cm, birth_date, gender, activity_level FROM users WHERE username = ?',
            (username,)
        )
        return self.c.fetchone()

    def exists(self, username):
        self.c.execute('SELECT username FROM users WHERE username = ?', (username,))
        return self.c.fetchone() is not None

    def get_sync_token_row(self, username):
        self.c.execute('SELECT sync_token FROM users WHERE username = ?', (username,))
        return self.c.fetchone()

    def set_sync_token(self, username, token):
        self.c.execute('UPDATE users SET sync_token = ? WHERE username = ?', (token, username))

    def find_username_by_sync_token(self, token):
        self.c.execute('SELECT username FROM users WHERE sync_token = ?', (token,))
        row = self.c.fetchone()
        return row[0] if row else None


class MealRepository(Repository):
    def add(self, entry):
        self.c.execute(
            '''INSERT INTO meals (
                   user, aliment, calories, protein, fat, carbs, fiber,
                   portions, unit_kcal, unit_protein, unit_fat, unit_carbs, unit_fiber,
                   base_name, base_portion, measure_mode, custom_weight, weight_unit, meal_type, data
               ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)''',
            entry.as_row()
        )

    def find_mergeable(self, entry):
        """Existing row with the same food, meal category, day and measure mode, if any."""
        self.c.execute(
            '''SELECT id, calories, protein, fat, carbs, fiber, portions, custom_weight
               FROM meals
               WHERE user = ? AND data = ? AND meal_type = ? AND base_name = ?
                 AND base_portion = ? AND measure_mode = ? AND base_name <> ''
               ORDER BY id ASC LIMIT 1''',
            (entry.user, entry.date, entry.meal_type, entry.base_name, entry.base_portion, entry.measure_mode)
        )
        return self.c.fetchone()

    def add_amounts(self, row, entry):
        """Add the amounts of `entry` to an existing row (from find_mergeable)."""
        meal_id, kcal, protein, fat, carbs, fiber, portions, custom_weight = row
        self.c.execute(
            '''UPDATE meals
               SET calories = ?, protein = ?, fat = ?, carbs = ?, fiber = ?, portions = ?, custom_weight = ?
               WHERE id = ?''',
            (kcal + entry.calories,
             round(protein + entry.protein, 1),
             round(fat + entry.fat, 1),
             round(carbs + entry.carbs, 1),
             round(fiber + entry.fiber, 1),
             round(portions + entry.portions, 3),
             round(custom_weight + entry.custom_weight, 2),
             meal_id)
        )

    def get_portion_basis(self, meal_id, username):
        self.c.execute(
            '''SELECT base_name, base_portion, unit_kcal, unit_protein, unit_fat, unit_carbs, unit_fiber, measure_mode,
                      portions
               FROM meals WHERE id = ? AND user = ?''',
            (meal_id, username)
        )
        return self.c.fetchone()

    def update_by_weight(self, meal_id, username, name, nutrients, portions, custom_weight, weight_unit):
        self.c.execute(
            '''UPDATE meals 
               SET aliment = ?, calories = ?, protein = ?, fat = ?, carbs = ?, fiber = ?, portions = ?,
                   measure_mode = 'weight', custom_weight = ?, weight_unit = ?
               WHERE id = ? AND user = ?''',
            (name, *nutrients, portions, custom_weight, weight_unit, meal_id, username)
        )

    def update_by_servings(self, meal_id, username, name, nutrients, portions):
        self.c.execute(
            '''UPDATE meals 
               SET aliment = ?, calories = ?, protein = ?, fat = ?, carbs = ?, fiber = ?, portions = ?,
                   measure_mode = 'serving', custom_weight = 0
               WHERE id = ? AND user = ?''',
            (name, *nutrients, portions, meal_id, username)
        )

    def list_for_day(self, username, target_date):
        self.c.execute(
            '''SELECT id, aliment, calories, protein, fat, carbs, fiber, portions, unit_kcal, 
                      base_name, measure_mode, custom_weight, weight_unit, meal_type, base_portion
               FROM meals WHERE user = ? AND data = ? ORDER BY id ASC''',
            (username, target_date)
        )
        return self.c.fetchall()

    def list_shared_for_day(self, username, target_date):
        """Columns visible to friends."""
        self.c.execute(
            '''SELECT id, aliment, calories, protein, fat, carbs, fiber, portions, base_name, meal_type
               FROM meals WHERE user = ? AND data = ? ORDER BY id ASC''',
            (username, target_date)
        )
        return self.c.fetchall()

    def logged_dates(self, username):
        self.c.execute(
            'SELECT DISTINCT data FROM meals WHERE user = ?',
            (username,)
        )
        return [row[0] for row in self.c.fetchall()]

    def delete(self, meal_id, username):
        self.c.execute('DELETE FROM meals WHERE id = ? AND user = ?', (meal_id, username))

    def daily_totals(self, username, target_date):
        self.c.execute(
            'SELECT COALESCE(SUM(calories), 0), COALESCE(SUM(protein), 0) FROM meals WHERE user = ? AND data = ?',
            (username, target_date)
        )
        return self.c.fetchone()


class FoodRepository(Repository):
    """Local food cache (alimente_locale)."""

    def search(self, query, limit=4):
        self.c.execute(
            '''SELECT nume, portie, kcal_portie, protein, fat, carbs, fiber 
               FROM alimente_locale WHERE nume LIKE ? LIMIT ?''',
            (f'%{query}%', limit)
        )
        return self.c.fetchall()

    def add_if_missing(self, name, portion, kcal, protein, fat, carbs, fiber):
        self.c.execute(
            '''INSERT OR IGNORE INTO alimente_locale 
               (nume, portie, kcal_portie, protein, fat, carbs, fiber) 
               VALUES (?, ?, ?, ?, ?, ?, ?)''',
            (name, portion, kcal, protein, fat, carbs, fiber)
        )


class WeightRepository(Repository):
    def latest(self, username):
        self.c.execute(
            'SELECT weight_kg FROM weight_logs WHERE user = ? ORDER BY data DESC LIMIT 1',
            (username,)
        )
        row = self.c.fetchone()
        return row[0] if row else None

    def list_all(self, username):
        self.c.execute(
            'SELECT id, weight_kg, data FROM weight_logs WHERE user = ? ORDER BY data DESC',
            (username,)
        )
        return self.c.fetchall()

    def upsert(self, username, weight_kg, target_date):
        self.c.execute(
            '''INSERT INTO weight_logs (user, weight_kg, data) 
               VALUES (?, ?, ?)
               ON CONFLICT(user, data) DO UPDATE SET weight_kg = excluded.weight_kg''',
            (username, weight_kg, target_date)
        )

    def delete(self, weight_id, username):
        self.c.execute('DELETE FROM weight_logs WHERE id = ? AND user = ?', (weight_id, username))


class FriendshipRepository(Repository):
    def added_by(self, username):
        """Users that `username` has added."""
        self.c.execute('SELECT user_to FROM friendships WHERE user_from = ?', (username,))
        return {r[0] for r in self.c.fetchall()}

    def who_added(self, username):
        """Users that have added `username`."""
        self.c.execute('SELECT user_from FROM friendships WHERE user_to = ?', (username,))
        return {r[0] for r in self.c.fetchall()}

    def add(self, user_from, user_to, created_at):
        self.c.execute(
            'INSERT OR IGNORE INTO friendships (user_from, user_to, created_at) VALUES (?, ?, ?)',
            (user_from, user_to, created_at)
        )

    def exists(self, user_from, user_to):
        self.c.execute('SELECT 1 FROM friendships WHERE user_from = ? AND user_to = ?', (user_from, user_to))
        return self.c.fetchone() is not None

    def remove(self, user_from, user_to):
        self.c.execute('DELETE FROM friendships WHERE user_from = ? AND user_to = ?', (user_from, user_to))


class HealthSyncRepository(Repository):
    def upsert(self, username, active_kcal, target_date, updated_at):
        self.c.execute(
            '''INSERT INTO health_sync (user, active_kcal, data, updated_at)
               VALUES (?, ?, ?, ?)
               ON CONFLICT(user, data) DO UPDATE SET
                   active_kcal = excluded.active_kcal,
                   updated_at = excluded.updated_at''',
            (username, active_kcal, target_date, updated_at)
        )

    def get_for_day(self, username, target_date):
        self.c.execute(
            'SELECT active_kcal, updated_at FROM health_sync WHERE user = ? AND data = ?',
            (username, target_date)
        )
        return self.c.fetchone()


class WorkoutRepository(Repository):
    # Default `before_id` for previous_sets: any log on target_date counts as earlier
    MAX_ID = 2**63 - 1

    def previous_sets(self, username, exercise, target_date, before_id=MAX_ID):
            """Return (prev_date, [(set_no, reps, weight_kg), ...]) for the most recent earlier log of this exercise."""
            self.c.execute(
                '''SELECT id, data
                   FROM workout_exercises
                   WHERE user = ?
                     AND LOWER(TRIM(exercise)) = LOWER(TRIM(?))
                     AND (data < ? OR (data = ? AND id < ?))
                   ORDER BY data DESC, id DESC
                   LIMIT 1''',
                (username, exercise, target_date, target_date, before_id)
            )
            prev_row = self.c.fetchone()
            if not prev_row:
                return None, []
    
            prev_id, prev_date = prev_row
            self.c.execute(
                '''SELECT set_no, reps, weight_kg
                   FROM workout_sets
                   WHERE exercise_id = ?
                   ORDER BY set_no ASC''',
                (prev_id,)
            )
            return prev_date, self.c.fetchall()
    
    """Exercises performed on a day (workout_exercises) and their sets (workout_sets)."""

    def add_exercise(self, username, target_date, exercise, image):
        self.c.execute(
            'INSERT INTO workout_exercises (user, data, exercise, image) VALUES (?, ?, ?, ?)',
            (username, target_date, exercise, image)
        )
        return self.c.lastrowid

    def add_set(self, exercise_id, set_no, reps, weight_kg):
        self.c.execute(
            'INSERT INTO workout_sets (exercise_id, set_no, reps, weight_kg) VALUES (?, ?, ?, ?)',
            (exercise_id, set_no, reps, weight_kg)
        )

    def list_for_day(self, username, target_date):
        """Rows of (exercise_id, exercise, image, set_no, reps, weight_kg, set_id), exercises in entry order."""
        self.c.execute(
            '''SELECT e.id, e.exercise, e.image, s.set_no, s.reps, s.weight_kg, s.id
               FROM workout_exercises e
               LEFT JOIN workout_sets s ON s.exercise_id = e.id
               WHERE e.user = ? AND e.data = ?
               ORDER BY e.id ASC, s.set_no ASC''',
            (username, target_date)
        )
        return self.c.fetchall()

    def update_set(self, set_id, username, reps, weight_kg):
        """Returns the number of rows changed (0 when the set does not belong to the user)."""
        self.c.execute(
            'UPDATE workout_sets SET reps = ?, weight_kg = ? WHERE id = ? AND exercise_id IN '
            '(SELECT id FROM workout_exercises WHERE user = ?)',
            (reps, weight_kg, set_id, username)
        )
        return self.c.rowcount

    def logged_dates(self, username):
        self.c.execute('SELECT DISTINCT data FROM workout_exercises WHERE user = ?', (username,))
        return [row[0] for row in self.c.fetchall()]

    def delete(self, exercise_id, username):
        self.c.execute(
            'DELETE FROM workout_sets WHERE exercise_id IN '
            '(SELECT id FROM workout_exercises WHERE id = ? AND user = ?)',
            (exercise_id, username)
        )
        self.c.execute('DELETE FROM workout_exercises WHERE id = ? AND user = ?', (exercise_id, username))
