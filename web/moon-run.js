// Four short reaches linked by recall stops. Coordinates are in lanes and seconds,
// independent of the display size and frame rate.
(function (root) {
  "use strict";
  const names = ["桃花汀", "青玉峡", "流萤渡", "天河潮"];
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const powers = [
    ["引星铃", "吸取邻道星灯", "扩大吸力，兼收两侧星灯"],
    ["锦鲤舟", "上限加一，修复两颗心", "再加一格，修复两颗心"],
    ["风火轮", "满蓄力，冲刺延长一秒", "满蓄力，再延长一秒"],
    ["聚宝帆", "每盏多得五成分数", "每盏获得双倍分数"],
  ];
  function make(hard) {
    return {hard, stage:0, life:hard?3:4, max:hard?3:4, fuel:3, score:0, chain:0, best:0,
      caught:0, skills:[0,0,0,0], time:0};
  }
  function upgrade(s,i) {
    if (s.skills[i] >= 2) return;
    s.skills[i]++;
    if (i===1) s.life=Math.min(++s.max,s.life+2);
    if (i===2) s.fuel=5;
  }
  function course(s, random=Math.random) {
    const pace=(s.hard ? .84 : 1)-s.stage*.075;
    const count=11+s.stage*4;
    let safe=0;
    Object.assign(s,{rows:[], x:0, target:0, elapsed:0, boost:0, safeFor:0, duration:3+pace*count, ended:false});
    for (let i=0;i<count;i++) {
      // Every row has a reachable, non-moving gap. A second line of rarer
      // lanterns on the opposite bank tempts the player off the easy path.
      safe=clamp(safe+(random()<.18 ? 0 : random()<.5 ? -1 : 1),-2,2);
      const lanes=[-2,-1,0,1,2].filter(n=>n!==safe);
      const add=(kind,lane,drift=0) => s.rows.push({kind,lane,x:lane,drift,at:2.5+i*pace});
      add("light",safe);
      if (i%4===2) {
        const edge=safe<=0?2:-2;
        add("gold",edge);
        lanes.splice(lanes.indexOf(edge),1);
      }
      const hazards = Math.min(lanes.length,1+Number(i>=2 && (s.stage>=1||i%3===0))+Number((s.stage===3||s.hard)&&i%3!==1));
      for(let j=0;j<hazards;j++) {
        const lane=lanes.splice(Math.floor(random()*lanes.length),1)[0];
        const turns = s.stage>=2 && Math.abs(lane-safe)>1 && (i+j)%3===1;
        add(turns?"eddy":"rock",lane,turns ? Math.sign(safe-lane) : 0);
      }
    }
    return s;
  }
  function dash(s) {
    if (s.ended || s.fuel<5 || s.boost>0) return false;
    s.boost=2.4+s.skills[2]; s.fuel=0; return true;
  }
  function tick(s,dt,emit) {
    if(s.ended) return;
    s.time+=dt;
    s.boost=Math.max(0,s.boost-dt);
    s.safeFor=Math.max(0,s.safeFor-dt);
    s.elapsed+=dt*(s.boost>0?1.5:1);
    s.x+=clamp(s.target-s.x,-6*dt,6*dt);
    const crossed=[];
    for (const row of s.rows) {
      const left=row.at-s.elapsed;
      if (row.done || left>2.6) continue;
      row.x=row.lane+row.drift*(.5+.5*Math.cos(left*4));
      if (left<=0) { row.done=true; crossed.push(row); }
    }
    for (const obj of crossed) {
      const dist=Math.abs(obj.x-s.x);
      if (obj.kind==="light" || obj.kind==="gold") {
        if (dist > (s.boost>0?5:.56+s.skills[0]*.76)) continue;
        s.caught++; s.chain++; s.best=Math.max(s.best,s.chain);
        if (!s.boost) s.fuel=Math.min(5,s.fuel+1);
        const n=(obj.kind==="gold"?60:20)*(1+s.skills[3]*.5)*(1+Math.min(3,Math.floor(s.chain/5)));
        s.score+=n; emit("score",n,obj.x);
      } else if (dist<.59 && !s.safeFor && !s.boost) {
        s.life--; s.safeFor=1.12; s.chain=0;
        emit("hit",0,obj.x);
      }
    }
    if(s.life<=0 || s.elapsed>=s.duration) s.ended=true;
  }
  // A reviewed quiz has an objective key. Other cards use honest recall,
  // with no artificial distractors or automatic changes to mastery.
  function syllabus(source, state, quiz, shuffle, pool) {
    const tasks=[];
    const graded=new Map(quiz.map(a=>[a[0],a]));
    const marked=new Set(Object.values(state.fuzzyItems).map(m=>m.cardId));
    function weight(c) {
      if (source.current===c.id) return 0;
      if (state.quizResults[c.id]===false || marked.has(c.id) || ["weak","fuzzy"].includes(state.status[c.id])) return 1;
      if (source.current) return 2;
      return graded.has(c.id) ? 2 : 3;
    }
    const ordered=shuffle(source.cards).sort((a,b)=>weight(a)-weight(b));
    const reserve=[];
    for(const c of ordered) {
      const local=shuffle(pool(c)).sort((a,b)=>Number(!!state.fuzzyItems[b.key])-Number(!!state.fuzzyItems[a.key]));
      const question=graded.get(c.id);
      if (question && !state.fuzzyItems[local[0]?.key]) {
        const [id,prompt,choices,why]=question;
        tasks.push({id,prompt,choices,why,title:c.title});
      } else if (local.length) tasks.push(local.shift());
      reserve.push(...local);
      if (tasks.length>=6) break;
    }
    return tasks.concat(reserve);
  }
  root.MoonRun={make,upgrade,course,dash,tick,syllabus,names,powers};
})(window);
