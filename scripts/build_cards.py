"""Create original-mode recall cards from the three fixed PDF inputs."""
import json
from pathlib import Path
import re

import pymupdf

from formula_cards import MATH, MATH_REVIEW, CIRCUIT, CIRCUIT_REVIEW
from circuit_handbook import CHAPTERS as CIRCUIT_CHAPTERS, HANDBOOK, MODULES as HANDBOOK_MODULES
from math_tiers import CALCULUS, EXISTING, LEGACY_QUESTION_SPLITS, LINEAR, RANK
from politics_questions import CARD_TITLES, ITEM_TOPICS, LABELLED_PROMPTS, NUMBERED_PROMPTS, QUESTIONS, TARGET_TERMS
from politics_review import apply_reviews
from reviewed_content import MEETING_QUESTIONS, MEETING_DETAILS, add_reviewed_cards

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "app/src/main/assets/materials"
DATA = ROOT / "web/data"
SOURCES = {"politics": "politics-english", "english": "politics-english", "math": "math2", "circuit": "circuit840"}
COLORS = {"politics": "#B42323", "english": "#2150A0", "math": "#7350A0", "circuit": "#127568"}

MODULES = {
    "politics": {
        "daily_onepage": ("一页纸 · 马原与政经", "先背对应关系，再做判断和公式自测。", "daily"),
        "pol_xiao4_topics": ("马原分析题", "按原理背踩分点、材料线索和方法论。", "pol_xiao4"),
        "history": ("史纲与毛中特", "按时期核对事件、文件与易混结论。", "daily"),
        "meetings": ("会议时间轴", "看会议背日期、文件、结论和相邻会议区别。", "daily"),
        "hanxiao": ("新思想、史纲周年、思道法与当代", "按原件专题背概念、原因和措施。", "hanxiao"),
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
        "calculus_core": ("高数强记忆公式与压轴通法", "点火公式、高阶导、压缩映射、极值判定与可微逻辑。", "math2"),
        "matrix_rank": ("矩阵的秩核心结论", "基础等式、运算不等式、矩阵拼接与齐次方程组同解。", "math2"),
        "linear_advanced": ("不可对角化、相似与合同", "按列构造 P、瑞利商、特殊矩阵与特征值速算。", "math2"),
    },
    "circuit": {
        "state": ("状态方程", "列写、拉氏变换、十字交叉与判稳。", "circuit840"),
        "graph": ("图论与矩阵方程", "矩阵维数、正交、互求和方程列写。", "circuit840"),
        "line": ("均匀传输线", "波动参数、稳态阻抗和暂态折反射。", "circuit840"),
        **HANDBOOK_MODULES,
    },
}

ASSESSMENT = re.compile(r"顶级|人上人|NPC|夯(?!实)")
SUPPLEMENT_ASSESSMENTS = {"06-10": "人上人", "07-08": "人上人", "07-09": "顶级", "12-04": "顶级"}


def heading(text):
    text = re.sub(r"^\d{1,3}(?:\s*[—–-]\s*\d{3})?(?:[.．、]\s*|\s+)", "", text)
    return re.sub(r"\s*[（(]\d{3}(?:\s*[—–-]\s*\d{3})?[）)]", "", text).strip()


def normalize(text):
    text = re.sub(r"\s+", " ", text).strip()
    return re.sub(r"(?<=[\u3400-\u9fff]) (?=[\u3400-\u9fff，。、）】；：])", "", text)


def cell_text(page, box):
    raw = page.get_textbox(pymupdf.Rect(*box))
    return normalize(raw.replace("\x00", ""))


def positioned_lines(page):
    return [(line["bbox"], "".join(span["text"] for span in line["spans"]))
            for block in page.get_text("dict")["blocks"] for line in block.get("lines", [])]


def column_text(lines, left, right, top, bottom):
    selected = [(box, value) for box, value in lines
                if left <= box[0] < right and top <= (box[1] + box[3]) / 2 < bottom]
    return normalize(" ".join(value for _, value in sorted(selected, key=lambda row: (row[0][1], row[0][0]))))


