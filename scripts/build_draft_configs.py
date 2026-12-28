#!/usr/bin/env python3
"""Build curated DRAFT clinical configurations for every catalogue product.

Usage:
    python3 -I scripts/build_draft_configs.py <dataset.json> <catalogue.json> <source_verification.json> <output_draft_configs.json>

All outputs are DRAFT-only transcriptions/interpretations of the product's NPRA QUEST3+
leaflet. No configuration is verified or activated. The app still requires a human to
Verify -> Activate each DRAFT. Every entry records the leaflet citation, the original
dosing text and the interpretation used (weight-based 15 mg/kg for paracetamol, or
age-band fixed doses converted from the leaflet mL/mg table for ibuprofen/cetirizine).
"""
import json
import sys


def months(years):
    return years * 12

# ---------------------------------------------------------------------------
# Shared screening contraindications (derived from product-class labelling)
# ---------------------------------------------------------------------------
PARA_CONTRA = [
    {"code": "paracetamol_allergy", "label": "Allergy to paracetamol or any other ingredient in this product", "severity": "BLOCK"},
    {"code": "other_paracetamol_product", "label": "Taking any other paracetamol-containing medicine", "severity": "BLOCK"},
    {"code": "liver_kidney_problems", "label": "Liver or kidney problems (check with doctor before use)", "severity": "WARN"},
    {"code": "underweight_malnourished", "label": "Underweight or malnourished (check with doctor before use)", "severity": "WARN"},
    {"code": "severe_infection", "label": "Severe infection (risk of metabolic acidosis — check with doctor)", "severity": "WARN"},
    {"code": "warfarin", "label": "Taking warfarin or similar blood-thinning medicine (check with doctor before use)", "severity": "WARN"},
]

IBU_CONTRA = [
    {"code": "ibuprofen_nsaid_allergy", "label": "Allergy to ibuprofen, aspirin or other NSAIDs", "severity": "BLOCK"},
    {"code": "aspirin_induced_asthma", "label": "History of asthma, nasal polyps or urticaria after aspirin/NSAID", "severity": "BLOCK"},
    {"code": "peptic_ulcer_bleeding", "label": "Active or history of peptic ulcer or gastrointestinal bleeding", "severity": "BLOCK"},
    {"code": "severe_heart_kidney_liver_failure", "label": "Severe heart, kidney or liver failure", "severity": "BLOCK"},
    {"code": "dehydration", "label": "Dehydration, vomiting or diarrhoea (risk of kidney injury — check with doctor)", "severity": "WARN"},
    {"code": "chickenpox", "label": "Chickenpox (avoid ibuprofen — check with doctor)", "severity": "WARN"},
    {"code": "anticoagulants_other_nsaids", "label": "Taking anticoagulants, other NSAIDs or corticosteroids (check with doctor)", "severity": "WARN"},
]

CETI_CONTRA = [
    {"code": "cetirizine_allergy", "label": "Allergy to cetirizine, hydroxyzine or any ingredient in this product", "severity": "BLOCK"},
    {"code": "kidney_impairment", "label": "Kidney impairment (dose reduction or medical advice required)", "severity": "WARN"},
    {"code": "liver_impairment", "label": "Liver impairment (dose reduction or medical advice required)", "severity": "WARN"},
]

