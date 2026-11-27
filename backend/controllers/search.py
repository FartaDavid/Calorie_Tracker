from flask import request, jsonify

from .base import Controller, login_required


# Hybrid Search (local SQLite cache + Gemini)
class FoodSearchController(Controller):
    ROUTES = [('/api/search', 'search_aliment', None)]

    def __init__(self, db, ai):
        super().__init__(db)
        self.ai = ai

    @staticmethod
    def _strip_quotes(text):
        return text.replace("'", "").replace('"', '')

    @login_required([])
    def search_aliment(self):
        query = request.args.get('q', '').strip()
        if len(query) < 2:
            return jsonify([])

        final_results = []

        with self.db.session() as db:
            for r in db.foods.search(query):
                final_results.append({
                    'name': r[0],
                    'portion': f"⭐ {r[1]}",
                    'kcal': r[2],
                    'protein': round(r[3], 1),
                    'fat': round(r[4], 1),
                    'carbs': round(r[5], 1),
                    'fiber': round(r[6], 1)
                })

        try:
            for item in self.ai.suggest_foods(query):
                if not any(r['name'].lower() == item['name'].lower() for r in final_results):
                    final_results.append({
                        'name': self._strip_quotes(item['name']),
                        'portion': self._strip_quotes(item['portion']),
                        'kcal': item['kcal'],
                        'protein': round(item['protein'], 1),
                        'fat': round(item['fat'], 1),
                        'carbs': round(item['carbs'], 1),
                        'fiber': round(item['fiber'], 1)
                    })
        except Exception as e:
            print(f"--> AI Error: {e}")

        return jsonify(final_results)
