"""Fit both regression models. Only validation targets choose tree count."""

import json
import numpy as np
from sklearn.linear_model import LinearRegression
from sklearn.preprocessing import StandardScaler
from xgboost import XGBRegressor
from features import LINEAR, BOOST
from prediction import estimate


def export_tree(m):
    # Compact numeric XGBoost tree representation. Only numeric features and squared-error regression.
    data = json.loads(m.get_booster().save_raw(raw_format="json"))["learner"]
    assert data["objective"]["name"] == "reg:squarederror"
    base = np.float32(data["learner_model_param"]["base_score"].strip("[]"))
    trees = []
    for t in data["gradient_booster"]["model"]["trees"]:
        assert not any(t["split_type"])
        trees.append(
            (
                np.array(t["left_children"]),
                np.array(t["right_children"]),
                np.array(t["split_indices"]),
                np.array(t["split_conditions"], dtype=np.float32),
            )
        )
    return (base, trees)


def save_models(models, P):
    lr = models["Linear Regression"]
    base, trees = models["XGBoost + Weather"]
    weights = dict(
        linear=[float(lr.intercept_), *lr.coef_.tolist()],
        base=float(base),
        trees=[[arr.tolist() for arr in tree] for tree in trees],
    )
    (P / "models.json").write_text(json.dumps(weights, separators=(",", ":")))


def fit_linear(x, y):
    scaler = StandardScaler().fit(x)
    model = LinearRegression().fit(scaler.transform(x), y)
    # Fold scaling into raw-unit weights for app.py.
    model.coef_ = model.coef_ / scaler.scale_
    model.intercept_ = model.intercept_ - model.coef_ @ scaler.mean_
    return model, {"mean": scaler.mean_.tolist(), "scale": scaler.scale_.tolist()}


def fit_boost(x, y, vx, vy):
    candidates = {}
    scores = []
    for count in (35, 70, 105):
        model = XGBRegressor(
            n_estimators=count,
            learning_rate=0.07,
            max_depth=5,
            min_child_weight=45,
            reg_lambda=10,
            colsample_bytree=0.85,
            tree_method="hist",
            n_jobs=4,
            random_state=42,
        ).fit(x, y)
        mae = np.abs(np.maximum(0, model.predict(vx)) - vy).mean()
        candidates[count] = model
        scores.append({"trees": count, "validation_MAE": float(mae)})
    best = min(scores, key=lambda r: r["validation_MAE"])["trees"]
    return candidates, scores, best
