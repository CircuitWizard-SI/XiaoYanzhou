"""Add reviewed material questions after IDs and old progress mappings are frozen."""
from recall_design import ROOT, answer_line

MODULES = {
    "pol_xiao4_cases": ("肖四马原 · 四套八问", "每套两问，先辨原理，再结合材料作答。", "pol_xiao4"),
    "pol_sprint_essays": ("分析题 · 五组双问", "第 34 至 38 题自拟预测，练习审题和分点作答。", "pol_sprint"),
    "pol_sprint_choices": ("选择题 · 易混辨析", "马原、史纲、综合各 14 问，按题干辨关键词。", "pol_sprint"),
}
KINDS = {"case": ("pol_xiao4_cases", "肖四马原 · 必背"),
         "essay": ("pol_sprint_essays", "自拟预测"),
         "choice": ("pol_sprint_choices", "考前辨析")}


def extend(cards):
    text = (ROOT / "sprint.txt").read_text(encoding="utf8")
    for group in text.strip().split("# ")[1:]:
        header, *questions = group.strip().split("\n? ")
        info, _, context = header.partition("\n> ")
        key, page, sub, title = info.split(" ", 3)
        kind, number = key.split("-")
        module, badge = KINDS[kind]
        page = int(page)
        if kind == "essay":
            sub = f"第 {number} 题 · {sub}"
        items = []
        for question in questions:
            q, *lines = question.splitlines()
            answer = "\n".join(answer_line(line) for line in lines)
            ref = "据提纲第 5 页设问改写" if kind == "case" else f"{badge} · 相关提纲第 {page} 页"
            item = dict(q=q, a=answer, reference=ref)
            if context:
                item["context"] = context
            items.append(item)
        cards.append(dict(id="xy-politics-sprint-" + key, subject="politics", module=module,
                          book=MODULES[module][2], sub=sub, title=title, badge="必背" if kind == "case" else badge,
                          sourcePage=page, sourcePdf=dict(id="politics-english", page=page),
                          tags=[badge, sub], blocks=[dict(type="point", stage="recall",
                                                        label="分点回背", hideAll=True, items=items)]))
