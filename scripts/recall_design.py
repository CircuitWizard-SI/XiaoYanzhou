"""Compile reviewed prompts and semantic answer boundaries after source corrections.

The suffix after a dot is the original zero-based item index. A line
starting with '?' adds a follow-up with its own reveal and progress key.
A line can contain label=value pairs or inline 【answer|hint】 markers.
"""
import re
from pathlib import Path

ROOT = Path(__file__).with_name("recall")


def blank(answer, cue):
    if not answer.strip() or not cue.strip() or answer != answer.strip():
        raise ValueError((answer, cue))
    return "{{" + answer + "|" + cue + "}}"


def answer_line(line):
    if "【" in line:
        value, n = re.subn(r"【([^】]+?)\|([^】]+)】", lambda m: blank(*m.groups()), line)
        if not n or "【" in value or "】" in value:
            raise ValueError(line)
        return value
    lines = []
    for pair in line.split("；"):
        label, answer = pair.split("=", 1)
        parts = answer.split("、")
        if len(parts) > 1:
            # Each sibling can be revealed without exposing its neighbours.
            masked = "、".join(blank(word, f"第{i}项") for i, word in enumerate(parts, 1))
        else:
            if re.fullmatch(r"[A-Za-z ,/]+", answer):
                cue = "英文表达"
            elif re.match(r"^\d{4}年", answer):
                cue = "时间" if re.fullmatch(r"[0-9年月日至]+", answer) else "时间与事件"
            elif answer.startswith("《") and answer.endswith("》"):
                cue = "篇名"
            elif "$" in answer:
                cue = "表达式"
            elif len(answer) <= 12 and answer.isalpha():
                cue = f"{len(answer)}字"
            else:
                cue = "补全"
            masked = blank(answer, cue)
        lines.append(label + "：" + masked + "。")
    return "\n".join(lines)


def annotate(cards, files):
    index = {c["id"].split("-", 2)[2]: c for c in cards}
    used = set()
    for filename in files:
        text = (ROOT / (filename + ".txt")).read_text(encoding="utf8")
        for group in re.split(r"\n(?=(?:handbook-)?\d\d-\d\d\.)", text.strip()):
            key = group.split()[0]
            cid, pos = key.split(".")
            if key in used:
                raise ValueError(f"Duplicate item {key}")
            used.add(key)
            item = index[cid]["blocks"][0]["items"][int(pos)]
            for n, section in enumerate(group.split("\n? ")):
                header, *lines = section.strip().splitlines()
                prompt = header if n else header.partition(" ")[2]
                if n and (not prompt or not lines):
                    raise ValueError(key)
                target = item
                if n:
                    target = {k: item[k] for k in ("reference", "sourcePage", "assessment", "topic") if k in item}
                    item.setdefault("_followups", []).append(target)
                if prompt:
                    target["q"] = prompt
                if lines:
                    target["a"] = "\n".join(answer_line(line) for line in lines)


def plain(text):
    return re.sub(r"\{\{([^{}|]+)\|[^{}]+}}", r"\1", text)


def politics(cards):
    annotate(cards, ["principles", "history", "meetings", "development"])


def english(cards):
    phrases = {}
    for row in (ROOT / "phrases.txt").read_text().splitlines():
        key, pairs = row.split(" ", 1)
        phrases[key] = dict(pair.split("|") for pair in pairs.split(";"))
    for card in cards:
        cid = card["id"].removeprefix("xy-english-")
        items = card["blocks"][0]["items"]
        if card["module"] in ("eng_templates", "eng_upgrades"):
            for j, item in enumerate(items):
                targets = phrases.pop(f"{cid}.{j}")
                regex = re.compile(r"\[[^\]]*\]|(?<![a-zA-Z])(?:" +
                                   "|".join(map(re.escape, targets)) + r")(?![a-zA-Z])")
                source = plain(item["a"])
                missing = targets.keys() - set(regex.findall(source.split("\n通用模板：")[0]))
                if missing:
                    raise ValueError((cid, j, missing))
                item["a"] = regex.sub(lambda m: blank(m[0], targets[m[0]]) if m[0] in targets else m[0], source)
                if card["module"] == "eng_upgrades":
                    item["q"] = item["q"].replace("怎样升级这句话？", "改写原句，注意" + "、".join(targets.values()) + "。")
        elif card["module"] == "eng_vocab" and len(items) == 2:
            first, second = items
            first["a"] = blank(plain(first["a"]).strip(), "中文含义")
            word = card["title"]
            other = second["q"].split(" 和 ", 1)[1].split(" 在题干")[0]
            meaning, usage = plain(second["a"]).split("：", 1)[1].split("。", 1)
            second["q"] = f"{other} 是什么意思？怎样与 {word} 区分？"
            second["a"] = other + "：" + blank(meaning.strip(), "对比词义") + "。"
            # Original examples often spell out both meanings. Show only after recall.
            second["explanation"] = usage.strip()
        elif card["module"] == "eng_vocab":
            original = items[0]
            rows = []
            groups = re.findall(r"([^（）]+)（([^（）]+)）", plain(original["a"]))
            if not groups or not plain(original["a"]).endswith("）。"):
                raise ValueError(cid)
            for i in range(0, len(groups), 4):
                batch = [(en.strip("、 "), cn) for en, cn in groups[i:i+4]]
                cues = "、".join(cn for en, cn in batch)
                lines = [cn + "：" + blank(en, "英文表达") + "。" for en, cn in batch]
                rows.append({**original, "q": f"怎样用英语表达{cues}？", "a": "\n".join(lines)})
            card["title"] = re.sub(r"（\d+ 词）", f"（{len(groups)} 组）", card["title"])
            items[0] = {**rows[0], "_followups": rows[1:]}
    annotate(cards, ["writing"])


