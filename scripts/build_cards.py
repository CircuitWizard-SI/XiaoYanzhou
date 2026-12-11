"""Create original-mode recall cards from the three fixed PDF inputs."""
import json
from pathlib import Path
import re

import pymupdf

from formula_cards import MATH, CIRCUIT, POL_EQUATIONS

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "app/src/main/assets/materials"
DATA = ROOT / "web/data"
SOURCES = {"politics": "politics-english", "english": "politics-english", "math": "math2", "circuit": "circuit840"}
COLORS = {"politics": "#B42323", "english": "#2150A0", "math": "#7350A0", "circuit": "#127568"}

MODULES = {
    "politics": {
        "daily_onepage": ("一页纸 · 马原与政经", "先背对应关系，再做判断和公式自测。", "daily"),
        "pol_xiao4_papers": ("肖四四套 · 材料与原理", "从材料设问判断作答原理。", "pol_xiao4"),
        "pol_xiao4_topics": ("肖四与韩校 · 马原分析题", "触发词、踩分点和方法论。", "pol_xiao4"),
        "history": ("史纲与毛中特", "按时期核对事件、文件与易混结论。", "daily"),
        "meetings": ("会议时间轴", "看会议背日期、文件、结论和相邻会议区别。", "daily"),
        "hanxiao": ("新思想、思法与当代", "按题目复述原因、概念和措施。", "hanxiao"),
        "pol_mnemonics": ("原件背诵口诀", "由原件口诀回到知识点，逐条核对含义。", "pol_mnemonics"),
    },
    "english": {
        "eng_upgrades": ("作文升级表达", "由基础句回忆升级表达和可迁移模板。", "eng_sent"),
        "eng_templates": ("考场句型", "按功能和文体记忆落笔句式。", "eng_sent"),
        "eng_vocab": ("设问与易混词", "辨析真题关键词，减少审题偏差。", "eng_vocab"),
        "eng_develop": ("主题内容展开", "小作文要素和大作文分段论证。", "eng_sent"),
    },
    "math": {
        "taylor": ("泰勒公式作图与分类速记", "图形定符号、分类记分母、限阶记余项。", "math2"),
        "polar": ("极坐标与隐式曲线作图", "抓住角域、半径符号和分段定限。", "math2"),
        "volume": ("旋转体体积统一法", "围绕距离函数、积分区域和跨轴处理。", "math2"),
    },
    "circuit": {
        "state": ("状态方程", "列写、拉氏变换、十字交叉与判稳。", "circuit840"),
        "graph": ("图论与矩阵方程", "矩阵维数、正交、互求和方程列写。", "circuit840"),
        "line": ("均匀传输线", "波动参数、稳态阻抗和暂态折反射。", "circuit840"),
    },
}


def normalize(text):
    text = re.sub(r"\s+", " ", text).strip()
    return re.sub(r"(?<=[\u3400-\u9fff]) (?=[\u3400-\u9fff，。、）】；：])", "", text)


def cell_text(page, box):
    raw = page.get_textbox(pymupdf.Rect(*box))
    return normalize(raw.replace("\x00", ""))


def table_rows(page):
    tables = [t for t in page.find_tables().tables if t.bbox[2] - t.bbox[0] > 400]
    rules = sorted({round(drawing["rect"].y0, 2) for drawing in page.get_drawings()
                    if drawing["rect"].width > 410 and drawing["rect"].height < 1.5})
    for table_index, table in enumerate(tables):
        columns = [cell for cell in table.rows[0].cells if cell is not None]
        header = normalize((table.extract()[0][0] or ""))
        if len(columns) < 2 or header not in HEADERS:
            continue
        left = table.bbox[0] - 4
        right = table.bbox[2] + 1
        xs = [left, *(cell[2] + 1 for cell in columns[:-1]), right]
        following = [t.bbox[1] for t in tables[table_index+1:]
                     if normalize((t.extract()[0][0] or "")) in HEADERS]
        limit = min(following, default=page.rect.height - 27)
        ys = [y for y in rules if table.bbox[3] - 1 < y < limit]
        for y0, y1 in zip(ys, ys[1:]):
            if y1-y0 < 11:
                continue
            cells = [cell_text(page, (a, y0, b, y1)) for a, b in zip(xs, xs[1:])]
            if not cells[0] or not cells[-1] or cells[0] == header:
                continue
            yield header, cells


