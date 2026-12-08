import hashlib
import json
import os
import urllib.parse
import urllib.request
from pathlib import Path
from typing import List, Optional

import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel, Field

from backend.app.pdf_report import generate_valuation_pdf

try:
    import joblib
except ImportError:
    joblib = None

try:
    from slowapi import Limiter, _rate_limit_exceeded_handler
    from slowapi.errors import RateLimitExceeded
    from slowapi.util import get_remote_address
    HAS_SLOWAPI = True
except ImportError:
    HAS_SLOWAPI = False

ROOT_DIR = Path(__file__).resolve().parents[2]
CLEAN_CURR_PATH = ROOT_DIR / "data" / "cleaned" / "cars24_current_clean.csv"
CLEAN_HIST_PATH = ROOT_DIR / "data" / "cleaned" / "historical_baseline_clean.csv"
CATALOGUE_PATH = ROOT_DIR / "data" / "catalogue" / "vehicle_catalogue.json"
MODELS_DIR = ROOT_DIR / "models"
META_PATH = MODELS_DIR / "model_metadata.json"

app = FastAPI(
    title="Car-O-Gama Valuation API",
    description="AI/ML-powered Indian used-car asking-price valuation and market research API",
    version="1.0.0",
)

allowed_origins = os.getenv("CORS_ORIGINS", "http://localhost:3000,https://car-o-gama.vercel.app").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in allowed_origins if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

if HAS_SLOWAPI:
    limiter = Limiter(key_func=get_remote_address)
    app.state.limiter = limiter
    app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
else:
    class _NoOpLimiter:
        def limit(self, *_args, **_kwargs):
            return lambda fn: fn
    limiter = _NoOpLimiter()


# Load audited datasets & catalogue into memory on startup
df_curr = pd.read_csv(CLEAN_CURR_PATH) if CLEAN_CURR_PATH.exists() else pd.DataFrame()
df_hist = pd.read_csv(CLEAN_HIST_PATH) if CLEAN_HIST_PATH.exists() else pd.DataFrame()
catalogue_data = json.loads(CATALOGUE_PATH.read_text()) if CATALOGUE_PATH.exists() else {"models": [], "supported_cities": [], "supported_brands": []}

loaded_models = {"active": False, "checksum_ok": False, "metadata": {}}
if joblib and META_PATH.exists():
    try:
        meta = json.loads(META_PATH.read_text())
        loaded_models["metadata"] = meta
        p_main = MODELS_DIR / "current_asking_price_pipeline.joblib"
        if p_main.exists():
            sha = hashlib.sha256(p_main.read_bytes()).hexdigest()
            expected = meta.get("checksums_sha256", {}).get("current_model")
            if not expected or sha == expected:
                loaded_models["current"] = joblib.load(p_main)
                loaded_models["q_low"] = joblib.load(MODELS_DIR / "quantile_low.joblib") if (MODELS_DIR / "quantile_low.joblib").exists() else None
                loaded_models["q_high"] = joblib.load(MODELS_DIR / "quantile_high.joblib") if (MODELS_DIR / "quantile_high.joblib").exists() else None
                loaded_models["active"] = True
                loaded_models["checksum_ok"] = True
    except Exception:
        loaded_models["active"] = False


class PredictRequest(BaseModel):
    brand: str = Field(..., min_length=1, max_length=60)
    model: str = Field(..., min_length=1, max_length=80)
    variant: Optional[str] = Field(default="", max_length=120)
    year: int = Field(..., ge=1995, le=2026)
    kilometer: int = Field(..., ge=100, le=350000)
    fuel: str = Field(..., min_length=2, max_length=30)
    transmission: str = Field(..., min_length=2, max_length=30)
    city: Optional[str] = Field(default="New-delhi", max_length=60)
    asking_price_inr: Optional[float] = Field(default=None, gt=0)


class CompareRequest(BaseModel):
    cars: List[PredictRequest]


class ResearchRequest(BaseModel):
    query: str = Field(..., min_length=3, max_length=120)


class FeedbackRequest(BaseModel):
    category: str = Field(..., min_length=2, max_length=50)
    message: str = Field(..., min_length=5, max_length=2000)
    email: Optional[str] = Field(default=None, max_length=120)
    website: Optional[str] = Field(default="")  # Honeypot field


class ReportRequest(BaseModel):
    report_type: str = Field(default="concise", pattern="^(concise|detailed)$")
    valuation: dict


