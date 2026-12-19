"""Evaluate frozen regressors. Keep origin weather fixed for multi-day forecasts."""

import numpy as np
import pandas as pd
from features import inputs
from split_data import split_dates, TEST
from prediction import estimate, advance
from evaluation import measure, score


def replay(batch, models):
    frame, b, path, lat, lon, origin, weather = batch
    last = path[:, -1].copy()
    paths = {k: path.copy() for k in models}
    metrics = []
    bt = []
    widths = {}
    for lead in range(1, 16):
        dt = origin + pd.Timedelta(days=lead)
        y = frame.reindex(dt.unique()).reindex(dt).to_numpy()[np.arange(len(dt)), b]
        ok = np.isfinite(y)
        masks = split_dates(dt)
        train = masks["train"] & ok
        val = masks["validation"] & ok
        test = (origin >= TEST - pd.Timedelta(days=1)) & ok
        if lead == 1:
            assert (train.sum(), val.sum(), test.sum()) == (16412, 3520, 3520)
            table = pd.DataFrame(
                dict(
                    geonameid=frame.columns.to_numpy()[b[test]],
                    date=dt[test],
                    pm25=y[test],
                )
            )
        for name, h in paths.items():
            x = inputs(name, h, lat, lon, dt, weather)
            z = estimate(models, name, x)
            paths[name] = advance(h, z)
            if lead == 1:
                table[name] = z[test]
                for split, mask in [("validation", val), ("test", test)]:
                    metrics.append(
                        dict(model=name, split=split, **measure(y[mask], z[mask]))
                    )
            errors = np.sort(abs(z[val] - y[val]))
            widths[name, lead] = [
                float(errors[int(np.ceil(p * (len(errors) + 1))) - 1])
                for p in (0.90, 0.95)
            ]
            for j, gid in enumerate([0, *frame.columns]):
                mask = test if not j else test & (b == j - 1)
                bt.append(
                    dict(
                        model=name,
                        geonameid=gid,
                        lead=lead,
                        **score(y[mask], z[mask], last[mask], *widths[name, lead])
                    )
                )
        if lead == 1:
            table["Persistence"] = last[test]
            for split, mask in [("validation", val), ("test", test)]:
                metrics.append(
                    dict(
                        model="Persistence", split=split, **measure(y[mask], last[mask])
                    )
                )
    df = pd.DataFrame(metrics).rename(columns=dict(mae="MAE", rmse="RMSE", r2="R2"))
    return table, df, bt
