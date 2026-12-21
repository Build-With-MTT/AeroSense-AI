# AeroSense AI 

Predict next-day PM2.5 and identify unusual observations across 11 sites in Punjab and Islamabad. This is a tabular time-series regression project. The image-classification workflow is a separate CCA option.

[Report](Website/Docs/AeroSense-Report.pdf) • [Slides](Website/Docs/AeroSense-Presentation.pptx) • [Power BI](PowerBI/AeroSense-AI.pbix) • [Screenshots](PowerBI/) • [Workflow](Website/Docs/Workflow.png) • [Lab notebook](Website/study/AeroSense-Lab.ipynb) • [Sources](Website/study/CREDITS.md)

## Run from AeroSense-AI in PowerShell

The saved models run with standard Python 3.10 or later. Run one server at a time. Stop it with Ctrl+C. The online forecast depends on external providers.

```powershell
python -B Website/check.py
python -B Website/app.py
```

In City insights select Attock City, 1 January through 31 December 2025. Expect 353 observations, 12 gaps and 19 seasonal flags. Use Models to compare forecasts. [Page guide](Website/README.md).

## Reproduce the experiment

Use a fresh Python 3.12 environment for these training pins. The app alone needs no pip installation. From the repository root on Windows run

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r Website/requirements.txt
.\.venv\Scripts\python.exe -B Website/study/train.py --step
```

Press Enter at each stage. Omit --step to run all stages. In an existing Jupyter environment with these dependencies, open the notebook from Website/study and run the cells in order. Both routes regenerate Website/study/results. Preserve that folder separately if you wish to compare experiments.

To use the experimental model and its matching scores after training or with the included outputs, run

```powershell
python -B Website/check.py --tuned
python -B Website/app.py --tuned
```

## Eight stages and proposed review responsibilities

| Stage | Python files under Website/study | What to verify |
|---|---|---|
| 1 • Talal 235154 | data_cleaning.py | Inspect the supplied local CSV. Check nulls, duplicate keys, numeric bounds and dates. There are 30,767 rows, zero exact duplicates and 1,034 absent city-days. A gap has no row. |
| 2 • Talal and Anas | split_data.py, anomalies.py | Split by target date. Learn city and season quartiles from training dates only. Retain 653 flagged readings for review. |
| 3 • Anas 235169 | statistics_eda.py | Compare mean, median, variance, standard deviation, seasons, monthly means and paired Pearson correlations. Winter 82.30 versus summer 59.75 µg/m³. Rain r = −0.222 is an association. |
| 4 • Atif 235140 | features.py | Require seven consecutive days. Use numeric coordinates and calendar features. XGBoost uses sine/cosine cycles and last observed weather. City names are labels and never enter the predictors. |
| 5 • Atif | model_training.py | Fit StandardScaler on training inputs only. Convert linear weights back to original units for the website. Tree splits use unscaled values. |
| 6 • Atif | model_training.py | Compare 35, 70 and 105 trees using validation MAE. Keep depth 5 and learning rate 0.07 fixed. |
| 7 • Talal and Atif | prediction.py, evaluation.py, backtest.py | Check next-day errors and 15-day recursion. Each future step uses earlier predictions and fixed origin weather. Compare identical test cases with persistence. |
| 8 • Anas | powerbi_export.py | Check 10,560 long-form rows, three methods × 3,520 cases. Export residuals and filters. |

train.py coordinates the modules and checks the original snapshot. Fixed schema and range rules do not learn statistics. No missing targets are imputed. A missing day breaks the seven-day window. Full-history EDA never supplies fitted model parameters. A rolling next-day test may use yesterday’s observed reading. It does not use the target observation as an input.

## Experiment addendum to the supplied report

Train on 16,412 eligible targets through 18 April 2024. Validate on 3,520 from 19 April 2024 through 24 June 2025. Test on 3,520 from 25 June 2025 through 30 August 2026. These are the existing project partitions. The test period was previously reported, so this rerun is a reproducibility exercise.

| Configuration | Validation MAE | Test MAE | Test RMSE | Test R² |
|---|---:|---:|---:|---:|
| Persistence | 20.596 | 16.639 | 23.312 | 0.547 |
| Linear Regression | 18.363 | 15.568 | 20.309 | 0.657 |
| XGBoost + Weather, original 105 trees | 18.760 | 15.384 | 20.169 | 0.661 |
| XGBoost + Weather, tuned 70 trees | 18.675 | 15.393 | 20.158 | 0.662 |

Validation selected 70 trees within the XGBoost family. Linear regression had the lower validation MAE across families. The tuning experiment did not improve test MAE over 105 trees. Keep the original study/models.json, metrics.csv and predictions.csv together for the supplied PBIX, report, slides and default website. The separate results folder contains the tuned trio. Do not mix their scores. The 10% column is the share within a tolerance, not classification accuracy.

## Power BI 

The original PBIX is a saved snapshot. New CSVs do not update it automatically. In a separate blank Power BI Desktop report use Get data → Text/CSV to load Website/study/results/testing.csv and metrics.csv. Set date to Date, geonameid to whole number, and values to decimal. Filter testing by one model, plot date against average pm25 and predicted values, and create a card for average absolute_error. For XGBoost the card should show 15.39. Filter metrics to test and the same model. Avoid joining metrics to every observation. For historical analysis use archive.csv alone, with city and season filters. Save under a different name.


