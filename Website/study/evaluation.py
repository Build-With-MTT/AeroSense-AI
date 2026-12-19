"""Regression metrics and multi-step coverage diagnostics."""

import numpy as np
from sklearn.metrics import r2_score


def measure(y, z):
    err = abs(y - z)
    return dict(
        n=len(y),
        hit5=100 * np.mean(err <= 0.05 * y),
        hit=100 * np.mean(err <= 0.1 * y),
        mae=err.mean(),
        rmse=np.sqrt(np.mean(err**2)),
        r2=r2_score(y, z),
        bias=(z - y).mean(),
    )


def score(y, guess, base, lo, hi):
    err = guess - y
    return dict(
        samples=len(y),
        mae=np.abs(err).mean(),
        rmse=np.sqrt(np.mean(err**2)),
        bias=err.mean(),
        persistence_mae=np.abs(base - y).mean(),
        within10pct=100 * np.mean(abs(err) <= 0.10 * y),
        within10units=100 * np.mean(abs(err) <= 10),
        coverage90=100 * np.mean(abs(err) <= lo),
        coverage95=100 * np.mean(abs(err) <= hi),
        radius90=lo,
        radius95=hi,
    )
