# Calorie & Macro Tracker

A mobile-first, full-stack web application for tracking daily calories, macronutrients, and body weight, powered by **Google Gemini AI** for natural-language food lookup and personalized BMR/TDEE calorie recommendations, complete with mutual friends progress sharing and account-synced theme customization.

---

## Key Features

* **Daily Calorie & Macronutrient Tracking:**
  * Monitor daily calorie intake against your target goal (`kcal left` / `kcal over` indicator) alongside **Protein, Carbs, Fat, and Fiber** with individual progress bars.
  * Categorize meals into **Breakfast, Lunch, Dinner, and Snack**. Adding the same food again to the same category on the same day adds up in one row.
  * Browse historical logs using quick day navigation or an **interactive calendar** with dots for days that have food (indigo) or workouts (orange) logged.
* **Hybrid AI Food Search (SQLite + Google Gemini):**
  * Instant search against a local SQLite food cache (`alimente_locale`), automatically supplemented by **Gemini** (`gemini-3.5-flash-lite`) with structured Pydantic outputs (`SuggestionList`) for foods queried in English or Romanian.
  * Automatically caches AI-discovered foods locally for faster future lookups.
  * Switch seamlessly between **serving count** and **custom weight/volume (`g` / `ml`)** both when adding foods and inline within the daily log.
* **User Profile, Body Weight Log & AI Calorie Advice:**
  * Track body weight over time with automatic calculation of weight change from your initial entry.
  * Dynamically computes daily protein, carb, fat, and fiber targets based on your calorie goal and latest logged weight.
  * **AI Calorie Advice:** calculates your exact BMR and TDEE using the **Mifflin-St Jeor** equation and provides one-click targets for **Moderate Fat Loss**, **Weight Maintenance**, and **Lean Muscle Gain**.
* **Workout Log:**
  * Search the exercise library (with photos) or type your own exercise, then enter reps and weight for each set separately (0 kg for bodyweight exercises). Entries follow the same date navigation as the tracker.
  * Exercise list and photos come from the public-domain [free-exercise-db](https://github.com/yuhonas/free-exercise-db) project (Unlicense).
* **Mutual Friends & Progress Sharing:**
  * Send friend requests by username; once mutual, view each other's daily calorie progress, macro breakdown, and meal categories for any selected date.
* **Authentication & Account-Synced Appearance:**
  * User registration and login with PBKDF2/scrypt password hashing (`werkzeug.security`) and 30-day persistent sessions.
  * **Light Mode / Dark Mode** (available both in Settings and directly on the Sign In / Sign Up screen) and **Accent Color** customization (6 presets + custom hex color picker), automatically synced to your user profile in SQLite.
* **Motion & Interaction:** (all of it respects the system's *reduce motion* setting)
  * The light/dark switch has a knob that stretches as it slides, and the new theme spreads out from the switch like ink (View Transitions API; browsers without it switch instantly).
  * Numbers (calories, macros, weight) roll digit by digit when they change.
  * Logged foods, exercises and friends can be swiped sideways to reveal actions. Deleting is hold-to-confirm: let go early and the fill drains back. Deleted rows fold away and the list closes the gap.
  * Tabs share a highlight pill that glides (leading edge first), popovers and menus grow out of the button that opened them, and search boxes unroll from a round icon.
* **iOS Web App Ready:**
  * Configured with Apple touch icons (`static/icon.png`) and mobile web app meta tags so it can be added directly to an iPhone Home Screen,.

---

## Tech Stack

* **Backend:** Python 3, Flask 3.1, Werkzeug, Python-Dotenv
* **Database:** SQLite (`sqlite3`) with automatic schema initialization and column migrations
* **AI & Structured Outputs:** Google GenAI SDK (`google-genai`, `gemini-3.5-flash-lite`), Pydantic
* **Frontend:** HTML5 (Jinja2 templates), Tailwind CSS (CDN), Vanilla JavaScript classes (Fetch API)

---

## Project Structure

```text
├── app.py                     # Entry point: CalorieTrackerApp wires config, database, AI service and controllers
├── backend/
│   ├── config.py              # Config class (paths, defaults, constants)
│   ├── models.py              # MealEntry dataclass + MealPresenter (DB rows -> JSON)
│   ├── database/
│   │   ├── connection.py      # Database (connections, schema creation, migrations) + DatabaseSession
│   │   └── repositories.py    # One repository class per table (users, meals, foods, weights, friends, health, workouts)
│   ├── services/
│   │   ├── nutrition.py       # NutritionCalculator (macro targets, age, BMR/TDEE, portion scaling)
│   │   └── ai_service.py      # GeminiService, Pydantic schemas and prompt templates
│   └── controllers/           # One route controller per feature (auth, meals, weight, profile, friends, health, workouts, ...)
├── templates/
│   └── index.html             # Single-page UI markup (Auth, Tracker, Friends, Profile, Appearance Settings)
├── static/
│   ├── icon.png               # App icon & Apple Home Screen touch icon
│   ├── data/
│   │   └── exercises.json     # Exercise library (free-exercise-db, Unlicense)
│   └── js/                    # Frontend classes (motion.js, odometer.js, hold.js, swipe.js, tabpill.js, searchfield.js hold the animations): TrackerApp, FoodSearch, MealLog, WorkoutLog, ExerciseLibrary, FriendsManager, ProfileManager, ...
├── requirements.txt           # Python dependencies
├── calories.db                # SQLite database (auto-created on first run, git-ignored)
├── .env                       # Environment secrets (GEMINI_API_KEY, FLASK_SECRET_KEY)
└── README.md                  # Project documentation
```

## Installation & Local Setup

Create and activate a virtual environment (optional, recommended):

Linux/MacOS
````text
python -m venv venv
source venv/bin/activate
````

Windows
````text
python -m venv venv
venv\Scripts\activate
````

Install dependencies:

Bash
````text
pip install -r requirements.txt
````

Create a .env file in the root directory (listed in .gitignore so your keys stay private):

```text
GEMINI_API_KEY=your_gemini_api_key
```

Run the server:

Bash
```text
python app.py
```

The app will be accessible at http://127.0.0.1:5000 (or via your local Wi-Fi IP on port 5000 for mobile access).