# Only split explicitly reviewed groups of independent equations. Never
# tokenize a TeX fraction, array, pair of bounds, or absolute value by braces.
EQUATIONS = {
    "math": {
        "04-02.0": ["上侧差式", "下侧差式", "上侧降阶", "下侧降阶"],
        "11-01.0": ["横坐标", "纵坐标", "半径平方"],
        "21-02.4": ["形心横坐标", "形心纵坐标"],
        "26-01.1": ["一次幂和", "平方和"],
        "37-01.1": ["链中向量", "链首向量"],
    },
    "circuit": {
        "01-03.0": ["第一未知量", "第二未知量"],
        "02-02.0": ["割集矩阵", "回路矩阵"],
        "02-03.0": ["关联", "割集", "回路"],
        "02-04.1": ["割集矩阵", "回路矩阵"],
        "02-04.2": ["由节点电压求电压", "由树支电压求电压", "由连支电流求电流", "树支电流", "连支电压"],
        "03-06.1": ["电流反射系数", "电压折射系数"],
        "handbook-22-01.1": ["电感串联", "电感并联", "电容并联", "电容串联"],
        "handbook-25-01.1": ["电容电路", "电感电路"],
        "handbook-42-01.1": ["电流约束", "电压约束"],
        "handbook-56-01.0": ["电压关系", "电流关系"],
        "handbook-69-01.1": ["回路", "割集"],
        "handbook-70-01.0": ["割集矩阵", "回路矩阵"],
        "handbook-70-01.1": ["关联与回路", "割集与回路"],
        "handbook-71-01.1": ["状态方程", "输出方程"],
        "handbook-73-01.1": ["阻抗互易条件", "导纳互易条件"],
        "handbook-76-01.1": ["导纳矩阵", "阻抗矩阵"],
        "handbook-81-01.1": ["工作点电压", "工作点电流"],
    },
}


def formulas(cards, subject):
    annotate(cards, [subject])
    groups = EQUATIONS[subject].copy()
    for card in cards:
        for j, item in enumerate(card["blocks"][0]["items"]):
            key = card["id"].split("-", 2)[2] + "." + str(j)
            labels = list(groups.pop(key, []))
            if not labels:
                continue

            def split(match):
                if r",\quad" not in match[1]:
                    return match[0]
                expressions = match[1].split(r",\quad")
                return "，".join(blank("$" + term.strip() + "$", labels.pop(0)) for term in expressions)

            item["a"] = re.sub(r"\{\{\$([^$]+)\$\|[^{}]*}}", split, item["a"])
            if labels:
                raise ValueError((key, labels))
    if groups:
        raise ValueError(groups.keys())

# Keep the answer out of the permanent heading, which remains visible in blind mode.
HEADINGS = {
    "xy-politics-03-06": "实践与真理检验",
    "xy-politics-04-07": "劳动生产率与剩余价值",
    "xy-politics-06-04": "辩证法的规律与五对范畴",
    "xy-politics-06-07": "真理的条件、检验与发展",
    "xy-politics-13-07": "核心价值观、道德与社会治理",
    "xy-politics-14-01": "全球倡议、国际组织与中国机遇",
    "xy-circuit-handbook-16-01": "结点电压法与跨接电压源",
}


def prepare(deck):
    # Preserve the question shown in older notebooks before changing any row.
    old = {card["id"]: [it["q"] for it in card["blocks"][0]["items"]]
           for cards in deck.values() for card in cards}
    politics(deck["politics"])
    english(deck["english"])
    for subject in ("math", "circuit"):
        formulas(deck[subject], subject)

    redirects = {}
    for cards in deck.values():
        for card in cards:
            if card["id"] in HEADINGS:
                card["title"] = HEADINGS[card["id"]]
            block = card["blocks"][0]
            prefix = card["id"] + "::qa::0::"
            rows = []
            for j, item in enumerate(block["items"]):
                source = old[card["id"]][j]
                start = len(rows)
                rows.append(item)
                rows.extend(item.pop("_followups", []))
                if len(rows) != start + 1 or j != start or item["q"] != source:
                    redirects[prefix + str(j)] = {
                        "question": source, "targets": [prefix + str(t) for t in range(start, len(rows))]}
            for row in rows:
                if row.get("topic") in ("党的建设与自我革命", "中国稳定与机遇"):
                    row["topic"] = "党的建设" if row["topic"].startswith("党") else "中国市场与机遇"
                if "{{" not in row["a"] or not row["q"].strip():
                    raise ValueError(f"Missing reviewed answer: {card['id']} {row['q']}")
            block["items"] = rows
    return redirects
