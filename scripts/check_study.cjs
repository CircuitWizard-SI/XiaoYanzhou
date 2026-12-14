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

// Both games must retain the exact reviewed answer and complete TeX tokens.
// A card containing only a single formula can still participate in flower lanterns.
require("../web/lantern.js");
let guessCards = 0, sentenceCards = 0;
for (const card of cards.values()) {
  const questions = Lantern.questions(card);
  if (questions.some(q=>q.slots.length)) guessCards++;
  if (questions.some(q=>q.pieces.length)) sentenceCards++;
  for (const q of questions) {
    if (q.pieces.length) {
      assert.equal(q.pieces.join(""),q.line);
      assert(q.pieces.length >= 2 && q.pieces.length <= 5);
      for (const piece of q.pieces) {
        check(piece);
        if (card.subject === "english") checkSlots(piece);
      }
    }
    for (const {before, target, after} of q.slots) {
      assert.equal((before+target+after).replace(/\s/g,""),q.line.replace(/\s/g,""));
      for (const part of [before,target,after]) {
        check(part);
        if (card.subject === "english") checkSlots(part);
      }
    }
  }
}
assert.equal(guessCards,cards.size);
assert(sentenceCards >= 307);
const sampleLog = { "2026-12-13:xy-politics-03-07":7,"2026-12-12:xy-math-03-01":1 };
assert.deepEqual(Lantern.counts(sampleLog,"2026-12-13"), { total:4, today:3, unlocked:3 });
assert.equal(Lantern.counts(sampleLog,"2026-12-14").today,0);
console.log({ guessCards, sentenceCards });

// A backup of a quiz on one device and a grade on another can both contribute.
const imports = require("../web/progress-import.js");
imports.SpacedReview = require("../web/spaced-review.js").SpacedReview;
imports.ExamStudy = require("../web/exam-study.js").ExamStudy;
const recordKey = "2026-12-13:xy-politics-03-07";
const incoming = imports.ProgressImport.parse(JSON.stringify({lanterns: {
  [recordKey]:6, "2026-02-31:xy-politics-03-07":1, "2026-12-13:invalid":1, "2026-12-12:xy-politics-03-07":8
}}), cards, [], () => {}, 3);
assert.equal(incoming.skipped,3);
const combined = imports.ProgressImport.merge({prefs:{}, lanterns:{[recordKey]:1}},incoming);
assert.deepEqual(combined.progress.lanterns,{[recordKey]:7});
assert.equal(imports.ProgressImport.merge(combined.progress,incoming).changes.lanterns,0);

// Audit what the learner can see before the first tap, including title and topic.
// A complete answer echoed in the prompt, a clue or the unmasked prose defeats recall.
let rows = 0, fields = 0;
for (const card of cards.values()) {
  for (const item of card.blocks[0].items) {
    const where = card.id + " " + item.q;
    const blanks = StudyText.blanks(item.a);
    rows++;
    fields += blanks.length;
    assert(blanks.length && item.q.trim(), where);
    let visible = item.a;
    for (const field of [...blanks].reverse()) {
      visible = visible.slice(0, field.from) + "□" + visible.slice(field.end);
    }
    assert(!visible.includes("{{"), where);
    const prompts = [card.title, item.topic, item.q, visible, ...blanks.map(f => f.cue)].filter(Boolean);
    for (const {answer, cue} of blanks) {
      assert(cue && !/^(回忆要点|升级表达)$/.test(cue), where);
      assert(!answer.includes("\n"), where);
      if (answer.length > 1) assert(!prompts.some(p => p.includes(answer)), where + " → " + answer);
    }
    if (card.module === "eng_upgrades") {
      const [example, template] = item.a.split("\n通用模板：");
      assert(StudyText.blanks(example).length && StudyText.blanks(template).length, where);
    }
  }
}
console.log({recallQuestions: rows, blanks: fields});

// The entire label stays in the stem and outside the blank in the answer.
const development = cards.get("xy-politics-11-11").blocks[0].items;
const pairs = [
  [["主体", "国内大循环"], ["关系", "国内国际双循环相互促进"]],
  [["基本立足点", "满足国内需求"], ["战略基点", "扩大内需"], ["主线", "供给侧结构性改革"]],
  [["最本质特征", "高水平自立自强"], ["关键", "经济循环畅通无阻"], ["战略支撑", "科技自立自强"]]
];
assert.equal(development.length, pairs.length);
for (const [i, item] of development.entries()) {
  const lines = item.a.split("\n");
  assert.equal(lines.length, pairs[i].length);
  pairs[i].forEach(([label, value], j) => {
    assert(item.q.includes(label), item.q);
    assert(lines[j].split("{{")[0].includes(label), lines[j]);
    assert.deepEqual(StudyText.blanks(lines[j]).map(b => b.answer), [value]);
  });
}

// Exercise migration, including a split followed by a renumbered question.
const {migrateStudyMarks} = require("../web/legacy-marks.js");
const layout = POLITICS_DATA.legacyProgress;
const migrated = {markLayoutVersion: 3, fuzzyItems: {}};
const targets = new Set();
for (const [key, split] of Object.entries(layout.splitQuestions)) {
  const cardId = key.split("::")[0];
  for (const target of split.targets) {
    assert(!targets.has(target), target);
    assert(target.startsWith(cardId + "::qa::0::"), target);
    targets.add(target);
  }
  migrated.fuzzyItems[key] = {cardId, key, ts: 123, q: split.question};
}
assert(migrateStudyMarks(migrated, cards, layout, StudyText.plain));
assert.deepEqual(new Set(Object.keys(migrated.fuzzyItems)), targets);
assert(!migrateStudyMarks(migrated, cards, layout, StudyText.plain));
for (const [j, item] of development.entries()) {
  assert.equal(migrated.fuzzyItems["xy-politics-11-11::qa::0::"+j].q, item.q);
}

// The sprint reuses the original principle cards, including their mark keys.
const sprint = POLITICS_DATA.cards.filter(c => ["pol_xiao4","pol_sprint"].includes(c.book));
assert.equal(sprint.length,33);
for (const [module,book,size,questions] of [
  ["pol_xiao4_cases","pol_xiao4",4,8], ["pol_xiao4_topics","pol_xiao4",15,40],
  ["pol_sprint_essays","pol_sprint",5,10], ["pol_sprint_choices","pol_sprint",9,42]
]) {
  const group = sprint.filter(c=>c.module===module);
  assert.equal(group.length,size);
  assert(group.every(c=>c.book===book && c.blocks[0].stage==="recall"));
  assert.equal(group.flatMap(c=>c.blocks[0].items).length,questions);
}
const cases = sprint.filter(c=>c.module==="pol_xiao4_cases").flatMap(c=>c.blocks[0].items);
for(const [i,terms] of [
  ["普遍性与特殊性","具体问题具体分析"],["系统思维","社会变革的决定力量"],
  ["尊重客观规律","认识和利用规律"],["实践创新","理论创新","检验认识真理性的唯一标准"],
  ["人与自然关系失衡","物质变换"],["普遍性","条件性","突破常规"],
  ["双刃剑","真理尺度","价值尺度"],["斗争性","同一性","联系、发展、全面"]
].entries()) for(const term of terms) assert(plainAnswer(cases[i]).includes(term),term);