# ---------------------------------------------------------------------------
# Paracetamol: all products use the Omni Calculator / leaflet weight-based
# method (15 mg/kg per dose; max single 15 mg/kg; max daily 60 mg/kg; max 4
# doses/24 h). Per-product age limits, interval and adult caps follow each
# product's NPRA leaflet.
# ---------------------------------------------------------------------------
# reg: (minimumAgeMonths, maximumAgeMonths, intervalHours, maxAdmins, adultCaps, extra)
PARA = {
    "MAL18046127XZ": (3, 156, 4, 4, False, "Age/weight table 3 months–12 years; under 3 months 5–10 mg/kg only on doctor advice."),
    "MAL20046151XZ": (3, 156, 4, 4, False, "Not recommended under 1 month; under 3 months persistent fever >24 h needs medical advice. Omni >3 months used."),
    "MAL21116031XZ": (3, 156, 4, 4, False, "Not recommended under 1 month; under 3 months persistent fever >24 h needs medical advice. Omni >3 months used."),
    "MAL21076022XCZ": (72, 156, 6, 4, False, "Leaflet covers children 6–12 years only, every 6 hours, max 4 times daily."),
    "MAL07050225XZ": (12, 156, 4, 4, False, "Leaflet gives age-band mL ranges 1–12 years without mg/kg text; 15 mg/kg lies within the leaflet ranges. Max 4 times daily."),
    "MAL07050226XZ": (12, 156, 4, 4, False, "Leaflet gives age-band mL ranges 1–12 years without mg/kg text; 15 mg/kg lies within the leaflet ranges. Max 4 times daily."),
    "MAL18086096XZ": (3, 216, 4, 4, True, "Leaflet includes adult 10–20 mL dosing; weight table 10–30 kg = 15 mg/kg; not more often than 4-hourly, max 4 doses/24 h."),
    "MAL20041179XZ": (3, 156, 4, 4, False, "Leaflet gives age-band mg/mL ranges 3 months–12 years, 3–4 times daily; 15 mg/kg lies within ranges."),
    "MAL19911434XZ": (3, 156, 4, 4, False, "Leaflet gives age-band mg/mL ranges 3 months–12 years, 3–4 times daily; 15 mg/kg lies within ranges."),
    "MAL19911435XZ": (12, 156, 4, 4, False, "Leaflet covers 1–12 years, 3–4 times daily; infants 3 months–1 year are directed to the 120 mg/5 mL syrup."),
    "MAL19991446XZ": (12, 156, 4, 4, False, "Leaflet covers 1–12 years, 3–4 times daily; infants 3 months–1 year are directed to the 120 mg/5 mL syrup."),
    "MAL19056128XCZ": (12, 84, 4, 4, False, "Leaflet covers 1–6 years, 15 mg/kg every 4–6 h, max 4 doses/24 h; maximum age set to the 7th birthday."),
    "MAL19056014XCZ": (72, 156, 4, 4, False, "Leaflet covers 6–12 years, 15 mg/kg every 4–6 h, max 4 doses/24 h."),
    "MAL26056035XCZ": (12, 156, 4, 4, False, "Leaflet covers 1–12 years, every 4–6 h, max 4 doses/24 h."),
    "MAL19912425XZ": (3, 156, 4, 4, False, "Under 3 months leaflet gives 5–10 mg/kg only on doctor advice; config starts at 3 months at 15 mg/kg."),
    "MAL19940225XZ": (12, 156, 4, 4, False, "Leaflet covers 1–12 years, every 4–6 h, max 4 doses/24 h."),
    "MAL06091363XZ": (12, 156, 4, 4, False, "Leaflet covers 1–12 years, every 4–6 h, max 4 doses/24 h."),
    "MAL19910654XZ": (3, 156, 4, 4, False, "Leaflet covers 3 months–12 years, 3–4 times daily, max 4 doses/24 h."),
    "MAL20026074XCZ": (12, 156, 4, 4, False, "Leaflet gives age-band mL ranges 1–12 years without mg/kg text; max 4 times daily."),
    "MAL20026075XCZ": (12, 156, 4, 4, False, "Leaflet gives age-band mL ranges 1–12 years without mg/kg text; max 4 times daily."),
    "MAL19912158XZ": (12, 84, 4, 4, False, "Leaflet weight/age table covers 1–6 years (9–14 and 15–20 kg) at 15 mg/kg every 4–6 h, max 4 doses/24 h."),
    "MAL19911493XZ": (12, 156, 4, 4, False, "Leaflet covers 1–12 years, 3–4 times daily."),
    "MAL15095032XZ": (3, 156, 6, 4, False, "Leaflet states minimum 4 h but also not more than 4 times a day with at least 6 h between doses; the stricter 6 h interval is configured. No explicit age range; 3 months minimum applied per Omni method."),
    "MAL16025025X": (12, 84, 6, 4, False, "Leaflet covers 1–6 years, every 6 h, max 4 times/day; weight table 10–30 kg is 15 mg/kg."),
    "MAL21026145XZ": (72, 156, 4, 4, False, "Leaflet weight/age table starts at 20 kg (6 years) and covers 10–12 years, based on 15 mg/kg."),
    "MAL24036038XZ": (3, 156, 4, 4, False, "Leaflet covers 3 months–12 years, 15 mg/kg every 4–6 h, max 4 doses/24 h, max 60 mg/kg/day."),
    "MAL26116164XZ": (3, 156, 4, 4, False, "Leaflet gives 15 mg/kg weight table (10–30 kg), 3–4 times daily, min 4 h between doses, max 4 doses/24 h; no explicit age minimum — 3 months applied per Omni method. Leaflet also says 'do not give more than 2 doses' before seeking advice."),
    "MAL26086143XZ": (3, 156, 4, 4, False, "Leaflet covers 3 months–12 years, 15 mg/kg every 4–6 h, max 60 mg/kg/day; BM leaflet has a typographical month/year unit error noted in dataset."),
    "MAL07010955XZ": (12, 156, 4, 4, False, "Leaflet includes 3–12 month doses 0.6–1.2 mL and post-immunisation 2–3 month special dose; config starts at 1 year where 15 mg/kg is within the 1–12 year ranges. Verify infant schedules separately."),
    "MAL06121057XZ": (12, 156, 4, 4, False, "Leaflet includes 3–12 month doses 0.6–1.2 mL and post-immunisation 2–3 month special dose; config starts at 1 year where 15 mg/kg is within the 1–12 year ranges. Verify infant schedules separately."),
    "MAL19116027XZ": (12, 156, 4, 4, False, "Leaflet states 10–15 mg/kg, max 60 mg/kg/day, min interval 4 h, max 4 doses/24 h; not recommended under 1 year; max 3 days without medical advice."),
    "MAL26106019XZ": (3, 156, 4, 4, False, "Leaflet states 15 mg/kg every 4–6 h, max 4 times/24 h, not recommended under 1 month; Omni >3 months applied."),
    "MAL19912818XZ": (12, 216, 4, 4, True, "Leaflet covers 1–6, 7–12 years and >12 years/adults, 3–4 times daily."),
    "MAL19911139XZ": (12, 216, 4, 4, True, "Leaflet covers 1–6, 7–12 and >12 years/adults; max 80 mL/day (4000 mg) in adults."),
    "MAL23066032XZ": (12, 216, 4, 4, True, "Leaflet covers 1–5, 6–12 and >12 years/adults, every 4–6 h, max 4 doses/24 h."),
    "MAL19962482XZ": (12, 216, 4, 4, True, "Leaflet covers 1–5, 6–12 and >12 years/adults, every 4–6 h, max 4 doses/24 h."),
    "MAL19962480XZ": (3, 72, 4, 4, False, "Leaflet covers 3 months–5 years, 10–15 mg/kg every 4–6 h, max 4 doses/24 h."),
    "MAL19962481XZ": (12, 216, 4, 4, True, "Leaflet covers 1–6, 6–12 and >12 years/adults at 15 mg/kg, every 4–6 h, max 4 doses/24 h."),
    "MAL19940047XCZ": (72, 216, 4, 4, True, "Leaflet covers 6–12 years (10 mL), >12 years/adults (15 mL), every 4 h or max 4 times daily; weight table 20–42 kg corresponds to 15 mg/kg."),
    "MAL22016026XZ": (3, 156, 4, 4, False, "Leaflet formula Dose = BW × 15 × 5/120; table 10–30 kg; not more often than 4-hourly, max 4 doses/24 h; children <1 month/<3 months need advice; 3 months minimum applied."),
    "MAL26076016XZ": (3, 216, 4, 4, True, "Leaflet includes adult 10–20 mL (500 mg–1 g) and child 15 mg/kg; weight 10–30 kg; min 4 h, max 4 doses/24 h; under 3 months and <4 kg seek advice."),
    "MAL05041840XZ": (3, 156, 4, 4, False, "Leaflet states 10–15 mg/kg, min interval 4 h, max 60 mg/kg/day, max 4 doses/24 h, not recommended <1 month; under 3 months and <4 kg seek medical advice. Omni 15 mg/kg and >3 months applied."),
    "MAL20086020XZ": (3, 156, 4, 4, False, "Leaflet states 10–15 mg/kg, max 60 mg/kg/day, min interval 4 h, max 4 doses/24 h, not recommended <1 month. Omni Calculator formula dose = weight × 15 mg; >3 months applied; volume rounded DOWN only to 0.01 mL placeholder."),
    "MAL19940171XCZ": (12, 156, 4, 4, False, "Leaflet covers 1–12 years, 3–4 times daily, at least 4 h between doses, max 4 doses/24 h."),
    "MAL19940190XCZ": (3, 156, 4, 4, False, "Leaflet has special 2–3 month dose (2.5 mL if >4 kg and born after 37 weeks); config starts at 3 months for the standard weight-based schedule. Covers 3 months–12 years, max 4 doses/24 h."),
    "MAL19940191XCZ": (12, 156, 4, 4, False, "Leaflet covers 1–12 years, 3–4 times daily, at least 4 h between doses, max 4 doses/24 h."),
    "MAL18016081XZ": (12, 84, 6, 4, False, "Leaflet covers 1–6 years, every 6 h, max 4 times/day; weight table 10–30 kg is 15 mg/kg."),
    "MAL20046152XZ": (3, 156, 6, 4, False, "Leaflet weight table 12–40 kg based on 15 mg/kg, every 6 h, max 4 times/day; not recommended <1 month; Omni >3 months applied."),
    "MAL19950273XZ": (3, 156, 4, 4, False, "Leaflet covers 3 months–12 years with age-band mg/mL ranges; 15 mg/kg lies within ranges."),
    "MAL19940550XZ": (72, 156, 4, 4, False, "Leaflet covers 6–12 years: 250–500 mg per dose, maximum 2 g daily. Config caps single dose at 500 mg and daily dose at 2000 mg; 15 mg/kg lies within the leaflet range."),
    "MAL19911138XZ": (12, 156, 4, 4, False, "Leaflet covers 1–6 and 7–12 years, 3–4 times daily."),
    "MAL20172991XZ": (12, 156, 4, 4, False, "Leaflet covers 1–5 and 6–12 years; every 4–6 h as necessary, max 4 doses/24 h."),
    "MAL22106025XZ": (12, 156, 4, 4, False, "Leaflet covers 1–5 and 6–12 years, every 4–6 h as necessary, max 4 doses/24 h."),
    "MAL19993051XZ": (12, 156, 4, 4, False, "Leaflet covers 1–5 and 6–12 years, every 4–6 h as necessary, max 4 doses/24 h."),
    "MAL21116032XCZ": (72, 156, 6, 4, False, "Leaflet covers 6–12 years only, every 6 h, max 4 times/day; weight table 10–30 kg is 15 mg/kg."),
    "MAL19912100XZ": (12, 216, 4, 4, True, "Leaflet covers 1–6, 7–12 and adult/>12 years, 3–4 times daily."),
    "MAL19912101XZ": (48, 216, 4, 4, True, "Leaflet covers 4–6 years (250 mg 3 times daily), 7–12 years (250–500 mg 3–4 times daily), adults 500 mg–1 g 3–4 times daily (max 4 g/day). Not stated under 4 years."),
    "MAL19912891XZ": (12, 216, 4, 4, True, "Leaflet covers 1–5, 6–12 years and adults every 4–6 h; adult max 80 mL/day (4000 mg)."),
    "MAL19910340XZ": (12, 84, 6, 4, False, "Leaflet covers 1–6 years, every 6 h, max 4 times/day; weight table 10–30 kg is 15 mg/kg."),
    "MAL19910341XZ": (12, 156, 4, 4, False, "Leaflet covers 1–6 and 7–12 years, 3–4 times daily."),
    "MAL19910342XZ": (12, 156, 4, 4, False, "Leaflet covers 1–6 and 7–12 years, 3–4 times daily."),
    "MAL26126017XZ": (12, 156, 4, 4, False, "Leaflet weight table 12–42 kg; max 60 mg/kg/day in 10–15 mg/kg doses; min interval 4 h."),
    "MAL19912686XZ": (3, 72, 4, 4, False, "Leaflet covers 3–11 months and 1–5 years, 3–4 times daily; under 3 months 5–10 mg/kg only on doctor advice — config starts at 3 months."),
    "MAL08111834XZ": (3, 72, 4, 4, False, "Leaflet covers 3–11 months and 1–5 years, 3–4 times daily; under 3 months 5–10 mg/kg only on doctor advice — config starts at 3 months."),
    "MAL19991448XZ": (12, 156, 4, 4, False, "Leaflet covers 1–5 and 6–12 years."),
    "MAL19991447XZ": (12, 156, 4, 4, False, "Leaflet covers 1–5 and 6–12 years."),
    "MAL19912816XZ": (3, 156, 4, 4, False, "Leaflet covers 3 months–12 years, 3–4 times daily; not recommended <1 month."),
    "MAL19912819XZ": (12, 216, 4, 4, True, "Leaflet covers 1–6, 7–12 and >12 years/adults, 3–4 times daily."),
    "MAL19912817XZ": (3, 156, 4, 4, False, "Leaflet covers 3 months–12 years, 3–4 times daily; not recommended <1 month."),
}

