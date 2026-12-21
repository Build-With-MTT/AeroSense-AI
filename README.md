# AeroSense AI

AeroSense AI forecasts next-day PM2.5 concentrations and flags unusual air quality readings across 11 locations in Punjab and Islamabad, Pakistan. The dashboard combines historical observations, weather forecasts and model predictions so users can compare local conditions over time.

**[Open live dashboard](https://aerosense-ai-production.up.railway.app/)** · [Air & weather forecast](https://aerosense-ai-production.up.railway.app/#forecast) · [Power BI dashboard](PowerBI/AeroSense-AI.pbix) · [Analysis workflow](Website/Docs/Workflow.png)

## Historical data

| Coverage | Daily readings | Mean PM2.5 | Flagged readings |
|---|---:|---:|---:|
| Oct 2018 – Aug 2026 | 30,767 | 72.86 µg/m³ | 653 |

The analysis compares each reading with the typical range for its location and season. It uses the 1.5 × IQR rule with quartiles calculated from training data. Flagged readings remain in the archive for review.

## Explore the dashboard

- **City insights and air map** — Compare PM2.5 trends across locations and explore seasonal patterns for a selected date range.
- **Forecasts** — View hourly weather, air quality and smog risk. The daily outlook shows peak smog risk and the number of high-risk hours when sufficient data is available.
- **Anomalies** — Inspect flagged readings alongside each location’s seasonal thresholds.
- **Models and reports** — Compare predicted and observed PM2.5 values, review forecast errors and export results.

Hourly forecasts use [Open-Meteo](https://open-meteo.com/) and [CAMS](https://atmosphere.copernicus.eu/) data. The smog index combines PM2.5, visibility, humidity and wind speed on a 0–100 scale. The score is a risk indicator without a calibrated probability. Smog coverage can be shorter than the weather outlook because it requires both air quality and weather forecasts.

## Next-day PM2.5 prediction

The models use seven consecutive days of observations to predict the following day’s PM2.5 concentration. A missing day breaks the input window. The data is split chronologically for training, validation and testing.

Both models were evaluated on the same **3,520 test cases** from 25 June 2025 to 30 August 2026. The persistence baseline uses the latest observed PM2.5 value as the next day’s forecast.

| Method | MAE (µg/m³) ↓ | RMSE (µg/m³) ↓ | R² ↑ |
|---|---:|---:|---:|
| Persistence baseline | 16.64 | 23.31 | 0.547 |
| Linear Regression | 15.57 | 20.31 | 0.657 |
| **XGBoost + Weather** | **15.38** | **20.17** | **0.661** |

XGBoost + Weather reduced mean absolute error by **7.5%** compared with persistence. These [test results](Website/study/metrics.csv) measure next-day PM2.5 prediction only.

## Run locally

Use Python 3.10 or later. The dashboard runs with the Python standard library and the saved models included in the repository. Live forecasts require internet access.

From the repository root, run the following commands in PowerShell.

```powershell
python -B Website/check.py
python -B Website/app.py
```

The first command verifies the saved predictions. The second starts the dashboard at [localhost:8000](http://127.0.0.1:8000/) by default. Press `Ctrl+C` to stop the server.

## Reproduce the analysis

To retrain the models, use Python 3.12 and install the training dependencies in a virtual environment.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r Website/requirements.txt
.\.venv\Scripts\python.exe -B Website/study/train.py
```

The training pipeline writes experimental outputs to `Website/study/results/`. The deployed dashboard uses the saved model and metrics in `Website/study/`.

## Repository guide

| Path | Contents |
|---|---|
| [Website/app.py](Website/app.py) | Python web server and dashboard API |
| [Website/site/](Website/site/) | Dashboard interface, weather integration and smog calculations |
| [Website/study/](Website/study/) | Historical data, analysis scripts, model training and evaluation |
| [PowerBI/](PowerBI/) | Power BI dashboard and previews |
| [Dockerfile](Dockerfile) | Container configuration for Railway deployment |

[Data sources and dependencies](Website/study/CREDITS.md)
