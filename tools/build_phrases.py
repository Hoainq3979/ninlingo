#!/usr/bin/env python3
"""Build data/phrases.json from phrases_part1.py + phrases_part2.py (30 days x 10 = 300 sentences)."""
import json
import os
from phrases_part1 import DAYS_1_15
from phrases_part2 import DAYS_16_30

APP_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(APP_DIR, "data", "phrases.json")

days = []
for d in DAYS_1_15 + DAYS_16_30:
    items = []
    for idx, row in enumerate(d["items"], start=1):
        items.append({
            "id": f"P{d['day']}-{idx}",
            "zh": row[0],
            "py": row[1],
            "vi": row[2],
            "pat": row[3],
            "note": row[4],
            "tokens": row[5],
        })
    days.append({
        "day": d["day"],
        "level": d["level"],
        "topic": d["topic"],
        "desc": d["desc"],
        "items": items,
    })

payload = {"days": days, "total": sum(len(d["items"]) for d in days)}
with open(OUT, "w", encoding="utf-8") as f:
    json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))

print(f"Built {OUT}: {len(days)} days, {payload['total']} sentences")
