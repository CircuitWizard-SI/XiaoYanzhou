const assert = require("node:assert/strict");
global.window=global;
global.katex=require("../web/vendor/katex/katex.min.js");
global.StudyText=require("../web/study-text.js").StudyText;
require("../web/typeset.js");
require("../web/lantern.js");
require("../web/moon-run.js");
for(const n of ['politics','english','quiz','wordbook','library','shanhe_conferences'])require("../web/data/"+n+".js");
require("../web/words.js");
const {SpacedReview}=require("../web/spaced-review.js");
const {ExamStudy}=require("../web/exam-study.js");
const p=require("../web/progress-import.js");
Object.assign(p,{WordStudy,SpacedReview,ExamStudy,QUICK_QUIZ});
const ids=new Map(),phases={};
const stable=v=>JSON.stringify(v);
let blanks=0,lanternCount=0;
function format(text) {
 if(typeof text!=="string")return;
 assert(!/katex-error|tex-error/.test(Typeset.render(text,true)),text);
}
for(const [subject,d] of [["politics",POLITICS_DATA],["english",ENGLISH_DATA]]){
 for(const c of d.cards){
  assert(["夯", "顶级", "人上人", "NPC", "拉完了"].includes(c.assessment), c.id);
  assert.equal(c.subject,subject);assert(!ids.has(c.id));ids.set(c.id,c);
  format(c.title);format(c.prompt);
  if (c.module==="eng27_upgrade") {
   assert(["夯","顶级"].includes(c.assessment),c.id);
   const row=c.blocks[0].items[0];
   format(row.template);
   assert(row.template?.includes("[") && row.template?.includes("]"),c.id);
  }
  const book=SPRINT_LIBRARY.find(x=>x.id===c.sourcePdf.id);
  assert(book&&c.sourcePdf.page>0&&c.sourcePdf.page<=book.pages,c.id);
  for(const b of c.blocks)for(const q of b.items){
   format(q.q);format(q.a);
   const markers=StudyText.blanks(q.a);
   assert(markers.length>0,c.id);
   for(const {answer,cue} of markers){format(answer);format(cue);}
   blanks+=markers.length;
  }
  const prompts=Lantern.questions(c);
  assert(prompts.some(q=>q.slots.length || q.pieces.length),c.id);
  for(const q of prompts){
   if(q.pieces.length)assert.equal(q.pieces.join(""),q.line);
   for(const{before,target,after}of q.slots)assert.equal((before+target+after).replace(/\s/g,""),q.line.replace(/\s/g,""));
  }
  lanternCount++;
 }
}
assert.equal(new Set(QUICK_QUIZ.map(q=>q[0])).size,QUICK_QUIZ.length);
for(const [id,q,o,a] of QUICK_QUIZ){
 assert(ids.has(id)&&o.length===4&&new Set(o).size===4,id);
 [q,...o,a].forEach(format);
}
assert(WORD_BOOK.core.every(WordStudy.valid));
assert(WORD_BOOK.core.includes("observation"));
assert.equal(Object.keys(WORD_BOOK.entries).length,310);
for(const f of Object.values(WORD_BOOK.entries))assert(f[0].length&&Object.keys(f[1]).every(y=>y>=2017&&y<=2026));
const id=POLITICS_DATA.cards[0].id;
const data={status:{[id]:"weak"},quizResults:{[QUICK_QUIZ[0][0]]:true}};
const result=p.ProgressImport.merge({prefs:{}},p.ProgressImport.parse(stable(data),ids,[],()=>{},1));
assert.equal(result.progress.status[id],"weak");
assert.equal(result.progress.quizResults[QUICK_QUIZ[0][0]],true);
console.log({cards:ids.size,blanks,quiz:QUICK_QUIZ.length,lanternCount,words:WORD_BOOK.core.length,meets:SHANHE_CONFERENCES.stations.length});

