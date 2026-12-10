#!/usr/bin/env python3
"""Convert the Vibe Journalism Excel inventory into JSON for the website.

Usage:
    python scripts/build_data.py [path/to/file.xlsx]

Reads the "Cases" sheet and writes data/cases.json and data/meta.json.
"""
import json
import re
import sys
from datetime import date
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_XLSX = next(iter(sorted(ROOT.glob("data/*.xlsx"))), None)

COUNTRY_FIX = {
    "irland": "Ireland",
    "finlandia": "Finland",
    "london": "UK",
    "united kingdom": "UK",
    "united states": "USA",
    "us": "USA",
}

PREFIXES = {
    "accessibility": r"accessibility",
    "inclusivity": r"inclusivity",
    "environment": r"environmental measures|environment",
    "sdgs": r"sdgs?",
    "education": r"(efficient applications in )?education",
}

MISSING = re.compile(r"^\W{0,3}(missing|not documented|not met|absent|lacking|not satisfied)", re.I)
PARTIAL = re.compile(r"^\W{0,3}(weak|partial|partly|partially|only|limited|in a generic sense|unclear|indirect)", re.I)
NEG_BEFORE = re.compile(r"(not documented|not described|is missing|are missing|absent|lacking|unclear)\W{0,3}$", re.I)


def clean(v):
    if v is None:
        return ""
    s = str(v).replace("\r", "").strip()
    s = re.sub(r"[ \t]+", " ", s)
    return s


def strip_prefix(text, key):
    pat = PREFIXES.get(key)
    if not pat or not text:
        return text
    return re.sub(rf"^\s*({pat})\s*:\s*", "", text, flags=re.I).strip()


def norm_country(c):
    c = clean(c)
    return COUNTRY_FIX.get(c.lower(), c)


def split_list(v, sep=r";"):
    return [norm_country(x) for x in re.split(sep, clean(v)) if x.strip()]


def sources(v):
    out = []
    for line in re.split(r"[\n]+|\s(?=https?://)", clean(v)):
        line = line.strip().strip(";,")
        if not line:
            continue
        m = re.search(r"https?://\S+", line)
        if m:
            url = m.group(0).rstrip(".,;)")
            label = line.replace(m.group(0), "").strip(" -–:()") or None
            out.append({"url": url, "label": label})
        else:
            out.append({"url": None, "label": line})
    return out


def criteria(text):
    """Return {"C1": "met"|"partial"|"missing"} for criteria mentioned in the text."""
    status = {}
    rank = {"met": 0, "partial": 1, "missing": 2}
    # Ranges like "Criteria C1–C5 met"
    for m in re.finditer(r"C([1-5])\s*[–-]\s*C([1-5])\s+(all\s+)?met", text):
        for n in range(int(m.group(1)), int(m.group(2)) + 1):
            status[f"C{n}"] = "met"
    text = re.sub(r"C[1-5]\s*[–-]\s*C[1-5]", "", text)
    # Groups like "(C1, C2)" or "(C4 weak)" or bare "C2 missing"
    for m in re.finditer(r"C([1-5])((?:\s*(?:,|and|&|–|-)\s*C[1-5])*)", text):
        nums = [m.group(1)] + re.findall(r"C([1-5])", m.group(2))
        after = text[m.end(): m.end() + 40]
        before = text[max(0, m.start() - 30): m.start()]
        if MISSING.search(after):
            s = "missing"
        elif PARTIAL.search(after) or re.match(r"^\W{0,3}\w+ met", after) and "partly" in after:
            s = "partial"
        elif NEG_BEFORE.search(before):
            s = "missing"
        else:
            s = "met"
        for n in nums:
            k = f"C{n}"
            if k not in status or rank[s] > rank[status[k]]:
                status[k] = s
    return status


def main():
    xlsx = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_XLSX
    if not xlsx or not xlsx.exists():
        sys.exit("Excel file not found. Put it in data/ or pass its path.")
    wb = openpyxl.load_workbook(xlsx, data_only=True)
    ws = wb["Cases"]

    definition = clean(ws["D2"].value)
    criteria_text = clean(ws["D3"].value)

    cases = []
    for r in ws.iter_rows(min_row=5, values_only=True):
        if not any(r) or not clean(r[1]):
            continue
        rid = r[0]
        try:
            rid = int(float(rid))
        except (TypeError, ValueError):
            rid = len(cases) + 1
        why = clean(r[13])
        crit = criteria(why)
        rel = clean(r[12]).capitalize() or "Unrated"
        cases.append({
            "id": rid,
            "title": clean(r[1]),
            "country": norm_country(r[3]) or "Unspecified",
            "additional_countries": split_list(r[4]),
            "description": clean(r[5]),
            "accessibility": strip_prefix(clean(r[6]), "accessibility"),
            "inclusivity": strip_prefix(clean(r[7]), "inclusivity"),
            "environment": strip_prefix(clean(r[8]), "environment"),
            "sdgs": strip_prefix(clean(r[9]), "sdgs"),
            "education": strip_prefix(clean(r[10]), "education"),
            "sources": sources(r[11]),
            "relevance": rel,
            "why_relevant": why,
            "criteria": crit,
            "criteria_met": sorted(k for k, v in crit.items() if v == "met"),
            "criteria_missing": sorted(k for k, v in crit.items() if v == "missing"),
        })

    out = ROOT / "data"
    out.mkdir(exist_ok=True)
    (out / "cases.json").write_text(json.dumps(cases, ensure_ascii=False, indent=1), encoding="utf-8")
    meta = {
        "definition": definition,
        "criteria_text": criteria_text,
        "count": len(cases),
        "updated": date.today().isoformat(),
        "source_file": xlsx.name,
    }
    (out / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1), encoding="utf-8")

    from collections import Counter
    print(f"{len(cases)} cases →", dict(Counter(c["relevance"] for c in cases)))


if __name__ == "__main__":
    main()
