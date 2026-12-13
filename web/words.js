(function (root) {
  "use strict";
  const tiers = ["夯", "顶级", "人上人", "NPC", "拉完了", "未命中"];
  const names = { all:"全部", due:"待复习", fresh:"未学", weak:"没背出", fuzzy:"模糊", mastered:"已拿下", star:"收藏" };
  const book = root.WORD_BOOK;
  const valid = w => /^[a-z]{3,20}$/.test(w) && Object.prototype.hasOwnProperty.call(book.entries, w);
  const cache = new Map();
  function info(w) {
    if (!cache.has(w)) {
      const [meaning, stats, forms] = book.entries[w];
      const years = Object.keys(stats).length;
      const sum = index => Object.values(stats).reduce((n, pair) => n + pair[index], 0);
      const tier = [12, 8, 5, 2, 1, 0].findIndex(min => years >= min);
      cache.set(w, { meaning, stats, forms, tier, years, total:sum(0), hits:sum(1) });
    }
    return cache.get(w);
  }
  function create({ state, day, save, show, tag, shuffle, haptic }) {
    const modal = document.getElementById("deckModal"), body = document.getElementById("deckModalBody");
    const home = document.getElementById("wordsHome"), tex = root.Typeset.render;
    const bear = n => '<i aria-hidden="true" class="lf-bear" style="--bear:' + n + '"></i>';
    const btn = (action, label, extra = "") => `<button type="button" data-word="${action}" ${extra}>${label}</button>`;
    const personal = () => Object.keys(state().wordPages || {}).filter(valid);
    let own = false, tier = -1, scope = "all", reverse = false, query = "", limit = 20;
    let queue = [], index = 0, shown = false, history = [], mode = "", undo = null;
    const words = () => own ? personal() : book.core;
    const reviews = () => state().wordReviews || {};
    const record = w => Object.prototype.hasOwnProperty.call(reviews(), w) ? reviews()[w] : null;
    const starred = w => state().wordStars?.[w] === true;
    const due = w => !!record(w) && record(w).due <= day();
    const source = w => own ? "我的资料 · 第 " + state().wordPages[w] + " 页" : "英语二 · 真题翻译";
    function updateHome() {
      const active = state().prefs.subject === "english";
      home.classList.toggle("hidden", !active);
      if (!active) return;
      const list = [...new Set([...book.core, ...personal()])];
      const n = list.filter(due).length;
      home.innerHTML = `${bear(3)}<span><b>英语刷词</b><small>真题考频 · 双向回忆 · ${list.length} 词</small></span><strong>${n ? "待复习 " + n : "去刷词"} ›</strong>`;
    }
    function paint(html) {
      body.innerHTML = '<div class="wb" tabindex="-1">' + html + '</div>';
      body.scrollTop = 0;
      body.firstElementChild.focus({preventScroll:true});
    }
    function rank(w) {
      const r = record(w);
      return !r ? 1 : due(w) ? 0 : 2;
    }
    function filtered() {
      const q = query.toLowerCase().trim();
      return words().filter(w => {
        const item = info(w);
        return (tier < 0 || item.tier === tier) &&
          (!q || w.includes(q) || item.meaning.includes(q) || item.forms.includes(q)) &&
          (scope === "all" || (scope === "due" && due(w)) || (scope === "star" && starred(w)) ||
           (scope === "fresh" && !record(w)) || record(w)?.grade === scope);
      }).sort((a,b) => rank(a) - rank(b) || info(b).years - info(a).years || info(b).total - info(a).total);
    }
    function dates(w) {
      const item = info(w);
      const byYear = Object.entries(item.stats).reverse().map(([year,[count,hits]]) =>
        `<span>${year} 年 · ${count} 次${hits ? "<b>翻译 " + hits + " 次</b>" : ""}</span>`).join("");
      return `<details><summary>考频明细 · ${item.years} 个年份</summary><div class="wb-years">${byYear || "样本内没有匹配词形。"}</div>
        ${item.forms.length ? "<small>合并词形　" + tex(item.forms.join("、")) + "</small>" : ""}</details>`;
    }
    function list() {
      body.querySelector('[data-word="clear"]').hidden = !(tier >= 0 || scope !== "all" || query);
      const items = filtered(), start = body.querySelector('[data-word="start"]');
      start.disabled = !items.length;
      start.textContent = items.length ? "开始刷词 · " + Math.min(10,items.length) + " 词" : "暂无匹配";
      body.querySelector('[data-word="shuffle"]').disabled = !items.length;
      body.querySelector("#wordResults").innerHTML = `<p>共 ${items.length} 词　<small>待复习优先，其次新词，按考频排列</small></p>` +
        items.slice(0,limit).map(w => {
          const i = info(w);
          return btn("one", `<span><strong lang="en" aria-label="${w}">${tex(w)}</strong> ${starred(w) ? "★" : ""}<small>${record(w) ? names[record(w).grade] : "未学"}${due(w) ? " · 待复习" : ""}</small></span>
            <span>${tag(tiers[i.tier])}<small>整卷 ${i.total} 次 · 翻译 ${i.hits} 次</small></span>`, `data-id="${w}" class="wb-row"`);
        }).join("") + (items.length > limit ? btn("more","显示更多") : "") +
        (!items.length ? "<p>没有符合这些条件的词。</p>" : "");
    }
    const choices = (items, selected) => Object.entries(items).map(([value,label]) =>
      `<option value="${value}" ${selected === value ? "selected" : ""}>${label}</option>`).join("");
    function reset() { query = ""; scope = "all"; tier = -1; limit = 20; }
    function dashboard() {
      mode = "home"; undo = null;
      const deck = words(), count = deck.filter(w => record(w)?.grade === "mastered").length;
      const need = deck.filter(due).length;
      paint(`<div class="wb-shelf">
        ${btn("core","真题翻译", `aria-pressed="${!own}"`)}
        ${personal().length ? btn("own","我的资料", `aria-pressed="${own}"`) : ""}
        ${root.WordImport ? btn("import", "＋ 导入资料") : ""}</div>
        <div class="wb-banner">${bear(5)}<div><b>${own ? "我的资料" : "英语二 · 真题翻译"}</b>
        <small>已拿下 ${count} / ${deck.length} 词</small><progress value="${count}" max="${deck.length}"></progress></div>
        ${btn("due", "待复习<br><b>" + need + "</b>")}</div>
        <details><summary>考频与评级怎么算？</summary>
          <p>2010—2026 年英语二共 17 套试卷，含题干、选项、说明和写作要求。翻译只统计待译原文，已计入整卷。按英文单词匹配，合并列出的词形，不区分同形词义。统计基于试卷文字层，可能有排版或识别误差。</p>
          <p>小研舟按整卷命中的年份数评级，与个人掌握度分开。未命中只指这 17 套卷。</p>
          <div class="wb-bands">${tiers.map((t,i) => "<span>" + tag(t) + ["至少 12 年","8 至 11 年","5 至 7 年","2 至 4 年","1 年","0 年"][i] + "</span>").join("")}</div>
          <p>试卷来自 ${tex("Allenchu-Lab / Master-English-II")}。真题翻译选词由小研舟整理。导入词使用小研舟或 ${tex("ECDICT")} 的参考释义，页码来自本地文件。</p>
        </details>
        <div class="wb-filters"><input id="wordQuery" type="search" placeholder="搜索英文或中文释义" aria-label="搜索单词">
        <select id="wordScope" aria-label="掌握状态">${choices(names,scope)}</select></div>
        <div class="wb-chips" aria-label="考频评级">${["全级",...tiers].map((t,i)=>btn("tier",tex(t),`data-i="${i-1}" aria-pressed="${i-1 === tier}"`)).join("")}</div>
        <div class="wb-actions">${btn("direction",reverse ? "中译英 ⇄" : "英译中 ⇄")}${btn("start","开始刷词",'class="primary"')}${btn("shuffle","乱序")}</div>
        ${btn("clear","清空筛选条件")}
        <div id="wordResults"></div>`);
      body.querySelector("#wordQuery").value = query;
      list();
    }
    function begin(items) {
      queue = items.slice(0,10); index = 0; history = []; shown = false; undo = null;
      if (queue.length) card();
    }
    function english(w) {
      const size = Math.min(36, Math.floor(410/w.length));
      return `<b class="wb-en" lang="en" aria-label="${w}" style="--word-size:${size}px">${tex(w)}</b>`;
    }
    function card() {
      if (index >= queue.length) return finish();
      mode = "card";
      const w = queue[index], item = info(w);
      const star = btn("star", starred(w) ? "★ 已收藏" : "☆ 收藏",`aria-pressed="${starred(w)}"`);
      const cn = `<strong class="wb-cn">${tex(item.meaning)}</strong>`;
      paint(`<div class="wb-tools">${btn("home","‹ 词书")}<b>${index+1} / ${queue.length}</b>${star}</div>
        <progress value="${index}" max="${queue.length}"></progress>
        <section class="wb-card"><div class="wb-metrics">${tag(tiers[item.tier])} 整卷 ${item.total} 次　翻译 ${item.hits} 次</div>
        <small>${source(w)} · ${record(w) ? names[record(w).grade] : "未学"}</small>
        <div class="wb-face" aria-live="polite">${reverse ? cn : english(w)}</div>
        ${shown ? `<div class="wb-answer">${reverse ? english(w) : cn}</div>` :
          btn("reveal",bear(1) + (reverse ? "想好拼写，查看单词" : "想好意思，查看释义"),'class="wb-reveal"')}</section>
        ${shown ? '<div class="wb-grades">' + ["weak","fuzzy","mastered"].map((g,i) =>
          btn(g, names[g]+"<small>"+["今天再练","明天复习","间隔复习"][i]+"</small>")).join("")+"</div>" : ""}
        ${shown || !reverse ? dates(w) : ""}
        <div class="wb-tools">${undo ? btn("undo","撤销上次评级") : ""}${btn("direction",reverse ? "中译英 ⇄" : "英译中 ⇄")}</div>`);
    }
    function finish() {
      mode = "done";
      const weak = history.filter(g => g !== "mastered").length;
      paint(`<div class="wb-end">${bear(6)}<h3>本轮完成 · ${queue.length} 词</h3>
        <p>已拿下 ${queue.length-weak} 词，模糊 ${history.filter(g=>g==="fuzzy").length} 词，没背出 ${history.filter(g=>g==="weak").length} 词</p>
        ${weak ? btn("retry","再练这 " + weak + " 词",'class="primary"') : btn("next","继续下一组",'class="primary"')}
        ${btn("home","返回词书")}${undo ? btn("undo","撤销上次评级") : ""}</div>`);
    }
    function grade(result) {
      if (mode !== "card" || !shown) return;
      const w = queue[index], today = day(), p = state();
      undo = { w, prev:record(w), today };
      const next = root.SpacedReview.grade(undo.prev, result, today);
      (p.wordReviews ||= {})[w] = next;
      p.dailyLog[today] = (p.dailyLog[today] || 0) + 1;
      history.push(result); index++; shown = false;
      save(); haptic(); updateHome(); card();
    }
    function act(action, el) {
      if (["weak","fuzzy","mastered"].includes(action)) return grade(action);
      switch (action) {
        case "start": return begin(filtered());
        case "shuffle": return begin(shuffle(filtered()));
        case "one": return begin([el.dataset.id]);
        case "next": {
          const fresh = filtered().filter(w => !queue.includes(w) && rank(w) < 2);
          return fresh.length ? begin(fresh) : dashboard();
        }
        case "retry": return begin(queue.filter((_,i) => history[i] !== "mastered"));
        case "reveal": shown = true; return card();
        case "direction":
          reverse = !reverse; shown = false;
          return mode === "card" ? card() : dashboard();
        case "star": {
          const w = queue[index], stars = state().wordStars ||= {};
          if (starred(w)) delete stars[w]; else stars[w] = true;
          save(); return card();
        }
        case "undo": {
          if (!undo) return;
          const {w,prev,today} = undo, p = state();
          if (prev) p.wordReviews[w] = prev; else delete p.wordReviews[w];
          if (--p.dailyLog[today] <= 0) delete p.dailyLog[today];
          history.pop(); index--; shown = true; undo = null;
          save(); updateHome(); return card();
        }
        case "more": limit += 20; return list();
        case "clear": reset(); return dashboard();
        case "tier": tier = Number(el.dataset.i); limit = 20; return dashboard();
        case "due": reset(); scope = "due"; return dashboard();
        case "core": case "own": own = action === "own"; reset(); return dashboard();
        case "home": return dashboard();
        case "import":
          mode = "import";
          root.WordImport.open(body, paint, dashboard, pages => {
            state().wordPages = { ...state().wordPages, ...pages };
            own = true; reset(); save(); updateHome(); dashboard();
          });
      }
    }
    home.addEventListener("click", () => {
      own = personal().length > 0 && (personal().some(due) || !book.core.some(due));
      reset(); modal.classList.add("wb-open"); dashboard(); show("英语刷词");
    });
    body.addEventListener("click", e => {
      const el = e.target.closest("[data-word]");
      if (mode && el && !el.disabled) act(el.dataset.word, el);
    });
    body.addEventListener("input", e => {
      if (mode === "home" && e.target.id === "wordQuery") { query = e.target.value; limit = 20; list(); }
    });
    body.addEventListener("change", e => {
      if (mode === "home" && e.target.id === "wordScope") { scope = e.target.value; limit = 20; list(); }
    });
    return {
      updateHome,
      refresh() { if (mode === "home") dashboard(); },
      stop() {
        if (!mode) return;
        root.WordImport?.stop(); mode = ""; modal.classList.remove("wb-open"); body.replaceChildren();
      }
    };
  }
  root.WordStudy = {create, info, valid};
})(window);
