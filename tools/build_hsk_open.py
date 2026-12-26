#!/usr/bin/env python3
"""
Build data/hsk30.json (~3,200 official HSK 3.0 Level 1-4 words with Vietnamese & Han-Viet)
by combining:
1) MIT-licensed official HSK 3.0 wordlists (drkameleon/complete-hsk-vocabulary)
2) Open-source Chinese-Vietnamese-HanViet dictionary (phucbm/xue-hanzi)
3) Local class HSK1-2 vocab (data/vocab.json) as top-priority Vietnamese meanings.
"""
import json
import os
import re
import urllib.request

APP_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(APP_DIR, "data", "hsk30.json")
LOCAL_VOCAB = os.path.join(APP_DIR, "data", "vocab.json")


def fetch_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=45) as r:
        return json.loads(r.read().decode("utf-8"))


def clean_py(p):
    return re.sub(r"[\u200b\u200c\u200d]", "", p or "").strip()


def clean_vi(v):
    if not v:
        return ""
    # Keep concise, clean first 2-3 senses
    parts = [x.strip() for x in re.split(r"\s*/\s*", v) if x.strip()]
    out = "; ".join(parts[:3])
    if len(out) > 120:
        out = out[:117].rsplit(" ", 1)[0] + "…"
    return out


def main():
    print("Loading local class vocab...")
    local_list = json.load(open(LOCAL_VOCAB, encoding="utf-8"))
    local_by_hz = {}
    for w in local_list:
        hz = re.sub(r"[（(].*?[)）]", "", w.get("hz", "")).strip()
        if hz and hz not in local_by_hz:
            local_by_hz[hz] = w

    print("Fetching open Chinese-Vietnamese dictionary (phucbm/xue-hanzi)...")
    dict_entries = fetch_json(
        "https://raw.githubusercontent.com/phucbm/xue-hanzi/main/public/data/dictionary.json"
    )
    vi_by_s = {}
    for entry in dict_entries:
        s = entry.get("s")
        if not s:
            continue
        if s not in vi_by_s or (entry.get("vi") and not vi_by_s[s].get("vi")):
            vi_by_s[s] = entry
    print(f"Indexed {len(vi_by_s)} open Vietnamese dictionary entries.")

    levels_out = {}
    all_words = []
    seen = set()

    for lv in [1, 2, 3, 4]:
        url = f"https://raw.githubusercontent.com/drkameleon/complete-hsk-vocabulary/main/wordlists/exclusive/new/{lv}.json"
        raw = fetch_json(url)
        count = 0
        for idx, item in enumerate(raw, start=1):
            hz = (item.get("simplified") or "").strip()
            if not hz or hz in seen:
                continue
            seen.add(hz)
            form = (item.get("forms") or [{}])[0]
            trad = (form.get("traditional") or hz).strip()
            py_hsk = clean_py((form.get("transcriptions") or {}).get("pinyin", ""))
            en_list = form.get("meanings") or []
            rad = (item.get("radical") or "").strip()

            loc = local_by_hz.get(hz)
            vd = vi_by_s.get(hz)

            if loc and loc.get("vi"):
                vi = loc["vi"]
                hv = loc.get("hv", "") or (vd.get("sv", "") if vd else "")
                py = loc.get("py") or py_hsk
            elif vd and vd.get("vi"):
                vi = clean_vi(vd.get("vi", ""))
                hv = (vd.get("sv") or "").strip()
                py = py_hsk or clean_py(vd.get("p", ""))
            else:
                vi = "; ".join(en_list[:3]) if en_list else ""
                hv = (vd.get("sv") or "").strip() if vd else ""
                py = py_hsk

            if not vi or not py:
                continue

            rec = {
                "id": f"H3L{lv}-{idx}",
                "l": f"hsk30-{lv}",
                "lv": lv,
                "hz": hz,
                "tr": trad if trad != hz else "",
                "py": py,
                "hv": hv,
                "vi": vi,
                "rad": [rad] if rad else [],
            }
            all_words.append(rec)
            count += 1
        levels_out[str(lv)] = count
        print(f"HSK 3.0 Level {lv}: {count} words")

    payload = {
        "source": "Official HSK 3.0 (drkameleon/complete-hsk-vocabulary MIT) + Open Vietnamese/Han-Viet Dictionary (phucbm/xue-hanzi) + Class HSK1-2",
        "counts": levels_out,
        "total": len(all_words),
        "words": all_words,
    }
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
    print(f"Wrote {OUT} ({os.path.getsize(OUT)//1024} KB), total={len(all_words)} words")


if __name__ == "__main__":
    main()
