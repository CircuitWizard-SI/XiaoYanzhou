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