def table_rows(page, lines):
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
            legacy_cells = [cell_text(page, (a, y0, b, y1)) for a, b in zip(xs, xs[1:])]
            if not legacy_cells[0] or not legacy_cells[-1] or legacy_cells[0] == header:
                continue
            starts = [left, *(cell[2] - 2.5 for cell in columns[:-1]), right]
            cells = [column_text(lines, a, b, y0, y1) for a, b in zip(starts, starts[1:])]
            yield header, cells, legacy_cells[0], (y0, y1)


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
    """Mask whole punctuation-delimited clauses and preserve every source word."""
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
        choices = list(re.finditer(r"[^：，、（【）】；。]+", chunk))
        useful = [part for part in choices if len(part.group().strip()) >= 4]
        if not useful:
            result.append(chunk)
            continue
        start, end = next((part.span() for part in useful if part.start() and chunk[part.start()-1] == "："),
                          max(useful, key=lambda part: len(part.group().strip())).span())
        result.append(chunk[:start] + "{{" + chunk[start:end] + "|回忆要点}}" + chunk[end:])
        blanks += 1
    value = "".join(result)
    return value if blanks else "{{" + value + "|回忆要点}}"


def mask_english(text):
    result = text
    patterns = [
        r"\b(?:practical job training|behind this shift lie|please be informed that|closely connected|"
        r"as is (?:clearly|vividly) (?:illustrated|revealed|presented)|foremost among which are|"
        r"look forward to|account for|rather than|compared with|may help explain)\b",
        r"\b(?:Only by|Only when|should you|recommend|appreciate|invite|contribute|"
        r"may have|in order to|would rather|it would be)\b",
        r"\b[a-zA-Z]{7,}\b",
    ]
    for pattern in patterns:
        if match := re.search(pattern, result, re.I):
            start, end = match.span()
            return result[:start] + "{{" + result[start:end] + "|升级表达}}" + result[end:]
    return mask_chinese(result)


def english_pairs(lines, top, bottom, page):
    """Use the vertical gaps in the original-sentence column to align the pairs."""
    base = sorted((box[1], value) for box, value in lines
                  if 120 <= box[0] < 145 and top <= (box[1] + box[3]) / 2 < bottom)
    starts = [y for index, (y, _) in enumerate(base) if index == 0 or y - base[index-1][0] > 16]
    pairs = []
    for i, y0 in enumerate(starts):
        y1 = starts[i+1] - 2 if i + 1 < len(starts) else bottom
        original = column_text(lines, 120, 267, y0 - 2, y1)
        marks = [box[1] for box, value in lines if 270 <= box[0] < 300
                 and y0 <= box[1] < y1 and value.strip() == "模板"]
        if not original or len(marks) != 1:
            raise ValueError(f"Incomplete English expression pair on page {page}, y={y0}")
        marker_y = marks[0]
        right = [(box, value) for box, value in lines if value.strip() != "模板"]
        upgraded = column_text(right, 270, 577, y0 - 2, marker_y + 1)
        template = column_text(right, 270, 577, marker_y + 1, y1)
        if not upgraded or not template:
            raise ValueError(f"Missing English upgrade or reusable template on page {page}, y={y0}")
        answer, note_marker, explanation = upgraded.partition("（▷")
        pairs.append(dict(q=f"怎样升级这句话？{original}",
                          a=mask_english(answer.strip()) + "\n" + "通用模板：" + mask_english(template.strip()),
                          reference=f"原件第 {page} 页", sourcePage=page,
                          **({"explanation": "提分点：" + explanation.strip().removesuffix("）")} if note_marker else {})))
    return pairs


def letter_templates(lines, top, bottom):
    starts = sorted((box[1], text) for box, text in lines
                    if 131.5 <= box[0] <= 132.2 and top <= box[1] < bottom)
    items = []
    for index, (y, label) in enumerate(starts):
        end = starts[index + 1][0] if index + 1 < len(starts) else bottom
        answer = column_text(lines, 125, 577, y, end)
        cue, _, _ = label.partition(re.search(r"[A-Z①]", label).group())
        answer = answer.removeprefix(cue).strip()
        items.append((f"小作文怎样写「{cue.strip()}」？", mask_english(answer)))
    return items


def next_key(deck, subject, page, source=None):
    default_source = SOURCES[subject]
    source = source or default_source
    used = sum(card["sourcePage"] == page and card.get("sourcePdf", {}).get("id", default_source) == source
               for card in deck[subject])
    return f"{page:02d}-{used + 1:02d}"


