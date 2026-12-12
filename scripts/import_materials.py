"""Import the specified source documents without modifying their bytes."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil

import pymupdf

ASSETS = Path(__file__).resolve().parents[1] / "app/src/main/assets"

MATERIALS = [
    dict(id="politics-english", source="2027考研政治与英语二考前全覆盖精炼提纲.pdf",
         subject="政治 · 英语二", title="考前全覆盖精炼提纲", pages=24,
         sections=[("全书导航与冲刺用法", 2), ("政治 · 一页纸与专题辨析", 3),
                   ("政治 · 肖四马原", 5), ("政治 · 史纲纵向串讲", 7),
                   ("政治 · 会议时间轴", 10), ("政治 · 新思想与分析题", 11),
                   ("英语二 · 升级句式", 15), ("英语二 · 考场句型", 19),
                   ("英语二 · 设问词汇", 21), ("英语二 · 主题展开思路", 22)]),
    dict(id="math2", source="2027考研数学二_高数与线代核心技巧分级讲义合集.pdf",
         subject="数学二", title="高数与线代核心技巧分级讲义合集", pages=41,
         sections=[("全书目录", 2), ("泰勒公式作图与分类速记", 3),
                   ("极坐标与隐式曲线作图", 11), ("旋转体体积统一法", 15),
                   ("高数强记忆公式与压轴通法", 21), ("高数考频速查总表", 29),
                   ("矩阵的秩核心结论", 30), ("不可对角化、相似与合同", 36)]),
    dict(id="circuit840", source="重庆大学840电路_状态方程_图论与均匀传输线高频公式速查表.pdf",
         subject="重大 840 电路", title="高频公式速查表", pages=3,
         sections=[("状态方程与拉氏速算", 1), ("图论与矩阵方程", 2), ("均匀传输线", 3)]),
    dict(id="circuit-handbook", source="电路知识点系统梳理手册.pdf",
         subject="重大 840 电路", title="电路知识点系统梳理手册", pages=82,
         sections=[("全书目录", 2)]),
]


def normalized_links(document):
    rows = []
    for page in document:
        seen = set()
        for link in page.get_links():
            target = link.get("page", -1)
            if not 0 <= target < len(document):
                continue
            rect = link["from"] & page.rect
            if rect.is_empty:
                continue
            position = tuple(round(value, 6) for value in
                             (rect.x0/page.rect.width, rect.y0/page.rect.height,
                              rect.x1/page.rect.width, rect.y1/page.rect.height))
            item = (page.number, target, *position)
            if item not in seen:
                rows.append(item)
                seen.add(item)
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source_root", type=Path)
    parser.add_argument("--only", choices=[entry["id"] for entry in MATERIALS],
                        help="Replace one PDF and reuse the other originals already in the app.")
    args = parser.parse_args()
    pdf_dir = ASSETS / "materials"
    pdf_dir.mkdir(parents=True, exist_ok=True)
    catalog = []
    for entry in MATERIALS:
        destination = pdf_dir / (entry["id"] + ".pdf")
        matches = ([destination] if args.only and entry["id"] != args.only
                   else list(args.source_root.rglob(entry["source"])))
        if len(matches) != 1:
            raise SystemExit(f"Expected one attachment named {entry['source']}: {len(matches)} found")
        src = matches[0]
        with pymupdf.open(src) as document:
            if document.is_encrypted or len(document) != entry["pages"]:
                raise SystemExit(f"Invalid document: {src.name}")
            source_links = normalized_links(document)
            # The politics PDF has duplicate footer links to the final sheet.
            # Its in-app chapter index uses the actual headings on the source pages.
            links = [] if entry["id"] == "politics-english" else source_links
            sections = entry["sections"]
            if entry["id"] == "circuit-handbook":
                sections = sections + [(title, page) for level, title, page in document.get_toc() if level == 2]
        if src.resolve() != destination.resolve():
            shutil.copyfile(src, destination)
        catalog.append({**entry, "sections": sections, "asset": f"materials/{destination.name}",
                        "sha256": hashlib.sha256(src.read_bytes()).hexdigest(), "links": links})
    if {p.name for p in pdf_dir.iterdir()} != {Path(c["asset"]).name for c in catalog}:
        raise SystemExit("The APK materials folder must contain exactly the catalogued originals")
    (ASSETS / "catalog.json").write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{len(catalog)} original PDFs, {sum(c['pages'] for c in catalog)} pages, "
          f"{sum(len(c['links']) for c in catalog)} internal links.")


if __name__ == "__main__":
    main()