# ---------------------------------------------------------------------------
# Ibuprofen: age-band fixed doses transcribed from each leaflet (mg derived
# from the leaflet mL dose and product concentration).
# ---------------------------------------------------------------------------
def age_band(min_age, max_age, dose_mg):
    return {"minAgeMonths": min_age, "maxAgeMonths": max_age, "doseMg": dose_mg}

IBU = {
    "MAL20002268AZ": dict(
        bands=[age_band(6, 12, 50), age_band(12, 48, 100), age_band(48, 84, 150), age_band(84, 120, 200), age_band(120, 156, 300)],
        min_age=6, max_age=156, min_weight=None, interval=6, max_admins=3, max_daily=900,
        note="Leaflet daily dose 20–40 mg/kg. Age bands 6 months–12 years: 2.5 mL (50 mg) 6–12 months, 5 mL (100 mg) 1–3 years, 7.5 mL (150 mg) 4–6 years, 10 mL (200 mg) 7–9 years, 15 mL (300 mg) 10–12 years, 3 times daily. Infants under 6 months have a separate 2.5 mL initial / 2.5 mL after 6 h schedule (max 5 mL/24 h): excluded from automatic calculation; verify separately."),
    "MAL19990569AZ": dict(
        bands=[age_band(12, 60, 100), age_band(60, 156, 200)],
        min_age=12, max_age=156, min_weight=None, interval=6, max_admins=3, max_daily=600,
        note="Leaflet: 1 mL/kg/day in divided doses (20 mg/kg/day), 1–5 years 5 mL (100 mg) 3 times daily, 5–12 years 10 mL (200 mg) 3 times daily; juvenile rheumatoid arthritis up to 2 mL/kg/day under specialist care. Config uses the leaflet age-band standard doses; 6–12 months has no numeric table in the leaflet so starts at 1 year; specialist weight-based regimens are not automated."),
    "MAL08042445AZ": dict(
        bands=[age_band(12, 36, 50), age_band(36, 96, 100), age_band(96, 156, 200)],
        min_age=12, max_age=156, min_weight=7, interval=6, max_admins=4, max_daily=800,
        note="Leaflet: daily dose 20 mg/kg in divided doses; 1–2 years 2.5 mL (50 mg), 3–7 years 5 mL (100 mg), 8–12 years 10 mL (200 mg) 3–4 times daily; not recommended <7 kg."),
    "MAL07082838ACZ": dict(
        bands=[age_band(12, 36, 50), age_band(36, 96, 100), age_band(96, 156, 200)],
        min_age=12, max_age=156, min_weight=7, interval=6, max_admins=4, max_daily=800,
        note="Leaflet: 20 mg/kg/day in divided doses; 1–2 years 2.5 mL (50 mg), 3–7 years 5 mL (100 mg), 8–12 years 10 mL (200 mg) 3–4 times daily; juvenile rheumatoid arthritis up to 40 mg/kg/day under specialist care; not recommended <7 kg."),
    "MAL10012447AZ": dict(
        bands=[age_band(3, 6, 50), age_band(6, 12, 50), age_band(12, 48, 100), age_band(48, 84, 150), age_band(84, 120, 200), age_band(120, 156, 300)],
        min_age=3, max_age=156, min_weight=5, interval=6, max_admins=3, max_daily=900,
        note="Leaflet: 20–30 mg/kg/day, max 30 mg/kg/day; children <30 kg should not exceed 500 mg/day; 3–6 months (>5 kg) 2.5 mL (50 mg) 3 times, 6–12 months 2.5 mL 3–4 times, 1–3 years 5 mL (100 mg) 3 times, 4–6 years 7.5 mL (150 mg) 3 times, 7–9 years 10 mL (200 mg) 3 times, 10–12 years 15 mL (300 mg) 3 times. Not suitable <3 months except on medical advice. Age-band engine cannot encode the weight-based 30 mg/kg and <30 kg/500 mg caps; verify at activation."),
    "MAL26096018AZ": dict(
        bands=[age_band(3, 6, 50), age_band(6, 12, 50), age_band(12, 48, 100), age_band(48, 84, 150), age_band(84, 120, 200), age_band(120, 156, 300)],
        min_age=3, max_age=156, min_weight=5, interval=6, max_admins=3, max_daily=900,
        note="Leaflet: 3–6 months (>5 kg) 2.5 mL (50 mg) 3 times/24 h, 6–12 months 2.5 mL 3–4 times, 1–3 years 5 mL (100 mg) 3 times, 4–6 years 7.5 mL (150 mg) 3 times, 7–9 years 10 mL (200 mg) 3 times, 10–12 years 15 mL (300 mg) 3 times."),
    "MAL19984404AZ": dict(
        bands=[age_band(12, 36, 50), age_band(36, 96, 100), age_band(96, 156, 200)],
        min_age=12, max_age=156, min_weight=7, interval=6, max_admins=4, max_daily=800,
        note="Leaflet: 20 mg/kg/day in divided doses; 1–2 years 2.5 mL (50 mg), 3–7 years 5 mL (100 mg), 8–12 years 10 mL (200 mg) 3–4 times daily; not recommended <1 year or <7 kg."),
    "MAL07010961AZ": dict(
        bands=[age_band(12, 36, 50), age_band(36, 96, 100), age_band(96, 156, 200)],
        min_age=12, max_age=156, min_weight=7, interval=6, max_admins=4, max_daily=800,
        note="Leaflet: children 1–12 years >7 kg; 1–2 years 2.5 mL (50 mg), 3–7 years 5 mL (100 mg), 8–12 years 10 mL (200 mg), 3–4 times daily."),
    "MAL19963163AZ": dict(
        bands=[age_band(3, 6, 50), age_band(6, 12, 50), age_band(12, 48, 100), age_band(48, 84, 150), age_band(84, 120, 200), age_band(120, 156, 300)],
        min_age=3, max_age=156, min_weight=5, interval=6, max_admins=3, max_daily=900,
        note="Leaflet: 20–30 mg/kg/day; 3–6 months (>5 kg) 2.5 mL (50 mg) 3 times/24 h, 6–12 months 2.5 mL 3–4 times, 1–3 years 5 mL (100 mg) 3 times, 4–6 years 7.5 mL (150 mg) 3 times, 7–9 years 10 mL (200 mg) 3 times, 10–12 years 15 mL (300 mg) 3 times; not recommended <3 months or <5 kg."),
    "MAL18121001AZ": dict(
        weight_bands=[{"minWeightKg": 20, "maxWeightKg": 30, "doseMg": 200}, {"minWeightKg": 30, "maxWeightKg": 40, "doseMg": 300}],
        min_age=72, max_age=156, min_weight=None, interval=6, max_admins=3, max_daily=900,
        note="Leaflet (200 mg/5 mL): 20–30 mg/kg/day; 20–29 kg (6–9 years) 5 mL (200 mg) 3 times, 30–40 kg (10–12 years) 7.5 mL (300 mg) 3 times, approximately every 6–8 hours; not for <6 years or <20 kg. Config uses weight bands 20–<30 kg and 30–<40 kg."),
    "MAL20000068AZ": dict(
        bands=[age_band(6, 36, 50), age_band(36, 96, 100), age_band(96, 156, 200)],
        min_age=6, max_age=156, min_weight=None, interval=6, max_admins=4, max_daily=800,
        note="Leaflet: 6 months–12 years 5–10 mg/kg per dose, max 40 mg/kg/day; 6 months–2 years 2.5 mL (50 mg), 3–7 years 5 mL (100 mg), 8–12 years 10 mL (200 mg) 3–4 times daily. Config uses the leaflet age-band mL doses; mg/kg range and 40 mg/kg/day cap cannot be encoded with an age-band rule; verify at activation."),
    "MAL07010979AZ": dict(
        bands=[age_band(12, 36, 50), age_band(36, 96, 100), age_band(96, 156, 200)],
        min_age=12, max_age=156, min_weight=7, interval=6, max_admins=4, max_daily=800,
        note="Leaflet: 20 mg/kg/day in divided doses; 1–2 years 2.5 mL (50 mg), 3–7 years 5 mL (100 mg), 8–12 years 10 mL (200 mg) 3–4 times daily; not more than 4 times/24 h; not for <1 year or <7 kg."),
    "MAL08080407AZ": dict(
        bands=[age_band(12, 36, 50), age_band(36, 96, 100), age_band(96, 156, 200)],
        min_age=12, max_age=156, min_weight=7, interval=6, max_admins=4, max_daily=800,
        note="Leaflet: 20 mg/kg/day in divided doses; 1–2 years 2.5 mL (50 mg), 3–7 years 5 mL (100 mg), 8–12 years 10 mL (200 mg) 3–4 times daily; not more than 4 times/24 h; not for <1 year or <7 kg."),
}

