"""Install the verified v1.0.4 English writing appendix and its memorization cards."""
import argparse
import hashlib
import json
import re
from pathlib import Path

import fitz
from sprint_v101_content import parse, write

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data-build"
ENG = ROOT / "web/data/english.js"
NATIVE_PDF = ROOT / "app/src/main/assets/materials/sprint-rated.pdf"
BOOK = "sprint-rated"
MODULE = "eng27_upgrade"
ID_PREFIX = "xy-english-27-upgrade-"
TITLE = "大作文升级句"
TOP_LEVELS = {"夯", "顶级"}
CLOZE = re.compile(r"\{\{([^{}\n]+?)\|([^{}\n]+?)\}\}")


def install(content_path, pdf_path):
    content = json.loads(content_path.read_text(encoding="utf8"))
    name, english = parse(ENG)
    mapping = json.loads((DATA / "rated-map.json").read_text(encoding="utf8"))
    pdf = pdf_path.read_bytes()
    with fitz.open(stream=pdf, filetype="pdf") as doc:
        pages = len(doc)
        assert 35 < pages < 45, pages
        assert "一套三段骨架" in doc[mapping["templatePage"] - 1].get_text()
        assert "升级" in "".join(p.get_text() for p in doc[35:])
    page = content["page"]
    assert type(page) is int and 36 <= page <= pages, page
    assert len(english["cards"]) >= 404 and len(content["items"]) >= 20
    old_default = [card for card in english["cards"] if card["module"] != MODULE]
    old_ids = {card["id"] for card in old_default}
    assert len(old_default) == len(old_ids) == 404
    new, ids, rating_entries = [], set(), []
    for row in content["items"]:
        slug = row["id"]
        assert re.fullmatch(r"[a-z0-9][a-z0-9_-]{1,63}", slug), slug
        grade, title = row["assessment"], row["title"]
        card_id, target_page = ID_PREFIX + slug, row.get("page", page)
        kind = row["kind"]
        assert kind in {"big", "small"}, row
        assert grade in TOP_LEVELS and type(target_page) is int and page <= target_page <= pages, row
        assert title.strip() and row["q"].strip() and row["a"].strip(), row
        assert card_id not in old_ids and card_id not in ids, card_id
        ids.add(card_id)
        fragments = CLOZE.findall(row["a"])
        assert fragments and all(a.strip() and b.strip() for a, b in fragments), row
        assert CLOZE.sub(r"\1", row["a"]) == row["example"], row
        assert row["template"].strip(), row
        assert not re.search(r"原件|回查|第\s*\d+\s*页", title + row["q"]), row
        group = "图表大作文" if kind == "big" else "小作文补充"
        item = {k: row[k] for k in ("q", "a", "context", "explanation", "template") if row.get(k)}
        item["sourcePage"] = target_page
        new.append({
            "id": card_id, "subject": "english", "module": MODULE, "book": "eng_sent",
            "sub": group, "title": title, "badge": "写作升级", "assessment": grade,
            "sourcePage": target_page, "sourcePdf": {"id": BOOK, "page": target_page},
            "tags": ["英语二", "写作升级", group],
            "blocks": [{"type": "point", "stage": "recall", "label": "情境挖空", "hideAll": True, "items": [item]}],
        })
        rating_entries.append({"key": card_id, "title": "写作升级｜" + title, "grade": grade, "page": target_page})
    assert {c["sourcePage"] for c in new} == set(range(page, pages + 1))
    assert {c["assessment"] for c in new} == TOP_LEVELS
    assert 3 <= sum(c["sub"] == "小作文补充" for c in new) <= 5
    english["cards"] = old_default + new
    english["modules"] = [m for m in english["modules"] if m["id"] != MODULE] + [{
        "id": MODULE, "subject": "english", "name": TITLE, "short": "写作升级",
        "book": "eng_sent", "desc": "按题面选择可迁移的图表句，附少量应用文补充。",
        "color": "#2150A0",
    }]
    mapping["pages"] = pages
    mapping["sha256"] = hashlib.sha256(pdf).hexdigest()
    mapping["essayUpgradePage"] = page
    mapping["essayUpgradeCount"] = len(new)
    mapping["sections"] = [x for x in mapping["sections"] if x[0] != TITLE] + [[TITLE, page]]
    label = "夯 · " + TITLE
    mapping["shortcuts"] = [x for x in mapping["shortcuts"] if x[0] != label] + [[label, page]]
    mapping["ratings"] = [row for row in mapping["ratings"]
                          if not row["key"].startswith(ID_PREFIX) and row["key"] not in {"e18", "e18-0"}] + rating_entries
    enter = lambda path,value: path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf8")
    enter(DATA / "rated-map.json", mapping)
    enter(DATA / "essay-upgrade.json", content)
    write(ENG, name, english)
    NATIVE_PDF.write_bytes(pdf)
    print(json.dumps({"pages": pages, "new": len(ids), "sha256": mapping["sha256"]}, ensure_ascii=False))


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--content", type=Path, default=DATA / "essay-upgrade.json")
    ap.add_argument("--pdf", type=Path, default=NATIVE_PDF)
    args = ap.parse_args()
    install(args.content, args.pdf)
