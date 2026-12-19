"""Inspect the local source and apply fixed range and duplicate rules."""

import pandas as pd
from pathlib import Path

P = Path(__file__).resolve().parent
SOURCE = "pm25_weather_merged.csv"


def inspect_source():
    data = pd.read_csv(P / SOURCE)
    print(data.head(3).to_string(index=False))
    print(data.dtypes, data.isna().sum(), sep="\n")
    return data


def clean(file):
    d = pd.read_csv(P / file, low_memory=False)
    d["date"] = pd.to_datetime(d.date, errors="coerce")
    n = len(d)
    d = d.drop_duplicates().copy()
    if d.duplicated(["geonameid", "date"]).any():
        raise ValueError("Conflicting city-day records")
    checks = {
        "pm25": (0, float("inf")),
        "latitude": (-90, 90),
        "longitude": (-180, 180),
        "humidity": (0, 100),
        "rain": (0, float("inf")),
        "wind_speed": (0, float("inf")),
        "temperature": (-100, 70),
    }
    invalid = {}
    for k, (a, b) in checks.items():
        if k not in d:
            continue
        v = pd.to_numeric(d[k], errors="coerce")
        good = v.between(a, b) & v.lt(float("inf"))
        invalid[k] = int((~good & d[k].notna()).sum())
        d[k] = v.where(good)
    x = d.dropna(
        subset=["date", "geonameid", "pm25", "latitude", "longitude", "city"]
    ).sort_values(["geonameid", "date"])
    return x, dict(
        rows=n,
        duplicates=n - len(d),
        missing_or_invalid=d.isna().sum().to_dict(),
        invalid=invalid,
        usable=len(x),
        locations=x.geonameid.nunique(),
        absent_city_days=int(
            x.geonameid.nunique() * ((x.date.max() - x.date.min()).days + 1) - len(x)
        ),
    )


if __name__ == "__main__":
    inspect_source()
    print(clean(SOURCE)[1])
