"""
AeroSense AI
Live Weather, Air Quality and Smog Forecast
Pakistan Standard Time
"""

from datetime import datetime, timedelta
from datetime import timezone
from urllib.request import urlopen
from urllib.parse import urlencode
from concurrent.futures import ThreadPoolExecutor
from statistics import mean
from math import isfinite, floor
from threading import Lock
from time import monotonic

import json

from smog import enrich


PK = timezone(timedelta(hours=5))


# ==================================================
# LIVE WEATHER AND AIR QUALITY API CONFIGURATION
# ==================================================

feeds = {

    "weather": (

        "api.open-meteo.com/v1/forecast",

        15,

        {
            "temperature_2m": "temp",
            "visibility": "visibility",
            "relative_humidity_2m": "humidity",
            "wind_speed_10m": "wind",
            "precipitation_probability": "prob",
            "weather_code": "code",
            "rain": "rain",
            "is_day": "light",
        },

    ),

    "air": (

        "air-quality-api.open-meteo.com/v1/air-quality",

        5,

        {
            "pm2_5": "pm",
            "us_aqi": "aqi",
        },

    ),

}


cache = {}
lock = Lock()


# ==================================================
# FETCH LIVE API DATA
# ==================================================

def fetch(lat, lon, kind, today):

    host, n, fields = feeds[kind]

    query = urlencode(

        dict(

            latitude=round(lat, 5),

            longitude=round(lon, 5),

            hourly=",".join(fields),

            past_days=7,

            forecast_days=n,

            timezone="Asia/Karachi",

        )

    )

    with urlopen(
        "https://" + host + "?" + query,
        timeout=22
    ) as response:

        obj = json.load(response)

    if (
        obj["utc_offset_seconds"] != 18000
        or obj["timezone"] != "Asia/Karachi"
    ):

        raise ValueError("Wrong timezone")

    hourly = obj["hourly"]

    rows = {}

    for i, stamp in enumerate(hourly["time"]):

        if stamp in rows:
            raise ValueError("Duplicate time")

        rows[stamp] = {}

        for name, key in fields.items():

            value = (
                hourly[name][i]
                if name in hourly
                else None
            )

            if (

                type(value) in (int, float)

                and isfinite(value)

                and (
                    key == "temp"
                    or value >= 0
                )

                and (
                    key not in ("prob", "humidity")
                    or value <= 100
                )

            ):

                rows[stamp][key] = value

    if (
        today.isoformat() + "T00:00"
        not in rows
    ):

        raise ValueError("Stale dates")

    return rows


# ==================================================
# PM2.5 AIR QUALITY INDEX
# ==================================================

def pm_index(pm):

    if pm is None:
        return None

    x = floor(pm * 10) / 10

    breakpoints = [

        (0, 9, 0, 50),

        (9.1, 35.4, 51, 100),

        (35.5, 55.4, 101, 150),

        (55.5, 125.4, 151, 200),

        (125.5, 225.4, 201, 300),

        (225.5, 325.4, 301, 500),

    ]

    for lo, hi, start, end in breakpoints:

        if x <= hi:

            return floor(

                0.5
                + start
                + (
                    (x - lo)
                    * (end - start)
                    / (hi - lo)
                )

            )

    return "500+"


# ==================================================
# BUILD HOURLY AND DAILY FORECAST
# ==================================================

