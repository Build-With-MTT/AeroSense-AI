"""Fit seasonal fences on training dates only. Preserve real peaks."""

from split_data import split_dates


def flag(data):
    d = data.copy()
    d["season"] = ((d.date.dt.month % 12) // 3).map(
        dict(enumerate(["Winter", "Spring", "Summer", "Autumn"]))
    )
    training = d.loc[split_dates(d.date)["train"]]
    keys = ["geonameid", "season"]
    fences = training.groupby(keys).pm25.quantile([0.25, 0.75]).unstack()
    fences.columns = ["q1", "q3"]
    margin = 1.5 * (fences.q3 - fences.q1)
    fences["lower"] = fences.q1 - margin
    fences["upper"] = fences.q3 + margin
    d = d.join(fences, on=keys)
    if d.q1.isna().any():
        raise ValueError("No training fence for a city-season")
    d["anomaly"] = (d.pm25 < d.lower) | (d.pm25 > d.upper)
    return d
