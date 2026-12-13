"""Build local word statistics. Usage: python scripts/build_words.py PATH_TO_ECDICT_CSV PATH_TO_TXTS
pdftotext -raw, years 2010..2026, content/source-pdfs in Allenchu-Lab/Master-English-II
at 078cd9f57816cd92902955527f359855fd7f9300.
ECDICT 39cfb9672c0906b63569e0453c2e6abfb9ab182a. No question texts distributed.
"""
from collections import Counter
from pathlib import Path
import csv
import json
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
YEAR = range(2010, 2027)
manual = {}
for line in (ROOT / "scripts/translation_words.txt").read_text().splitlines():
    if line.startswith("# "):
        year = int(line[2:])
    elif line:
        term, meaning = line.split(" ", 1)
        assert term not in manual
        manual[term] = year, meaning

def tokenize(text):
    return Counter(re.findall("[a-z]+", text.lower()))

whole, translation = {}, {}
for year in YEAR:
    text = (Path(sys.argv[2]) / f"{year}.txt").read_text()
    text = re.sub(r"https?://\S+", "", text)
    text = re.sub(r"(?<=[a-z])-\s*\n(?=[a-z])", "", text)
    passage = text.split("Section III Translation")[1].split("Section IV Writing")[0].split("points)", 1)[1]
    whole[year], translation[year] = tokenize(text), tokenize(passage)
    assert 120 < sum(translation[year].values()) < 190
    assert 3100 < sum(whole[year].values()) < 5200

def brief(raw):
    parts = []
    for part in raw.split(r"\n"):
        if part.startswith("["):
            continue
        part = re.sub(r"^[a-z. /&]+", "", part).strip()
        part = re.sub(r"[（(][^()（）]*[）)]", "", part)
        for item in re.split("[；;,，]", part):
            item = item.strip()
            if re.fullmatch("[一-鿿…、]{1,13}", item) and item not in parts:
                parts.append(item)
    return "；".join(parts[:4])

extra = {"polish": ["polishes", "polished", "polishing"], "wearable": ["wearables"],
         "analyze": ["analyse", "analysed", "analyses", "analysing"],
         "realise": ["realised", "realising", "realises", "realize", "realized", "realizes", "realizing"]}
entries = {}
with open(sys.argv[1], newline="") as f:
    for row in csv.DictReader(f):
        word = row["word"]
        if not re.fullmatch("[a-z]{3,20}", word):
            continue
        forms = [word, *extra.get(word, [])]
        for pair in row["exchange"].split("/"):
            if re.fullmatch("[pdi3srt]:[a-z]+", pair):
                forms.append(pair[2:])
        if word in manual:
            entries[word] = manual[word][1], forms
        elif "ky" in row["tag"] or row["collins"] or row["oxford"]:
            meaning = brief(row["translation"])
            if meaning:
                entries[word] = meaning, forms
for word, (_, meaning) in manual.items():
    entries.setdefault(word, (meaning, [word, *extra.get(word, [])]))

result = {}
for word, (meaning, forms) in sorted(entries.items()):
    forms = sorted(set(forms))
    stats = {}
    for year in YEAR:
        total = sum(whole[year][f] for f in forms)
        hits = sum(translation[year][f] for f in forms)
        if total:
            stats[year] = [total, hits]
    if word in manual and not stats.get(manual[word][0], [0, 0])[1]:
        raise ValueError((word, manual[word][0], forms))
    result[word] = [meaning, stats, [f for f in forms if f != word and any(c[f] for c in whole.values())]]
data = {"core": list(manual), "entries": result}
print(len(manual), len(result))
(ROOT / "web/data/wordbook.js").write_text("window.WORD_BOOK = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n")