def _evaluate_support(brand: str, model: str, variant: str, fuel: str):
    if "elec" in fuel.lower():
        return "unsupported", "Electric vehicles (EVs) are currently unsupported: only 4 unique EVs exist in the audited dataset with zero battery health, capacity, or range attributes."
    if df_curr.empty:
        return "unsupported", "Dataset not loaded."

    m_sub = df_curr[(df_curr["Brand"].str.lower() == brand.lower()) & (df_curr["Model"].str.lower() == model.lower())]
    if len(m_sub) < 15:
        return "unsupported", f"Insufficient verified records ({len(m_sub)} found; minimum 15 required) for {brand} {model}. Use Online Research or manual entry."
    if variant:
        v_sub = m_sub[m_sub["Variant"].str.lower() == variant.lower()]
        if len(v_sub) >= 10:
            return "full_variant", f"Full variant-level support ({len(v_sub)} verified listings)."
    return "model_fallback", f"Limited variant data; using model-level support across {len(m_sub)} verified {brand} {model} listings."


def _find_comparables(brand: str, model: str, year: int, km: int, limit: int = 5):
    sub = df_curr[(df_curr["Brand"].str.lower() == brand.lower()) & (df_curr["Model"].str.lower() == model.lower())].copy()
    if sub.empty:
        return []
    sub["dist"] = (sub["Model Year"] - year).abs() * 15000 + (sub["Kilometer"] - km).abs()
    sub = sub.sort_values("dist").head(limit)
    return [
        {
            "brand": r["Brand"],
            "model": r["Model"],
            "variant": r["Variant"],
            "year": int(r["Model Year"]),
            "kilometer": int(r["Kilometer"]),
            "fuel": r["Fuel_Type"],
            "transmission": r["Drive_Mode"],
            "city": r["City"],
            "price_inr": int(r["Final_Price"]),
        }
        for _, r in sub.iterrows()
    ]


@app.get("/status")
def get_status():
    return {
        "service": "Car-O-Gama API",
        "status": "ok",
        "ml_model_loaded": loaded_models["active"],
        "checksum_verified": loaded_models["checksum_ok"],
        "model_version": loaded_models["metadata"].get("model_version", "statistical-baseline-1.0"),
        "dataset_version": "cars24_current_clean_v1 (2779 rows) + historical_baseline_v1 (12646 rows)",
        "last_trained_utc": loaded_models["metadata"].get("last_trained_utc", "Pending Colab artifact upload"),
        "supported_cities": catalogue_data.get("supported_cities", []),
        "supported_brands": catalogue_data.get("supported_brands", []),
        "unsupported_categories": ["Electric Vehicles (EVs)", "Two-Wheelers", "Commercial Vehicles", "Completed Transaction Prices"],
    }


@app.get("/catalogue")
def get_catalogue(q: Optional[str] = Query(default=None, max_length=80)):
    models = catalogue_data.get("models", [])
    if q:
        ql = q.lower().strip()
        models = [m for m in models if ql in m["brand"].lower() or ql in m["model"].lower() or any(ql in v["name"].lower() for v in m["variants"])]
    return {
        "count": len(models),
        "supported_cities": catalogue_data.get("supported_cities", []),
        "models": models[:50],
    }


@app.post("/predict")
@limiter.limit("30/minute")
def predict_price(request: Request, req: PredictRequest):
    tier, tier_note = _evaluate_support(req.brand, req.model, req.variant or "", req.fuel)
    if tier == "unsupported":
        similar = [m["model"] for m in catalogue_data.get("models", []) if m["brand"].lower() == req.brand.lower() and m["support_tier"] == "supported"][:5]
        return {
            "supported": False,
            "support_tier": "unsupported",
            "reason": tier_note,
            "suggested_models": similar,
            "disclaimer": "Unsupported vehicle: Car-O-Gama never silently substitutes another model.",
        }

    comps = _find_comparables(req.brand, req.model, req.year, req.kilometer)
    car_age = max(1, 2026 - req.year)
    km_per_year = req.kilometer / car_age

    if loaded_models["active"]:
        row_df = pd.DataFrame([{
            "Brand": req.brand,
            "Model": req.model,
            "Variant_Grouped": req.variant or f"Other_{req.model}",
            "Trim_Tier": "Mid",
            "City": req.city or "New-delhi",
            "Fuel_Type": req.fuel,
            "Drive_Mode": "Auto" if "auto" in req.transmission.lower() else "Manual",
            "Model Year": req.year,
            "Kilometer": req.kilometer,
            "Car_Age": car_age,
            "KM_per_Year": km_per_year,
        }])
        est = float(np.expm1(loaded_models["current"].predict(row_df)[0]))
        low = float(np.expm1(loaded_models["q_low"].predict(row_df)[0])) if loaded_models.get("q_low") else est * 0.88
        high = float(np.expm1(loaded_models["q_high"].predict(row_df)[0])) if loaded_models.get("q_high") else est * 1.12
        source = "ML Asking-Price Model (LightGBM/XGBoost)"
    else:
        comp_prices = np.array([c["price_inr"] for c in comps], dtype=float)
        est = float(np.median(comp_prices))
        low = float(np.percentile(comp_prices, 20)) if len(comp_prices) >= 3 else est * 0.88
        high = float(np.percentile(comp_prices, 80)) if len(comp_prices) >= 3 else est * 1.12
        source = "Comparable Market Baseline (Pending Colab ML Artifact)"

    low, high = min(low, est), max(high, est)

    asking_eval = None
    if req.asking_price_inr:
        diff_pct = ((req.asking_price_inr - est) / est) * 100.0
        verdict = "low" if req.asking_price_inr < low else ("high" if req.asking_price_inr > high else "reasonable")
        asking_eval = {
            "asking_price_inr": round(req.asking_price_inr),
            "diff_inr": round(req.asking_price_inr - est),
            "diff_pct": round(diff_pct, 1),
            "verdict": verdict,
        }

    factors = [
        {"name": "Vehicle Age", "impact": "Negative" if car_age > 5 else "Positive", "detail": f"{car_age} years old (Model Year {req.year})"},
        {"name": "Usage Intensity", "impact": "Negative" if km_per_year > 12000 else "Positive", "detail": f"{int(km_per_year):,} km/year ({req.kilometer:,} km total)"},
        {"name": "City Market", "impact": "Neutral", "detail": f"Evaluated for {req.city}"},
    ]

    return {
        "supported": True,
        "support_tier": tier,
        "support_note": tier_note,
        "valuation_source": source,
        "vehicle": req.model_dump() if hasattr(req, "model_dump") else req.dict(),
        "estimated_price_inr": round(est),
        "price_low_inr": round(low),
        "price_high_inr": round(high),
        "asking_price_assessment": asking_eval,
        "factors": factors,
        "comparables": comps,
        "disclaimer": "Asking-price estimate based on historical listing data, not a certified appraisal or guaranteed transaction price.",
    }