def record(deck, subject, page, module, title, items, part="", type_="point", source=None):
    if not items:
        return
    source = source or SOURCES[subject]
    prefix = subject if source == SOURCES[subject] else source
    key = f"xy-{prefix}-{next_key(deck, subject, page, source)}"
    reference = {"id": source, "page": page}
    display_name = MODULES[subject][module][0]
    deck[subject].append(dict(id=key, subject=subject, module=module, book=MODULES[subject][module][2],
                              sub=part or display_name, title=title, badge=f"原件第 {page} 页",
                              sourcePage=page, sourcePdf=reference, tags=[display_name, "重中之重"],
                              blocks=[dict(type=type_, stage="recall", label="分点回背", hideAll=True,
                                           items=[{"reference": f"原件第 {page} 页", **item} if isinstance(item, dict)
                                                  else dict(q=item[0], a=item[1], reference=f"原件第 {page} 页") for item in items])]))


def recall_answer(key, text):
    terms = TARGET_TERMS.get(key, ())
    if not terms:
        return mask_chinese(text)
    pattern = re.compile("|".join(map(re.escape, terms)))
    result, count = pattern.subn(lambda match: "{{" + match.group() + "|关键词}}", text)
    return result if count else mask_chinese(text)


def split_numbered(text):
    marks = list(re.finditer(r"[①②③④⑤⑥⑦⑧⑨]", text))
    return [(match.group(0), text[match.end():end].strip(" ；"))
            for match, end in zip(marks, [*(m.start() for m in marks[1:]), len(text)])]


def varied_questions(key, index, question, answer, topic):
    """Give each source-listed period or named concept its own recall prompt."""
    if prompts := NUMBERED_PROMPTS.get((key, index)):
        parts = split_numbered(answer)
        if len(parts) != len(prompts):
            raise ValueError(f"Mismatched numbered paragraphs in {key}")
        return [(topic, stem, paragraph) for stem, (_, paragraph) in zip(prompts, parts)]
    if prompts := LABELLED_PROMPTS.get((key, index)):
        boundaries = [answer.index(label) for label, _ in prompts]
        return [(topic, stem, answer[start:end].strip(" ；")) for (_, stem), start, end in
                zip(prompts, boundaries, [*boundaries[1:], len(answer)])]
    cases = {
        ("03-12", 0): ("《", "》", "有什么理论贡献？"),
        ("09-01", 0): ("", "：", "实行什么土地政策？"),
        ("09-05", 0): ("", "（", "阶段有哪些代表著作？"),
        ("14-01", 0): ("", "（", "强调哪些原则或行动？"),
    }
    if (key, index) not in cases:
        return [(topic, question, answer)]
    start, end, stem = cases[(key, index)]
    rows = []
    for _, segment in split_numbered(answer):
        lead = segment.split(end, 1)[0]
        if not lead or start and not lead.startswith(start):
            raise ValueError(f"Bad subtopic {segment} in {key}")
        label = lead + (end if start else "")
        rows.append((label, f"{label}{stem}", segment))
    if not rows:
        raise ValueError(f"Missing source subtopics in {key}")
    return rows


def political_card(key, title, body):
    sections = [p.strip() for p in re.split(r"\s*•\s*|(?=【触发】|【要点】|【方法论】)", body) if p.strip()]
    prompts = QUESTIONS[key]
    if len(sections) != len(prompts):
        raise ValueError(f"Source paragraphs do not match the reviewed questions: {key} {title}")
    grades = list(dict.fromkeys(ASSESSMENT.findall(title)))
    compound = key in {"06-08", "11-14", "12-01", "12-02", "13-04", "14-02"}
    card_grade = grades[0] if len(grades) == 1 and not compound else ""
    cues = []
    items = []
    for index, (source, question) in enumerate(zip(sections, prompts)):
        if not question:
            if source.startswith("【触发】"):
                cues.append(source.removeprefix("【触发】").strip())
            # A cross-reference in the source points to history and conference cards already in the library.
            continue
        answer = re.sub(r"^【(?:要点|方法论)】\s*", "", source)
        topic = ITEM_TOPICS[key][index] if key in ITEM_TOPICS else None
        head, sep, tail = answer.partition("：")
        rating = ASSESSMENT.findall(head) if sep else []
        grade = rating[-1] if rating else ""
        if key == "14-02" and index < 3:
            grade = "夯"
        if rating:
            answer = ASSESSMENT.sub("", head).rstrip() + sep + tail
        if topic:
            answer = re.sub(r"^[^：]{2,24}：\s*", "", answer, count=1)
        for topic_name, stem, paragraph in varied_questions(key, index, question, answer, topic):
            item = {"q": stem, "a": recall_answer(key, paragraph)}
            if topic_name:
                item["topic"] = topic_name
            if grade and grade != card_grade:
                item["assessment"] = grade
            items.append(item)
    return CARD_TITLES.get(key, heading(ASSESSMENT.sub("", title))), items, card_grade, cues


