"""Run the lab stages in order. Enter --step to pause after each stage."""

import argparse, json
import numpy as np
import pandas as pd
from data_cleaning import P, SOURCE, inspect_source, clean
from split_data import split_dates
from statistics_eda import summarize
from anomalies import flag
from features import LINEAR, BOOST, windows, inputs
from model_training import fit_linear, fit_boost, export_tree, save_models
from prediction import estimate
from backtest import replay
from powerbi_export import export


def build(step=False):
    out = P / "results"
    out.mkdir(exist_ok=True)

    def stage(title):
        print("\n" + title, flush=True)
        if step:
            input("Press Enter to run this stage... ")

    stage("1. Inspect the supplied file and apply fixed quality rules")
    inspect_source()
    raw, audit = clean(SOURCE)
    print(audit)
    (out / "audit.json").write_text(json.dumps(audit, indent=2))
    stage("2. Split by date and learn seasonal fences from training only")
    archive = flag(raw)
    print("Flags", archive.anomaly.sum())
    stage("3. Calculate descriptive statistics and Pearson correlations")
    summarize(archive, out)
    print(pd.read_csv(out / "seasonal.csv"))
    stage("4. Create seven-day windows and assign targets to partitions")
    batch = windows(raw)
    frame, b, h, lat, lon, origin, w = batch
    dates = origin + pd.Timedelta(days=1)
    y = frame.reindex(dates).to_numpy()[np.arange(len(dates)), b]
    masks = {k: m & np.isfinite(y) for k, m in split_dates(dates).items()}
    splits = pd.DataFrame(
        [
            dict(split=k, start=dates[m].min(), end=dates[m].max(), cases=m.sum())
            for k, m in masks.items()
        ]
    )
    print(splits)
    splits.to_csv(out / "splits.csv", index=False)
    t, v = masks["train"], masks["validation"]
    stage("5. Fit training-only scaler and linear regression")
    x = inputs(LINEAR, h, lat, lon, dates, w)
    lr, scaler = fit_linear(x[t], y[t])
    (out / "scaler.json").write_text(json.dumps(scaler, indent=2))
    stage("6. Tune XGBoost by validation MAE")
    x = inputs(BOOST, h, lat, lon, dates, w)
    candidates, scores, best = fit_boost(x[t], y[t], x[v], y[v])
    print(scores, "Selected", best)
    pd.DataFrame(scores).assign(selected=lambda d: d.trees == best).to_csv(
        out / "tuning.csv", index=False
    )
    stage("7. Freeze parameters, predict and evaluate")
    models = {LINEAR: lr, BOOST: export_tree(candidates[best])}
    np.testing.assert_allclose(
        estimate(models, BOOST, x),
        np.maximum(0, candidates[best].predict(x)),
        rtol=0,
        atol=1e-4,
    )
    table, metrics, bt = replay(batch, models)
    print(metrics.to_string(index=False))
    stage("8. Export model and analytical tables")
    save_models(models, out)
    export(out, archive, table, metrics, bt)
    # Independently reproduce the pre-existing dashboard configuration.
    # This comparison is after selection and cannot change the winner.
    frozen = {LINEAR: lr, BOOST: export_tree(candidates[105])}
    original, baseline, _ = replay(batch, frozen)
    pd.testing.assert_frame_equal(
        original,
        pd.read_csv(P / "predictions.csv", parse_dates=["date"]),
        atol=1e-4,
        rtol=0,
    )
    pd.testing.assert_frame_equal(
        baseline, pd.read_csv(P / "metrics.csv"), atol=1e-5, rtol=0
    )
    print("105-tree snapshot reproduced. Validation choice:", best)
    print("Saved to", out, ". Website snapshot unchanged.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--step", action="store_true")
    build(parser.parse_args().step)
