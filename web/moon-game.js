(function(root){
  "use strict";
  const engine=root.MoonRun;
  const fmt=text=>root.Typeset.render(text);
  const button=(key,text,cls="")=>'<button type="button" class="'+cls+'" data-sail="'+key+'">'+text+'</button>';
  const bears=new Image();
  bears.src="lantern-bears.svg";
  const sky=document.createElement("canvas");
  sky.width=800;sky.height=960;
  function paintSky(index) {
    const g=sky.getContext("2d");
    g.setTransform(2,0,0,2,0,0);
    root.MoonArt.landscape(g,index);
  }
  function create({body,show,menu,score,shuffle,state,save,mark,pool,earn,haptic,closeSheet}) {
    let frame=0, controller=null, source, game, cards, index, current, risk, rescue, rescued,
      missed, dock, passed, tries, record, bonus, effects, ctx, ready, previous, paused;
    const find=sel=>body.querySelector(sel);
    function stop() {
      cancelAnimationFrame(frame);
      controller?.abort();
      controller=null;
      ctx=null;
    }
    function dispose() {
      stop();
      game=null;
      body.closest("#deckModal").classList.remove("moon-open");
    }
    function best(hard) {
      const n=state().prefs[hard?"surgeRecord":"ferryRecord"];
      return Number.isSafeInteger(n) && n>0 ? n : 0;
    }
    const back=()=>button("home","‹ 灯会","moon-sub");
    function page(html,nav=true) {
      stop();
      show('<div class="moon">'+(nav?'<div class="moon-row">'+back()+'<b>逐月飞舟</b><small>'+source.label.split(" · ")[0]+'</small></div>':"")+html+'</div>');
    }
    function intro(scope) {
      source=scope;
      body.closest("#deckModal").classList.add("moon-open");
      page('<div class="moon-intro"><b>逐月飞舟</b><p>穿过四段水路，送万家灯火入城。</p></div>'+
        '<div class="moon-brief"><b>左右滑动或点按水面，操控小熊的船。</b><p>红灯 20 分，金灯 60 分。每连收 5 盏加一倍，最高四倍，撞礁或卷入漩涡会断连。攒满五格点冲刺，穿过障碍收整排灯。</p>'+
        '<p>三次靠岸，先回想再核对。答对就能改装船，答错的题会回来。全程有一次答题续航。</p></div>'+
        '<div class="moon-pair">'+button("normal","月下漫游<small>四颗心 · 最高 "+best(false)+" 分</small>","moon-go")+
        button("hard","逆流竞速<small>三颗心 · 最高 "+best(true)+" 分</small>","moon-hard")+'</div>'+
        '<small>本局取自'+source.label+'。方向键也能掌舵，空格冲刺。</small>');
    }
    function start(hard) {
      game=engine.make(hard);
      game.buddy=score().buddy;
      cards=engine.syllabus(source,state(),root.QUICK_QUIZ,shuffle,pool);
      index=passed=tries=0; missed=[]; rescued=false;
      if(!cards.length) return page('<p>请换一组有回背题的知识卡。</p>');
      launch();
    }
    function render() {
      if(!ctx)return;
      root.MoonArt.draw(ctx,game,sky,bears,game.buddy,effects,document.documentElement.dataset.motion!=="full");
    }
    function launch(restore=false) {
      const s=game;
      if (!restore)engine.course(s);
      effects=[]; paused=false;
      page('<div class="moon-stage"><div class="moon-hud"><div><small>第 '+(s.stage+1)+' 渡 · '+engine.names[s.stage]+'</small>'+
        '<b class="moon-hp"></b></div><div><strong class="moon-points"></strong><small class="moon-chain"></small></div>'+
        button("pause","暂停","moon-sub")+'</div><div class="moon-distance"><i></i></div>'+
        '<div class="moon-play"><canvas width="800" height="960" aria-label="滑动或点按切换航道，收集花灯，避开礁石"></canvas>'+
        '<b class="moon-flash" role="status"></b></div>'+
        '<div class="moon-pad">'+button("left","◀ 左","moon-sub")+button("dash","蓄力","moon-go")+button("right","右 ▶","moon-sub")+'</div></div>',false);
      const canvas=find("canvas"), dash=find('[data-sail="dash"]');
      ctx=canvas.getContext("2d");
      ctx.setTransform(2,0,0,2,0,0);
      paintSky(s.stage);
      const life=find(".moon-hp"), points=find(".moon-points"), chain=find(".moon-chain"),
        bar=find(".moon-distance i"), flash=find(".moon-flash");
      let text="",until=0;
      function tell(value,duration=1.3){text=value;until=s.time+duration;}
      function set(node,value){ if(node.textContent!==value)node.textContent=value; }
      function hud() {
        set(life,"♥".repeat(s.life)+"♡".repeat(s.max-s.life));
        set(points,s.score+" 分");set(chain,s.chain+" 连灯");
        bar.style.transform="scaleX("+Math.min(1,s.elapsed/s.duration)+")";
        set(flash,s.time<until?text:"");
        const label=s.boost?"破浪中 "+Math.ceil(s.boost):s.fuel===5?"冲刺！":"蓄力 "+s.fuel+" / 5";
        set(dash,label);
        dash.disabled=s.boost>0||s.fuel<5;
      }
      function emit(type,n,x) {
        if(type==="hit"){haptic();tell("撞上了！短暂无敌",1);}
        else if(s.fuel===5 && !s.boost && s.time>=until)tell("能量满了，点冲刺",.8);
        effects.push({t:s.time,x,n});
      }
      function step(timestamp) {
        if(!ctx||paused)return;
        if(!previous)previous=timestamp;
        const dt=Math.min(.06,(timestamp-previous)/1000);
        previous=timestamp;
        if(ready>0)ready-=dt;
        else engine.tick(s,dt,emit);
        effects=effects.filter(f=>s.time-f.t<.7);
        render();hud();
        if(s.ended) {
          stop();
          if(!s.life) {
            if(rescued)return finish(false);
            rescued=true;return question(true);
          }
          if(s.stage===3)return finish(true);
          return question(false);
        }
        frame=requestAnimationFrame(step);
      }
      ready=restore ? .95 : .35; previous=0;
      tell(restore?"重新出发":s.stage===0?"滑动掌舵，追上红灯":s.stage===2?"当心移动的漩涡":s.stage===3?"最后一渡！":"灯火渐密，注意礁石",1.75);
      controller=new AbortController();
      // Remove controls explicitly, including on older WebViews without signal options.
      const listen=(target,type,fn)=>{
        target.addEventListener(type,fn);
        controller.signal.addEventListener("abort",()=>target.removeEventListener(type,fn));
      };
      let dragging=false;
      function steer(e){
        if(paused||!dragging)return;
        const rect=canvas.getBoundingClientRect();
        const x=(e.clientX-rect.left)/rect.width;
        s.target=Math.max(-2,Math.min(2,Math.round((x-.5)*400/72)));
      }
      listen(canvas,"pointerdown",e=>{
        if(e.isPrimary===false)return;
        dragging=true;canvas.setPointerCapture?.(e.pointerId);steer(e);
      });
      listen(canvas,"pointermove",steer);
      listen(canvas,"lostpointercapture",()=>{dragging=false;});
      listen(document,"visibilitychange",()=>{if(document.hidden)pause();});
      listen(root,"blur",pause);
      listen(document,"keydown",e=>{
        if (e.key==="ArrowLeft"||e.key==="ArrowRight"||e.code==="Space"||e.key==="p") {
          e.preventDefault();
          if(!e.repeat)act(e.code==="Space"?"dash":e.key==="p"?"pause":e.key==="ArrowLeft"?"left":"right");
        }
      });
      hud();render();frame=requestAnimationFrame(step);
    }
    function pause(){
      if(!ctx||paused)return;
      paused=true;
      const items=engine.powers.map(([name],i)=>game.skills[i]?name+" × "+game.skills[i]:"").filter(Boolean);
      page('<div class="moon-box"><h3>船已停稳</h3><p>'+engine.names[game.stage]+' · '+game.score+' 分</p><p>'+
        (items.length?fmt(items.join("　")):"点按或滑动选航道，满五格可冲刺。")+'</p>'+
        button("resume","继续航行","moon-go")+button("quit","提前靠岸结算","moon-sub")+'</div>',false);
    }
    function question(revive) {
      rescue=revive; risk=false;
      // A missed prompt returns after a reach of play, never as an instant retap.
      current=missed.shift()||cards[index++%cards.length];
      const q=current, strict=!!q.choices;
      dock='<div class="moon-row"><b>'+(rescue?"救援渡口 · 仅此一次":"第 "+(game.stage+1)+" 处渡口")+'</b><small>'+game.score+' 分 · 已停船</small></div>'+
        '<div class="moon-box"><small>'+fmt(q.title||q.card.title)+'</small><h3>'+fmt(q.prompt||q.item.q)+'</h3></div>';
      const challenge=strict&&!rescue&&game.life>1;
      page(dock+'<p>'+(rescue?"答对修复两颗心，从落水处续航。":"先在心里答一遍，再核对。答对可选一件改装。")+'</p>'+
        '<div class="moon-pair">'+button("reveal",strict?"看选项":"核对原卡","moon-go")+
        (challenge?button("stake","挑战双倍<small>答对多一次改装，答错扣一心</small>","moon-hard"):"")+'</div>',false);
    }
    function answers(stake) {
      const q=current; risk=stake;
      if(q.choices) {
        page(dock+'<p>'+(risk?"双倍挑战 · 答错扣一心":"选出正确答案")+'</p><div class="moon-options">'+
          shuffle([0,1,2,3]).map(i=>button("answer"+i,fmt(q.choices[i]))).join("")+'</div>',false);
      } else {
        const line=q.card.subject==="english"?root.StudyText.template(q.line,fmt):fmt(q.line);
        page(dock+'<div class="moon-box"><small>原卡答案 · 诚实自评</small><p>'+line+'</p>'+
          (q.item.explanation?'<p>'+fmt(q.item.explanation)+'</p>':"")+'</div>'+
          '<div class="moon-pair">'+button("answer1","还没想全")+button("answer0","完整背出","moon-go")+'</div>',false);
      }
    }
    function judge(ok){
      const q=current;
      tries++; bonus=0;
      let msg;
      if(ok) {
        passed++;
        const lamp=earn(q.id||q.card.id,4);
        game.score+=risk?200:100;
        if(rescue) {game.life=2;game.ended=false;game.safeFor=2;game.boost=0;}
        else bonus=risk?2:1;
        msg=(rescue?"救援成功":risk?"双倍挑战成功":"记住了！")+(lamp?" · "+lamp:"");
        save();
      } else {
        if(risk)game.life--;
        missed.push(q);
        msg=rescue?"这次先在岸边休息":(risk?"失去一颗心 · ":"")+"先记下这一题";
      }
      haptic();
      const detail=q.choices?'<p><b>正确答案　'+fmt(q.choices[0])+'</b></p><p>'+fmt(q.why)+'</p>':
        '<p>'+fmt(q.item.q)+'</p>'+button("tag",state().fuzzyItems[q.key]?"移出模糊本":"标模糊","moon-sub");
      page('<div class="moon-box"><h3>'+msg+'</h3>'+detail+'</div>'+
        button("forward",rescue?(ok?"继续航行":"查看结算"):bonus?"挑选改装":"前往下一渡","moon-go"),false);
    }
    function shop(){
      const choices=engine.powers.map(([name,first,second],i)=>{
        const level=game.skills[i];
        if(level>=2)return "";
        return button("take"+i,"<b>"+name+" · "+(level+1)+" 级</b><small>"+(level?second:first)+"</small>");
      }).join("");
      page('<div class="moon-row"><b>船坞 · 还可选 '+bonus+' 件</b><small>船身 '+game.life+' / '+game.max+'</small></div>'+
        '<p>下一渡 · '+engine.names[game.stage+1]+"　"+["水道收窄，留意连排礁石","漩涡会向内侧移动","水流更急，留好冲刺"][game.stage]+'</p>'+
        '<div class="moon-options moon-shop">'+choices+'</div>',false);
    }
    function finish(won) {
      stop();
      const s=game;
      if(won)s.score+=s.life*100;
      record=s.score>best(s.hard);
      if(record){state().prefs[s.hard?"surgeRecord":"ferryRecord"]=s.score;save();}
      const recap=missed.map(q=>'<details><summary>'+fmt(q.prompt||q.item.q)+'</summary><p>'+
        (q.choices?fmt(q.choices[0])+" · "+fmt(q.why):q.card.subject==="english"?root.StudyText.template(q.line,fmt):fmt(q.line))+'</p></details>').join("");
      page('<div class="moon-intro"><b>'+(won?"万灯归城":"暂泊 "+engine.names[s.stage])+'</b><p>'+s.score+' 分　'+(record?"刷新纪录！":"最佳 "+best(s.hard))+'</p></div>'+
        '<div class="moon-box"><h3>收灯 '+s.caught+'　最高连灯 '+s.best+'</h3><p>渡口答对或背出 '+passed+' / '+tries+
        (won?"　余心奖励 "+(s.life*100)+" 分":"")+'</p>'+
        (recap?"<b>点开核对，下一局优先重练</b>"+recap:"")+'</div><div class="moon-pair">'+button("close","回去背书")+button("again","再来一局","moon-go")+'</div>');
    }
    function act(cmd) {
      if(cmd==="home"){dispose();return menu();}
      if(cmd==="close")return closeSheet();
      if(cmd==="normal"||cmd==="hard")return start(cmd==="hard");
      if(!game)return;
      if(cmd==="pause")return pause();
      if(cmd==="resume")return launch(true);
      if(cmd==="quit")return finish(false);
      if(cmd==="again"){
        const retry=missed.slice();
        start(game.hard);cards=retry.concat(cards.filter(q=>!retry.some(m=>m.key?m.key===q.key:m.id===q.id)));
        return;
      }
      if(cmd==="left"||cmd==="right")game.target=Math.max(-2,Math.min(2,game.target+(cmd==="left"?-1:1)));
      if(cmd==="dash"&&engine.dash(game))haptic();
      if(cmd==="stake"||cmd==="reveal")return answers(cmd==="stake");
      if(cmd.startsWith("answer"))return judge(cmd==="answer0");
      if(cmd==="tag"){ mark(current);find('[data-sail="tag"]').textContent=state().fuzzyItems[current.key]?"移出模糊本":"标模糊"; }
      if(cmd.startsWith("take")) {engine.upgrade(game,Number(cmd.slice(4)));bonus--;haptic();}
      if(cmd.startsWith("take")||cmd==="forward"){
        if(rescue)return game.life?launch(true):finish(false);
        if(bonus)return shop();
        game.stage++;launch();
      }
    }
    body.addEventListener("click",e=>{
      const b=e.target.closest("[data-sail]");
      if (b && body.contains(b) && !b.disabled)act(b.dataset.sail);
    });
    return {intro,dispose};
  }
  root.MoonGame={create};
})(window);