def politics_part(card):
    page, ordinal = map(int, card["id"].rsplit("-", 2)[1:])
    if card["module"] == "daily_onepage":
        return "国际共运" if page == 5 else "马原选择" if page == 3 and ordinal < 13 else "政治经济学"
    if card["module"] == "history":
        return "土地、统战、政权与理论辨析" if page == 9 else "近现代史分期"
    if card["module"] == "hanxiao":
        if page == 11 and ordinal < 14:
            return "一页纸高频考点"
        if page == 12 and ordinal == 3 or page == 13 and ordinal < 5:
            return "史纲周年与历史脉络"
        if page == 13 and ordinal in (6, 7):
            return "思道法"
        return "当代" if page >= 13 else "新思想分析题"
    return card["sub"]


def build_text_decks(deck):
    meetings = []
    mnemonics = []
    with pymupdf.open(ASSETS / "politics-english.pdf") as doc:
        for page in doc:
            number = page.number + 1
            if not 3 <= number <= 24:
                continue
            lines = positioned_lines(page)
            if number == 18:
                previous = deck["english"][-1]
                assert previous["title"].startswith("19.")
                previous["blocks"][0]["items"].extend(english_pairs(lines, 62, 111, number))
            for header, cells, legacy_title, bounds in table_rows(page, lines):
                module = HEADERS[header]
                if len(legacy_title) > 75 or legacy_title.startswith(("专题一：", "专题二：", "专题三：", "二、", "三、", "四、", "五、")):
                    continue
                title = cells[0].rstrip(" （【").strip() or legacy_title
                retired_heading = ((number, legacy_title.split(" ", 1)[0]) in
                                   {(3, "1.2"), (8, "3.2"), (11, "4.2"), (13, "4.4"), (20, "2.2")})
                # Reserve historical IDs without turning headings or the PDF's reference table into cards.
                retired_heading |= module == "pol_xiao4_papers"
                if retired_heading:
                    subject = "politics" if number < 15 else "english"
                    deck[subject].append({"sourcePage": number, "retiredHeading": True})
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
                        prompts = MEETING_QUESTIONS[event]
                        points = [body] if len(prompts) == 1 else body.split("；", len(prompts) - 1)
                        if len(points) != len(prompts):
                            raise ValueError(f"Missing answer for {event}")
                        points = [point.strip() for point in points]
                        for index, answer in MEETING_DETAILS.get(event, {}).items():
                            points[index] = answer
                        record(deck, "politics", number, module, event,
                               [(f"{event}在什么时候？", "{{" + date + "|纪年}}"),
                                *((f"{event}：{q}", mask_chinese(a)) for q, a in zip(prompts, points))])
                        meetings.append(dict(id=f"xy-conf-{len(meetings)+1:02d}", event=event, date=date,
                                             place="", phase="革命与建设" if int(date[:4]) < 1978 else "改革与新时代",
                                             context="", points=points, contrast="", sourcePage=number))
                        continue
                    title, items, grade, cues = political_card(next_key(deck, "politics", number), title, cells[-1])
                    record(deck, "politics", number, module, title, items)
                    if grade:
                        deck["politics"][-1]["assessment"] = grade
                    if cues:
                        deck["politics"][-1]["cues"] = cues
                    for cue in re.findall(r"【口诀[：: ]*([^】]{2,72})】", cells[-1]):
                        if not cue.strip():
                            continue
                        linked = deck["politics"][-1]["id"]
                        mnemonics.append((number, title, cue.strip(), linked))
                else:
                    if module == "eng_upgrades":
                        if not re.match(r"^\d{1,2}\s*[.．、]", title):
                            continue
                        pairs = english_pairs(lines, *bounds, number)
                        record(deck, "english", number, module, title, [(pair["q"], pair["a"]) for pair in pairs])
                        deck["english"][-1]["blocks"][0]["items"] = pairs
                        continue
                    elif module == "eng_templates" and re.match(r"^[1-8]\.", title):
                        items = letter_templates(lines, *bounds)
                    elif module == "eng_develop" and len(cells) == 4:
                        items = [(f"{heading(title)}：{topic}", mask_chinese(answer)) for topic, answer in zip(
                            ("开头怎么破题？", "中段怎样展开？", "末段怎样落地？"), cells[1:]) if answer]
                    elif module == "eng_vocab" and len(cells) == 5:
                        items = [(f"题干中的 {title} 是什么意思？", mask_chinese(cells[1])),
                                 (f"{title} 和 {cells[2]} 在题干里怎样区分？",
                                  mask_chinese(cells[2] + "：" + cells[3] + "。" + cells[-1]))]
                    else:
                        items = [(f"{heading(title)}可怎样表达或展开？", mask_english(cells[-1]))]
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


