"""Reproduce or validate the v1.0.3 card-level study priorities."""
import argparse
import json
from collections import Counter
from pathlib import Path
from sprint_v101_content import parse, write

ROOT = Path(__file__).resolve().parents[1]
DECK_DIR = ROOT / "web/data"
FILES = ("politics.js", "english.js")
GRADES = ("夯", "顶级", "人上人", "NPC", "拉完了")
# Q34's card takes its highest printed question priority; the two recap cards
# prioritize recognizing the task before choosing how to apply the material.
POLITICS = {
    "sprint-pol-x4-34-1": "夯",
    "sprint-pol-x4-34-2": "夯",
    "sprint-pol-x4-34-3": "人上人",
    "sprint-pol-x4-34-4": "顶级",
    "sprint-pol-cross-1": "人上人",
    "sprint-pol-cross-2": "顶级",
}
# In the final sprint, selected phrases and reusable trial tasks precede
# individual long-handout vocabulary entries and year-specific examples.
ENGLISH_DEFAULT = {
    "eng27_core": "人上人",
    "eng27_chart": "NPC",
    "eng27_mail": "NPC",
    "eng27_drill": "人上人",
    "eng27_year": "NPC",
    "eng27_task": "人上人",
}
# Exact IDs, not regex over displayed titles or guesses about next year's exam.
# Prioritize high-cost mistakes: direction of cause, percentages vs percentage
# points, chart task choice, and concretely answering every part of a letter.
ENGLISH_OVERRIDES = {
    "夯": """
      s02-23 s05-01 f17-05 f01-01 f18-01
    """,
    "顶级": """
      s02-08 s02-09 s02-13 s02-17 s02-22 s03-23
      s01-04 s01-05 s06-06 s06-14 f16-18 f17-04 f17-08
      s04-04 s04-09 s04-17 f15-01 f15-06 f15-12
      s07-02 s07-05 f07-20 f13-22 f03-03 f03-10
    """,
    "人上人": """
      s06-02 s06-04 s06-07 s06-08 s06-09 s06-11 s06-12 s06-13 s06-15 s06-16
      f17-01 f17-02 f17-03 f17-06 f17-07 f17-09 f17-10
      s05-03 s05-06 s05-07 s05-08 s05-09 f16-01 f16-05 f16-07 f17-11
      s04-01 s04-06 s04-10 s04-12 s04-13 s04-15 s04-18 f14-04 f14-06
      f14-08 f15-02 f15-03 f15-07 f15-08 f15-10
      f04-20 f05-06 f05-12 f05-14 f05-20 f06-04 f06-09 f06-12
      f06-18 f06-22 f07-05 f07-10 f07-12 f07-14 f07-15 f08-03 f08-12
      f08-13 f08-19 f08-21 f09-02 f09-15 f09-18 f09-21 f10-08 f10-16 f10-21
      f11-06 f11-10 f11-16 f11-18 f11-22 f12-10 f12-12 f12-15 f12-17 f12-20
      f13-02 f13-03 f13-05 f13-06 f13-07 f13-12 f13-17 f13-21
    """,
    "拉完了": """
      f04-02 f04-03 f04-10 f04-11 f04-17 f04-19 f05-01 f05-04 f05-09
      f05-10 f05-13 f05-16 f05-17 f06-02 f06-10 f06-13 f06-16 f06-20 f07-11
      f08-09 f08-10 f09-01 f09-04 f10-03 f10-06 f10-18 f10-20
      f11-01 f11-03 f11-11 f11-12 f11-17 f12-02 f12-14 f13-10 f13-13 f13-14
    """,
}
OVERRIDES = {}
for grade, group in ENGLISH_OVERRIDES.items():
    for short_id in group.split():
        key = "xy-english-27-" + short_id
        assert key not in OVERRIDES, key
        OVERRIDES[key] = grade


def priority(card):
    if card["subject"] == "politics":
        return POLITICS.get(card["id"])
    standard = ENGLISH_DEFAULT.get(card["module"])
    return OVERRIDES.get(card["id"], standard)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--write", action="store_true", help="Only fill a missing assessment")
    ap.add_argument("--baseline", type=Path, help="Optionally audit against the unmodified web/data folder for v1.0.2")
    args = ap.parse_args()
    existing, additions = Counter(), Counter()
    report, updated, ids = {}, [], set()
    for filename in FILES:
        prefix, data = parse(DECK_DIR / filename)
        prev = dict()
        if args.baseline:
            prior_prefix, prior = parse(args.baseline / filename)
            assert prefix == prior_prefix
            assert {k: v for k, v in data.items() if k not in ("cards", "modules")} == {
                k: v for k, v in prior.items() if k not in ("cards", "modules")
            }
            assert [m for m in data["modules"] if m["id"] != "eng27_upgrade"] == prior["modules"]
            assert [c["id"] for c in prior["cards"]] == [c["id"] for c in data["cards"] if c["module"] != "eng27_upgrade"]
            prev = {c["id"]: c for c in prior["cards"]}
        report[filename] = Counter()
        for card in data["cards"]:
            if card["module"] == "eng27_upgrade":
                assert not args.write, "Do not use a pre-1.0.4 writer on the expanded deck"
                continue
            key = card["id"]
            assert key not in ids, key
            ids.add(key)
            rule = priority(card)
            if not card.get("assessment"):
                assert rule in GRADES, f"No rubric for {key}"
                assert args.write, f"Missing card-level rating: {key}"
                card["assessment"] = rule
            grade = card["assessment"]
            assert grade in GRADES, (key, grade)
            if rule is not None:
                assert grade == rule, (key, grade, rule)
            report[filename][grade] += 1
            if args.baseline:
                before = prev[key]
                assert {k: v for k, v in card.items() if k != "assessment"} == {
                    k: v for k, v in before.items() if k != "assessment"
                }, f"Changed card content, item ratings or progress ID: {key}"
                if before.get("assessment"):
                    assert grade == before["assessment"], (key, grade, before["assessment"])
                    existing[filename] += 1
                else:
                    additions[filename] += 1
        updated.append((filename, prefix, data))
    assert (len(ids), sum(report["politics.js"].values()), sum(report["english.js"].values())) == (451, 47, 404)
    assert set(OVERRIDES) | set(POLITICS) <= ids
    if args.baseline:
        assert dict(existing) == {"politics.js": 41, "english.js": 1}, existing
        assert dict(additions) == {"politics.js": 6, "english.js": 403}, additions
    if args.write:
        for filename, prefix, data in updated:
            write(DECK_DIR / filename, prefix, data)
    print(json.dumps({"cards": len(ids), "duplicate_ids": 0, "missing": 0,
                      "grades": report, "preserved": existing, "added": additions},
                     ensure_ascii=False))


if __name__ == "__main__":
    main()
