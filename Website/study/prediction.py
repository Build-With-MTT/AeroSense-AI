"""Apply exported models and update the seven-day history."""

import numpy as np
from features import LINEAR


def predict_tree(pack, x):
    base, trees = pack
    x = np.asarray(x, dtype=np.float32)
    if not np.isfinite(x).all():
        raise ValueError("Incomplete inputs")
    result = np.full(len(x), base, dtype=np.float32)
    if len(x) == 1:
        v = x[0]
        for left, right, feature, value in trees:
            i = 0
            while left[i] >= 0:
                i = left[i] if v[feature[i]] < value[i] else right[i]
            result[0] += value[i]
        return result
    rows = np.arange(len(x))
    for left, right, feature, value in trees:
        i = np.zeros(len(x), dtype=int)
        while (left[i] >= 0).any():
            i = np.where(
                left[i] < 0,
                i,
                np.where(x[rows, feature[i]] < value[i], left[i], right[i]),
            )
        result += value[i]
    return result


def estimate(models, name, x):
    model = models[name]
    raw = model.predict(x) if name == LINEAR else predict_tree(model, x)
    return np.maximum(0, raw.astype(float))


def advance(history, prediction):
    return np.column_stack([history[:, 1:], prediction])
