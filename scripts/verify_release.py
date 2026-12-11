"""Verify the Android application, release signer and exact APK asset inventory."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess
import sys
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "app/src/main/assets"
PACKAGE = "com.circuitwizard.xiaoyanzhou"
SIGNER = "5a917edb1b22e0aede6f234c93d43e22e08c65f629873fa0696a53f3dbf16739"
OLD_SIGNER = "04724683f6dc2cdc36097e4519af6a35617100f5fafa4575106ed0b3ffa2c598"


def run_tool(build_tools, name, *args):
    if sys.platform == "win32":
        suffix = ".bat" if name == "apksigner" else ".exe"
    else:
        suffix = ""
    return subprocess.check_output([str(build_tools / (name + suffix)), *map(str, args)],
                                   encoding="utf-8", errors="replace")


def verify(apk, build_tools):
    gradle = (ROOT / "app/build.gradle.kts").read_text(encoding="utf-8")
    version = re.search(r'versionName = "([^"]+)"', gradle).group(1)
    code = int(re.search(r"versionCode = (\d+)", gradle).group(1))
    signature = run_tool(build_tools, "apksigner", "verify", "--verbose", "--print-certs", apk)
    signers = re.findall(r"Signer #\d+ certificate SHA-256 digest: ([a-f0-9]+)", signature)
    if signers != [SIGNER] or OLD_SIGNER in signers:
        raise ValueError("Unexpected release signature")
    badging = run_tool(build_tools, "aapt", "dump", "badging", apk)
    if f"package: name='{PACKAGE}' versionCode='{code}' versionName='{version}'" not in badging:
        raise ValueError("Wrong package name or version")
    if re.search(r"^uses-permission", badging, re.M):
        raise ValueError("The offline app must not request Android permissions")
    catalog_path = ASSETS / "catalog.json"
    catalog = json.loads(catalog_path.read_bytes())
    expected_pages = {"politics-english": 24, "math2": 41, "circuit840": 3, "circuit-handbook": 82}
    if len(catalog) != len(expected_pages) or {row["id"]: row["pages"] for row in catalog} != expected_pages:
        raise ValueError("Unexpected library inventory")
    handbook = next(row for row in catalog if row["id"] == "circuit-handbook")
    chapters = [(title.split("章 ", 1)[-1], page) for title, page in handbook["sections"][1:]]
    if handbook["sections"][0] != ["全书目录", 2] or len(chapters) != 16:
        raise ValueError("The circuit handbook chapter index is incomplete")
    chapter_ranges = {title: range(start, end + 1) for (title, start), (_, end)
                      in zip(chapters, chapters[1:] + [("", handbook["pages"])], strict=True)}
    with ZipFile(apk) as bundle:
        if bundle.testzip() is not None:
            raise ValueError("APK has a corrupt ZIP entry")
        entries = [name for name in bundle.namelist() if name.startswith("assets/") and not name.endswith("/")]
        study_web = ROOT / "web"
        web_entries = {
            "assets/www/" + file.relative_to(study_web).as_posix(): file
            for file in study_web.rglob("*") if file.is_file()
        }
        expected = {"assets/catalog.json", *("assets/" + row["asset"] for row in catalog), *web_entries}
        if len(entries) != len(expected) or set(entries) != expected:
            raise ValueError("The library contains missing, duplicate or extra assets")
        if bundle.read("assets/catalog.json") != catalog_path.read_bytes():
            raise ValueError("APK chapter catalog differs from source")
        for row in catalog:
            path = row["asset"]
            if path != f"materials/{row['id']}.pdf":
                raise ValueError("Invalid material path")
            data = bundle.read("assets/" + path)
            if data != (ASSETS / path).read_bytes() or sha256(data).hexdigest() != row["sha256"]:
                raise ValueError("Material differs from original: " + row["source"])
        for path, file in web_entries.items():
            if bundle.read(path) != file.read_bytes():
                raise ValueError("Study application asset differs from source: " + path)

        def study_data(name):
            source = bundle.read(f"assets/www/data/{name}.js").decode()
            return json.loads(source.split(" = ", 1)[1].strip().removesuffix(";"))

        cards = []
        substantive_pages = {"politics": set(range(3, 15)), "english": set(range(15, 25)),
                             "math": set(range(3, 42)) - {29}}
        for subject, pages in substantive_pages.items():
            subject_cards = study_data(subject)["cards"]
            if {card["sourcePage"] for card in subject_cards} != pages:
                raise ValueError(f"The {subject} deck does not cover every content page")
            cards.extend(subject_cards)
        circuit_cards = study_data("circuit")["cards"]
        quick_cards = [card for card in circuit_cards if card["sourcePdf"]["id"] == "circuit840"]
        handbook_cards = [card for card in circuit_cards if card["sourcePdf"]["id"] == "circuit-handbook"]
        if len(quick_cards) != 17 or {card["sourcePage"] for card in quick_cards} != {1, 2, 3}:
            raise ValueError("Some circuit quick-reference cards are missing")
        if len({card["module"] for card in handbook_cards}) != 5 or {card["sub"] for card in handbook_cards} != dict(chapters).keys():
            raise ValueError("The circuit handbook deck must cover all five parts and sixteen chapters")
        if len(quick_cards) + len(handbook_cards) != len(circuit_cards):
            raise ValueError("A circuit card has an unexpected material")
        cards.extend(circuit_cards)
        if len({card["id"] for card in cards}) != len(cards):
            raise ValueError("Duplicate study card IDs")
        sizes = {row["id"]: row["pages"] for row in catalog}
        assessments = {"顶级", "夯", "人上人", "NPC", "拉完了"}
        assessment_text = re.compile(r"顶级|人上人|NPC|拉完了|夯(?!实)")
        outline_prefix = re.compile(r"^\d{1,3}(?:[.．、]|\s|[—–-])|^(?:思道法|当代)\s*\d\.\d")
        question_count = 0
        math_grades = set()
        math_cards = 0
        for card in cards:
            source = card["sourcePdf"]
            if not card["id"].startswith("xy-") or not 1 <= source["page"] <= sizes[source["id"]]:
                raise ValueError("Untraceable study card: " + card["id"])
            items = [item for block in card["blocks"] for item in block.get("items", [])]
            if card["module"] == "pol_xiao4_papers" or outline_prefix.search(card["title"]):
                raise ValueError("A reference table or numbered outline entered the card deck: " + card["id"])
            for entry in [card, *items]:
                if entry.get("assessment") and entry["assessment"] not in assessments:
                    raise ValueError("Invalid source assessment: " + card["id"])
                if card["subject"] in {"politics", "math", "circuit"} and any(
                        assessment_text.search(entry.get(field, "")) for field in ("title", "sub", "q", "a", "topic")):
                    raise ValueError("Assessment leaked into the learning text: " + card["id"])
            if source["id"] == "circuit-handbook" and card.get("chapterAssessment") not in assessments:
                raise ValueError("Missing handbook chapter assessment: " + card["id"])
            if source["id"] == "circuit-handbook" and (source["page"] not in chapter_ranges[card["sub"]]
                    or any(item.get("sourcePage", source["page"]) not in chapter_ranges[card["sub"]] for item in items)):
                raise ValueError("Handbook link is outside its source chapter: " + card["id"])
            if card["subject"] == "math":
                math_cards += 1
                math_grades.update(item["assessment"] for item in items if item.get("assessment"))
                if source["page"] >= 21 and any(not item.get("assessment") or not item.get("topic") for item in items):
                    raise ValueError("New mathematics knowledge point lacks its original assessment or topic")
            for item in items:
                if not item["q"].strip() or not re.search(r"\{\{.+?\|[^{}\n]+\}\}", item["a"], re.S):
                    raise ValueError("Missing prompt or cloze answer: " + card["id"])
                if not 1 <= item.get("sourcePage", source["page"]) <= sizes[source["id"]]:
                    raise ValueError("Question links to a missing source page: " + card["id"])
            question_count += len(items)
        if math_grades != assessments or len(study_data("math")["modules"]) != 6:
            raise ValueError("The mathematics deck lacks one of the six topics or five assessment levels")
        upgrades = [card for card in cards if card["module"] == "eng_upgrades"]
        if not any(card.get("assessment") for card in cards) or not any(
                item.get("assessment") for card in cards for block in card["blocks"] for item in block.get("items", [])):
            raise ValueError("Source assessments are missing from cards or topic questions")
        if len(upgrades) != 28 or any(len(card["blocks"][0]["items"]) != 2 for card in upgrades):
            raise ValueError("English expects exactly two upgrade pairs in each of the 28 sources")
        if any("\n通用模板：" not in item["a"] for card in upgrades for item in card["blocks"][0]["items"]):
            raise ValueError("An English upgrade is missing its reusable template")
        atlas = study_data("conference_atlas")
        meetings = study_data("shanhe_conferences")["stations"]
        if len(atlas["regions"]) != 34 or any(not region["path"] for region in atlas["regions"].values()):
            raise ValueError("Conference atlas has incomplete boundaries")
        if atlas["locations"].keys() != {meeting["event"] for meeting in meetings}:
            raise ValueError("Conference atlas does not locate every meeting")
        meeting_cards = {card["title"] for card in cards if card["module"] == "meetings"}
        if meeting_cards != {meeting["event"] for meeting in meetings}:
            raise ValueError("Conference recitation cards do not match the map and timeline")
    return {"applicationId": PACKAGE, "versionName": version, "versionCode": code,
            "certificateSha256": SIGNER, "apkSha256": sha256(apk.read_bytes()).hexdigest(),
            "studyCards": len(cards), "conferenceStations": len(meetings), "atlasRegions": len(atlas["regions"]),
            "studyQuestions": question_count, "mathCards": math_cards,
            "circuitHandbookCards": len(handbook_cards), "circuitHandbookChapters": len(chapters),
            "englishUpgradePairs": sum(len(card["blocks"][0]["items"]) for card in upgrades),
            "materials": [{key: row[key] for key in ("source", "pages", "sha256")} for row in catalog]}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("apk", type=Path)
    parser.add_argument("--build-tools", type=Path, required=True)
    parser.add_argument("--report", type=Path)
    args = parser.parse_args()
    report = verify(args.apk, args.build_tools)
    output = json.dumps(report, ensure_ascii=False, indent=2) + "\n"
    if args.report:
        args.report.write_text(output, encoding="utf-8")
    print(output, end="")


if __name__ == "__main__":
    main()