def build_formula_decks(deck):
    for page, module, title, items in MATH + MATH_REVIEW:
        record(deck, "math", page, module, title, items, type_="formula")
        card = deck["math"][-1]
        grades = EXISTING[card["id"].removeprefix("xy-math-")]
        for item, grade in zip(card["blocks"][0]["items"], grades, strict=True):
            if grade:
                item["assessment"] = grade
    for module, rows in (("calculus_core", CALCULUS), ("matrix_rank", RANK), ("linear_advanced", LINEAR)):
        for page, title, items in rows:
            record(deck, "math", page, module, title, items, type_="formula")
    for card in deck["math"]:
        grades = {item.get("assessment") for item in card["blocks"][0]["items"]}
        if len(grades) == 1 and None not in grades:
            card["assessment"] = grades.pop()
    for page, module, title, items in CIRCUIT + CIRCUIT_REVIEW:
        record(deck, "circuit", page, module, title, items, type_="formula")
    for module, chapter, grade, rows in CIRCUIT_CHAPTERS:
        for page, title, items in rows:
            record(deck, "circuit", page, module, title, items, part=chapter, type_="formula", source=HANDBOOK)
            deck["circuit"][-1]["chapterAssessment"] = grade


def main():
    deck = {key: [] for key in MODULES}
    meetings = build_text_decks(deck)
    build_formula_decks(deck)
    add_reviewed_cards(deck, record, mask_chinese, mask_english)
    for subject, cards in deck.items():
        deck[subject] = [card for card in cards if not card.get("retiredHeading")]
        if subject == "politics":
            apply_reviews(deck[subject])
        for card in deck[subject]:
            card["title"] = heading(card["title"])
            if subject == "politics":
                card["sub"] = politics_part(card)
                suffix = card["id"].removeprefix("xy-politics-")
                if suffix in SUPPLEMENT_ASSESSMENTS:
                    card["assessment"] = SUPPLEMENT_ASSESSMENTS[suffix]
        deck[subject].sort(key=lambda card: (list(MODULES[subject]).index(card["module"]), card["id"]))
    DATA.mkdir(parents=True, exist_ok=True)
    for subject in MODULES:
        modules = [dict(id=id_, subject=subject, name=title, short=title, desc=description,
                        book=book, color=COLORS[subject])
                   for id_, (title, description, book) in MODULES[subject].items()
                   if any(card["module"] == id_ for card in deck[subject])]
        selector = subject.upper() + "_DATA"
        data = dict(modules=modules, cards=deck[subject])
        if subject == "politics":
            data["legacyProgress"] = {"collectionVersion": 2, "version": 3, "fuzzyItems": {}}
        if subject == "math":
            data["legacyQuestionSplits"] = LEGACY_QUESTION_SPLITS
        json_js(subject + ".js", selector, data)
    json_js("shanhe_conferences.js", "SHANHE_CONFERENCES",
            {"source": {"label": "政治与英语二考前全覆盖精炼提纲"}, "stations": meetings})
    print({subject: len(cards) for subject, cards in deck.items()}, "会议", len(meetings))


if __name__ == "__main__":
    main()
