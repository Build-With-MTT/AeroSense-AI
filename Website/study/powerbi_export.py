"""Export flat analytical tables. The submitted PBIX remains a separate snapshot."""

import pandas as pd


def export(out, archive, table, metrics, backtest):
    archive.to_csv(out / "archive.csv", index=False)
    archive[archive.anomaly].to_csv(out / "anomalies.csv", index=False)
    metrics.to_csv(out / "metrics.csv", index=False)
    table.to_csv(out / "predictions.csv", index=False)
    pd.DataFrame(backtest).to_csv(out / "backtest.csv", index=False)
    long = table.melt(
        id_vars=["geonameid", "date", "pm25"], var_name="model", value_name="predicted"
    )
    long["error"] = long.predicted - long.pm25
    long["absolute_error"] = long.error.abs()
    long["squared_error"] = long.error**2
    long.to_csv(out / "testing.csv", index=False)
