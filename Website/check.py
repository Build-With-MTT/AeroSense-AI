"""Replay all test rows with the actual dashboard code. Standard library only."""

import math, statistics, csv, json
from datetime import date, timedelta
import app


def verify():
    print(app.overview)
    assert app.overview["flags"] == 653 and app.overview["records"] == 30767
    rows = list(app.read("predictions.csv"))
    assert len(rows) == len({(r["date"], r["geonameid"]) for r in rows}) == 3520
    print("Trees", len(app.weights["trees"]))
    for name in ("Linear Regression", "XGBoost + Weather", "Persistence"):
        errors = []
        for row in rows:
            gid = int(row["geonameid"])
            d = date.fromisoformat(row["date"])
            raw = app.readings[gid]
            history = [raw[str(d - timedelta(days=k))] for k in range(7, 0, -1)]
            weather = (
                dict(zip(app.fields[1:], history[-1][1:]))
                if name.startswith("XG")
                else None
            )
            pred = (
                history[-1][0]
                if name == "Persistence"
                else app.predict(app.cities[gid], d, [v[0] for v in history], weather)
            )
            assert abs(pred - float(row[name])) < 0.001
            assert abs(raw[str(d)][0] - float(row["pm25"])) < 1e-7
            errors.append(float(row[name]) - float(row["pm25"]))
        ref = next(
            r
            for r in app.read("metrics.csv")
            if r["split"] == "test" and r["model"] == name
        )
        mae = statistics.mean(map(abs, errors))
        rmse = math.sqrt(statistics.mean(e * e for e in errors))
        assert (
            abs(mae - float(ref["MAE"])) < 1e-6
            and abs(rmse - float(ref["RMSE"])) < 1e-6
        )
        print(name, len(errors), round(mae, 5), round(rmse, 5))


if __name__ == "__main__":
    verify()