# ---------------------------------------------------------------------------
# Cetirizine: age-band fixed doses transcribed from each leaflet; maximum
# daily dose 10 mg for all products; twice-daily bands use a 12-hour minimum
# interval and max 2 administrations/day; once-daily bands use 24 h/max 1.
# ---------------------------------------------------------------------------
CETI = {
    "MAL20021146AZ": dict(bands=[age_band(24, 72, 2.5), age_band(72, 216, 10)], min_age=24, max_age=216, interval=12, max_admins=2, max_daily=10, max_single=10,
        note="Leaflet: 2–5 years ½ teaspoon (2.5 mL = 2.5 mg) once daily, may increase to 1 teaspoon (5 mg) once daily or ½ teaspoon twice daily; ≥6 years 1–2 teaspoons (5–10 mL = 5–10 mg) once daily. Config uses 2.5 mg (max 2 doses = 5 mg/day) for 2–5 years and 10 mg once daily for ≥6 years."),
    "MAL17035030AZ": dict(bands=[age_band(24, 72, 2.5), age_band(72, 156, 5), age_band(156, 216, 10)], min_age=24, max_age=216, interval=12, max_admins=2, max_daily=10, max_single=10,
        note="Leaflet: 2–6 years 2.5 mg twice daily; 6–12 years 5 mg twice daily; >12 years 10 mg once daily. Config matches the leaflet twice-daily bands and once-daily >12 years; daily max 10 mg."),
    "MAL24056088ACZ": dict(bands=[age_band(24, 72, 2.5), age_band(72, 144, 5), age_band(144, 216, 10)], min_age=24, max_age=216, interval=12, max_admins=2, max_daily=10, max_single=10,
        note="Leaflet (1 mg/mL): 2–6 years 2.5 mg twice daily; 6–12 years 5 mg twice daily; ≥12 years 10 mg once daily; do not exceed 10 mg/day."),
    "MAL20040893AZ": dict(bands=[age_band(12, 72, 2.5), age_band(72, 216, 10)], min_age=12, max_age=216, interval=12, max_admins=2, max_daily=10, max_single=10,
        note="Leaflet (5 mg/5 mL): 1–2 years 2.5 mg twice daily; 2–6 years 2.5 mg twice daily or 5 mg once daily; >6 years 5 mg twice daily or 10 mg once daily; adult 10 mg once daily; renal impairment halve the dose. Config uses the twice-daily 2.5 mg option for 1–6 years (max 2 doses = 5 mg/day) and 10 mg once daily for >6 years."),
    "MAL09051539AZ": dict(bands=[age_band(24, 72, 2.5), age_band(72, 156, 5), age_band(156, 216, 10)], min_age=24, max_age=216, interval=12, max_admins=2, max_daily=10, max_single=10,
        note="Leaflet (5 mg/5 mL): 2–6 years 2.5 mg twice daily; 6–12 years 5 mg twice daily; >12 years 10 mg once daily; do not exceed 10 mg/day."),
    "MAL20142417AEZ": dict(bands=None, fixed_dose=10, min_age=72, max_age=216, interval=24, max_admins=1, max_daily=10, max_single=10,
        note="Leaflet insert (scanned PDF): age 6 years and older 1–2 teaspoons (5–10 mL = 5–10 mg) once daily; lower dose 5 mg once daily for renal/hepatic dysfunction. Under-6 dosing was not readable in the scanned copy. Config uses 10 mg once daily from 6 years; verify the physical leaflet and renal/hepatic dosing before activation."),
    "MAL08111799AZ": dict(bands=[age_band(24, 72, 2.5), age_band(72, 216, 10)], min_age=24, max_age=216, interval=12, max_admins=2, max_daily=10, max_single=10,
        note="Leaflet (1 mg/mL): 2–6 years 2.5 mL (2.5 mg) twice daily; adults and children >6 years 10 mL (10 mg) once daily; a 5 mL starting dose may be proposed. Config uses twice-daily 2.5 mg for 2–6 years and 10 mg once daily for >6 years."),
    "MAL21026037ACZ": dict(bands=[age_band(24, 72, 2.5), age_band(72, 156, 5), age_band(156, 216, 10)], min_age=24, max_age=216, interval=12, max_admins=2, max_daily=10, max_single=10,
        note="Leaflet (5 mg/5 mL): 2–6 years 2.5 mg twice daily; 6–12 years 5 mg twice daily; >12 years 10 mg once daily; not recommended under 2 years."),
    "MAL20020881AZ": dict(bands=None, fixed_dose=10, min_age=72, max_age=216, interval=24, max_admins=1, max_daily=10, max_single=10,
        note="Leaflet (5 mg/5 mL): adults and children ≥6 years 10 mL (10 mg) once daily; 5 mL starting dose may be proposed if satisfactory; leaflet does not state under-6 dosing. Config starts at 6 years and uses 10 mg once daily."),
    "MAL18016054AZ": dict(bands=[age_band(24, 72, 2.5), age_band(72, 144, 5), age_band(144, 216, 10)], min_age=24, max_age=216, interval=12, max_admins=2, max_daily=10, max_single=10,
        note="Leaflet (5 mg/5 mL): 2–6 years 2.5 mL (2.5 mg) twice daily; 6 years and older 5 mL (5 mg) twice daily; 12 years and older 10 mL (10 mg) once daily; adult/adolescent 5–10 mL once daily. Config follows those bands; daily max 10 mg."),
    "MAL20040221AZ": dict(bands=[age_band(36, 72, 5), age_band(72, 216, 10)], min_age=36, max_age=216, interval=24, max_admins=1, max_daily=10, max_single=10,
        note="Leaflet (5 mg/5 mL): 3–6 years 5 mL (5 mg) once daily; 6–12 years 10 mL (10 mg) once daily; adult 10 mL once daily; for children 3 years and above."),
    "MAL20040212AZ": dict(bands=[age_band(36, 72, 5), age_band(72, 216, 10)], min_age=36, max_age=216, interval=24, max_admins=1, max_daily=10, max_single=10,
        note="Leaflet (5 mg/5 mL): 3–6 years 5 mg daily (2.5 mg twice daily or 5 mg once daily); >6 years 10 mg daily (5 mg twice daily or 10 mg once daily); adult 10 mg once daily; liver impairment halve the dose. Config uses the once-daily option."),
    "MAL20040626AZ": dict(bands=[age_band(12, 72, 5), age_band(72, 216, 10)], min_age=12, max_age=216, interval=24, max_admins=1, max_daily=10, max_single=10,
        note="Leaflet (5 mg/5 mL, OCR): 1–6 years 5 mg once daily or 2.5 mg twice daily; ≥6 years 10 mg once daily or 5 mg twice daily; adult 10 mg once daily; kidney problems halve dose. Config uses the once-daily option."),
    "MAL20034215AZ": dict(bands=[age_band(36, 72, 5), age_band(72, 216, 10)], min_age=36, max_age=216, interval=24, max_admins=1, max_daily=10, max_single=10,
        note="Leaflet (5 mg/5 mL): 3–6 years 5 mg daily (2.5 mg twice daily or 5 mg once daily); ≥6 years 10 mg daily (5 mg twice daily or 10 mg once daily); adult 10 mg once daily; kidney impairment halve dose. Config uses the once-daily option."),
    "MAL20000739ARZ": dict(bands=[age_band(24, 72, 2.5), age_band(72, 156, 5), age_band(156, 216, 10)], min_age=24, max_age=216, interval=12, max_admins=2, max_daily=10, max_single=10,
        note="Leaflet (1 mg/mL): 2–6 years 2.5 mL (2.5 mg) morning and evening; 6–12 years 5 mL (5 mg) morning and evening; >12 years 10 mL (10 mg) once daily; do not exceed 10 mL/day."),
}

