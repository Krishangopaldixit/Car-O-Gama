"use client";

import React, { useEffect, useState } from "react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line, CartesianGrid,
} from "recharts";
import {
  Search, Sun, Moon, Menu, X, Download, Printer, ShieldAlert, CheckCircle2, Sparkles, Scale,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:7860";

type Tab = "home" | "predict" | "insights" | "research" | "about";

interface CatalogueModel {
  brand: string;
  model: string;
  record_count: number;
  support_tier: string;
  min_year: number;
  max_year: number;
  median_price_inr: number;
  fuels: string[];
  transmissions: string[];
  variants: { name: string; count: number; support_tier: string }[];
}

export default function CarOGamaApp() {
  const [tab, setTab] = useState<Tab>("home");
  const [dark, setDark] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);

  // Catalogue & Status
  const [models, setModels] = useState<CatalogueModel[]>([]);
  const [cities, setCities] = useState<string[]>(["New-delhi", "Noida", "Mumbai", "Bangalore", "Hyderabad", "Pune", "Chennai"]);
  const [status, setStatus] = useState<any>(null);
  const [insights, setInsights] = useState<any>(null);

  // Search
  const [searchQuery, setSearchQuery] = useState("");

  // Prediction Form
  const [brand, setBrand] = useState("Maruti");
  const [model, setModel] = useState("Swift");
  const [variant, setVariant] = useState("");
  const [year, setYear] = useState(2020);
  const [kilometer, setKilometer] = useState(45000);
  const [fuel, setFuel] = useState("Petrol");
  const [transmission, setTransmission] = useState("Manual");
  const [city, setCity] = useState("New-delhi");
  const [askingPrice, setAskingPrice] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [useLakhs, setUseLakhs] = useState(false);
  const [useMiles, setUseMiles] = useState(false);

  // Results & History
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [compareList, setCompareList] = useState<any[]>([]);

  // Online Research & Feedback
  const [researchQuery, setResearchQuery] = useState("");
  const [researchData, setResearchData] = useState<any>(null);
  const [fbCategory, setFbCategory] = useState("Accuracy");
  const [fbMessage, setFbMessage] = useState("");
  const [fbStatus, setFbStatus] = useState("");

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener("scroll", onScroll);
    const saved = localStorage.getItem("carogama_history");
    if (saved) setHistory(JSON.parse(saved));

    fetch(`${API_URL}/catalogue`).then((r) => r.json()).then((d) => {
      if (d.models) setModels(d.models);
      if (d.supported_cities?.length) setCities(d.supported_cities);
    }).catch(() => {});

    fetch(`${API_URL}/insights`).then((r) => r.json()).then(setInsights).catch(() => {});
    fetch(`${API_URL}/status`).then((r) => r.json()).then(setStatus).catch(() => {});
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  const fmtPrice = (inr: number) =>
    useLakhs ? `₹${(inr / 100000).toFixed(2)} L` : `₹${Math.round(inr).toLocaleString("en-IN")}`;

  const fmtDist = (km: number) =>
    useMiles ? `${Math.round(km * 0.621371).toLocaleString("en-IN")} mi` : `${km.toLocaleString("en-IN")} km`;

  const suggestions = searchQuery.trim()
    ? models.filter((m) => `${m.brand} ${m.model}`.toLowerCase().includes(searchQuery.toLowerCase())).slice(0, 6)
    : [];

  const handlePredict = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setLoading(true);
    setTab("predict");
    try {
      const res = await fetch(`${API_URL}/predict`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brand,
          model,
          variant,
          year: Number(year),
          kilometer: Number(kilometer),
          fuel,
          transmission,
          city,
          asking_price_inr: askingPrice ? Number(askingPrice) : null,
        }),
      });
      const data = await res.json();
      setResult(data);
      if (data.supported) {
        const next = [{ ...data, ts: new Date().toISOString() }, ...history].slice(0, 10);
        setHistory(next);
        localStorage.setItem("carogama_history", JSON.stringify(next));
      }
    } catch {
      setResult({ supported: false, reason: "Backend is waking up or unreachable. Please retry in a few seconds." });
    } finally {
      setLoading(false);
    }
  };

  const downloadPdf = async (reportType: "concise" | "detailed") => {
    if (!result?.supported) return;
    const res = await fetch(`${API_URL}/report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ report_type: reportType, valuation: result }),
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `car-o-gama-${reportType}-report.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadInsightsCsv = () => {
    if (!insights?.by_city) return;
    const rows = ["City,Count,Median_INR", ...insights.by_city.map((r: any) => `${r.City},${r.count},${r.median}`)];
    const blob = new Blob([rows.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "car-o-gama-city-insights.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const runResearch = async () => {
    if (!researchQuery.trim()) return;
    const res = await fetch(`${API_URL}/research`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: researchQuery }),
    });
    setResearchData(await res.json());
  };

  const submitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API_URL}/feedback`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category: fbCategory, message: fbMessage, website: "" }),
    });
    if (res.ok) {
      setFbStatus("Feedback submitted. Thank you!");
      setFbMessage("");
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Sticky Compacting Header */}
      <header className={`sticky top-0 z-50 border-b border-gray-200 dark:border-gray-800 bg-white/95 dark:bg-gray-950/95 backdrop-blur transition-all ${scrolled ? "py-2 shadow-sm" : "py-4"}`}>
        <div className="max-w-7xl mx-auto px-4 flex items-center justify-between">
          <button onClick={() => setTab("home")} className="flex items-center gap-2.5 text-left">
            <svg width="32" height="32" viewBox="0 0 36 36" fill="none" aria-label="Car-O-Gama Logo">
              <rect width="36" height="36" rx="8" fill="#1F2937" />
              <path d="M7 22L11 14H24L29 22H7Z" stroke="#0F766E" strokeWidth="2.2" />
              <circle cx="12" cy="24" r="2.2" fill="#EA580C" />
              <circle cx="24" cy="24" r="2.2" fill="#EA580C" />
              <path d="M12 12L17 8L22 11L26 7" stroke="#EA580C" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <div>
              <span className="font-bold text-lg tracking-tight">Car-O-Gama</span>
              {!scrolled && <p className="text-[11px] text-tealbrand hidden sm:block">Understand the Market. Know Your Car&apos;s Worth.</p>}
            </div>
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {(["home", "predict", "insights", "research", "about"] as Tab[]).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`capitalize transition-colors ${tab === t ? "text-tealbrand font-semibold" : "hover:text-tealbrand"}`}
              >
                {t === "predict" ? "Predict Price" : t === "insights" ? "Market Insights" : t}
              </button>
            ))}
            <button onClick={() => setTab("predict")} className="bg-accent hover:bg-orange-700 text-white px-4 py-2 rounded font-semibold">
              Predict
            </button>
            <button onClick={() => setDark(!dark)} aria-label="Toggle Theme" className="p-2 rounded border border-gray-200 dark:border-gray-700">
              {dark ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </nav>

          <div className="flex md:hidden items-center gap-2">
            <button onClick={() => setTab("predict")} className="bg-accent text-white px-3 py-1.5 rounded text-sm font-semibold">
              Predict
            </button>
            <button onClick={() => setDark(!dark)} className="p-2 rounded border border-gray-200 dark:border-gray-700">
              {dark ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <button onClick={() => setMobileMenu(!mobileMenu)} className="p-2">
              {mobileMenu ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {mobileMenu && (
          <div className="md:hidden px-4 pb-4 pt-2 border-t border-gray-200 dark:border-gray-800 flex flex-col gap-2 text-sm">
            {(["home", "predict", "insights", "research", "about"] as Tab[]).map((t) => (
              <button key={t} onClick={() => { setTab(t); setMobileMenu(false); }} className="text-left py-1.5 capitalize">
                {t === "predict" ? "Predict Price" : t === "insights" ? "Market Insights" : t}
              </button>
            ))}
          </div>
        )}
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-8">
        {/* HOME */}
        {tab === "home" && (
          <div className="space-y-10">
            <section className="grid md:grid-cols-2 gap-8 items-center">
              <div className="space-y-5">
                <span className="inline-block text-xs font-semibold uppercase tracking-wider px-2.5 py-1 rounded bg-teal-50 text-tealbrand dark:bg-teal-950">
                  India Used-Car Valuation &amp; Research
                </span>
                <h1 className="text-3xl sm:text-4xl font-bold leading-tight">
                  Understand the Market.<br />Know Your Car&apos;s Worth.
                </h1>
                <p className="text-gray-600 dark:text-gray-400">
                  Data-driven asking-price estimates, comparable listings, and 15-city market analytics built on audited Indian used-car records.
                </p>
                <div className="relative">
                  <div className="flex items-center border border-gray-300 dark:border-gray-700 rounded bg-white dark:bg-gray-900 px-3 py-2.5">
                    <Search size={18} className="text-gray-400 mr-2" />
                    <input
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search brand or model (e.g., Maruti Swift, Hyundai Creta)..."
                      className="w-full bg-transparent outline-none text-sm"
                    />
                  </div>
                  {suggestions.length > 0 && (
                    <div className="absolute left-0 right-0 mt-1 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded shadow-lg z-20">
                      {suggestions.map((s) => (
                        <button
                          key={`${s.brand}-${s.model}`}
                          onClick={() => {
                            setBrand(s.brand);
                            setModel(s.model);
                            setSearchQuery("");
                            setTab("predict");
                          }}
                          className="w-full text-left px-4 py-2 text-sm hover:bg-gray-100 dark:hover:bg-gray-800 flex justify-between"
                        >
                          <span>{s.brand} {s.model}</span>
                          <span className="text-xs text-tealbrand">{s.record_count} listings</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex gap-3">
                  <button onClick={() => setTab("predict")} className="bg-accent hover:bg-orange-700 text-white px-5 py-2.5 rounded font-semibold text-sm">
                    Predict Car Price
                  </button>
                  <button onClick={() => setTab("insights")} className="border border-charcoal dark:border-gray-600 px-5 py-2.5 rounded font-semibold text-sm">
                    Explore Market Insights
                  </button>
                </div>
              </div>
              <div className="rounded-xl overflow-hidden border border-gray-200 dark:border-gray-800 shadow-sm bg-gray-100 dark:bg-gray-900">
                <img
                  src="https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1200&q=80"
                  alt="Modern passenger car studio view"
                  className="w-full h-72 sm:h-80 object-cover"
                />
              </div>
            </section>

            {/* Market Stat Cards */}
            <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm">
                <p className="text-xs text-gray-500">Verified Current Listings</p>
                <p className="text-2xl font-bold text-tealbrand mt-1">{insights?.total_listings?.toLocaleString("en-IN") || "2,779"}</p>
              </div>
              <div className="p-4 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm">
                <p className="text-xs text-gray-500">Median Market Asking Price</p>
                <p className="text-2xl font-bold text-accent mt-1">{insights?.overall_median_inr ? fmtPrice(insights.overall_median_inr) : "₹4,50,000"}</p>
              </div>
              <div className="p-4 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm">
                <p className="text-xs text-gray-500">Supported Cities</p>
                <p className="text-2xl font-bold mt-1">{cities.length}</p>
              </div>
              <div className="p-4 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm">
                <p className="text-xs text-gray-500">Supported Models (&ge;15 rows)</p>
                <p className="text-2xl font-bold mt-1">{models.filter((m) => m.support_tier === "supported").length || 56}</p>
              </div>
            </section>

            {/* Larger Market Chart */}
            {insights?.by_year && (
              <section className="p-6 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm">
                <div className="flex justify-between items-center mb-4">
                  <h2 className="text-lg font-bold">Median Asking Price by Model Year (₹)</h2>
                  <button onClick={() => setTab("insights")} className="text-sm text-tealbrand font-medium">View All Insights &rarr;</button>
                </div>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={insights.by_year}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="Model Year" />
                      <YAxis tickFormatter={(v) => `₹${(v / 100000).toFixed(1)}L`} />
                      <Tooltip formatter={(v: any) => fmtPrice(Number(v))} />
                      <Line type="monotone" dataKey="median" stroke="#0F766E" strokeWidth={2.5} dot={{ fill: "#EA580C" }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </section>
            )}
          </div>
        )}

        {/* PREDICT */}
        {tab === "predict" && (
          <div className="space-y-8">
            <div className="flex flex-wrap justify-between items-center gap-4">
              <h1 className="text-2xl font-bold">Predict Used Car Asking Price</h1>
              <div className="flex gap-2 text-xs">
                <button onClick={() => setUseLakhs(!useLakhs)} className="px-3 py-1.5 rounded border border-gray-300 dark:border-gray-700">
                  Currency: {useLakhs ? "₹ Lakhs" : "₹ INR"}
                </button>
                <button onClick={() => setUseMiles(!useMiles)} className="px-3 py-1.5 rounded border border-gray-300 dark:border-gray-700">
                  Distance: {useMiles ? "Miles" : "Kilometres"}
                </button>
              </div>
            </div>

            <form onSubmit={handlePredict} className="p-6 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm space-y-4">
              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">Brand</label>
                  <input value={brand} onChange={(e) => setBrand(e.target.value)} className="w-full p-2.5 rounded border border-gray-300 dark:border-gray-700 bg-transparent text-sm" required />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Model</label>
                  <input value={model} onChange={(e) => setModel(e.target.value)} className="w-full p-2.5 rounded border border-gray-300 dark:border-gray-700 bg-transparent text-sm" required />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Variant (Optional — leave blank for model-level fallback)</label>
                  <input value={variant} onChange={(e) => setVariant(e.target.value)} placeholder="e.g. VXI, ZXI+" className="w-full p-2.5 rounded border border-gray-300 dark:border-gray-700 bg-transparent text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Manufacturing Year</label>
                  <input type="number" min={1995} max={2026} value={year} onChange={(e) => setYear(Number(e.target.value))} className="w-full p-2.5 rounded border border-gray-300 dark:border-gray-700 bg-transparent text-sm" required />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Kilometres Driven</label>
                  <input type="number" min={100} max={350000} value={kilometer} onChange={(e) => setKilometer(Number(e.target.value))} className="w-full p-2.5 rounded border border-gray-300 dark:border-gray-700 bg-transparent text-sm" required />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Fuel Type</label>
                  <select value={fuel} onChange={(e) => setFuel(e.target.value)} className="w-full p-2.5 rounded border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm">
                    <option>Petrol</option>
                    <option>Diesel</option>
                    <option>CNG</option>
                    <option>Electric</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Transmission</label>
                  <select value={transmission} onChange={(e) => setTransmission(e.target.value)} className="w-full p-2.5 rounded border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm">
                    <option>Manual</option>
                    <option>Automatic</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">City</label>
                  <select value={city} onChange={(e) => setCity(e.target.value)} className="w-full p-2.5 rounded border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm">
                    {cities.map((c) => <option key={c}>{c}</option>)}
                  </select>
                </div>
              </div>

              <button type="button" onClick={() => setShowAdvanced(!showAdvanced)} className="text-xs text-tealbrand font-semibold">
                {showAdvanced ? "Hide" : "Show"} Optional Seller Asking-Price Comparison
              </button>

              {showAdvanced && (
                <div className="pt-2">
                  <label className="block text-xs font-semibold mb-1">Seller&apos;s Asking Price (₹ INR, optional)</label>
                  <input type="number" value={askingPrice} onChange={(e) => setAskingPrice(e.target.value)} placeholder="e.g. 550000" className="w-full md:w-1/2 p-2.5 rounded border border-gray-300 dark:border-gray-700 bg-transparent text-sm" />
                </div>
              )}

              <div className="pt-2 flex gap-3">
                <button type="submit" disabled={loading} className="bg-accent hover:bg-orange-700 text-white px-6 py-2.5 rounded font-semibold text-sm">
                  {loading ? "Calculating Valuation..." : "Predict Price"}
                </button>
              </div>
            </form>

            {result && !result.supported && (
              <div className="p-5 rounded-xl border border-orange-300 bg-orange-50 dark:bg-orange-950/30 flex gap-3 items-start">
                <ShieldAlert className="text-accent shrink-0 mt-0.5" size={20} />
                <div className="text-sm space-y-1">
                  <p className="font-bold">Unsupported Vehicle ({result.support_tier})</p>
                  <p>{result.reason}</p>
                  {result.suggested_models?.length > 0 && (
                    <p className="text-xs">Supported models from {brand}: {result.suggested_models.join(", ")}</p>
                  )}
                </div>
              </div>
            )}

            {result?.supported && (
              <div className="p-6 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm space-y-6">
                <div className="flex flex-wrap justify-between items-start gap-4">
                  <div>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-tealbrand">
                      <CheckCircle2 size={14} /> {result.valuation_source} ({result.support_tier})
                    </span>
                    <h2 className="text-3xl font-bold text-accent mt-1">{fmtPrice(result.estimated_price_inr)}</h2>
                    <p className="text-sm text-gray-600 dark:text-gray-400">
                      Reasonable Range: <strong>{fmtPrice(result.price_low_inr)}</strong> – <strong>{fmtPrice(result.price_high_inr)}</strong>
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 no-print">
                    <button onClick={() => downloadPdf("concise")} className="flex items-center gap-1.5 text-xs px-3 py-2 rounded border border-gray-300 dark:border-gray-700">
                      <Download size={14} /> Concise PDF
                    </button>
                    <button onClick={() => downloadPdf("detailed")} className="flex items-center gap-1.5 text-xs px-3 py-2 rounded border border-gray-300 dark:border-gray-700">
                      <Download size={14} /> Detailed PDF
                    </button>
                    <button onClick={() => window.print()} className="flex items-center gap-1.5 text-xs px-3 py-2 rounded border border-gray-300 dark:border-gray-700">
                      <Printer size={14} /> Print
                    </button>
                    <button
                      onClick={() => setCompareList((prev) => prev.length < 3 ? [...prev, result] : prev)}
                      className="flex items-center gap-1.5 text-xs px-3 py-2 rounded bg-tealbrand text-white"
                    >
                      <Scale size={14} /> Add to Compare ({compareList.length}/3)
                    </button>
                  </div>
                </div>

                {result.asking_price_assessment && (
                  <div className="p-4 rounded bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-sm">
                    Seller Asking Price <strong>{fmtPrice(result.asking_price_assessment.asking_price_inr)}</strong> appears{" "}
                    <strong className="uppercase text-accent">{result.asking_price_assessment.verdict}</strong>{" "}
                    ({result.asking_price_assessment.diff_pct > 0 ? "+" : ""}{result.asking_price_assessment.diff_pct}% vs. estimate).
                  </div>
                )}

                {result.comparables?.length > 0 && (
                  <div>
                    <h3 className="font-bold text-sm mb-2">Comparable Market Listings</h3>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left border-collapse">
                        <thead>
                          <tr className="border-b border-gray-200 dark:border-gray-800 text-gray-500">
                            <th className="py-2">Variant</th><th>Year</th><th>Distance</th><th>City</th><th>Asking Price</th>
                          </tr>
                        </thead>
                        <tbody>
                          {result.comparables.map((c: any, i: number) => (
                            <tr key={i} className="border-b border-gray-100 dark:border-gray-800">
                              <td className="py-2">{c.variant}</td>
                              <td>{c.year}</td>
                              <td>{fmtDist(c.kilometer)}</td>
                              <td>{c.city}</td>
                              <td className="font-semibold">{fmtPrice(c.price_inr)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                <p className="text-xs text-gray-500">{result.disclaimer}</p>
              </div>
            )}

            {compareList.length >= 2 && (
              <div className="p-6 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm">
                <div className="flex justify-between items-center mb-3">
                  <h3 className="font-bold">Side-by-Side Comparison ({compareList.length} Cars)</h3>
                  <button onClick={() => setCompareList([])} className="text-xs text-accent">Clear</button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-gray-200 dark:border-gray-800">
                        <th className="py-2">Attribute</th>
                        {compareList.map((c, idx) => <th key={idx}>{c.vehicle.brand} {c.vehicle.model}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b border-gray-100 dark:border-gray-800"><td className="py-2 font-medium">Estimated Price</td>{compareList.map((c, idx) => <td key={idx} className="font-bold text-accent">{fmtPrice(c.estimated_price_inr)}</td>)}</tr>
                      <tr className="border-b border-gray-100 dark:border-gray-800"><td className="py-2 font-medium">Year</td>{compareList.map((c, idx) => <td key={idx}>{c.vehicle.year}</td>)}</tr>
                      <tr className="border-b border-gray-100 dark:border-gray-800"><td className="py-2 font-medium">Distance</td>{compareList.map((c, idx) => <td key={idx}>{fmtDist(c.vehicle.kilometer)}</td>)}</tr>
                      <tr className="border-b border-gray-100 dark:border-gray-800"><td className="py-2 font-medium">Fuel / Trans</td>{compareList.map((c, idx) => <td key={idx}>{c.vehicle.fuel} / {c.vehicle.transmission}</td>)}</tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* MARKET INSIGHTS */}
        {tab === "insights" && insights && (
          <div className="space-y-8">
            <div className="flex justify-between items-center">
              <h1 className="text-2xl font-bold">Indian Used-Car Market Insights</h1>
              <button onClick={downloadInsightsCsv} className="flex items-center gap-1.5 text-xs px-3 py-2 rounded border border-gray-300 dark:border-gray-700">
                <Download size={14} /> Download City CSV
              </button>
            </div>
            <div className="grid md:grid-cols-2 gap-6">
              <div className="p-5 rounded-xl border border-gray-200 dark:border-gray-800">
                <h2 className="font-bold text-sm mb-4">Median Asking Price by City (₹)</h2>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={insights.by_city}>
                      <XAxis dataKey="City" tick={{ fontSize: 10 }} angle={-30} textAnchor="end" height={60} />
                      <YAxis tickFormatter={(v) => `₹${(v / 100000).toFixed(1)}L`} />
                      <Tooltip formatter={(v: any) => fmtPrice(Number(v))} />
                      <Bar dataKey="median" fill="#0F766E" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div className="p-5 rounded-xl border border-gray-200 dark:border-gray-800">
                <h2 className="font-bold text-sm mb-4">Median Asking Price by Brand (₹)</h2>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={insights.by_brand}>
                      <XAxis dataKey="Brand" tick={{ fontSize: 11 }} />
                      <YAxis tickFormatter={(v) => `₹${(v / 100000).toFixed(1)}L`} />
                      <Tooltip formatter={(v: any) => fmtPrice(Number(v))} />
                      <Bar dataKey="median" fill="#EA580C" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* RESEARCH */}
        {tab === "research" && (
          <div className="space-y-8">
            <h1 className="text-2xl font-bold">Vehicle Catalogue &amp; Online Research</h1>
            <div className="p-5 rounded-xl border border-gray-200 dark:border-gray-800 space-y-3">
              <h2 className="font-bold text-sm flex items-center gap-1.5"><Sparkles size={16} className="text-accent" /> Explicit Online Market Research (Separate from ML)</h2>
              <div className="flex gap-2">
                <input
                  value={researchQuery}
                  onChange={(e) => setResearchQuery(e.target.value)}
                  placeholder="Research unsupported car or live market (e.g. Tata Nexon EV 2024)"
                  className="flex-1 p-2.5 rounded border border-gray-300 dark:border-gray-700 bg-transparent text-sm"
                />
                <button onClick={runResearch} className="bg-tealbrand text-white px-4 py-2 rounded text-sm font-semibold">Search</button>
              </div>
              {researchData && (
                <div className="text-xs space-y-2 pt-2">
                  <p className="text-gray-500">{researchData.notice}</p>
                  {researchData.abstract && <p>{researchData.abstract}</p>}
                  <ul className="list-disc pl-5 space-y-1">
                    {researchData.results?.map((r: any, i: number) => (
                      <li key={i}><a href={r.url} target="_blank" rel="noreferrer" className="text-tealbrand underline">{r.title}</a></li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-4">
              {models.slice(0, 12).map((m) => (
                <div key={`${m.brand}-${m.model}`} className="p-4 rounded-xl border border-gray-200 dark:border-gray-800 space-y-2">
                  <div className="flex justify-between items-center">
                    <h3 className="font-bold">{m.brand} {m.model}</h3>
                    <span className="text-[11px] px-2 py-0.5 rounded bg-teal-50 text-tealbrand dark:bg-teal-950">{m.support_tier}</span>
                  </div>
                  <p className="text-xs text-gray-500">Years: {m.min_year}–{m.max_year} | {m.record_count} listings</p>
                  <p className="text-sm font-semibold text-accent">Median: {fmtPrice(m.median_price_inr)}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ABOUT & STATUS */}
        {tab === "about" && (
          <div className="space-y-8 max-w-3xl">
            <h1 className="text-2xl font-bold">About Car-O-Gama &amp; Project Status</h1>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              <strong>Car-O-Gama</strong> (<em>Understand the Market. Know Your Car&apos;s Worth.</em>) is an AI/ML-powered Indian used-car valuation and market research platform designed for transparency and statistical rigor.
            </p>
            {status && (
              <div className="p-5 rounded-xl border border-gray-200 dark:border-gray-800 text-xs space-y-2">
                <h2 className="font-bold text-sm">Live System Status</h2>
                <p><strong>Service:</strong> {status.service} ({status.status})</p>
                <p><strong>Model Version:</strong> {status.model_version} | <strong>Dataset:</strong> {status.dataset_version}</p>
                <p><strong>Unsupported Categories:</strong> {status.unsupported_categories?.join(", ")}</p>
              </div>
            )}
            <form onSubmit={submitFeedback} className="p-5 rounded-xl border border-gray-200 dark:border-gray-800 space-y-3">
              <h2 className="font-bold text-sm">Send Feedback</h2>
              <select value={fbCategory} onChange={(e) => setFbCategory(e.target.value)} className="w-full p-2 rounded border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm">
                <option>Accuracy</option><option>Bug Report</option><option>Feature Request</option><option>Dataset Suggestion</option>
              </select>
              <textarea value={fbMessage} onChange={(e) => setFbMessage(e.target.value)} rows={3} required placeholder="Share your feedback..." className="w-full p-2 rounded border border-gray-300 dark:border-gray-700 bg-transparent text-sm" />
              <button type="submit" className="bg-tealbrand text-white px-4 py-2 rounded text-sm font-semibold">Submit Feedback</button>
              {fbStatus && <p className="text-xs text-tealbrand">{fbStatus}</p>}
            </form>
          </div>
        )}
      </main>

      <footer className="border-t border-gray-200 dark:border-gray-800 py-6 text-center text-xs text-gray-500">
        <p className="font-semibold text-charcoal dark:text-gray-300">Car-O-Gama — Understand the Market. Know Your Car&apos;s Worth.</p>
        <p className="mt-1">Estimates reflect historical asking-price patterns in ₹, not certified appraisals or completed transaction prices.</p>
      </footer>
    </div>
  );
}
