def calculate_nutrition_score(
    calories: float,
    protein: float,
    fat: float,
    sugar: float,
    fiber: float,
    sodium: float,
) -> float:
    """
    Calculates a 0-100 Nutrition Score based on per-100g values.
    Rewards protein and fiber; penalizes excess sugar, fat, sodium, and calories.
    """
    score = 50.0

    # Positive contributors
    score += min(protein * 1.5, 25.0)
    score += min(fiber * 3.0, 20.0)

    # Negative contributors
    score -= min(sugar * 1.2, 25.0)
    score -= min(fat * 0.8, 15.0)
    score -= min(sodium * 0.02, 15.0)  # sodium in mg
    if calories > 400:
        score -= min((calories - 400) * 0.05, 10.0)

    return round(max(0.0, min(100.0, score)), 1)


def calculate_community_score(ratings: list[dict]) -> float:
    """
    Calculates a 0-100 Community Score from user ratings (each factor 1-5).
    Weights: Taste (40%), Availability (25%), Portion Size (20%), Convenience (15%).
    """
    if not ratings:
        return 0.0

    weights = {
        "taste": 0.40,
        "availability": 0.25,
        "portion_size": 0.20,
        "convenience": 0.15,
    }

    total_weighted = 0.0
    for r in ratings:
        entry_score = (
            r.get("taste", 0) * weights["taste"]
            + r.get("availability", 0) * weights["availability"]
            + r.get("portion_size", 0) * weights["portion_size"]
            + r.get("convenience", 0) * weights["convenience"]
        )
        total_weighted += entry_score

    avg_out_of_5 = total_weighted / len(ratings)
    return round((avg_out_of_5 / 5.0) * 100.0, 1)
