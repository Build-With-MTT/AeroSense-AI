"""Summarise observed city-days. These reports never enter training."""

import pandas as pd


def summarize(data, out):
    cols = ["pm25", "temperature", "humidity", "wind_speed", "rain"]
    data[cols].describe().T.to_csv(out / "inspection.csv")
    data.groupby(["geonameid", "city", "latitude", "longitude"]).pm25.agg(
        ["count", "mean", "median", "var", "std", "min", "max"]
    ).reset_index().to_csv(out / "city_statistics.csv", index=False)
    data.groupby("season").pm25.agg(["count", "mean", "std"]).to_csv(
        out / "seasonal.csv"
    )
    data.groupby(data.date.dt.to_period("M")).pm25.mean().to_csv(out / "monthly.csv")
    rows = []
    for city, g in [("All", data), *data.groupby("city")]:
        for field in cols[1:]:
            pairs = g[["pm25", field]].dropna()
            rows.append([city, field, len(pairs), pairs.pm25.corr(pairs[field])])
    pd.DataFrame(rows, columns=["city", "variable", "pairs", "pearson_r"]).to_csv(
        out / "correlations.csv", index=False
    )
