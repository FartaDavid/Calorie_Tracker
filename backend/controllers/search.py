from flask import request, jsonify

from ..config import Config
from .base import Controller, login_required


# Hybrid Search: local SQLite cache (instant) and Gemini (slower), served by separate endpoints
# so the page can show saved foods right away and add the AI suggestions when they arrive
class FoodSearchController(Controller):
    ROUTES = [
        ('/api/search', 'search_local', None),
        ('/api/search/ai', 'search_ai', None),
    ]

    MIN_QUERY_LENGTH = 2

    def __init__(self, db, ai):
        super().__init__(db)
        self.ai = ai

    @staticmethod
    def _strip_quotes(text):
        return text.replace("'", "").replace('"', '')

    def _query(self):
        query = request.args.get('q', '').strip()
        return query if len(query) >= self.MIN_QUERY_LENGTH else None

    @login_required([])
    def search_local(self):
        query = self._query()
        if not query:
            return jsonify([])

        with self.db.session() as db:
            rows = db.foods.search(query)
        return jsonify([
            {
                'name': r[0],
                'portion': f"⭐ {r[1]}",
                'kcal': r[2],
                'protein': round(r[3], 1),
                'fat': round(r[4], 1),
                'carbs': round(r[5], 1),
                'fiber': round(r[6], 1)
            }
            for r in rows
        ])

    @login_required([])
    def search_ai(self):
        query = self._query()
        if not query:
            return jsonify([])

        try:
            suggestions = self.ai.suggest_foods(query, Config.MAX_AI_FOOD_RESULTS)
        except Exception as e:
            print(f"--> AI Error: {e}")
            return jsonify([])

        return jsonify([
            {
                'name': self._strip_quotes(item['name']),
                'portion': self._strip_quotes(item['portion']),
                'kcal': item['kcal'],
                'protein': round(item['protein'], 1),
                'fat': round(item['fat'], 1),
                'carbs': round(item['carbs'], 1),
                'fiber': round(item['fiber'], 1)
            }
            for item in suggestions
        ])