HEADERS = {
    "考点编号与名称": "daily_onepage", "国际共运考点": "daily_onepage",
    "套卷": "pol_xiao4_papers", "原理名称与分级": "pol_xiao4_topics",
    "时期与编号": "history", "考点与编号": "history", "专题名称": "history",
    "时间与会议名称": "meetings", "帽子专题": "hanxiao", "专题与分级": "hanxiao",
    "周年专题与分级": "hanxiao", "板块与分级": "hanxiao",
    "篇目与题型": "eng_upgrades", "功能/体裁": "eng_templates", "功能/ 体裁": "eng_templates",
    "真题高频词": "eng_vocab", "词汇分类": "eng_vocab",
    "小作文体裁": "eng_develop", "高频母题": "eng_develop",
}


def mask_chinese(text):
    """Mask meaningful result phrases while keeping cues and context visible."""
    text = normalize(text).strip("• ")
    if not text:
        return ""
    fragments = re.split(r"([；。])", text)
    blanks = 0
    result = []
    for chunk in fragments:
        if len(chunk) < 4 or blanks >= 5:
            result.append(chunk)
            continue
        match = re.search(r"[：=]\s*([^，。；（【]{3,35})", chunk)
        if match and match.group(1).strip():
            start, end = match.span(1)
        else:
            choices = list(re.finditer(r"[\u3400-\u9fff]{4,24}", chunk))
            if not choices:
                result.append(chunk)
                continue
            start, end = choices[-1].span()
            start = max(start, end - 12)
        result.append(chunk[:start] + "{{" + chunk[start:end] + "|回忆要点}}" + chunk[end:])
        blanks += 1
    value = "".join(result)
    return value if blanks else "{{" + value + "|回忆要点}}"


def mask_english(text):
    result = text
    patterns = [
        r"\b(?:recommend|appreciate|invite|contribute|compared with|account for|look forward to|rather than)\b",
        r"\b(?:Only by|may have|in order to|would rather|it would be)\b",
        r"\b[a-zA-Z]{7,}\b",
    ]
    for pattern in patterns:
        if match := re.search(pattern, result, re.I):
            start, end = match.span()
            return result[:start] + "{{" + result[start:end] + "|升级表达}}" + result[end:]
    return mask_chinese(result)


def record(deck, subject, page, module, title, items, part="", type_="point"):
    if not items:
        return
    key = f"xy-{subject}-{page:02d}-{1+sum(c['sourcePage']==page for c in deck[subject]):02d}"
    source = SOURCES[subject]
    reference = {"id": source, "page": page}
    display_name = MODULES[subject][module][0]
    deck[subject].append(dict(id=key, subject=subject, module=module, book=MODULES[subject][module][2],
                              sub=part or display_name, title=title, badge=f"原件第 {page} 页",
                              sourcePage=page, sourcePdf=reference, tags=[display_name, "重中之重"],
                              blocks=[dict(type=type_, stage="recall", label="分点回背", hideAll=True,
                                           items=[dict(q=q, a=a, reference=f"原件第 {page} 页") for q,a in items])]))


