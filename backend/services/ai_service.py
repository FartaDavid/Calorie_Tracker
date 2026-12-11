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
    You are an expert nutritionist. The user searches for: "{query}".
    The query may be in Romanian (with or without diacritics: ă, â, î, ș, ț), English, or mixed.
    Understand Romanian everyday foods, traditional Romanian dishes (e.g. "sarmale", "ciorba de burta", "ciorba de vacuta", "mamaliga cu branza", "mici", "telemea", "cascaval", "covrig cu susan", "zacusca", "paine integrala", "oua ochiuri", "piept de pui"), and Romanian supermarket brands (e.g. Zuzu, Napolact, Olympus, Covalact, Albalact, Hochland, Cris-Tim, Vel Pitar, Boromir).
    Provide 1 to {max_results} relevant food items in English (keep local brand names or recognizable Romanian dish names if applicable, e.g., "Zuzu Greek Yogurt 10%", "Sarmale (Stuffed Cabbage Rolls)").
    Strict rules:
    - 'name': clean food name in English (e.g., "Whole Milk", "Medium Banana", "Espresso").
    - 'portion': natural serving unit in English WITH weight/volume in parentheses.
      * FOR DRINKS / LIQUIDS (milk, juice, coffee, tea, soda, broth, ciorba, soup, etc.), ALWAYS use 'ml' (e.g., "1 cup (~240ml)", "1 glass (~250ml)", "1 bowl (~350ml)", "100ml").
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

    def _generate_json(self, prompt, schema, temperature, thinking_level=None):
        config = types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=schema,
            temperature=temperature
        )
        if thinking_level:
            config.thinking_config = types.ThinkingConfig(thinking_level=thinking_level)
        response = self.client.models.generate_content(model=self.model, contents=prompt, config=config)
        return json.loads(response.text)

    def suggest_foods(self, query, max_results):
        """Up to `max_results` food suggestions (list of dicts) for a search query."""
        # Minimal thinking: this is a lookup, and reasoning time only slows the search down
        ai_data = self._generate_json(
            FOOD_SEARCH_PROMPT.format(query=query, max_results=max_results),
            SuggestionList, 0.2, thinking_level=types.ThinkingLevel.MINIMAL
        )
        return ai_data.get('results', [])[:max_results]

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
