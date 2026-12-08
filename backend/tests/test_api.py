import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from fastapi.testclient import TestClient
from backend.app.main import app


class TestCarOGamaAPI(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)

    def test_status(self):
        r = self.client.get("/status")
        self.assertEqual(r.status_code, 200)
        data = r.json()
        self.assertEqual(data["status"], "ok")
        self.assertIn("Electric Vehicles (EVs)", data["unsupported_categories"])

    def test_catalogue_search(self):
        r = self.client.get("/catalogue?q=Swift")
        self.assertEqual(r.status_code, 200)
        self.assertGreater(r.json()["count"], 0)

    def test_predict_supported_model(self):
        payload = {
            "brand": "Maruti",
            "model": "Swift",
            "variant": "",
            "year": 2020,
            "kilometer": 45000,
            "fuel": "Petrol",
            "transmission": "Manual",
            "city": "New-delhi",
            "asking_price_inr": 550000,
        }
        r = self.client.post("/predict", json=payload)
        self.assertEqual(r.status_code, 200)
        d = r.json()
        self.assertTrue(d["supported"])
        self.assertGreater(d["estimated_price_inr"], 0)
        self.assertLessEqual(d["price_low_inr"], d["estimated_price_inr"])
        self.assertGreaterEqual(d["price_high_inr"], d["estimated_price_inr"])
        self.assertIsNotNone(d["asking_price_assessment"])

    def test_predict_ev_unsupported(self):
        payload = {
            "brand": "Tata",
            "model": "Nexon",
            "year": 2024,
            "kilometer": 20000,
            "fuel": "Electric",
            "transmission": "Automatic",
            "city": "New-delhi",
        }
        r = self.client.post("/predict", json=payload)
        self.assertEqual(r.status_code, 200)
        d = r.json()
        self.assertFalse(d["supported"])
        self.assertEqual(d["support_tier"], "unsupported")

    def test_insights(self):
        r = self.client.get("/insights")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["total_listings"], 2779)

    def test_pdf_report(self):
        pred = self.client.post("/predict", json={
            "brand": "Maruti", "model": "Swift", "year": 2020,
            "kilometer": 45000, "fuel": "Petrol", "transmission": "Manual", "city": "New-delhi"
        }).json()
        for rtype in ["concise", "detailed"]:
            r = self.client.post("/report", json={"report_type": rtype, "valuation": pred})
            self.assertEqual(r.status_code, 200)
            self.assertEqual(r.headers["content-type"], "application/pdf")
            self.assertTrue(r.content.startswith(b"%PDF-"))

    def test_honeypot_feedback(self):
        r = self.client.post("/feedback", json={"category": "bug", "message": "spam message", "website": "http://bot.com"})
        self.assertEqual(r.status_code, 400)


if __name__ == "__main__":
    unittest.main()