def build_text_decks(deck):
    meetings = []
    mnemonics = []
    with pymupdf.open(ASSETS / "politics-english.pdf") as doc:
        for page in doc:
            number = page.number + 1
            if not 3 <= number <= 24:
                continue
            for header, cells in table_rows(page):
                module = HEADERS[header]
                title = cells[0].strip()
                if len(title) > 75 or title.startswith(("专题一：", "专题二：", "专题三：", "二、", "三、", "四、", "五、")):
                    continue
                if number < 15:
                    if module == "meetings":
                        match = re.match(r"(\d{4}[\d.至—–\- ]*)\s*(.+)", title)
                        if not match:
                            continue
                        date, event = (part.strip() for part in match.groups())
                        joint = re.fullmatch(r"(.+?)/\s*(\d{4}[.\d—]+)\s+(.+)", event)
                        if joint:
                            first, second_date, second = joint.groups()
                            event = f"{first}、{second}"
                            date = f"{date} / {second_date}"
                        event = event.removesuffix("（").strip()
                        body = re.sub(r"【注[：:].*$", "", cells[-1]).strip()
                        if "待核" in title or "待核" in body or not body:
                            continue
                        record(deck, "politics", number, module, event,
                               [("会议时间是什么？", "{{" + date + "|纪年}}"),
                                ("核心文件、结论和相邻会议辨析是什么？", mask_chinese(body))])
                        meetings.append(dict(id=f"xy-conf-{len(meetings)+1:02d}", event=event, date=date,
                                             place="", phase="革命与建设" if int(date[:4]) < 1978 else "改革与新时代",
                                             context="", points=[body], contrast="", sourcePage=number))
                        continue
                    if number == 4 and re.match(r"^033", title):
                        record(deck, "politics", number, module, "政经计算公式与例题", POL_EQUATIONS)
                        continue
                    if module == "pol_xiao4_papers":
                        items = [(cells[1], mask_chinese(cells[2]))]
                    else:
                        items = []
                        for line in (p.strip() for p in re.split(r"\s*•\s*", cells[-1])):
                            if not line:
                                continue
                            lead = re.match(r"^([^：]{2,19})：", line)
                            q = f"{lead.group(1)}怎样表述？" if lead else f"{title}的核心要点是什么？"
                            items.append((q, mask_chinese(line)))
                    record(deck, "politics", number, module, title, items)
                    for cue in re.findall(r"【口诀[：: ]*([^】]{2,72})】", cells[-1]):
                        if not cue.strip():
                            continue
                        linked = deck["politics"][-1]["id"]
                        mnemonics.append((number, title, cue.strip(), linked))
                else:
                    if module == "eng_upgrades":
                        if not re.match(r"^\d{1,2}\s*[.．、]", title):
                            continue
                        # Both source upgrade and template remain available for oral recall.
                        items = [(cells[1] or f"{title}：如何升级表达？", mask_english(cells[-1]))]
                    elif module == "eng_develop" and len(cells) == 4:
                        items = [(topic, mask_chinese(answer)) for topic, answer in zip(
                            ("开头怎么破题？", "中段怎样展开？", "末段怎样落地？"), cells[1:]) if answer]
                    elif module == "eng_vocab" and len(cells) == 5:
                        items = [("正确含义是什么？", mask_chinese(cells[1])),
                                 (f"怎样区分易混词 {cells[2]}？", mask_chinese(cells[-1]))]
                    else:
                        items = [(f"{title}可怎样表达或展开？", mask_english(cells[-1]))]
                    record(deck, "english", number, module, title, items)
    for page, title, cue, related in mnemonics:
        record(deck, "politics", page, "pol_mnemonics", "口诀 · " + title,
               [(f"{title}：原件怎样速记？", "{{" + cue + "|原件口诀}}")], type_="mnemonic")
        block = deck["politics"][-1]["blocks"][0]
        block["label"] = "原件口诀"
        block["items"][0]["relatedCards"] = [related]
    return meetings


def json_js(path, selector, value):
    (DATA / path).write_text(f"window.{selector} = " + json.dumps(value, ensure_ascii=False) + ";\n",
                             encoding="utf-8")


def main():
    deck = {key: [] for key in MODULES}
    meetings = build_text_decks(deck)
    for subject, rows in [("math", MATH), ("circuit", CIRCUIT)]:
        for page, module, title, items in rows:
            record(deck, subject, page, module, title, items, type_="formula")
    DATA.mkdir(parents=True, exist_ok=True)
    for subject in MODULES:
        modules = [dict(id=id_, subject=subject, name=title, desc=description,
                        book=book, color=COLORS[subject])
                   for id_, (title, description, book) in MODULES[subject].items()
                   if any(card["module"] == id_ for card in deck[subject])]
        selector = subject.upper() + "_DATA"
        json_js(subject + ".js", selector, dict(modules=modules, cards=deck[subject]))
    json_js("shanhe_conferences.js", "SHANHE_CONFERENCES",
            {"source": {"label": "政治与英语二考前全覆盖精炼提纲"}, "stations": meetings})
    print({subject: len(cards) for subject, cards in deck.items()}, "会议", len(meetings))


if __name__ == "__main__":
    main()
