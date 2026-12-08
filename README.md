---
title: Car-O-Gama API
sdk: docker
app_port: 7860
---

# Car-O-Gama

**Understand the Market. Know Your Car's Worth.**

Car-O-Gama is a 100% free-tier, AI/ML-powered Indian used-car asking-price valuation and market research platform (`₹`, English, India).

---

## Architecture Overview
- **Frontend:** Next.js 14 + Tailwind CSS + Recharts (hosted on **Vercel Free Tier**)
- **Backend & ML API:** FastAPI + ReportLab PDFs + `slowapi` rate limiting (hosted on **Hugging Face Spaces Docker Free Tier**)
- **Database & Auth:** Supabase Free Tier (PostgreSQL + Row-Level Security + Google Sign-In / Email Auth) + guest `localStorage` history
- **ML Training:** Google Colab (Python 3.11, Scikit-learn, LightGBM, XGBoost, SHAP)

---

## Android-Friendly Deployment Guide (No Laptop Needed)

1. **GitHub (`github.com`):** Create a new repository and upload the contents of `car-o-gama/`.
2. **Google Colab (`colab.research.google.com`):** Open `notebooks/02_model_training_and_shap.ipynb`, upload `data/cleaned/cars24_current_clean.csv` and `data/cleaned/historical_baseline_clean.csv`, run all cells, and commit the generated `models/*.joblib` + `models/model_metadata.json` to your GitHub `models/` folder. *(Note: The backend also includes a live comparable-median baseline fallback until `.joblib` artifacts are uploaded.)*
3. **Supabase (`supabase.com`):** Create a free project, open **SQL Editor**, paste and run `docs/supabase_schema.sql`, and copy your Project URL & Anon Key.
4. **Hugging Face (`huggingface.co`):** Create a new **Docker Space**, connect/upload `backend/`, `data/`, `models/`, and `backend/Dockerfile` (copy `backend/Dockerfile` to root `Dockerfile`), and set `CORS_ORIGINS` to your Vercel URL.
5. **Vercel (`vercel.com`):** Import your GitHub repo, set **Root Directory** to `frontend`, add `NEXT_PUBLIC_API_URL` (your Hugging Face Space URL), and click **Deploy**.
6. **UptimeRobot (`uptimerobot.com`):** *(Optional)* Add a 5-minute HTTP monitor to `<your-hf-space>/status`.
