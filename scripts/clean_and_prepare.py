import json
import os
import pandas as pd

BASE_RAW = "user_uploaded_files/ttl=63d/user_uploaded"
OUT_CLEAN = "car-o-gama/data/cleaned"
OUT_CAT = "car-o-gama/data/catalogue"

os.makedirs(OUT_CLEAN, exist_ok=True)
os.makedirs(OUT_CAT, exist_ok=True)


def parse_model_and_trim(brand: str, variant: str):
    """Extract canonical Model name and Trim_Tier from Cars24 Variant string."""
    v = str(variant).strip()
    tokens = v.split()
    model = tokens[0].title() if tokens else "Unknown"
    if len(tokens) >= 2:
        t0, t1 = tokens[0].upper(), tokens[1].upper()
        if (t0 == "WAGON" and t1.startswith("R")) or \
           (t0 == "GRAND" and t1 in {"I10", "VITARA"}) or \
           (t0 == "SWIFT" and t1 == "DZIRE") or \
           (t0 == "INNOVA" and t1 in {"CRYSTA", "HYCROSS"}) or \
           (t0 == "URBAN" and t1 == "CRUISER") or \
           (t0 == "NEW" and t1 in {"I20", "WAGON-R", "SANTRO", "ERTIGA"}) or \
           (t0 == "ELITE" and t1 == "I20") or \
           (t0 == "VITARA" and t1 == "BREZZA") or \
           (t0 == "ALTO" and t1 in {"800", "K10"}) or \
           (t0 == "SCORPIO" and t1 == "N") or \
           (t0 == "3" and t1 == "SERIES") or \
           (t0 == "5" and t1 == "SERIES"):
            model = f"{tokens[0].title()} {tokens[1].title()}"

    v_up = v.upper()
    if any(k in v_up for k in ["TOP", "ZXI+", "VXI+", "SX(O)", "SX (O)", "ASTA(O)", "XZ+", "XZ PLUS", "ALPHA", "Z8L", "HTX+", "GTX+", "HIGHLINE", "LUXURY", "M SPORT", "EMPOWERED", "ACCOMPLISHED"]):
        trim_tier = "Top"
    elif any(k in v_up for k in ["LXI", "LDI", "XE", "BASE", "ERA", "STD", "RXE", "HTE", "TRENDLINE"]):
        trim_tier = "Base"
    else:
        trim_tier = "Mid"
    return model, trim_tier


def clean_cars24_current():
    df = pd.read_csv(os.path.join(BASE_RAW, "Cars24_Used_Cars_Clean_Data.xls"))
    initial_rows = len(df)

    # 1. Deduplicate cross-hub NCR listings (e.g. New-delhi & Noida)
    dedup_cols = ["Brand", "Variant", "Model Year", "Kilometer", "Final_Price"]
    df = df.sort_values("City").drop_duplicates(subset=dedup_cols, keep="first").reset_index(drop=True)
    after_dedup = len(df)

    # 2. Exclude EVs (only 4 unique, no battery specs -> unsupported)
    is_ev = df["Fuel_Type"].str.contains("Elec", case=False, na=False)
    ev_rows = int(is_ev.sum())
    df = df[~is_ev].copy()

    # 3. Domain-rule odometer filtering
    df["KM_per_Year"] = df["Kilometer"] / df["Car_Age"].clip(lower=1)
    invalid_km = (
        ((df["Kilometer"] <= 0) & (df["Car_Age"] > 1)) |
        (df["Kilometer"] > 350000) |
        (df["KM_per_Year"] > 60000)
    )
    removed_km = int(invalid_km.sum())
    df = df[~invalid_km].copy()

    # 4. Parse Model & Trim_Tier
    parsed = df.apply(lambda r: parse_model_and_trim(r["Brand"], r["Variant"]), axis=1)
    df["Model"] = [p[0] for p in parsed]
    df["Trim_Tier"] = [p[1] for p in parsed]
    df["Brand"] = df["Brand"].str.strip().replace({"KIA": "Kia", "BMW": "BMW"})

    out_path = os.path.join(OUT_CLEAN, "cars24_current_clean.csv")
    df.to_csv(out_path, index=False)

    return df, {
        "initial_rows": initial_rows,
        "after_ncr_dedup": after_dedup,
        "ev_excluded": ev_rows,
        "invalid_km_removed": removed_km,
        "final_model_rows": len(df),
    }


def extract_num(series):
    return pd.to_numeric(series.astype(str).str.extract(r"([\d.]+)")[0], errors="coerce")


