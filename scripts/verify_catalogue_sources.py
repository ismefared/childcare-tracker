#!/usr/bin/env python3
"""Verify bundled catalogue products against their NPRA QUEST3+ leaflet URLs.

Usage:
    python3 -I scripts/verify_catalogue_sources.py <dataset.json> <catalogue.json> <download_dir> <report.json> [ocr_text_dir]

Downloads each product's registered leaflet (public NPRA QUEST3+ PDF) into a fresh
directory, extracts text with PyMuPDF and checks the product ingredient appears in the
leaflet text. Writes a JSON verification report with HTTP status, page count and checks.
"""
import concurrent.futures
import json
import glob
import os
import sys
import time
import urllib.request

import fitz  # PyMuPDF

USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/120 Safari/537.36"
)
INGREDIENT_TERMS = {
    "PARACETAMOL": ["paracetamol", "acetaminophen"],
    "IBUPROFEN": ["ibuprofen"],
    "CETIRIZINE": ["cetirizine", "cetirizina"],
}


def fetch_one(item):
    mal, url, medication, brand = item
    target = os.path.join(sys.argv[3], f"{mal}.pdf")
    result = {
        "registrationNumber": mal,
        "brandName": brand,
        "medicationId": medication,
        "url": url,
    }
    if not url:
        result.update({"ok": False, "error": "missing leaflet URL"})
        return result
    try:
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        with urllib.request.urlopen(req, timeout=45) as response:
            status = getattr(response, "status", 200)
            content_type = response.headers.get("Content-Type", "")
            data = response.read()
        with open(target, "wb") as handle:
            handle.write(data)
        result.update({"httpStatus": status, "contentType": content_type, "bytes": len(data)})
        is_pdf = data[:5] == b"%PDF-"
        result["isPdf"] = is_pdf
        if not is_pdf:
            result.update({"ok": False, "error": "response is not a PDF"})
            return result
        doc = fitz.open(target)
        pages = doc.page_count
        text = "\n".join(page.get_text() for page in doc).lower()
        doc.close()
        terms = INGREDIENT_TERMS.get(medication, [medication.lower()])
        found = [term for term in terms if term in text]
        result.update({
            "pages": pages,
            "ingredientTermsFound": found,
            "textCharacters": len(text),
            "extraction": "pdf-text",
        })
        if not found and len(sys.argv) == 6:
            ocr_dir = sys.argv[5]
            ocr_texts = []
            for ocr_file in sorted(glob.glob(os.path.join(ocr_dir, f"{mal}_*.txt"))):
                with open(ocr_file, encoding="utf-8", errors="ignore") as handle:
                    ocr_texts.append(handle.read().lower())
            ocr_text = "\n".join(ocr_texts)
            ocr_found = [term for term in terms if term in ocr_text]
            if ocr_found:
                found = ocr_found
                result.update({
                    "ingredientTermsFound": ocr_found,
                    "ocrCharacters": len(ocr_text),
                    "extraction": "dataset-ocr-fallback",
                })
        result["ok"] = status == 200 and pages > 0 and bool(found)
        result["accessible"] = status == 200 and pages > 0
        if not result["ok"]:
            result["error"] = (
                "scanned/image-only PDF; online copy accessible but OCR text not available"
                if status == 200 and pages > 0
                else "leaflet not accessible or ingredient term not found"
            )
    except Exception as exc:  # noqa: BLE001 - report per-URL failures
        result.update({"ok": False, "error": f"{type(exc).__name__}: {exc}"})
    return result


def main():
    if len(sys.argv) not in (5, 6):
        print(__doc__)
        sys.exit(2)
    dataset_path, catalogue_path, download_dir, report_path = sys.argv[1:5]
    with open(dataset_path, encoding="utf-8") as handle:
        records = json.load(handle)
    with open(catalogue_path, encoding="utf-8") as handle:
        catalogue = json.load(handle)
    by_mal = {record["no_mal"].strip().upper(): record for record in records}
    items = []
    for product in catalogue["products"]:
        mal = product["registrationNumber"].strip().upper()
        record = by_mal.get(mal)
        if not record:
            continue
        items.append((
            mal,
            record.get("url_risalah"),
            product["medicationId"],
            product.get("brandName", ""),
        ))
    os.makedirs(download_dir, exist_ok=True)
    started = time.time()
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(fetch_one, items))
    results.sort(key=lambda item: item["registrationNumber"])
    report = {
        "source": "NPRA QUEST3+ public product leaflet URLs (quest3plus.bpfk.gov.my)",
        "verifiedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "total": len(results),
        "accessibleCount": sum(1 for item in results if item.get("accessible")),
        "textVerifiedCount": sum(1 for item in results if item.get("ok")),
        "failedCount": sum(1 for item in results if not item.get("ok")),
        "elapsedSeconds": round(time.time() - started, 1),
        "products": results,
    }
    with open(report_path, "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
        handle.write("\n")
    print(json.dumps({k: report[k] for k in ("total", "accessibleCount", "textVerifiedCount", "failedCount", "elapsedSeconds")}))
    for item in results:
        if not item.get("ok"):
            print("FAILED:", item["registrationNumber"], item.get("error"), item.get("url"))


if __name__ == "__main__":
    main()
