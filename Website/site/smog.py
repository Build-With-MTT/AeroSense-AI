"""
AeroSense AI
Hourly and Daily Smog Risk Forecast
"""

from math import isfinite
from statistics import mean


def number(value):
    if (
        type(value) in (int, float)
        and isfinite(value)
        and value >= 0
    ):
        return float(value)

    return None


def clamp(value):
    return max(0.0, min(100.0, value))


def risk_level(score):
    if score is None:
        return "Unavailable"

    if score < 25:
        return "Low"

    if score < 50:
        return "Moderate"

    if score < 75:
        return "High"

    return "Very high"


def risk_color(score):
    if score is None:
        return "#8496a5"

    if score < 25:
        return "#159b76"

    if score < 50:
        return "#d99528"

    if score < 75:
        return "#e47b35"

    return "#d84b55"


def assess(row):
    pm = number(row.get("pm"))
    visibility = number(row.get("visibility"))
    humidity = number(row.get("humidity"))
    wind = number(row.get("wind"))

    if (
        pm is None
        or visibility is None
        or humidity is None
        or wind is None
        or humidity > 100
    ):
        return None

    pollution = clamp(
        pm / 150.0 * 100
    )

    visibility_risk = clamp(
        (10000 - visibility) / 10000 * 100
    )

    moisture = clamp(
        (humidity - 50) / 50 * 100
    )

    stagnation = clamp(
        (15 - wind) / 15 * 100
    )

    atmospheric = (
        0.50 * visibility_risk
        + 0.25 * moisture
        + 0.25 * stagnation
    )

    # Heuristic risk index, not a calibrated probability.

    score = pollution * (
        0.65 + 0.35 * atmospheric / 100
    )

    return round(clamp(score), 1)


def enrich(result, gid, weather, air):

    # ==============================================
    # HOURLY SMOG FORECAST
    # ==============================================

    for row in result.get("hours", []):

        score = assess(row)

        row.update(
            smogRisk=score,
            smogLevel=risk_level(score),
            smogColor=risk_color(score),
            smogPct=None,
            smogMethod="Environmental risk index",
            smogAvailable=score is not None,
        )

    # ==============================================
    # DAILY SMOG FORECAST
    # ==============================================

    for row in result.get("days", []):

        scores = []
        visibility_values = []
        pm_values = []

        for hour in range(24):

            stamp = (
                f"{row['date']}T{hour:02}:00"
            )

            combined = {
                **weather.get(stamp, {}),
                **air.get(stamp, {}),
            }

            score = assess(combined)

            visibility = number(
                combined.get("visibility")
            )

            pm = number(
                combined.get("pm")
            )

            if score is not None:
                scores.append(score)

            if visibility is not None:
                visibility_values.append(
                    visibility
                )

            if pm is not None:
                pm_values.append(pm)

        complete = len(scores) == 24

        peak = (
            max(scores)
            if complete
            else None
        )

        average = (
            round(mean(scores), 1)
            if complete
            else None
        )

        risk_hours = (
            sum(
                score >= 50
                for score in scores
            )
            if complete
            else None
        )

        minimum_visibility = (
            min(visibility_values)
            if len(visibility_values) == 24
            else None
        )

        mean_pm = (
            round(mean(pm_values), 2)
            if len(pm_values) == 24
            else None
        )

        row.update(
            smogRisk=peak,
            smogAverage=average,
            smogLevel=risk_level(peak),
            smogColor=risk_color(peak),
            smogHours=risk_hours,
            smogCoverage=len(scores),
            smogPct=None,
            smogPM25=mean_pm,
            visibility=minimum_visibility,
            smogAvailable=complete,
            smogMethod="Peak hourly risk index",
        )

    return result