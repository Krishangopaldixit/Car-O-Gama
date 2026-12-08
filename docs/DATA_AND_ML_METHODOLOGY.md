# Car-O-Gama — Data Audit, ML Methodology & Limitations

## 1. Dataset Audit Summary
- **Rejected (`Car Sell Dataset.csv`, 140,904 rows):** Proven synthetic (1,739 Alto Diesel, 121 Alto Electric, flat brand averages across BMW/Audi/Hyundai, uniform odometer bounds, broken 2000-vs-2010 age-price curve).
- **Current Asking-Price Source (`Cars24_Used_Cars_Clean_Data.xls`):** 3,073 raw rows → **2,840 unique vehicles** after removing 233 exact `New-delhi`/`Noida` cross-hub duplicates → **2,779 model-ready rows** after excluding 4 EVs and 57 impossible odometer readings (`km == 0` on used cars, `> 350,000`, or `> 60,000 km/yr`). Covers 2008–2025 across 15 Indian cities and 11 brands.
- **Historical Baseline (`Car details v3.csv` + `used_cars.csv`):** 12,945 combined priced rows (Lakhs converted to INR) → **12,646 deduplicated rows** (1983–2020) kept strictly separate from current asking-price models.

## 2. ML Design Decisions
- **Target:** `log1p(Final_Price)` to stabilize variance from ₹59,000 to ₹85,00,000.
- **Benchmark:** Ridge Regression (linear baseline), Random Forest, LightGBM, and XGBoost evaluated in ₹ (MAE, Median AE, MAPE, RMSE, R²).
- **Validation:** 5-Fold Stratified CV + Temporal Holdout (`Model Year <= 2022` train, `2023–2025` test) with all encoders fitted strictly inside folds.
- **Intervals & Explainability:** 15th/85th quantile LightGBM models + SHAP `TreeExplainer`.
- **Tiered Support:** `>= 10` variant rows = Full Support; `>= 15` model rows = Model-Level Fallback; `< 15` rows or EVs = Unsupported (never silently substituted).

## 3. Known Limitations
- **No Transaction Prices:** All estimates reflect advertised asking prices, not verified completed-sale prices.
- **No EV Valuation:** Only 4 unique EVs exist in the audited data with zero battery health/range/warranty fields.
