// The original cloze boundaries are the answer key. Never generate facts or
// break the inside of a KaTeX expression when shuffling a sentence.
(function (root) {
  "use strict";
  const { blanks, math, plain } = root.StudyText;
  const modes = { pick: "花灯猜词", build: "拼句成舟" };
  const buddies = ["团团", "桃花酥", "青竹君", "小橘灯", "荷包蛋", "书小生", "桂花兔", "醒狮仔"];
  const costs = [0, 1, 3, 6, 10, 16, 24, 36];
  function splitLine(text) {
    const atoms = [];
    // Attach punctuation to the piece it belongs to. Keep all spaces for reconstruction.
    math(text, segment => {
      for (const s of segment.match(/\[[^\]\n]+\]|[^，。！？、；：\s\[]+|[，。！？、；：\s]+|\[/gu) || []) {
        if (/^[，。！？、；：\s]/.test(s) && atoms.length) atoms[atoms.length - 1] += s;
        else atoms.push(s);
      }
      return "";
    }, (expr, display) => {
      atoms.push(display ? "\\[" + expr + "\\]" : "$" + expr + "$");
      return "";
    });
    if (atoms.length < 2) return [];
    const pieces = [];
    // Group short words so the tray fits on a phone.
    const size = Math.min(5, Math.max(3, Math.ceil(atoms.length / 3)), atoms.length);
    for (let i = 0; i < size; i++) {
      const part = atoms.slice(Math.floor(i * atoms.length / size), Math.floor((i+1) * atoms.length / size)).join("");
      if (!part.trim() || /^[\s，。！？、；：,.（）()]+$/.test(part)) return [];
      pieces.push(part);
    }
    return new Set(pieces.map(s => s.trim())).size === pieces.length ? pieces : [];
  }

  function questions(card) {
    const list = [];
    card.blocks.forEach((block, bi) => {
      if (block.type === "mnemonic" && card.module !== "pol_mnemonics") return;
      (block.items || []).forEach((item, qi) => {
        const raw = item.a.split("\n通用模板：")[0].trim();
        const line = plain(raw);
        if (!line || /\{\{|\}\}/.test(line.replace(/\$[^$]+\$/g, ""))) return;
        const slots = [];
        for (const b of blanks(raw)) {
          const before = plain(raw.slice(0, b.from)), after = plain(raw.slice(b.end));
          const target = plain(b.answer).trim();
          if (card.subject === "english" && [before, after, target].some(part =>
              /[\[\]]/.test(part.replace(/\[.*?\]/g, "")))) continue;
          if (!target || target.length > 110 || (before + after).includes(target) || target.includes("\n")) continue;
          slots.push({before, after, target, cue:b.cue});
        }
        list.push({card, item, key:card.id+"::qa::"+bi+"::"+qi, qi, line, slots,
          pieces:line.length <= 230 ? splitLine(line) : []});
      });
    });
    return list;
  }

  // One bit per activity per card and local day. Idempotent across devices.
  function counts(log, day) {
    let total = 0, today = 0;
    for (const [key, bits] of Object.entries(log)) {
      const stars = (bits & 1) + ((bits >> 1) & 1) + ((bits >> 2) & 1);
      total += stars;
      if (key.startsWith(day + ":")) today += stars;
    }
    return { total, today, unlocked: costs.filter(n => n <= total).length };
  }

  function create({state, scope, cards, day, save, openSheet, closeSheet, shuffle, mark, haptic}) {
    const $ = id => document.getElementById(id);
    const body = $("deckModalBody"), home = $("lanternHome"), study = $("lanternStudy");
    const fmt = value => root.Typeset.render(value);
    const cache = new Map();
    function pool(c) {
      if (!cache.has(c.id)) cache.set(c.id, questions(c));
      return cache.get(c.id);
    }
    function score() {
      const result = counts(state().lanterns, day());
      const index = state().prefs.lanternBear;
      result.buddy = Number.isInteger(index) && index >= 0 && index < result.unlocked ? index : 0;
      return result;
    }
    let round, source, mode, active, turn, chosen, note, hinted, checked, streak, hits, gained, initial;
    const bear = i => '<span class="lf-bear" aria-hidden="true" style="--bear:'+i+'"></span>';
    function lights(count) {
      return '<span class="lf-lights" aria-hidden="true">'+[0,1,2,3,4].map(i =>
        '<i class="'+(i < count ? 'lit' : '')+'" style="--i:'+i+'"></i>').join("")+'</span>';
    }
    function update() {
      const s = score();
      home.innerHTML = bear(s.buddy)+'<span><b>小熊灯会</b><small>逐月飞舟 · 开船闯关</small></span>'+
        '<span class="lf-meter">'+lights(s.today)+'<small>今日点亮 '+s.today+' 盏</small></span><span aria-hidden="true">›</span>';
      study.innerHTML = bear(s.buddy)+'<b>'+s.today+'</b>';
      study.setAttribute("aria-label", "小熊灯会，今日点亮 "+s.today+" 盏，玩本组卡片");
    }
    function earn(id, bit, date = day()) {
      const log = state().lanterns, key = date+":"+id;
      if (log[key] & bit) return "";
      log[key] = (log[key] || 0) | bit;
      const s = score();
      update();
      if (bit === 1) root.YanzhouMotion.burst(study, "success");
      const next = costs.indexOf(s.total);
      return next > 0 ? "解锁「"+buddies[next]+"」" : s.today === 5 ? "五灯齐亮！" : "花灯 +1";
    }
    function undo(id, date) {
      const log = state().lanterns, key = date+":"+id;
      log[key] &= ~1;
      if (!log[key]) delete log[key];
      update();
    }
    function show(html, reset = true) {
      const top = body.scrollTop;
      const focus = body.contains(document.activeElement);
      body.innerHTML = '<section class="lf" tabindex="-1">'+html+'</section>';
      if (focus) body.firstElementChild.focus({preventScroll:true});
      body.scrollTop = reset ? 0 : top;
    }
    const btn = (key, label, cls = "") => '<button type="button" class="'+cls+'" data-lf="'+key+'">'+label+'</button>';
    const scene = (s, message) => '<div class="lf-scene"><span class="lf-boat">'+bear(s.buddy)+'</span><div>'+
      '<strong>'+message+'</strong>'+lights(s.today)+'<small>今日 '+s.today+' 盏　累计 '+s.total+' 盏</small></div></div>';
    const voyage = root.MoonGame.create({body,show,menu,score,shuffle,state,save,mark,pool,earn,haptic,closeSheet});
    function menu(keepPosition = false) {
      round = null;
      const s = score();
      const message = s.today >= 5 ? "五灯齐亮，今晚真美！" : buddies[s.buddy]+"陪你点花灯";
      show(btn("sail",'<span>掌舵闯关　·　四段航道</span><strong>逐月飞舟 ›</strong><small>躲礁收灯，靠岸答题改装</small>',"moon-ticket")+
        '<div class="lf-row"><b>'+message+'</b><small>累计 '+s.total+' 盏</small></div>'+
        '<div class="lf-row"><b>'+source.label+'</b><small>每轮最多 3 张</small></div>'+
        '<div class="lf-games">'+btn("pick",'<em class="lf-icon"></em><b>花灯猜词</b><small>选回原卡关键词</small>')+
        btn("build",'<em class="lf-icon"></em><b>拼句成舟</b><small>按原句排列碎片</small>')+'</div>'+
        '<p class="lf-note">自评一张卡、答对快测、闯关答对，各点一盏灯。每张卡每天每项只点一次。每日点亮五盏，累计的灯一直保留。</p>'+
        '<div class="lf-row"><b>小熊贴纸册 · '+s.unlocked+' / 8</b><small>'+(s.unlocked===8 ? "全员到齐" : "再点 "+(costs[s.unlocked]-s.total)+" 盏解锁新伙伴")+'</small></div>'+
        '<div class="lf-album">'+buddies.map((name,i) =>
          '<button data-lf="bear" data-i="'+i+'" '+(i>=s.unlocked?'disabled':'')+' aria-pressed="'+(s.buddy===i)+'">'+bear(i)+
          '<span>'+(i>=s.unlocked ? costs[i]+" 盏" : name)+'</span></button>').join("")+
        '</div><p class="lf-note">点选已解锁的贴纸，换一只小熊陪你背书。</p>', !keepPosition);
    }
    function makePick(q) {
      const slot = shuffle(q.slots)[0];
      if (!slot) return null;
      const options = [slot.target];
      const distractors = cards.filter(c => c.subject === q.card.subject && c.id !== q.card.id)
        .flatMap(c => pool(c).flatMap(it => it.slots.map(s => s.target)));
      const key = a => a.replace(/[\s。；，、]/g, "").toLowerCase();
      for (const a of shuffle(distractors).sort((a,b) => Math.abs(a.length-slot.target.length)-Math.abs(b.length-slot.target.length))) {
        if (a.includes("$") !== slot.target.includes("$") || key(q.line).includes(key(a)) ||
            options.some(b => key(a).includes(key(b)) || key(b).includes(key(a)))) continue;
        options.push(a);
        if (options.length === 3) return {...q, slot, options};
      }
      return null;
    }
    function start(kind, repeat) {
      mode = kind;
      const p = state();
      const weak = new Set(Object.values(p.fuzzyItems).map(it => it.cardId));
      const date = day();
      const rank = c => c.id === source.current ? -1 : (p.lanterns[date+":"+c.id] & 4) ? 3 :
        weak.has(c.id) || ["weak","fuzzy"].includes(p.status[c.id]) ? 0 : p.reviews[c.id]?.last===date ? 1 : 2;
      round = repeat || [];
      if (!repeat) {
        for (const c of shuffle(source.cards).sort((a,b) => rank(a)-rank(b))) {
          const available = shuffle(pool(c)).filter(q => mode === "pick" ? q.slots.length : q.pieces.length);
          available.sort((a,b) => Number(!!p.fuzzyItems[b.key])-Number(!!p.fuzzyItems[a.key]) ||
            Number(a.line.length > 155)-Number(b.line.length > 155));
          for (const q of available) {
            const item = mode === "pick" ? makePick(q) : {...q, options:q.pieces};
            if (item) { round.push(item); break; }
          }
          if (round.length === 3) break;
        }
      }
      if (!round.length) {
        show('<div class="lf-empty">'+bear(score().buddy)+'<p>本组没有合适的'+(mode==="pick"?"挖空":"可拆分句子")+'，试试另一种玩法或换一组卡片吧。</p>'+btn("menu","回灯会","lf-main")+'</div>');
        return;
      }
      turn = hits = gained = streak = 0;
      initial = score().unlocked;
      next();
    }
    function next() {
      active = round[turn];
      if (!active) return finish();
      chosen = [];
      checked = hinted = false;
      note = "";
      active.retry = false;
      active.order = shuffle(active.options.map((_,i) => i));
      if (mode === "build" && active.order.length > 2 && active.order.every((n,i) => n === i)) active.order.reverse();
      play();
    }
    function play(reset = true) {
      const q = active, s = score(), pick = mode === "pick";
      const formatPart = text => q.card.subject === "english" ? root.StudyText.template(text, fmt) : fmt(text);
      const size = q.options.length;
      const bar = '<div class="lf-row">'+btn("menu","‹ 灯会","lf-link")+'<b>'+modes[mode]+' · '+(turn+1)+' / '+round.length+'</b><small>连对 '+streak+'</small></div>';
      let content = bar+'<div class="lf-question"><small>'+fmt(q.card.title)+'</small><p>'+fmt(q.item.q)+'</p>';
      if (checked) {
        content += '<div class="lf-result" role="status">'+bear(s.buddy)+'<b>'+note+'</b></div>'+
          '<div class="lf-line">'+(pick ? formatPart(q.slot.before)+'<mark>'+formatPart(q.slot.target)+'</mark>'+formatPart(q.slot.after) : formatPart(q.line))+'</div>'+
          (q.item.explanation ? '<p class="lf-note">'+fmt(q.item.explanation)+'</p>' : '')+'</div>'+
          '<div class="lf-actions">'+btn("mark",state().fuzzyItems[q.key] ? "移出模糊本" : "标模糊","lf-link")+
          btn("next",turn+1===round.length ? "看收获" : "下一张 →","lf-main")+'</div>';
      } else {
        if (pick) content += '<div class="lf-line">'+formatPart(q.slot.before)+'<mark>　？　</mark>'+formatPart(q.slot.after)+'</div>';
        else content += '<div class="lf-tray">'+(chosen.length ? chosen.map(i=>'<span>'+formatPart(q.options[i])+'</span>').join("") : '点下方碎片，按原卡顺序拼回答案')+'</div>';
        content += '</div><div class="lf-row"><small role="status">'+(note || (pick ? "选出原卡中缺少的内容" : "已放入 "+chosen.length+" / "+q.options.length+" 块"))+'</small>'+
          (pick ? "" : btn("undo","退一块","lf-link"))+'</div><div class="lf-options">'+q.order.map(i =>
            '<button type="button" data-lf="choose" data-i="'+i+'" '+(chosen.includes(i)?'disabled':'')+
            ' class="'+(hinted && i===(pick?0:chosen.length) ? "lf-hint" : "")+'">'+formatPart(q.options[i])+'</button>').join("")+'</div>'+
          '<div class="lf-actions">'+btn("hint","小熊提示","lf-link")+(!pick && chosen.length===size ? btn("check","核对答案","lf-main") : "")+'</div>';
      }
      show(content, reset);
      if (!reset && !pick && chosen.length === size) body.querySelector('[data-lf="check"]').scrollIntoView({block:"nearest"});
    }
    function check() {
      if (checked) return;
      checked = true;
      const correct = chosen.every((n,i) => n===i);
      active.retry = !correct || hinted;
      const award = correct && earn(active.card.id,4);
      if (award) { gained++; save(); }
      if (correct && !hinted) { streak++; hits++; } else streak = 0;
      note = (correct ? hinted ? "在提示下完成啦" : streak >= 2 ? "连续答对 "+streak+" 张！" : "答对啦！" : "再读一遍，待会儿重试")+(award?" · "+award:"");
      haptic();
      play();
      if (correct) root.YanzhouMotion.burst(body.querySelector(".lf-result .lf-bear"), "success");
    }
    function finish() {
      const s = score();
      const retry = round.filter(q=>q.retry);
      show(scene(s, retry.length ? "靠岸啦，歇一歇" : "全对啦，满载而归！")+
        '<div class="lf-empty"><h3>独立答对 '+hits+' / '+round.length+' · 新点亮 '+gained+' 盏</h3>'+
        (s.unlocked>initial ? '<p>新伙伴来啦！'+buddies.slice(initial,s.unlocked).join("、")+'已加入贴纸册。</p>' : "")+
        (retry.length ? btn("retry","再练错题和提示题 · "+retry.length+" 张","lf-main") : "")+
        '<div class="lf-actions">'+btn("menu","回灯会","lf-link")+btn("again","再来一轮","lf-main")+'</div>'+
        btn("close","继续背诵","lf-link")+'</div>');
    }
    body.addEventListener("click", e => {
      const b = e.target.closest("[data-lf]");
      if (!b || b.disabled || !body.contains(b)) return;
      const cmd = b.dataset.lf, i = Number(b.dataset.i);
      if (cmd === "sail") return voyage.intro(source);
      if (cmd === "menu") return menu();
      if (cmd === "close") return closeSheet();
      if (cmd === "bear") { state().prefs.lanternBear = i; save(); update(); haptic(); return menu(true); }
      if (cmd === "pick" || cmd === "build") return start(cmd);
      if (cmd === "retry") return start(mode, round.filter(q=>q.retry));
      if (cmd === "again") return start(mode);
      if (!active) return;
      if (cmd === "mark") {
        mark(active);
        b.textContent = state().fuzzyItems[active.key] ? "移出模糊本" : "标模糊";
        return;
      }
      if (cmd === "next") { turn++; return next(); }
      if (cmd === "hint") {
        hinted = true;
        if (mode==="build") {
          const wrong = chosen.findIndex((n,j)=>n!==j);
          if (wrong>=0) chosen.length = wrong;
        }
        note = chosen.length===active.options.length ? "顺序对啦，点核对" : "选金边这一块，稍后再独立练一次";
      }
      if (cmd === "undo") { chosen.pop(); note = ""; }
      if (cmd === "choose") {
        chosen.push(i);
        note = "";
        if (mode==="pick") return check();
        haptic();
      }
      if (cmd === "check") return check();
      play(false);
    });
    function open() {
      source = scope();
      menu();
      openSheet("小熊灯会");
    }
    home.onclick = study.onclick = open;
    return {update, earn, undo, stop: voyage.dispose};
  }
  root.Lantern = {create, counts, questions, splitLine};
})(window);
