"""Build causal daily windows, calendar encodings and previous-day weather."""

import numpy as np
import pandas as pd

LINEAR = "Linear Regression"
BOOST = "XGBoost + Weather"
WX = ["temperature", "humidity", "wind_speed", "rain"]


def inputs(name, h, lat, lon, dt, w):
    if name == LINEAR:
        return np.column_stack(
            [
                lat,
                lon,
                dt.month,
                dt.dayofweek,
                h[:, -1],
                h[:, -2],
                h[:, -3],
                h[:, 0],
                h.mean(axis=1),
            ]
        )
    if name != BOOST or w is None:
        raise ValueError("Weather required")
    return np.column_stack([features(h, lat, lon, dt.month, dt.dayofyear), w]).astype(
        "float32"
    )


def features(hist, lat, lon, month, day):
    # All concentrations precede the target. Each row starts with the oldest reading.
    theta = 2 * np.pi * day / 365.25
    return np.column_stack(
        [
            lat,
            lon,
            month,
            np.sin(theta),
            np.cos(theta),
            np.sin(2 * theta),
            np.cos(2 * theta),
            hist[:, ::-1],
            hist.mean(axis=1),
            hist.std(axis=1),
            hist[:, -3:].mean(axis=1),
            hist[:, -1] - hist[:, -2],
            hist[:, -1] - hist[:, 0],
        ]
    ).astype("float32")


def windows(raw):
    # The location catalogue is static. Use training locations only.
    from split_data import CUTOFF

    loc = (
        raw[raw.date < CUTOFF]
        .drop_duplicates("geonameid")
        .set_index("geonameid")
        .sort_index()
    )
    if len(loc) != raw.geonameid.nunique():
        raise ValueError("Unknown site")
    wx = raw
    frame = raw.pivot(index="date", columns="geonameid", values="pm25").asfreq("D")[
        loc.index
    ]
    met = np.stack(
        [
            wx.pivot(index="date", columns="geonameid", values=k)
            .reindex(index=frame.index, columns=loc.index)
            .to_numpy()
            for k in WX
        ],
        axis=-1,
    )
    arr = frame.to_numpy()
    windows = np.lib.stride_tricks.sliding_window_view(arr, 7, axis=0)
    a, b = np.where(np.isfinite(windows).all(axis=2))
    path = windows[a, b].copy()

    lat = loc.latitude.to_numpy()[b]
    lon = loc.longitude.to_numpy()[b]
    origin = frame.index[a + 6]
    weather = met[a + 6, b]
    keep = np.isfinite(weather).all(axis=1)
    return frame, b[keep], path[keep], lat[keep], lon[keep], origin[keep], weather[keep]
