#!/usr/bin/env python3
"""Build a ChildCare product catalogue JSON from a Malaysian paediatric medicines dataset.

Usage:
    python3 -I scripts/build_catalogue_from_dataset.py <input.json> <output.json> [draft_configs.json]

Input: JSON array of product records with fields such as ubat, nama_produk, bentuk_dos,
kekuatan_kepekatan, no_mal (see the supplied ubat_kanak_kanak_malaysia.json).

Only oral-liquid products are included, because v1.0 supports
ORAL_SUSPENSION / ORAL_SOLUTION / ORAL_SYRUP only.

measurementIncrementMl is a placeholder (0.01 ml, two-decimal volume) and must be verified
by the user against the measuring syringe/device. Optional curated DRAFT configurations are
merged from a separate JSON file keyed by registrationNumber; they are imported as DRAFT only.
"""

import json
import re
import sys

MEDICATION_MAP = {
    "Paracetamol": "PARACETAMOL",
    "Ibuprofen": "IBUPROFEN",
    "Cetirizine": "CETIRIZINE",
}

DEFAULT_INCREMENT_ML = 0.01

STRENGTH_SLASH_RE = re.compile(r"^(\d+(?:\.\d+)?)\s*mg\s*/\s*(\d+(?:\.\d+)?)\s*ml", re.I)
STRENGTH_PER_ML_RE = re.compile(r"^(\d+(?:\.\d+)?)\s*mg\s*/\s*ml", re.I)


def parse_strength(text):
    text = (text or "").strip()
    match = STRENGTH_SLASH_RE.match(text)
    if match:
        return float(match.group(1)), float(match.group(2))
    match = STRENGTH_PER_ML_RE.match(text)
    if match:
        return float(match.group(1)), 1.0
    return None


def infer_formulation(product_name, medication_id):
    name = product_name.lower()
    if "susp" in name:
        return "ORAL_SUSPENSION"
    if "solution" in name or re.search(r"\bsol\b", name):
        return "ORAL_SOLUTION"
    if "syrup" in name or "sirup" in name or re.search(r"\bsyr\b", name):
        return "ORAL_SYRUP"
    return "ORAL_SOLUTION" if medication_id == "CETIRIZINE" else "ORAL_SUSPENSION"


def to_number(value):
    return int(value) if float(value).is_integer() else value


def build_products(records):
    products = []
    excluded = []
    seen = set()
    for record in records:
        medication_id = MEDICATION_MAP.get(record.get("ubat"))
        if not medication_id:
            excluded.append((record.get("nama_produk"), "unsupported medication"))
            continue
        if record.get("bentuk_dos") != "Oral liquid":
            excluded.append((record.get("nama_produk"), f"form {record.get('bentuk_dos')} not supported"))
            continue
        name = (record.get("nama_produk") or "").strip()
        registration = (record.get("no_mal") or "").strip()
        strength = parse_strength(record.get("kekuatan_kepekatan"))
        if not name or not registration or not strength:
            excluded.append((name or "(no name)", "missing name, MAL number or parsable strength"))
            continue
        key = registration.upper()
        if key in seen:
            excluded.append((name, f"duplicate registration {registration}"))
            continue
        seen.add(key)
        concentration_mg, concentration_volume_ml = strength
        products.append(
            {
                "medicationId": medication_id,
                "brandName": name,
                "registrationNumber": registration,
                "formulation": infer_formulation(name, medication_id),
                "concentrationMg": to_number(concentration_mg),
                "concentrationVolumeMl": to_number(concentration_volume_ml),
                "measurementIncrementMl": DEFAULT_INCREMENT_ML,
            }
        )
    order = {"PARACETAMOL": 0, "IBUPROFEN": 1, "CETIRIZINE": 2}
    products.sort(
        key=lambda item: (
            order[item["medicationId"]],
            item["brandName"].lower(),
            item["registrationNumber"],
        )
    )
    return products, excluded


def load_draft_configs(path, products):
    with open(path, encoding="utf-8") as handle:
        curated = json.load(handle)
    if not isinstance(curated, list):
        raise SystemExit("Draft config file must be a JSON array.")
    index_by_registration = {
        product["registrationNumber"].upper(): index for index, product in enumerate(products)
    }
    configs = []
    for index, item in enumerate(curated, start=1):
        config = dict(item)
        registration = (config.pop("registrationNumber", "") or "").strip().upper()
        if registration not in index_by_registration:
            raise SystemExit(
                f"Draft config #{index}: unknown registrationNumber {registration!r}"
            )
        config["productIndex"] = index_by_registration[registration]
        configs.append(config)
    return configs


def main():
    if len(sys.argv) not in (3, 4):
        print(__doc__)
        sys.exit(2)
    input_path, output_path = sys.argv[1], sys.argv[2]
    with open(input_path, encoding="utf-8") as handle:
        records = json.load(handle)
    if not isinstance(records, list):
        raise SystemExit("Input must be a JSON array of product records.")

    products, excluded = build_products(records)
    draft_configs = load_draft_configs(sys.argv[3], products) if len(sys.argv) == 4 else []
    counts = {
        "PARACETAMOL": sum(1 for p in products if p["medicationId"] == "PARACETAMOL"),
        "IBUPROFEN": sum(1 for p in products if p["medicationId"] == "IBUPROFEN"),
        "CETIRIZINE": sum(1 for p in products if p["medicationId"] == "CETIRIZINE"),
    }
    catalogue = {
        "format": "childcare-product-catalogue",
        "version": 1,
        "notes": (
            "Source: NPRA QUEST3+/registered-product list supplied by the user "
            "(extract dated 2026-12-24; 115 paediatric products, of which these "
            f"{len(products)} oral liquids are supported: paracetamol {counts['PARACETAMOL']}, "
            f"ibuprofen {counts['IBUPROFEN']}, cetirizine {counts['CETIRIZINE']}). "
            "Suppositories, chewable tablets and oral drops are excluded because v1.0 supports "
            "oral suspension/solution/syrup only. measurementIncrementMl is a placeholder of "
            f"{DEFAULT_INCREMENT_ML} ml for every product (two-decimal volumes): verify it against "
            "the measuring syringe/device and edit the product before creating configurations. "
            f"{len(draft_configs)} curated configuration(s) are included as DRAFT only: they were "
            "transcribed from the named product leaflet and must be verified and activated in the "
            "app before any calculation is possible. Create further configurations from each "
            "specific product leaflet, and verify registration status and product details against "
            "the official NPRA/KKM record before use."
        ),
        "products": products,
        "draftConfigs": draft_configs,
    }
    with open(output_path, "w", encoding="utf-8") as handle:
        json.dump(catalogue, handle, ensure_ascii=False, indent=2)
        handle.write("\n")
    print(f"Wrote {len(products)} products and {len(draft_configs)} draft configuration(s) to {output_path}")
    print(f"Per medication: {counts}")
    if excluded:
        print(f"Excluded {len(excluded)} entries:")
        for name, reason in excluded[:20]:
            print(f"  - {name}: {reason}")


if __name__ == "__main__":
    main()