@app.post("/compare")
@limiter.limit("30/minute")
def compare_cars(request: Request, req: CompareRequest):
    if not (2 <= len(req.cars) <= 3):
        raise HTTPException(status_code=422, detail="Provide 2 or 3 cars to compare.")
    return {"comparisons": [predict_price(request, car) for car in req.cars]}


@app.get("/insights")
def get_insights(city: Optional[str] = None, fuel: Optional[str] = None, brand: Optional[str] = None):
    if df_curr.empty:
        return {"error": "Dataset unavailable"}
    sub = df_curr.copy()
    if city:
        sub = sub[sub["City"].str.lower() == city.lower()]
    if fuel:
        sub = sub[sub["Fuel_Type"].str.lower() == fuel.lower()]
    if brand:
        sub = sub[sub["Brand"].str.lower() == brand.lower()]

    by_brand = sub.groupby("Brand")["Final_Price"].agg(["count", "median"]).reset_index().sort_values("median", ascending=False)
    by_city = sub.groupby("City")["Final_Price"].agg(["count", "median"]).reset_index().sort_values("median", ascending=False)
    by_year = sub.groupby("Model Year")["Final_Price"].agg(["count", "median"]).reset_index().sort_values("Model Year")
    by_fuel = sub.groupby("Fuel_Type")["Final_Price"].agg(["count", "median"]).reset_index()

    return {
        "total_listings": int(len(sub)),
        "overall_median_inr": int(sub["Final_Price"].median()) if len(sub) else 0,
        "by_brand": by_brand.to_dict(orient="records"),
        "by_city": by_city.to_dict(orient="records"),
        "by_year": by_year.to_dict(orient="records"),
        "by_fuel": by_fuel.to_dict(orient="records"),
    }


@app.post("/research")
@limiter.limit("5/minute")
def online_research(request: Request, req: ResearchRequest):
    try:
        q = urllib.parse.quote(f"{req.query} used car price India")
        url = f"https://api.duckduckgo.com/?q={q}&format=json&no_html=1&skip_disambig=1"
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "CarOGama/1.0"}), timeout=6) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        topics = [
            {"title": t.get("Text", ""), "url": t.get("FirstURL", "")}
            for t in data.get("RelatedTopics", [])[:5]
            if isinstance(t, dict) and t.get("FirstURL")
        ]
        return {
            "query": req.query,
            "source": "Online Research (External Public Search — Kept Separate from ML Model)",
            "abstract": data.get("AbstractText", ""),
            "results": topics,
            "notice": "External web results are not verified transaction prices and are never automatically added to ML training.",
        }
    except Exception:
        return {
            "query": req.query,
            "source": "Online Research",
            "results": [],
            "notice": "Live web search is temporarily unavailable or rate-limited. Please try again shortly or use manual specification entry.",
        }


@app.post("/report")
@limiter.limit("5/minute")
def create_pdf_report(request: Request, req: ReportRequest):
    pdf_bytes = generate_valuation_pdf(req.valuation, report_type=req.report_type)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="car-o-gama-{req.report_type}-report.pdf"'},
    )


@app.post("/feedback")
@limiter.limit("5/minute")
def submit_feedback(request: Request, req: FeedbackRequest):
    if req.website:  # Honeypot triggered
        raise HTTPException(status_code=400, detail="Invalid submission")
    return {"status": "received", "category": req.category, "message": "Thank you for your feedback."}
