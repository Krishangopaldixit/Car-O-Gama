from io import BytesIO
from datetime import datetime
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle

TEAL = colors.HexColor("#0F766E")
CHARCOAL = colors.HexColor("#1F2937")
ORANGE = colors.HexColor("#EA580C")
LIGHT_BG = colors.HexColor("#F3F4F6")


def format_inr(amount: float) -> str:
    return f"INR {int(round(amount)):,}"


def generate_valuation_pdf(payload: dict, report_type: str = "concise") -> bytes:
    buf = BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, rightMargin=36, leftMargin=36, topMargin=36, bottomMargin=36)
    styles = getSampleStyleSheet()

    title_style = ParagraphStyle("Title", parent=styles["Heading1"], textColor=CHARCOAL, fontSize=18, spaceAfter=4)
    sub_style = ParagraphStyle("Sub", parent=styles["Normal"], textColor=TEAL, fontSize=10, spaceAfter=12)
    h2_style = ParagraphStyle("H2", parent=styles["Heading2"], textColor=CHARCOAL, fontSize=13, spaceBefore=10, spaceAfter=6)
    body_style = ParagraphStyle("Body", parent=styles["Normal"], textColor=CHARCOAL, fontSize=9.5, leading=13)
    disc_style = ParagraphStyle("Disc", parent=styles["Normal"], textColor=colors.HexColor("#4B5563"), fontSize=8, leading=11)

    story = []
    story.append(Paragraph("CAR-O-GAMA — Used Car Valuation Report", title_style))
    story.append(Paragraph(f"Understand the Market. Know Your Car's Worth. | Report Type: {report_type.title()} | Generated: {datetime.utcnow().strftime('%Y-%m-%d %H:%M UTC')}", sub_style))

    v = payload.get("vehicle", {})
    est = payload.get("estimated_price_inr", 0)
    low = payload.get("price_low_inr", 0)
    high = payload.get("price_high_inr", 0)

    summary_data = [
        ["Vehicle", f"{v.get('brand', '')} {v.get('model', '')} {v.get('variant', '')}".strip()],
        ["Year / Kilometres", f"{v.get('year', '')}  |  {int(v.get('kilometer', 0)):,} km"],
        ["Fuel / Transmission / City", f"{v.get('fuel', '')}  |  {v.get('transmission', '')}  |  {v.get('city', '')}"],
        ["Estimated Asking Price", format_inr(est)],
        ["Reasonable Range (Low - High)", f"{format_inr(low)}  to  {format_inr(high)}"],
        ["Valuation Source & Tier", f"{payload.get('valuation_source', 'ML Asking-Price')} ({payload.get('support_tier', 'supported')})"],
    ]
    if payload.get("asking_price_assessment"):
        a = payload["asking_price_assessment"]
        summary_data.append(["Seller Asking Price Check", f"{format_inr(a.get('asking_price_inr', 0))} -> {a.get('verdict', '').upper()} ({a.get('diff_pct', 0):+.1f}%)"])

    tbl = Table(summary_data, colWidths=[170, 350])
    tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, -1), LIGHT_BG),
        ("TEXTCOLOR", (0, 0), (-1, -1), CHARCOAL),
        ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
        ("FONTNAME", (1, 3), (1, 3), "Helvetica-Bold"),
        ("TEXTCOLOR", (1, 3), (1, 3), ORANGE),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#D1D5DB")),
        ("PADDING", (0, 0), (-1, -1), 6),
    ]))
    story.append(tbl)
    story.append(Spacer(1, 10))

    if report_type == "detailed":
        factors = payload.get("factors", [])
        if factors:
            story.append(Paragraph("Key Valuation Factors", h2_style))
            f_rows = [["Factor", "Impact Direction", "Detail"]]
            for fac in factors[:6]:
                f_rows.append([str(fac.get("name", "")), str(fac.get("impact", "")), str(fac.get("detail", ""))])
            ft = Table(f_rows, colWidths=[140, 110, 270])
            ft.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), TEAL),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#D1D5DB")),
                ("PADDING", (0, 0), (-1, -1), 5),
            ]))
            story.append(ft)
            story.append(Spacer(1, 10))

        comps = payload.get("comparables", [])
        if comps:
            story.append(Paragraph("Comparable Market Listings", h2_style))
            c_rows = [["Variant", "Year", "Kilometres", "City", "Asking Price"]]
            for c in comps[:5]:
                c_rows.append([
                    str(c.get("variant", ""))[:36],
                    str(c.get("year", "")),
                    f"{int(c.get('kilometer', 0)):,}",
                    str(c.get("city", "")),
                    format_inr(c.get("price_inr", 0)),
                ])
            ct = Table(c_rows, colWidths=[190, 45, 80, 85, 120])
            ct.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), CHARCOAL),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#D1D5DB")),
                ("PADDING", (0, 0), (-1, -1), 5),
            ]))
            story.append(ct)
            story.append(Spacer(1, 10))

    story.append(Paragraph(
        "<b>Disclaimer:</b> This valuation is an asking-price estimate derived from historical Indian used-car listing data. "
        "It is not a certified appraisal, inspection report, or guaranteed completed transaction price. Actual sale prices vary with "
        "physical condition, service records, insurance, and local negotiation.",
        disc_style,
    ))
    doc.build(story)
    return buf.getvalue()
