// Run with Node.js. Uses the same math engine and the same assets as the offline app.
const assert = require("node:assert/strict");
global.window = global;
global.katex = require("../web/vendor/katex/katex.min.js");
global.StudyText = require("../web/study-text.js").StudyText;
require("../web/typeset.js");
require("../web/data/quiz.js");

let slots = 0, expressions = 0;
const cards = new Map();
const subjects = ["politics", "english", "math", "circuit"];
function check(value) {
  if (!value || typeof value !== "string") return;
  const html = Typeset.render(value, true);
  assert(!/tex-error|katex-error/.test(html), value);
  StudyText.math(value, s => {
    assert(!/\$|\\\[|\\\]/.test(s), value);
    return "";
  }, () => { expressions++; return ""; });
}

function checkSlots(text) {
  const render = part => {
    let offset = 0, result = "";
    for (const field of StudyText.blanks(part)) {
      result += part.slice(offset, field.from) + StudyText.template(field.answer, s => s);
      offset = field.end;
    }
    return result + part.slice(offset);
  };
  const rendered = StudyText.template(text, render);
  const count = (rendered.match(/class="replace-slot"/g) || []).length;
  assert.equal(count, (text.match(/\[/g) || []).length, text);
  assert(!/[\[\]{}]/.test(rendered), text);
  slots += count;
}

for (const subject of subjects) {
  require("../web/data/" + subject + ".js");
  const data = global[subject.toUpperCase() + "_DATA"];
  for (const card of data.cards) {
    assert(!cards.has(card.id), card.id);
    cards.set(card.id, card);
    [card.title, card.sub, card.prompt].forEach(check);
    for (const block of card.blocks) {
      [block.text, block.label].forEach(check);
      for (const item of block.items || []) {
        [item.q, item.a, item.topic, item.context, item.explanation, item.reference].forEach(check);
        for (const blank of StudyText.blanks(item.a)) {
          check(blank.answer);
          check(blank.cue);
        }
        if (subject === "english") checkSlots(item.a);
      }
    }
  }
  assert.equal(QUICK_QUIZ.filter(([id]) => cards.get(id)?.subject === subject).length, 12);
}
assert.equal(new Set(QUICK_QUIZ.map(q => q[0])).size, QUICK_QUIZ.length);
for (const [id, question, choices, explanation] of QUICK_QUIZ) {
  assert(cards.get(id)?.sourcePdf, id);
  assert.equal(choices.length, 4);
  assert.equal(new Set(choices).size, 4);
  [question, ...choices, explanation].forEach(check);
}
assert(!Typeset.render("a <img src=x>").includes("<img"));
assert(Typeset.render("family’s").includes("tex-word"));
assert.equal((Typeset.render("A 与 B，sin x").match(/class="katex"/g) || []).length, 3);
console.log({ cards: cards.size, questions: QUICK_QUIZ.length, slots, expressionsChecked: expressions });

// The handbook uses both red and black image crosses. Never put the marked
// alternatives in a recall blank, even when an older PDF treats them as facts.
const recall = (key, index = 0) => cards.get("xy-politics-" + key).blocks[0].items[index];
const plainAnswer = item => item.a.replace(/\{\{([^|{}]+)\|[^{}]+\}\}/g, "$1").replace(/\s/g, "");
assert.deepEqual(StudyText.blanks(recall("03-07").a).map(b => b.answer),
  ["从自然界中分化出人类社会", "从客观世界中分化出主观世界"]);
for (const [key, index, expected] of [
  ["03-09", 0, /人类社会发展的一般规律寓于资本主义社会的特殊运行规律/],
  ["03-14", 0, /私人股份资本所有制的特点是资本占有主体多元化.*所有权与控制权相分离/],
  ["04-01", 0, /工资的本质是劳动力的价值或价格/],
  ["04-06", 0, /自发调节社会收入的分配/],
  ["04-09", 0, /生产价格仍随商品价值.*不一定相等/],
  ["07-01", 1, /19世纪70至80年代.*边疆危机/],
  ["07-02", 0, /郑观应.*君民共主/],
  ["08-01", 3, /发展进步势力，争取中间势力，孤立顽固势力/],
  ["08-04", 2, /1953至1957年.*重工业/],
  ["08-05", 1, /和平赎买.*国家资本主义/],
  ["09-01", 0, /限制富农/],
  ["09-01", 3, /对地主也分给一份土地/],
  ["09-04", 2, /毛泽东思想.*中国革命和建设.*中国特色社会主义理论体系.*改革开放以来/],
  ["09-04", 3, /初步形成.*1938年.*六届六中全会.*改革开放从一开始就具有明确的社会主义方向/],
]) {
  const item = recall(key, index);
  assert.match(plainAnswer(item), expected, key);
  assert.match(item.reference, /《一页纸》/);
}
const politicsAnswers = POLITICS_DATA.cards.flatMap(c => c.blocks.flatMap(b => b.items || [])).map(plainAnswer);
for (const [id,, choices] of QUICK_QUIZ) if (id.startsWith("xy-politics-")) politicsAnswers.push(choices[0]);
for (const text of politicsAnswers) {
  assert.doesNotMatch(text, /虚拟世界|反过来错|【误】|[✓✗❌]|一开始就坚持.*原则|一开始就明确提出|依靠中间势力|地主不分田|不再对地主分配土地|工资远小于|工资是劳动的价值|生产价格不再随|1952年左右.*工业化/);
}