def clean_historical_baseline():
    v3 = pd.read_csv(os.path.join(BASE_RAW, "Car details v3.csv")).drop_duplicates()
    uc = pd.read_csv(os.path.join(BASE_RAW, "used_cars.csv"))
    uc = uc.dropna(subset=["Price"]).copy()

    v3_norm = pd.DataFrame({
        "name": v3["name"].str.strip(),
        "brand": v3["name"].str.strip().str.split().str[0],
        "year": v3["year"].astype(int),
        "km_driven": v3["km_driven"].astype(int),
        "fuel": v3["fuel"].str.strip(),
        "transmission": v3["transmission"].str.strip(),
        "owner": v3["owner"].str.strip(),
        "city": "Unknown",
        "mileage_num": extract_num(v3["mileage"]),
        "engine_cc": extract_num(v3["engine"]),
        "max_power_bhp": extract_num(v3["max_power"]),
        "seats": pd.to_numeric(v3["seats"], errors="coerce"),
        "price_inr": v3["selling_price"].astype(float),
        "source": "car_details_v3",
    })

    uc_norm = pd.DataFrame({
        "name": uc["Name"].str.strip(),
        "brand": uc["Name"].str.strip().str.split().str[0],
        "year": uc["Year"].astype(int),
        "km_driven": uc["Kilometers_Driven"].astype(int),
        "fuel": uc["Fuel_Type"].str.strip(),
        "transmission": uc["Transmission"].str.strip(),
        "owner": uc["Owner_Type"].str.strip(),
        "city": uc["Location"].str.strip(),
        "mileage_num": extract_num(uc["Mileage"]),
        "engine_cc": extract_num(uc["Engine"]),
        "max_power_bhp": extract_num(uc["Power"]),
        "seats": pd.to_numeric(uc["Seats"], errors="coerce"),
        "price_inr": (uc["Price"].astype(float) * 100000).round(),
        "source": "used_cars_11city",
    })

    hist = pd.concat([v3_norm, uc_norm], ignore_index=True)
    before_dedup = len(hist)
    hist = hist.drop_duplicates(subset=["year", "km_driven", "price_inr", "brand"]).reset_index(drop=True)
    hist = hist[~hist["fuel"].str.contains("Elec", case=False, na=False)]
    hist = hist[(hist["km_driven"] > 100) & (hist["km_driven"] <= 350000)].copy()

    out_path = os.path.join(OUT_CLEAN, "historical_baseline_clean.csv")
    hist.to_csv(out_path, index=False)
    return hist, {"combined_raw": before_dedup, "final_historical_rows": len(hist)}


def build_catalogue(df_curr: pd.DataFrame):
    model_counts = df_curr.groupby(["Brand", "Model"]).size().reset_index(name="model_count")
    variant_counts = df_curr.groupby(["Brand", "Model", "Variant"]).size().reset_index(name="variant_count")

    models_list = []
    for _, row in model_counts.iterrows():
        b, m, cnt = row["Brand"], row["Model"], int(row["model_count"])
        sub = df_curr[(df_curr["Brand"] == b) & (df_curr["Model"] == m)]
        v_sub = variant_counts[(variant_counts["Brand"] == b) & (variant_counts["Model"] == m)]
        variants = [
            {
                "name": vr["Variant"],
                "count": int(vr["variant_count"]),
                "support_tier": "full_variant" if vr["variant_count"] >= 10 else ("model_fallback" if cnt >= 15 else "unsupported"),
            }
            for _, vr in v_sub.sort_values("variant_count", ascending=False).iterrows()
        ]
        models_list.append({
            "brand": b,
            "model": m,
            "record_count": cnt,
            "support_tier": "supported" if cnt >= 15 else "unsupported",
            "min_year": int(sub["Model Year"].min()),
            "max_year": int(sub["Model Year"].max()),
            "median_price_inr": int(sub["Final_Price"].median()),
            "fuels": sorted(sub["Fuel_Type"].unique().tolist()),
            "transmissions": sorted(sub["Drive_Mode"].unique().tolist()),
            "variants": variants,
        })

    catalogue = {
        "generated_from": "Cars24_Used_Cars_Clean_Data.xls (deduplicated)",
        "total_records": len(df_curr),
        "supported_cities": sorted(df_curr["City"].unique().tolist()),
        "supported_brands": sorted(df_curr["Brand"].unique().tolist()),
        "models": sorted(models_list, key=lambda x: (-x["record_count"], x["brand"], x["model"])),
    }
    with open(os.path.join(OUT_CAT, "vehicle_catalogue.json"), "w") as f:
        json.dump(catalogue, f, indent=2)
    return catalogue


if __name__ == "__main__":
    curr_df, curr_stats = clean_cars24_current()
    hist_df, hist_stats = clean_historical_baseline()
    cat = build_catalogue(curr_df)
    print("CURRENT DATASET STATS:", json.dumps(curr_stats, indent=2))
    print("HISTORICAL DATASET STATS:", json.dumps(hist_stats, indent=2))
    print("CATALOGUE MODELS:", len(cat["models"]), "| Supported (>=15 rows):", sum(1 for m in cat["models"] if m["support_tier"] == "supported"))