# Products with no numeric dosage table in their NPRA leaflet (PRESCRIBED_ONLY).
PRESCRIBED_ONLY = {
    "MAL04125482AZ": "Leaflet states only: follow all directions given by your doctor/pharmacist; no numeric dose table. Config is PRESCRIBED_ONLY and cannot calculate automatically.",
    "MAL12055023AZ": "Leaflet states only: consult your doctor for how much medicine to take; no numeric dose table. Config is PRESCRIBED_ONLY and cannot calculate automatically.",
}


def trim(text, limit=900):
    text = " ".join((text or "").split())
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


def main():
    if len(sys.argv) != 5:
        print(__doc__)
        sys.exit(2)
    dataset_path, catalogue_path, verification_path, output_path = sys.argv[1:]
    with open(dataset_path, encoding="utf-8") as handle:
        records = json.load(handle)
    with open(catalogue_path, encoding="utf-8") as handle:
        catalogue = json.load(handle)
    with open(verification_path, encoding="utf-8") as handle:
        verification = json.load(handle)
    by_mal = {record["no_mal"].strip().upper(): record for record in records}
    verify_by_mal = {item["registrationNumber"]: item for item in verification["products"]}

    configs = []
    missing = []
    for product in catalogue["products"]:
        mal = product["registrationNumber"].strip().upper()
        record = by_mal.get(mal)
        if not record:
            missing.append(mal)
            continue
        medication = product["medicationId"]
        brand = product["brandName"]
        verify = verify_by_mal.get(mal, {})
        url = record.get("url_risalah") or verify.get("url") or ""
        if verify.get("ok"):
            verify_text = (
                f"Online NPRA leaflet verified 2026-12-28: HTTP {verify.get('httpStatus', 200)}, "
                f"{verify.get('pages', '?')} page(s), ingredient text confirmed "
                f"({verify.get('extraction', 'pdf-text')})."
            )
        elif verify.get("accessible"):
            verify_text = (
                f"Online NPRA leaflet accessible 2026-12-28: HTTP {verify.get('httpStatus', 200)}, "
                f"{verify.get('pages', '?')} page(s); scanned image-only PDF with no extractable text — "
                "manual visual verification of the leaflet required."
            )
        else:
            verify_text = "Online NPRA leaflet verification did not complete; verify manually."
        source_text = f"Leaflet dosing text: {trim(record.get('dos_verbatim_risalah'))}"
        title = record.get("tajuk_risalah") or "NPRA leaflet"
        reference_version = "NPRA QUEST3+ leaflet verified online 2026-12-28"
        clinical_reference = (
            f"{title} — {brand} ({mal}) NPRA QUEST3+ Consumer Medication Information Leaflet/Package Insert"
        )

        common = {
            "cumulativeWindow": "ROLLING_24H",
        }
        entry = {}
        if mal == "MAL20086020XZ":
            # Keep the existing Panadol reference string so bundled import replaces an
            # older unverified DRAFT from the same reference; bump the version.
            clinical_reference = "RiMUP Eng Pdol Suspension 250mg 5mL 20260625.pdf — Panadol Children Suspension 250mg/5mL Consumer Medication Information Leaflet (date of revision 15/06/2026; NPRA(R2)20/015)"
            reference_version = "Revised 15/06/2026; Omni Calculator 2026-12-24; 0.01 mL increment; online verification 2026-12-28"

        if medication == "PARACETAMOL":
            params = PARA.get(mal)
            if not params:
                missing.append(mal + " (no PARA mapping)")
                continue
            min_age, max_age, interval, max_admins, adult, extra = params
            rule = {"type": "MG_PER_KG", "doseMgPerKg": 15}
            entry.update({
                "doseRule": rule,
                "minimumAgeMonths": min_age,
                "maximumAgeMonths": max_age,
                "maximumSingleDoseMgPerKg": 15,
                "maximumDailyDoseMgPerKg": 60,
                "cumulativeWindow": "ROLLING_24H",
                "minimumIntervalHours": interval,
                "maximumAdministrationsPerDay": max_admins,
                "contraindications": PARA_CONTRA,
            })
            if adult:
                entry["maximumSingleDoseMg"] = 1000
                entry["maximumDailyDoseMg"] = 4000
            if mal == "MAL19940550XZ":
                entry["maximumSingleDoseMg"] = 500
                entry["maximumDailyDoseMg"] = 2000
            notes = (
                f"{verify_text} Source URL: {url}. {source_text} "
                "Interpretation: paracetamol weight-based method per Omni Calculator Paracetamol Dosage Calculator "
                "(dose = weight [kg] × 15 mg = 15 mg/kg per dose; max single 15 mg/kg; max daily 60 mg/kg; "
                "max 4 doses in 24 h; standard method for children over 3 months). "
                f"Product-specific leaflet notes: {extra} "
                "DRAFT only — a human must verify the leaflet interpretation and product details before Verify → Activate. "
                "Volume is calculated from the product concentration and rounded DOWN to measurementIncrementMl (0.01 mL placeholder); "
                "the exact unrounded volume is also shown."
            )
            entry["clinicalReference"] = clinical_reference
            entry["referenceVersion"] = reference_version
            entry["referenceNotes"] = notes
        elif medication == "IBUPROFEN":
            if mal in PRESCRIBED_ONLY:
                entry.update({
                    "doseRule": {"type": "PRESCRIBED_ONLY"},
                    "cumulativeWindow": "ROLLING_24H",
                    "contraindications": IBU_CONTRA,
                    "clinicalReference": clinical_reference,
                    "referenceVersion": reference_version,
                    "referenceNotes": f"{verify_text} Source URL: {url}. {source_text} {PRESCRIBED_ONLY[mal]}",
                })
            else:
                params = IBU.get(mal)
                if not params:
                    missing.append(mal + " (no IBU mapping)")
                    continue
                if params.get("weight_bands"):
                    rule_bands = {"type": "WEIGHT_BAND", "bands": params["weight_bands"]}
                    max_band_dose = max(band["doseMg"] for band in params["weight_bands"])
                    band_label = "weight bands are lower-bound inclusive and upper-bound exclusive"
                else:
                    rule_bands = {"type": "AGE_BAND", "bands": params["bands"]}
                    max_band_dose = max(band["doseMg"] for band in params["bands"])
                    band_label = "age bands are lower-bound inclusive and upper-bound exclusive"
                entry.update({
                    "doseRule": rule_bands,
                    "minimumAgeMonths": params["min_age"],
                    "maximumAgeMonths": params["max_age"],
                    "maximumSingleDoseMg": max_band_dose,
                    "maximumDailyDoseMg": params["max_daily"],
                    "minimumIntervalHours": params["interval"],
                    "maximumAdministrationsPerDay": params["max_admins"],
                    "contraindications": IBU_CONTRA,
                })
                if params.get("min_weight"):
                    entry["minimumWeightKg"] = params["min_weight"]
                entry.update(common)
                entry["clinicalReference"] = clinical_reference
                entry["referenceVersion"] = reference_version
                entry["referenceNotes"] = (
                    f"{verify_text} Source URL: {url}. {source_text} "
                    "Interpretation: leaflet mL doses converted to mg using the product concentration "
                    f"({product['concentrationMg']} mg / {product['concentrationVolumeMl']} mL); {band_label}; "
                    "max single dose = largest leaflet band; "
                    f"max daily dose = {params['max_daily']} mg; minimum interval {params['interval']} h; "
                    f"max {params['max_admins']} administrations/24 h. {params['note']} "
                    "DRAFT only — verify the leaflet and product details before Verify → Activate. Volume is rounded DOWN to measurementIncrementMl (0.01 mL placeholder)."
                )
        elif medication == "CETIRIZINE":
            if mal in PRESCRIBED_ONLY:
                entry.update({
                    "doseRule": {"type": "PRESCRIBED_ONLY"},
                    "cumulativeWindow": "ROLLING_24H",
                    "contraindications": CETI_CONTRA,
                    "clinicalReference": clinical_reference,
                    "referenceVersion": reference_version,
                    "referenceNotes": f"{verify_text} Source URL: {url}. {source_text} {PRESCRIBED_ONLY[mal]}",
                })
            else:
                params = CETI.get(mal)
                if not params:
                    missing.append(mal + " (no CETI mapping)")
                    continue
                if params.get("bands"):
                    rule = {"type": "AGE_BAND", "bands": params["bands"]}
                else:
                    rule = {"type": "FIXED", "doseMg": params["fixed_dose"]}
                entry.update({
                    "doseRule": rule,
                    "minimumAgeMonths": params["min_age"],
                    "maximumAgeMonths": params["max_age"],
                    "maximumSingleDoseMg": params["max_single"],
                    "maximumDailyDoseMg": params["max_daily"],
                    "minimumIntervalHours": params["interval"],
                    "maximumAdministrationsPerDay": params["max_admins"],
                    "contraindications": CETI_CONTRA,
                })
                entry.update(common)
                entry["clinicalReference"] = clinical_reference
                entry["referenceVersion"] = reference_version
                entry["referenceNotes"] = (
                    f"{verify_text} Source URL: {url}. {source_text} "
                    "Interpretation: cetirizine age-band fixed doses from the leaflet (mg = mL × concentration); "
                    "maximum daily dose 10 mg; cetirizine is not dosed by weight in these configs (no MG_PER_KG rule). "
                    f"{params['note']} "
                    "DRAFT only — verify the leaflet and product details before Verify → Activate. Volume is rounded DOWN to measurementIncrementMl (0.01 mL placeholder)."
                )
        else:
            missing.append(mal + " (unsupported medication)")
            continue
        entry["registrationNumber"] = product["registrationNumber"]
        configs.append(entry)

    # Order by catalogue product index for readability.
    order = {p["registrationNumber"].strip().upper(): i for i, p in enumerate(catalogue["products"])}
    configs.sort(key=lambda item: order[item["registrationNumber"].strip().upper()])
    if missing:
        print("MISSING:", missing)
        sys.exit(1)
    with open(output_path, "w", encoding="utf-8") as handle:
        json.dump(configs, handle, ensure_ascii=False, indent=2)
        handle.write("\n")
    print(f"Wrote {len(configs)} DRAFT configurations to {output_path}")
    counts = {}
    for item in configs:
        key = item["doseRule"]["type"]
        counts[key] = counts.get(key, 0) + 1
    print("Rule types:", counts)


if __name__ == "__main__":
    main()
