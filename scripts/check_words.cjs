const assert = require("node:assert/strict");
global.window = global;
require("../web/data/wordbook.js");
require("../web/words.js");
const {SpacedReview} = require("../web/spaced-review.js");
Object.assign(require("../web/progress-import.js"), {SpacedReview, WordStudy, ...require("../web/exam-study.js")});
const {ProgressImport} = require("../web/progress-import.js");
const years = new Set();
const tiers = new Set();
assert.equal(new Set(WORD_BOOK.core).size,319);
for(const word of Object.keys(WORD_BOOK.entries)) {
  assert(WordStudy.valid(word));
  const {meaning,stats,hits,forms,tier} = WordStudy.info(word);
  assert(/^[一-鿿；、…]+$/.test(meaning),word);
  assert(forms.every(f=>/^[a-z]+$/.test(f)));
  for(const [year,[n,m]] of Object.entries(stats)) {
    assert(year>=2010 && year<=2026 && n>0 && m>=0 && m<=n);
    if(m) years.add(year);
  }
  if (WORD_BOOK.core.includes(word)) {
    assert(hits>0,word);
    tiers.add(tier);
  }
}
assert.equal(years.size,17);
assert.equal(tiers.size,5);
assert.deepEqual(WordStudy.info("influence").stats[2026],[4,4]);
const weak = SpacedReview.grade(null,"weak","2026-12-13");
const example = { wordPages:{influence:3,abc123:0}, wordStars:{influence:true}, wordReviews:{influence:weak,idea:{grade:"lost"}} };
const parsed = ProgressImport.parse(JSON.stringify(example),new Map(),[],()=>{},1);
const merged = ProgressImport.merge({prefs:{}},parsed);
assert.equal(merged.skipped,2);
assert.deepEqual(merged.progress.wordPages,{influence:3});
assert.deepEqual(merged.progress.wordReviews,{influence:weak});
assert.equal(merged.changes.wordStars,1);
assert.equal(ProgressImport.merge(merged.progress,parsed).changes.wordReviews,0);
console.log({core:WORD_BOOK.core.length,dictionary:Object.keys(WORD_BOOK.entries).length,years:years.size});
