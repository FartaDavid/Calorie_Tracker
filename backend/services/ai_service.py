import json

from google import genai
from google.genai import types
from pydantic import BaseModel


# Structured output schemas
class FoodSuggestion(BaseModel):
    name: str
    portion: str
    kcal: int
    protein: float
    fat: float
    carbs: float
    fiber: float


class SuggestionList(BaseModel):
    results: list[FoodSuggestion]


class CalorieAdviceText(BaseModel):
    advice: str


# Prompt templates (whitespace kept identical to the original prompts)
FOOD_SEARCH_PROMPT = """
    You are an expert nutritionist. The user searches for: "{query}" (the query may be in English or Romanian).
    Provide 1 to 4 relevant food items in English (keep local brand names if applicable, e.g., "Zuzu Greek Yogurt 10%").
    Strict rules:
    - 'name': clean food name in English (e.g., "Whole Milk", "Medium Banana", "Espresso").
    - 'portion': natural serving unit in English WITH weight/volume in parentheses.
      * FOR DRINKS / LIQUIDS (milk, juice, coffee, tea, soda, broth, etc.), ALWAYS use 'ml' (e.g., "1 cup (~240ml)", "1 glass (~250ml)", "100ml").
      * FOR SOLID FOODS, ALWAYS use 'g' (e.g., "1 piece (~120g)", "1 slice (~35g)", "100g").
    - 'kcal': exact calories FOR THAT PORTION.
    - 'protein', 'fat', 'carbs', 'fiber': grams FOR THAT EXACT PORTION (rounded to 1 decimal).
    """

CALORIE_ADVICE_PROMPT = """
    You are an expert nutritionist. Write a concise 2-sentence explanation in English for this user's exact Mifflin-St Jeor calculation:
    - Stats: {age} yrs, {height_cm} cm, {weight_kg} kg, sex: {gender}, activity: {activity_level} (multiplier {mult})
    - Exact BMR: {bmr} kcal/day
    - Weight Maintenance (TDEE): ~{maintenance_kcal} kcal/day
    - Moderate Fat Loss (-500 kcal deficit): ~{weight_loss_kcal} kcal/day
    - Lean Muscle Gain (+300 kcal surplus): ~{muscle_gain_kcal} kcal/day

    State their BMR ({bmr} kcal) and Maintenance TDEE (~{maintenance_kcal} kcal) clearly, and mention that a ~500 kcal deficit (~{weight_loss_kcal} kcal) supports steady fat loss of ~0.5 kg/week. Use ONLY these exact numbers.
    """


class GeminiService:
    """Wrapper around the Google Gemini client returning parsed JSON."""

    def __init__(self, api_key, model):
        self.client = genai.Client(api_key=api_key)
        self.model = model

    def _generate_json(self, prompt, schema, temperature):
        response = self.client.models.generate_content(
            model=self.model,
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=schema,
                temperature=temperature
            ),
        )
        return json.loads(response.text)

    def suggest_foods(self, query):
        """Raw food suggestions (list of dicts) for a search query."""
        ai_data = self._generate_json(FOOD_SEARCH_PROMPT.format(query=query), SuggestionList, 0.2)
        return ai_data.get('results', [])

    def calorie_advice(self, age, height_cm, weight_kg, gender, activity_level, estimate):
        """Parsed advice dict ({'advice': ...}) for an EnergyEstimate."""
        prompt = CALORIE_ADVICE_PROMPT.format(
            age=age,
            height_cm=height_cm,
            weight_kg=weight_kg,
            gender=gender,
            activity_level=activity_level,
            mult=estimate.multiplier,
            bmr=round(estimate.bmr),
            maintenance_kcal=estimate.maintenance_kcal,
            weight_loss_kcal=estimate.weight_loss_kcal,
            muscle_gain_kcal=estimate.muscle_gain_kcal,
        )
        return self._generate_json(prompt, CalorieAdviceText, 0.1)
