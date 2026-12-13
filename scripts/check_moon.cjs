// Reproducible course and recall tests. Run with node scripts/check_moon.cjs.
const assert = require("node:assert/strict");
global.window=global;
global.StudyText=require("../web/study-text.js").StudyText;
require("../web/lantern.js");
require("../web/moon-run.js");
require("../web/data/quiz.js");
const engine=MoonRun;
let seed=1701;
const random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
let runs=0;
for(const hard of [false,true])for(let stage=0;stage<4;stage++) {
  for(let k=0;k<120;k++) {
    const game=engine.make(hard);
    game.stage=stage;
    engine.course(game,random);
    const path=game.rows.filter(r=>r.kind==="light");
    let row=0;
    const dt=1/[18,30,60,120][k%4];
    for(let n=0;!game.ended && n<4000;n++) {
      const next=path[row];
      if(next && next.at-game.elapsed<.43)game.target=next.lane;
      engine.tick(game,dt,()=>{});
      if(next?.done)row++;
    }
    assert(game.ended && game.life===game.max);
    assert.equal(game.caught,path.length);
    assert.equal(game.fuel,5);
    assert(game.best===game.caught);
    runs++;
  }
}
const s=engine.course(engine.make(false),random);
assert.equal(engine.dash(s),false);
engine.upgrade(s,2);
assert(engine.dash(s));
assert.equal(engine.dash(s),false);
s.rows=[{kind:"rock",at:.01,drift:0,lane:0},{kind:"gold",at:.01,drift:0,lane:-2}];
engine.tick(s,.02,()=>{});
assert.equal(s.life,4);assert.equal(s.score,60);
s.boost=0;s.rows=[{kind:"rock",at:.04,drift:0,lane:0}];engine.tick(s,.05,()=>{});
assert.equal(s.life,3);assert.equal(s.chain,0);
engine.upgrade(s,1);assert.equal(s.life,5);
engine.upgrade(s,3);engine.upgrade(s,0);s.rows=[{kind:"light",at:.1,drift:0,lane:1}];
engine.tick(s,.05,()=>{});assert.equal(s.score,90);
let count=0,quiz=0;
for(const sub of ["politics","math","english","circuit"]) {
  require("../web/data/"+sub+".js");
  const cards=window[sub.toUpperCase()+"_DATA"].cards;
  const state={fuzzyItems:{},status:{},quizResults:{}};
  const deal=(source)=>engine.syllabus(source,state,QUICK_QUIZ,a=>a.slice(),Lantern.questions);
  for(const card of cards) {
    const [first]=deal({cards:[card],current:card.id});
    assert.equal(first.id||first.card.id,card.id);
    if(first.choices)quiz++;
    else assert(first.line && first.item.q);
    count++;
  }
  const weak=cards.at(-1);
  state.status[weak.id]="weak";
  const [first]=deal({cards});
  assert.equal(first.id||first.card.id,weak.id);
}
assert.equal(quiz,48);
console.log({courses:runs,eligible:count,quiz});