def build(
    now,
    weather,
    air,
    predict,
    mode
):

    today = now.date()

    def day(i):

        return (
            today + timedelta(days=i)
        ).isoformat()

    def hour(t):

        return dict(

            time=t,

            **weather.get(t, {}),

            **air.get(t, {}),

        )

    def summary(i):

        rows = [

            hour(
                f"{day(i)}T{j:02}:00"
            )

            for j in range(24)

        ]

        def calc(key, fn=mean):

            if all(
                key in row
                for row in rows
            ):

                return round(

                    fn([
                        row[key]
                        for row in rows
                    ]),

                    4,

                )

            return None

        return dict(

            date=day(i),

            temp=calc("temp"),

            low=calc("temp", min),

            high=calc("temp", max),

            humidity=calc("humidity"),

            wind=calc("wind"),

            prob=calc("prob", max),

            code=calc("code", max),

            rain=calc("rain", sum),

            pm=calc("pm"),

            visibility=calc(
                "visibility",
                min
            ),

        )

    # ==============================================
    # PREVIOUS SEVEN COMPLETED DAYS
    # ==============================================

    past = [

        summary(i)

        for i in range(-7, 0)

    ]

    prev = past[-1]

    w = {

        key: prev[value]

        for key, value in zip(

            [
                "temperature",
                "humidity",
                "wind_speed",
                "rain",
            ],

            [
                "temp",
                "humidity",
                "wind",
                "rain",
            ],

        )

    }

    history = [

        row["pm"]

        for row in past

    ]

    forecast = []

    # ==============================================
    # EXISTING MACHINE LEARNING MODELS
    # ==============================================

    if (

        None not in history

        and (

            mode == "linear"

            or None not in w.values()

        )

    ):

        forecast = predict(

            day(-1),

            history,

            w if mode == "weather" else None,

        )

    # ==============================================
    # NEXT 15 DAYS
    # ==============================================

    days = []

    for i in range(15):

        row = summary(i)

        pm = row.pop("pm")

        row["source"] = "unavailable"

        if forecast:

            assert (
                forecast[i]["date"]
                == row["date"]
            )

            row.update(

                forecast[i],

                source="course",

            )

        elif pm is not None:

            row.update(

                pm25=round(pm, 2),

                source="provider",

            )

        row["aqi"] = pm_index(

            row.get("pm25")

        )

        days.append(row)

    # ==============================================
    # NEXT 24 HOURS
    # ==============================================

    start = now.replace(

        minute=0,

        second=0,

        microsecond=0,

    )

    hours = [

        hour(

            (
                start
                + timedelta(hours=i)
            ).strftime(
                "%Y-%m-%dT%H:00"
            )

        )

        for i in range(24)

    ]

    return dict(

        today=day(0),

        origin=day(-1),

        history=history,

        weather=w,

        days=days,

        hours=hours,

        mode=mode,

        asof=now.isoformat(
            timespec="minutes"
        ),

    )


# ==================================================
# LIVE DATA CACHE AND AUTOMATIC REFRESH
# ==================================================

def rolling(
    gid,
    c,
    mode,
    predict,
    refresh=False
):

    now = datetime.now(PK)

    key = (
        gid,
        now.date()
    )

    with lock:

        saved = cache.get(key)

    def present(entry, fallback):

        result = build(

            now,

            **entry[1],

            predict=predict,

            mode=mode,

        )

        result.update(

            cached=fallback,

            retrieved=entry[2],

        )

        # Integrate hourly and daily smog assessment.

        return enrich(

            result,

            gid,

            **entry[1],

        )

    if (

        not saved

        or refresh

        or monotonic() - saved[0] > 900

    ):

        rows = {}

        with ThreadPoolExecutor(
            max_workers=2
        ) as pool:

            tasks = {

                kind: pool.submit(

                    fetch,

                    c.latitude,

                    c.longitude,

                    kind,

                    now.date(),

                )

                for kind in feeds

            }

            for kind, future in tasks.items():

                try:

                    rows[kind] = future.result()

                except Exception:

                    rows[kind] = {}

        if all(rows.values()):

            saved = (

                monotonic(),

                rows,

                now.isoformat(
                    timespec="minutes"
                ),

            )

            with lock:

                for old_key in list(cache):

                    if (
                        old_key[1]
                        != now.date()
                    ):

                        del cache[old_key]

                cache[key] = saved

        elif (

            not saved

            or monotonic() - saved[0] > 1800

        ):

            saved = (

                monotonic(),

                rows,

                now.isoformat(
                    timespec="minutes"
                ),

            )

        else:

            return present(
                saved,
                True
            )

    return present(
        saved,
        False
    )