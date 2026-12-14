(function () {
  "use strict";

  const POL = window.POLITICS_DATA;
  const ENG = window.ENGLISH_DATA;
  const MATH = window.MATH_DATA;
  const CIR = window.CIRCUIT_DATA;
  const supplement = window.STUDY_SUPPLEMENT;
  const SHANHE = window.SHANHE_DATA;
  const conferenceAtlas = window.CONFERENCE_ATLAS;
  const examLibrary = window.ExamLibrary;
  const conferenceLibrary = window.MapSpecials;
  const motion = window.YanzhouMotion;
  const spacedReview = window.SpacedReview;
  const examStudy = window.ExamStudy;
  const mnemonicModule = "pol_mnemonics";
  const politicsOrder = {pol_xiao4_cases: 1, pol_xiao4_topics: 2, pol_sprint_essays: 3, pol_sprint_choices: 4,
    daily_onepage: 5, history: 6, meetings: 7, hanxiao: 8, pol_mnemonics: 9};
  const politicsPriority = (entry) => entry.subject === "politics" ? politicsOrder[entry.module || entry.id] || 7 : 10;
  if (!POL || !POL.cards) {
    document.body.innerHTML = "<p style='padding:24px'>数据加载失败，请重启应用。</p>";
    return;
  }

  const ALL_MODULES = [
    ...POL.modules.map((m) => Object.assign({ subject: "politics" }, m)),
    ...((ENG && ENG.modules) || []).map((m) => Object.assign({ subject: "english" }, m)),
    ...((MATH && MATH.modules) || []).map((m) => Object.assign({ subject: "math" }, m)),
    ...((CIR && CIR.modules) || []).map((m) => Object.assign({ subject: "circuit" }, m)),
    ...(supplement?.modules || []),
  ].sort((a, b) => politicsPriority(a) - politicsPriority(b));
  const ALL_CARDS = [
    ...POL.cards.map((c) => Object.assign({ subject: "politics" }, c)),
    ...((ENG && ENG.cards) || []).map((c) => Object.assign({ subject: "english" }, c)),
    ...((MATH && MATH.cards) || []).map((c) => Object.assign({ subject: "math" }, c)),
    ...((CIR && CIR.cards) || []).map((c) => Object.assign({ subject: "circuit" }, c)),
    ...(supplement?.cards || []),
  ].sort((a, b) => politicsPriority(a) - politicsPriority(b));
  const mnemonicsByCard = new Map();
  for (const card of ALL_CARDS.filter((entry) => entry.module === mnemonicModule)) {
    for (const block of card.blocks) {
      for (const item of block.items || []) {
        for (const id of item.relatedCards || []) {
          if (!mnemonicsByCard.has(id)) mnemonicsByCard.set(id, new Map());
          const byLabel = mnemonicsByCard.get(id);
          if (!byLabel.has(block.label)) {
            byLabel.set(block.label, { type: "mnemonic", label: block.label, items: [] });
          }
          byLabel.get(block.label).items.push(item);
        }
      }
    }
  }

  const STORAGE_KEY = "zhengying_recite_state_v1";
  const DAILY_TARGET = 20;
  const THEMES = [
    { id: "paper", label: "纸墨", barColor: "#F5F1E8", darkIcons: true },
    { id: "sage", label: "护眼", barColor: "#EBF1EA", darkIcons: true },
    { id: "dark", label: "夜间", barColor: "#0D1117", darkIcons: false },
  ];
  const FONTS = [
    { id: "sm", label: "A-" },
    { id: "md", label: "A" },
    { id: "lg", label: "A+" },
  ];

  const Bridge = {
    load() {
      try {
        if (window.AndroidBridge && typeof window.AndroidBridge.loadState === "function") {
          const raw = window.AndroidBridge.loadState();
          if (raw) return JSON.parse(raw);
        }
      } catch (e) {}
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) return JSON.parse(raw);
      } catch (e) {}
      return null;
    },
    save(obj) {
      const str = JSON.stringify(obj);
      const hasNativeSave = typeof window.AndroidBridge?.saveState === "function";
      let nativeSaved = false;
      let browserSaved = false;
      try {
        if (hasNativeSave) {
          window.AndroidBridge.saveState(str);
          nativeSaved = true;
        }
      } catch (e) {}
      try {
        localStorage.setItem(STORAGE_KEY, str);
        browserSaved = true;
      } catch (e) {}
      return hasNativeSave ? nativeSaved : browserSaved;
    },
    haptic() {
      try {
        if (window.AndroidBridge && typeof window.AndroidBridge.haptic === "function") {
          window.AndroidBridge.haptic();
        }
      } catch (e) {}
    },
    setThemeBar(hex, darkIcons) {
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute("content", hex);
      try {
        if (window.AndroidBridge && typeof window.AndroidBridge.setSystemBars === "function") {
          window.AndroidBridge.setSystemBars(hex, !!darkIcons);
        }
      } catch (e) {}
    },
    copyText(text) {
      try {
        if (window.AndroidBridge && typeof window.AndroidBridge.copyToClipboard === "function") {
          window.AndroidBridge.copyToClipboard(text);
          return true;
        }
      } catch (e) {}
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).catch(() => {});
        return true;
      }
      return false;
    },
  };

  const todayKey = spacedReview.studyDay;

  function defaultProgress() {
    return {
      status: {},
      quizResults: {},
      lanterns: {},
      wordReviews: {}, wordStars: {}, wordPages: {},
      lastRead: {},
      starred: {},
      fuzzyItems: {},
      notes: {},
      dailyLog: {},
      reviews: {},
      archivedProgress: { status: {}, starred: {}, fuzzyItems: {}, notes: {}, reviews: {}, studyPlans: [] },
      dailyStudy: null,
      studyPlan: null,
      prefs: {
        theme: "paper",
        font: "md",
        maskMode: "cloze",
        autoNext: true,
        motion: true,
        subject: "politics",
        manualExam: null,
        syncedExam: null,
        lastExamCheck: "",
        dailyModules: {},
        mapIndex: 0,
        mapStationId: "",
        mapRecallMode: "cloze",
      },
    };
  }

  let progress = Object.assign(defaultProgress(), Bridge.load() || {});
  progress.prefs = Object.assign(defaultProgress().prefs, progress.prefs || {});
  progress.status = progress.status || {};
  progress.quizResults = progress.quizResults || {};
  progress.lastRead = progress.lastRead || {};
  progress.starred = progress.starred || {};
  progress.fuzzyItems = progress.fuzzyItems || {};
  progress.notes = progress.notes || {};
  progress.dailyLog = progress.dailyLog || {};
  progress.reviews = progress.reviews || {};
  progress.archivedProgress = progress.archivedProgress || defaultProgress().archivedProgress;

  function persist() {
    Bridge.save(progress);
  }

  function prepareReviewExam(state, day = todayKey()) {
    return spacedReview.prepareSprint(state.reviews, day, spacedReview.examPlan(state.prefs, day));
  }

  // Indexing
  const cardById = new Map();
  const moduleById = new Map();
  ALL_MODULES.forEach((m) => moduleById.set(m.id, m));
  const stripClozeRaw = (text) => window.StudyText.plain(String(text || ""));

  ALL_CARDS.forEach((c) => {
    cardById.set(c.id, c);
    const mnemonics = mnemonicsByCard.get(c.id);
    if (mnemonics) c.blocks = [...c.blocks, ...mnemonics.values()];
    const blockPlain = c.blocks
      .map((b) => {
        const its = (b.items || []).map((it) => `${it.context || ""} ${it.q} ${it.a}`).join(" ");
        return [b.cnPrompt || "", b.qPrompt || "", b.hint || "", b.text || "", its].join(" ");
      })
      .join(" ");
    c._plain = stripClozeRaw(c.title + " " + (c.prompt || "") + " " + blockPlain + " " + (c.tags || []).join(" "))
      .replace(/\$/g, "")
      .toLowerCase();
    c._blanks = c.blocks.reduce((total, block) => {
      const answers = block.items?.length ? block.items.map((item) => item.a) : [block.text];
      return total + answers.reduce((n, answer) => n + window.StudyText.blanks(answer || "").length, 0);
    }, 0);
  });

  const studyMarkLayout = {
    ...POL.legacyProgress,
    splitQuestions: { ...MATH?.legacyQuestionSplits, ...POL.legacyProgress?.splitQuestions }
  };
  const collectionVersion = studyMarkLayout.collectionVersion || 0;
  if ((progress.collectionVersion || 0) < collectionVersion) {
    progress = window.ProgressImport.migrateCurrent(progress, cardById, SHANHE?.stations || [],
      (state) => window.migrateStudyMarks(state, cardById, studyMarkLayout, stripClozeRaw),
      studyMarkLayout.version || 0,
      new Set(conferenceLibrary.meetings.map((meeting) => meeting.id)), studyMarkLayout.cardAliases || {});
    progress.collectionVersion = collectionVersion;
    persist();
  } else if (window.migrateStudyMarks(progress, cardById, studyMarkLayout, stripClozeRaw)) persist();

  const practiceCards = ALL_CARDS.filter((c) => !examLibrary.isArchived(c));
  progress.studyPlan = examStudy.read(progress.studyPlan, cardById);
  const reviewCardIds = new Set(practiceCards.map((card) => card.id));
  const seededReviews = spacedReview.seed(progress, reviewCardIds, todayKey());
  if (prepareReviewExam(progress) || seededReviews) persist();
  const polCards = practiceCards.filter((c) => c.subject === "politics");
  function moduleCards(id) {
    const list = practiceCards.filter((c) => c.module === id);
    return id === examLibrary.trainingModule
      ? list.sort((a, b) => b.sub.localeCompare(a.sub) || a.id.localeCompare(b.id))
      : list;
  }
  // Grade at the same card granularity as the review plan. A flagged sub-question
  // keeps its card in the catch-up queue even after the whole card is graded.
  const sprintCases = moduleCards("pol_xiao4_cases");
  const sprintTopics = moduleCards("pol_xiao4_topics");
  const sprintRequired = [...sprintCases, ...sprintTopics];
  const sprintPending = card => progress.status[card.id] !== "mastered" || needsPractice(card);

  const sprintDeck = [...sprintRequired, ...polCards.filter(card => card.book === "pol_sprint")];

  const engCards = ALL_CARDS.filter((c) => c.subject === "english");
  const mathCards = ALL_CARDS.filter((c) => c.subject === "math");
  const cirCards = ALL_CARDS.filter((c) => c.subject === "circuit");
  const cardsBySubj = { politics: polCards, english: engCards, math: mathCards, circuit: cirCards };
  const mapStations = SHANHE?.stations || [];
  const savedMapIndex = mapStations.findIndex((station) => station.id === progress.prefs.mapStationId);
  const legacyMapIndex = Number(progress.prefs.mapIndex) || 0;
  const mapRecallModes = ["cloze", "blind_content", "blind_date"];

  // UI runtime state
  const ui = {
    tab: "home",
    subview: null,
    subject: progress.prefs.subject || "politics",
    homeBook: "all",
    activeModuleId: null,
    activeSubFilter: "all",
    activeStatusFilter: "all",
    deck: sprintDeck.map((c) => c.id),
    deckLabel: "政治 · 考前精简",
    deckIndex: 0,
    dailyScope: null,
    reviewSession: null,
    planQueue: "",
    planWeek: 0,
    reviewSubject: "all",
    reviewDayOffset: 0,
    cardAllRevealed: false,
    searchQuery: "",
    searchSubj: "all",
    statsSubj: "all",
    pendingFuzzyKey: null,
    // Shanhe Map Studio state
    mapInited: false,
    mapIdx: savedMapIndex >= 0 ? savedMapIndex : Math.max(0, Math.min(Math.trunc(legacyMapIndex), mapStations.length - 1)),
    mapSubTab: "conferences",
    conference: {
      id: progress.prefs.conferenceId || "",
      phase: "",
      mode: "cloze",
      revealed: new Set(),
    },
    timeline: { mode: "read", chapter: "", revealed: new Set(), returnIndex: null },
    returnToTimeline: false,
    mapRecallMode: mapRecallModes.includes(progress.prefs.mapRecallMode) ? progress.prefs.mapRecallMode : "cloze",
    mapHeaderYearRevealed: false,
    mapHeaderPlaceRevealed: false,
    mapTocFilter: "all",
    mapViewBox: { x: 0, y: 0, w: 1000, h: 780 },
    mapShowTrail: true,
    quizAnswered: false,
  };

  const RECENT_SEARCH_KEY = "yanzhou_recent_searches_v1";
  function loadRecentSearches() {
    try {
      const parsed = JSON.parse(localStorage.getItem(RECENT_SEARCH_KEY) || "[]");
      return Array.isArray(parsed) ? parsed.filter((s) => typeof s === "string" && s.trim()).slice(0, 8) : [];
    } catch { return []; }
  }
  function saveRecentSearch(term) {
    const clean = term.trim();
    if (clean.length < 2) return;
    const next = [clean, ...loadRecentSearches().filter((s) => s !== clean)].slice(0, 8);
    try { localStorage.setItem(RECENT_SEARCH_KEY, JSON.stringify(next)); } catch {}
  }
  function clearRecentSearches() {
    try { localStorage.removeItem(RECENT_SEARCH_KEY); } catch {}
  }

  const $ = (id) => document.getElementById(id);
  const el = {
    btnBack: $("btnBack"),
    brandLogo: $("brandLogo"),
    topbarTitle: $("topbarTitle"),
    topbarSub: $("topbarSub"),
    btnFontCycle: $("btnFontCycle"),
    btnThemeCycle: $("btnThemeCycle"),
    mainView: $("mainView"),
    views: {
      home: $("viewHome"),
      quiz: $("viewQuiz"),
      moduleList: $("viewModuleList"),
      study: $("viewStudy"),
      map: $("viewMap"),
      search: $("viewSearch"),
      stats: $("viewStats"),
      studyPlan: $("viewStudyPlan"),
    },
    studyFooter: $("studyFooter"),
    tabbar: $("tabbar"),
    toast: $("toast"),
    deckModal: $("deckModal"),
    deckModalBody: $("deckModalBody"),
  };

  let toastTimer = null;
  let visibleStudyCard = "";
  let visibleStudyIndex = 0;
  let lastGradeUndo = null;
  function showToast(msg, undoAction = null) {
    el.toast.innerHTML = "";
    const textSpan = document.createElement("span");
    textSpan.innerHTML = renderRichText(msg);
    el.toast.append(textSpan);
    el.toast.classList.toggle("toast-interactive", !!undoAction);
    if (typeof undoAction === "function") {
      const undoBtn = document.createElement("button");
      undoBtn.type = "button";
      undoBtn.className = "toast-undo-btn";
      undoBtn.textContent = "撤销";
      undoBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        clearTimeout(toastTimer);
        el.toast.classList.add("hidden");
        undoAction();
      });
      el.toast.append(undoBtn);
    }
    el.toast.classList.remove("hidden");
    motion.play(el.toast);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.classList.add("hidden");
      el.toast.classList.remove("toast-interactive");
    }, undoAction ? 4200 : 1800);
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function assessmentTag(grade) {
    if (!grade) return "";
    const label = escapeHtml(grade);
    return `<span class="assessment-tag" data-assessment="${label}" aria-label="评级 ${label}">${renderRichText(grade)}</span> `;
  }

  function applyThemeAndFont() {
    const tObj = THEMES.find((t) => t.id === progress.prefs.theme) || THEMES[0];
    document.documentElement.setAttribute("data-theme", tObj.id);
    el.btnThemeCycle.textContent = tObj.label;
    Bridge.setThemeBar(tObj.barColor, tObj.darkIcons);

    const fObj = FONTS.find((f) => f.id === progress.prefs.font) || FONTS[1];
    document.documentElement.setAttribute("data-font", fObj.id);
    el.btnFontCycle.innerHTML = renderRichText(fObj.label);

    document.querySelectorAll("#themePicker .chip-sm").forEach((b) => {
      b.classList.toggle("active", b.dataset.t === tObj.id);
    });
    document.querySelectorAll("#fontPicker .chip-sm").forEach((b) => {
      b.classList.toggle("active", b.dataset.f === fObj.id);
    });
    $("chkAutoNext").checked = !!progress.prefs.autoNext;
    motion.setPreference(progress.prefs.motion !== false);
  }

  const renderRichText = window.Typeset.render;
  const lantern = window.Lantern.create({
    state: () => progress, day: todayKey, cards: practiceCards, save: persist,
    shuffle: shuffleArray, haptic: Bridge.haptic, closeSheet: closeDeckModal,
    openSheet(title) {
      el.deckModal.classList.add("lf-open");
      showDeckModal(title);
    },
    scope() {
      if (ui.tab === "study" && ui.deck.length) {
        return { cards:ui.deck.map(id => cardById.get(id)).filter(Boolean),
          current:ui.deck[ui.deckIndex], label:"本组卡片 · 当前优先" };
      }
      return { cards:cardsBySubj[ui.subject], label:quizSubjects[ui.subject] + " · 薄弱优先" };
    },
    mark({card, item, key, qi}) {
      toggleFuzzyItem({ key, cardId:card.id, subject:card.subject, cardTitle:card.title,
        label:"第 " + (qi + 1) + " 条", q:item.q, snippet:stripClozeRaw(item.a).slice(0,60) });
      if (ui.tab === "home") renderHome();
      else if (ui.tab === "study") {
        const current = ui.deck[ui.deckIndex];
        renderReviewCardMeta(current);
        if (current !== card.id) return;
        const row = $("cardBlocks").querySelector('[data-fkey="' + key + '"]');
        const button = row?.querySelector("[data-sfuzzy-qa]");
        if (button) {
          const marked = !!progress.fuzzyItems[key];
          row.classList.toggle("is-sub-fuzzy", marked);
          button.classList.toggle("active", marked);
          button.textContent = marked ? "已标模糊" : "标模糊";
        }
      }
    },
  });
  document.querySelectorAll('#mathAssessmentLegend [data-assessment="NPC"], #btnExportProgress, #progressImport label, #progressImport > p:not([id]), .hot-chip').forEach(node => {
    node.innerHTML = renderRichText(node.textContent);
  });

  function renderAnswerLine(line, mode, subject) {
    if (subject !== "english") return renderClozeHtml(line, mode);
    const heading = /^通用模板[：:]/;
    const body = window.StudyText.template(line.replace(heading, ""), part =>
      renderClozeHtml(part, mode, false, { english: true }));
    return heading.test(line)
      ? '<span class="template-heading">通用模板</span>' + body
      : body;
  }

  /**
   * Render inline cloze text supporting `{{answer}}`, `{{answer|cue}}`, standard KaTeX `$...$`,
   * and optional `dateOnly` mode (used in 时光航迹「看考点背年份」to show exam text while masking ONLY dates/years!).
   */
  function renderClozeHtml(raw, mode, forceRevealed, { dateOnly = false, useCardReveal = true, english = false } = {}) {
    const str = String(raw || "");
    let blankIdx = 0;
    let out = "";
    let last = 0;
    for (const { from, end, answer: ans, cue } of window.StudyText.blanks(str)) {
      out += renderRichText(str.slice(last, from), true);
      const isDateCue = /年份|时间|年月|日期|时期/.test(cue);
      const ansHtml = english ? window.StudyText.template(ans, renderRichText) : renderRichText(ans, true);

      if (mode === "read" || (dateOnly && !isDateCue)) {
        out += `<span class="cloze read-mode">${ansHtml}</span>`;
      } else {
        const idx = blankIdx++;
        const isRev = forceRevealed || (useCardReveal && ui.cardAllRevealed);
        const cueAttr = ` data-cue="${escapeHtml(cue || "填答案")}"`;
        const cueCls = isDateCue ? " has-cue cue-date" : " has-cue";
        const cls = isRev ? `cloze${cueCls} revealed` : `cloze${cueCls}`;
        out += `<span class="${cls}"${cueAttr} data-bidx="${idx}" role="button" tabindex="0"><span class="blank-cue">${renderRichText(cue || "填答案")}</span><span class="blank-answer">${ansHtml}</span></span>`;
      }
      last = end;
    }
    out += renderRichText(str.slice(last), true);
    return out;
  }

  function mnemonicDecode(text, postAnswer = false, label = "按口诀展开", sourceText = "") {
    if (!text && !sourceText) return "";
    const hidden = postAnswer ? " data-post-answer hidden" : "";
    const render = (content) => renderRichText(content).replace(/\n/g, "<br>");
    const bridge = text ? `<details class="recall-source mnemonic-decode"${hidden}>
      <summary>${escapeHtml(label)}</summary><div>${render(text)}</div></details>` : "";
    const source = sourceText && sourceText.trim() !== text?.trim()
      ? `<details class="recall-source mnemonic-decode mnemonic-source"${hidden}>
          <summary>核对原卡原文</summary><div>${render(sourceText)}</div></details>` : "";
    return bridge + source;
  }

  function mapMnemonic(id) {
    return Array.from(mnemonicsByCard.get(id) || []).flatMap(([label, block]) =>
      block.items.map((item) => `<details class="cblock type-mnemonic map-mnemonic">
        <summary class="cblock-label">${escapeHtml(label)}</summary>
        <div class="cblock-text">${renderClozeHtml(item.a, "read")}
          ${mnemonicDecode(item.bridge || item.decode)}${item.reference ? `<p class="recall-source">${escapeHtml(item.reference)}</p>` : ""}
        </div></details>`)).join("");
  }

  // ---------------- FINE-GRAINED SUB-KNOWLEDGE-POINT FUZZY HELPERS ----------------
  function countCardFuzzyItems(cardId) {
    return Object.values(progress.fuzzyItems).filter((entry) => entry.cardId === cardId || fuzzyCard(entry)?.id === cardId).length;
  }

  function fuzzyCard(entry) {
    return entry.subject === "map" ? null : cardById.get(entry.cardId) || cardById.get(POL.legacyProgress?.cardAliases?.[entry.cardId]);
  }

  function fuzzyCardIds() {
    return [...new Set(Object.values(progress.fuzzyItems).map(fuzzyCard).filter(card => card && !examLibrary.isArchived(card)).map(card => card.id))];
  }

  function recordSpacedGrade(id, result, day = todayKey()) {
    if (!reviewCardIds.has(id)) return;
    const grade = result === "mastered" && countCardFuzzyItems(id) ? "fuzzy" : result;
    const plan = spacedReview.examPlan(progress.prefs, day);
    const previous = progress.reviews[id];
    const card = cardById.get(id);
    const scheduled = spacedReview.grade(previous, grade, day, plan);
    const followsPlan = !previous && examStudy.active(progress.studyPlan, plan, day) &&
      progress.studyPlan.modules.includes(card.module);
    progress.reviews[id] = followsPlan ? examStudy.keepFirstReview(scheduled, plan, day) : scheduled;
  }

  function removeFuzzyItem(key) {
    const entry = progress.fuzzyItems[key];
    if (!entry) return;
    delete progress.fuzzyItems[key];
    if (!progress.status[entry.cardId] && !countCardFuzzyItems(entry.cardId)) delete progress.reviews[entry.cardId];
  }

  function toggleFuzzyItem(itemMeta) {
    const k = itemMeta.key;
    if (progress.fuzzyItems[k]) {
      removeFuzzyItem(k);
      showToast("✓ 已移出模糊小点本");
    } else {
      progress.fuzzyItems[k] = Object.assign({ ts: Date.now() }, itemMeta);
      const today = todayKey();
      const due = spacedReview.dueOn(progress.reviews[itemMeta.cardId], spacedReview.examPlan(progress.prefs, today));
      const tomorrow = spacedReview.plusDays(today, 1);
      if (!due || due > tomorrow) recordSpacedGrade(itemMeta.cardId, "fuzzy");
      showToast("🟠 已加入「模糊小点本」");
    }
    persist();
    Bridge.haptic();
    updateFuzzyMiniBanner();
    if (ui.tab === "study") renderReviewCardMeta(itemMeta.cardId);
  }

  function updateFuzzyMiniBanner() {
    const cnt = Object.keys(progress.fuzzyItems).length;
    const ban = $("fuzzyMiniBanner");
    if (!ban) return;
    ban.classList.toggle("hidden", cnt === 0);
    $("fuzzyMiniText").textContent = `已标记 ${cnt} 条细分模糊知识点`;
  }

  function jumpToFuzzyItem(key) {
    const it = progress.fuzzyItems[key];
    if (!it) return;
    ui.pendingFuzzyKey = it.needsReview ? null : key;
    if (it.subject === "map" && SHANHE) {
      const idx = SHANHE.stations.findIndex((s) => s.id === it.cardId);
      if (idx >= 0) {
        selectMapStation(idx);
        ui.mapSubTab = "recite";
        ui.tab = "map";
        ui.subview = null;
        switchView();
        setTimeout(() => highlightPendingFuzzy("#mapStationBlocks"), 120);
        return;
      }
    }
    const card = fuzzyCard(it);
    if (!card) return;
    const allFuzzyCardIds = fuzzyCardIds();
    const idx = allFuzzyCardIds.indexOf(card.id);
    startDeck(allFuzzyCardIds.length ? allFuzzyCardIds : [card.id], `🟠 模糊小点专项 (${allFuzzyCardIds.length || 1} 卡)`, Math.max(0, idx));
    setTimeout(() => highlightPendingFuzzy("#cardBlocks"), 140);
  }

  function highlightPendingFuzzy(containerSel) {
    if (!ui.pendingFuzzyKey) return;
    const target = document.querySelector(`${containerSel} [data-fkey="${CSS.escape(ui.pendingFuzzyKey)}"]`);
    ui.pendingFuzzyKey = null;
    if (target) {
      const drill = target.closest(".study-drill");
      if (drill) drill.open = true;
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      target.classList.add("fuzzy-jump-pulse");
      setTimeout(() => target.classList.remove("fuzzy-jump-pulse"), 1600);
    }
  }

  function calcStats(cardList) {
    let mastered = 0, fuzzy = 0, weak = 0, starred = 0;
    for (const c of cardList) {
      const st = c.book === "pol_xiao4" && progress.status[c.id] !== "weak" && countCardFuzzyItems(c.id)
        ? "fuzzy" : progress.status[c.id];
      if (st === "mastered") mastered++;
      else if (st === "fuzzy") fuzzy++;
      else if (st === "weak") weak++;
      if (progress.starred[c.id]) starred++;
    }
    const total = cardList.length;
    const fresh = total - mastered - fuzzy - weak;
    return { total, mastered, fuzzy, weak, fresh, starred };
  }

  function bookTagInfo(cardOrMod) {
    if (cardOrMod.subject === "english") {
      if (cardOrMod.book === "eng_sent") return { cls: "book-tag eng", txt: "汉译英句" };
      if (cardOrMod.book === "eng_vocab") return { cls: "book-tag eng", txt: "核心词汇" };
      if (cardOrMod.book === "eng_review") return { cls: "book-tag eng", txt: "真题复盘" };
      if (cardOrMod.book === "eng_deep") return { cls: "book-tag eng", txt: "核心28篇" };
      return { cls: "book-tag eng", txt: "英语二" };
    }
    if (cardOrMod.subject === "math") {
      return { cls: "book-tag", txt: "数学二" };
    }
    if (cardOrMod.subject === "circuit") {
      const title = cardOrMod.book === "circuit-handbook" ? "系统手册" : "高频速查";
      return { cls: "book-tag daily", txt: title };
    }
    if (cardOrMod.book === "pol_sprint") return { cls: "book-tag daily", txt: "考前加练" };
    if (cardOrMod.book === "pol_xiao4") return { cls: "book-tag xiao4-tag", txt: "肖四马原" };
    if (cardOrMod.book === "hanxiao") return { cls: "book-tag daily", txt: "韩校补充" };
    if (cardOrMod.module === "daily_past_essays" || cardOrMod.id === "daily_past_essays") return { cls: "book-tag", txt: "近五年真题" };
    if (cardOrMod.book === "pol_review") return { cls: "book-tag daily", txt: "客观题辨析" };
    if (cardOrMod.book === mnemonicModule) return { cls: "book-tag daily", txt: "政治口诀" };
    return cardOrMod.book === "daily"
      ? { cls: "book-tag daily", txt: "一页纸" }
      : { cls: "book-tag", txt: "其它补充" };
  }

  // ---------------- RENDER HOME ----------------
  // Quick tests track one result per source card separately from spaced recall.
  const quizSubjects = { politics: "政治", english: "英语二", math: "数学二", circuit: "840 电路" };
  let quizRound = null;

  function quizBank(subject) {
    return window.QUICK_QUIZ.filter(([id]) => cardById.get(id)?.subject === subject);
  }

  function quizErrors(subject) {
    return quizBank(subject).filter(([id]) => progress.quizResults[id] === false);
  }

  function exitQuiz() {
    if (quizRound) quizRound = null;
    else ui.tab = "home";
    switchView();
    el.mainView.scrollTop = 0;
    return true;
  }

  function renderQuiz() {
    const bank = quizBank(ui.subject);
    const wrong = quizErrors(ui.subject);
    const panel = el.views.quiz;
    const retry = wrong.length ? `<button data-action="retry" class="quiz-alt">错题重练 · ${wrong.length} 题</button>` : "";
    if (!quizRound) {
      const correct = bank.filter(([id]) => progress.quizResults[id] === true).length;
      panel.innerHTML = `<section class="quiz-paper">
        <small>本学科记录 · 共 ${bank.length} 题</small>
        <h2>答对 ${correct} 题，待巩固 ${wrong.length} 题</h2>
        <div class="meter"><span style="width:${100 * correct / bank.length}%"></span></div>
        <p>随机快测优先抽取未做过的题。答题后可查看解析、核对讲义，答对的错题会自动移出。</p>
        <button class="quiz-main" data-action="quick">随机快测 · 5 题</button>
        ${retry}<button class="quiz-alt" data-action="all">全部练习 · ${bank.length} 题</button>
        </section>`;
      return;
    }
    const { questions, index, score, selected } = quizRound;
    if (index === questions.length) {
      panel.innerHTML = `<section class="quiz-paper">
        <small>本轮完成</small><h2>答对 ${score} / ${index} 题</h2>
        <p>${wrong.length ? "本学科还有 " + wrong.length + " 道错题，可以再练一次。" : "本学科已没有待重练的错题。"}</p>
        ${retry}<button class="quiz-main" data-action="finish">返回快测</button></section>`;
      return;
    }
    const { id, prompt, answers, explanation, options } = questions[index];
    const card = cardById.get(id);
    const done = selected !== null;
    const answer = done ? `<div class="analysis" role="status">
      <b>${selected === 0 ? "回答正确" + (quizRound.lantern ? " · " + quizRound.lantern : "") : "正确答案为 " + renderRichText("ABCD"[options.indexOf(0)])}</b>
      <p>${renderRichText(explanation)}</p>
      <button class="chip-sm" data-action="source">原件第 ${card.sourcePdf.page} 页 ↗</button>
      <button class="chip-sm" data-action="recall">回看知识卡</button>
      </div><button class="quiz-main" data-action="next">${index + 1 === questions.length ? "查看结果" : "下一题 →"}</button>` : "";
    panel.innerHTML = `<section class="quiz-paper">
      <small>第 ${index+1} / ${questions.length} 题 · 已答对 ${score} 题</small>
      <div class="meter"><span style="width:${100 * (index + Number(done)) / questions.length}%"></span></div>
      <h3>${renderRichText(prompt)}</h3>
      ${options.map((key, i) => {
        const mark = !done ? "" : key === 0 ? "correct" : selected === key ? "incorrect" : "";
        return `<button class="choice ${mark}" data-choice="${key}" ${done ? "disabled" : ""}>
          <strong>${renderRichText("ABCD"[i])}</strong><span>${renderRichText(answers[key])}</span>
          ${mark === "correct" ? "✓" : mark ? "×" : ""}</button>`;
      }).join("")}
      ${answer}</section>`;
  }

  $("btnQuiz").addEventListener("click", () => {
    quizRound = null;
    ui.tab = "quiz";
    switchView();
    el.mainView.scrollTop = 0;
  });

  el.views.quiz.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button) return;
    const { action, choice } = button.dataset;
    if (["quick", "all", "retry"].includes(action)) {
      let bank = shuffleArray(action === "retry" ? quizErrors(ui.subject) : quizBank(ui.subject));
      if (action === "quick") {
        const seen = ([id]) => Number(id in progress.quizResults);
        bank = bank.sort((a, b) => seen(a) - seen(b)).slice(0, 5);
      }
      const questions = bank.map(([id, prompt, answers, explanation]) =>
        ({ id, prompt, answers, explanation, options: shuffleArray([0, 1, 2, 3]) }));
      quizRound = { questions, index: 0, score: 0, selected: null };
    } else if (action === "finish") return exitQuiz();
    else if (action === "next") {
      quizRound.index++;
      quizRound.selected = null;
    } else {
      const { id } = quizRound.questions[quizRound.index];
      const card = cardById.get(id);
      if (action === "source") return openSourcePdf(card.sourcePdf.id, card.sourcePdf.page);
      if (action === "recall") {
        el.deckModalBody.innerHTML = card.blocks.map(block => (block.items || []).map(item =>
          `<div class="recap"><b>${renderRichText(item.q)}</b><p>${renderAnswerLine(stripClozeRaw(item.a), "read", card.subject)}</p></div>`
        ).join("")).join("");
        return showDeckModal(card.title);
      }
      if (choice === undefined || quizRound.selected !== null) return;
      quizRound.selected = Number(choice);
      const correct = quizRound.selected === 0;
      quizRound.score += Number(correct);
      progress.quizResults[id] = correct;
      quizRound.lantern = correct ? lantern.earn(id, 2) : "";
      const today = todayKey();
      progress.dailyLog[today] = (progress.dailyLog[today] || 0) + 1;
      persist();
      Bridge.haptic();
    }
    renderQuiz();
    if (choice === undefined) el.mainView.scrollTop = 0;
    else el.views.quiz.querySelector(".analysis").scrollIntoView({ block: "nearest" });
  });

  const wordStudy = window.WordStudy.create({
    state: () => progress, day: todayKey, show: showDeckModal,
    save() { lastGradeUndo = null; persist(); renderReviewHome(); },
    tag: assessmentTag, shuffle: shuffleArray, haptic: Bridge.haptic,
  });

  function renderSprintHome() {
    $("sprintHome").classList.toggle("hidden", ui.subject !== "politics");
    if (ui.subject !== "politics") return;
    const pending = sprintRequired.filter(sprintPending);
    const weak = pending.filter(needsPractice);
    $("sprintCount").textContent = `48 问 · 已拿下 ${sprintRequired.length - pending.length}/${sprintRequired.length} 张`;
    $("sprintNext").textContent = pending.length ? (pending.length === sprintRequired.length ? "开始背" : "背剩余") : "再背一轮";
    $("sprintWeak").textContent = "查漏 " + weak.length + " 张";
  }

  $("sprintHome").addEventListener("click", event => {
    const button = event.target.closest("[data-sprint]");
    if (!button) return;
    const pending = sprintRequired.filter(sprintPending);
    const [label, cards] = {
      cases: ["肖四马原 · 四套八问", sprintCases],
      topics: ["肖四马原 · 原理", sprintTopics],
      todo: ["肖四马原 · 必背", pending.length ? pending : sprintRequired],
      weak: ["肖四马原 · 查漏", sprintRequired.filter(needsPractice)],
      essays: ["分析题 · 自拟预测", moduleCards("pol_sprint_essays")],
      choices: ["选择题 · 易混辨析", moduleCards("pol_sprint_choices")],
    }[button.dataset.sprint];
    if (!cards.length) return showToast("标为没背出、模糊或含模糊小点的必背卡会留在这里");
    startDeck(cards.map(card => card.id), label);
  });

  function renderHome() {
    renderSprintHome();
    wordStudy.updateHome();
    lantern.update();
    const subj = ui.subject;
    $("mathAssessmentLegend").classList.toggle("hidden", subj !== "math");
    document.documentElement.setAttribute("data-subject", subj);
    document.querySelectorAll("#subjectSwitcher .subj-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.subj === subj);
      b.setAttribute("aria-pressed", String(b.dataset.subj === subj));
    });
    $("shanhePromoBanner").classList.toggle("hidden", subj !== "politics" || !conferenceLibrary.meetings.length);
    $("stationCount").textContent = conferenceLibrary.meetings.length + " 站 · 航图与年表";
    updateFuzzyMiniBanner();
    renderReviewHome();
    renderStudyPlanHome();

    const subjCards = cardsBySubj[subj] || polCards;
    const st = calcStats(subjCards);
    const pct = st.total ? Math.round((st.mastered / st.total) * 100) : 0;

    $("subjectSummary").textContent = (subj === "politics" ? "全库 · " : "") + `已掌握 ${st.mastered} / ${st.total} 张`;
    $("statMastered").textContent = `进度 ${pct}%`;
    $("subjectFill").style.width = pct + "%";
    $("weakBadge").textContent = subjCards.filter(needsPractice).length || "";
    $("quizBadge").textContent = quizErrors(subj).length || "";
    const recent = cardById.get(progress.lastRead[subj]);
    $("resumeCard").classList.toggle("hidden", !recent);
    $("resumeCard").querySelector("b").innerHTML = renderRichText(recent?.title || "");
    $("shelfKicker").textContent = "专题学习";
    $("btnXiao4ReferenceHome").classList.toggle("hidden", subj !== "politics");
    $("btnCircuitHandbookHome").classList.toggle("hidden", subj !== "circuit");

    const segsBySubj = {
      politics: [
        { k: "all", label: "全部" },
        { k: "pol_xiao4", label: "肖四必背" },
        { k: "pol_sprint", label: "考前加练" },
        { k: "daily", label: "一页纸" },
        { k: "hanxiao", label: "韩校" },
        { k: "pol_mnemonics", label: "口诀" },
      ],
      english: [
        { k: "all", label: "全部英语二" },
        { k: "eng_sent", label: "表达与主题" },
        { k: "eng_vocab", label: "核心词汇" },
      ],
      math: [{ k: "all", label: "全部" }, { k: "calculus", label: "高等数学" }, { k: "linear", label: "线性代数" }],
      circuit: [
        { k: "all", label: "全部" },
        { k: "circuit840", label: "高频速查" },
        { k: "circuit-handbook", label: "系统手册" },
      ],
    };
    const segs = segsBySubj[subj] || segsBySubj.politics;
    if (!segs.some((s) => s.k === ui.homeBook)) ui.homeBook = "all";
    $("bookSegment").classList.toggle("hidden", segs.length <= 1);
    $("bookSegment").innerHTML = segs
      .map((s) => `<button class="seg-btn ${ui.homeBook === s.k ? "active" : ""}" data-book="${s.k}">${s.label}</button>`)
      .join("");

    const mods = ALL_MODULES.filter(m => m.subject === subj && (ui.homeBook === "all" ||
      (subj === "math" ? (["matrix_rank", "linear_advanced"].includes(m.id) ? "linear" : "calculus") : m.book) === ui.homeBook));
    $("moduleList").innerHTML = mods.map((m, idx) => {
      const cards = moduleCards(m.id);
      const { total, mastered } = calcStats(cards);
      const first = cards[0].sourcePdf;
      return `<div class="topic">
        <button class="module-card" data-mid="${m.id}">
          <span class="sticker" style="--sprite:${[5,3,4,7,6,1,2,0][idx % 8]}" aria-hidden="true"></span>
          <span><b>${renderRichText(m.name)}</b><small>${renderRichText(m.desc)}</small>
          <span class="topic-meta"><span class="meter"><span style="width:${mastered / total * 100}%"></span></span>${mastered} / ${total} 张</span></span>
        </button>
        <button class="page-link" data-document="${first.id}" data-page="${first.page}" aria-label="打开${escapeHtml(m.name)}原件第${first.page}页">第 ${first.page} 页 ↗</button>
      </div>`;
    }).join("");
  }

  function needsPractice(card) {
    return ["weak", "fuzzy"].includes(progress.status[card.id]) || countCardFuzzyItems(card.id) > 0;
  }

  $("resumeCard").addEventListener("click", () => {
    const card = cardById.get(progress.lastRead[ui.subject]);
    if (!card) return;
    const ids = moduleCards(card.module).map(c => c.id);
    startDeck(ids, moduleById.get(card.module).name, ids.indexOf(card.id));
  });

  const books = [
    ["politics-english", "政治与英语二精炼提纲", 24],
    ["math2", "数学二核心技巧分级讲义", 41],
    ["circuit-handbook", "电路知识点系统梳理手册", 82],
    ["circuit840", "840 电路高频公式速查", 3],
  ];
  $("btnLibrary").addEventListener("click", () => {
    const ids = new Set(cardsBySubj[ui.subject].map(card => card.sourcePdf.id));
    const groups = [true, false].map(current => ({
      label: current ? "当前科目 · 从上次阅读处打开" : "其他资料",
      options: books.filter(([id]) => ids.has(id) === current).map(([id, label, pages]) => {
        const saved = window.AndroidBridge?.readingPage?.(id);
        return { label, detail: saved ? `续读 ${saved} / ${pages} 页` : `${pages} 页`, select: () => openSourcePdf(id) };
      }),
    }));
    openGroupedPicker({ title: "离线资料库", groups });
  });

  // PDF page numbers are one-based at the WebView boundary, including cross-page questions.
  window.studyFromPage = (id, page) => {
    const matches = practiceCards.filter(card => card.sourcePdf?.id === id &&
      (card.sourcePdf.page === page || card.blocks.some(block => block.items?.some(item => item.sourcePage === page))));
    if (!matches.length) {
      showToast("本页没有关联卡片");
      return;
    }
    const ids = matches.map(c => c.id);
    const label = `原件第 ${page} 页 · ${ids.length} 张`;
    openGroupedPicker({ title: label, groups: [{ options: matches.map((card, index) => ({
      label: card.title, detail: moduleById.get(card.module).name,
      select: () => startDeck(ids, label, index),
    })) }] });
  };

  function openSourcePdf(id, page = 0) {
    if (typeof window.AndroidBridge?.readWithCards === "function") {
      const pages = new Set();
      for (const card of practiceCards) {
        if (card.sourcePdf?.id !== id) continue;
        pages.add(card.sourcePdf.page);
        for (const block of card.blocks) {
          for (const item of block.items || []) if (item.sourcePage) pages.add(item.sourcePage);
        }
      }
      window.AndroidBridge.readWithCards(id, page, JSON.stringify([...pages]));
    } else if (typeof window.AndroidBridge?.openMaterial === "function") {
      window.AndroidBridge.openMaterial(id, page);
    } else {
      showToast("请在 Android 应用中打开 PDF 原件");
    }
  }

  document.querySelectorAll("[data-source-pdf]").forEach((button) => {
    button.addEventListener("click", () => openSourcePdf(button.dataset.sourcePdf, Number(button.dataset.sourcePage || 0)));
  });
  $("cardSourcePdf").addEventListener("click", () => {
    const source = cardById.get(ui.deck[ui.deckIndex])?.sourcePdf;
    if (source) openSourcePdf(source.id, source.page);
  });

  for (const id of ["btnXiao4ReferenceHome", "btnXiao4ReferenceModule"]) {
    $(id).addEventListener("click", () => openSourcePdf("politics-english", 5));
  }

  // ---------------- RENDER MODULE LIST ----------------
  function openModuleList(moduleId) {
    ui.activeModuleId = moduleId;
    ui.activeSubFilter = "all";
    ui.activeStatusFilter = "all";
    ui.subview = "moduleList";
    switchView();
    renderModuleList();
    el.mainView.scrollTop = 0;
  }

  function getFilteredModuleCards() {
    let list = moduleCards(ui.activeModuleId);
    if (ui.activeSubFilter !== "all") {
      list = list.filter((c) => c.sub === ui.activeSubFilter);
    }
    if (ui.activeStatusFilter === "unmastered") {
      list = list.filter((c) => c.book === "pol_xiao4" ? sprintPending(c) : progress.status[c.id] !== "mastered");
    } else if (ui.activeStatusFilter === "weak") {
      list = list.filter(needsPractice);
    } else if (ui.activeStatusFilter === "star") {
      list = list.filter((c) => !!progress.starred[c.id]);
    }
    return list;
  }

  function renderModuleList() {
    const mod = moduleById.get(ui.activeModuleId);
    if (!mod) return;
    const allModCards = moduleCards(mod.id);
    const ms = calcStats(allModCards);

    $("moduleBanner").innerHTML = `
      <h2>${renderRichText(mod.name)}</h2>
      <p>${renderRichText(mod.desc)} · 共 ${ms.total} 张卡，已拿下 ${ms.mastered} 张，待强化 ${ms.weak + ms.fuzzy} 张</p>
    `;
    $("btnXiao4ReferenceModule").classList.toggle("hidden", mod.book !== "pol_xiao4");

    const subs = [];
    allModCards.forEach((c) => {
      if (!subs.includes(c.sub)) subs.push(c.sub);
    });
    if (mod.id === mnemonicModule) {
      const onlineIndex = subs.indexOf("网络精选");
      if (onlineIndex > 0) subs.unshift(...subs.splice(onlineIndex, 1));
    }
    const subWrap = $("moduleSubChips");
    const chapterRatings = new Map(allModCards.map((card) => [card.sub, card.chapterAssessment]));
    if (subs.length > 1) {
      subWrap.classList.remove("hidden");
      subWrap.innerHTML =
        `<button class="chip-sm ${ui.activeSubFilter === "all" ? "active" : ""}" data-sub="all">全部小节 (${allModCards.length})</button>` +
        subs
          .map((s) => {
            const cnt = allModCards.filter((c) => c.sub === s).length;
            return `<button class="chip-sm ${ui.activeSubFilter === s ? "active" : ""}" data-sub="${escapeHtml(s)}">${assessmentTag(chapterRatings.get(s))}${renderRichText(s)} (${cnt})</button>`;
          })
          .join("");
    } else {
      subWrap.classList.add("hidden");
    }

    document.querySelectorAll("#statusFilterPills .chip-sm").forEach((b) => {
      b.classList.toggle("active", b.dataset.st === ui.activeStatusFilter);
    });

    const filtered = getFilteredModuleCards();
    const listEl = $("cardIndexList");
    if (!filtered.length) {
      listEl.innerHTML = `<div class="empty-state"><div class="empty-icon">📭</div><div class="empty-title">该筛选条件下暂无卡片</div></div>`;
      return;
    }

    listEl.innerHTML = filtered
      .map((c, idx) => {
        const st = progress.status[c.id] || "";
        const star = progress.starred[c.id] ? "★ " : "";
        const fCnt = countCardFuzzyItems(c.id);
        const fBadge = fCnt ? `<span class="card-fuzzy-pill">🟠 ${fCnt}模糊点</span>` : "";
        const recallQuestion = c.blocks.find((block) => block.stage === "recall")?.items[0]?.q;
        const preview = stripClozeRaw(recallQuestion || c.blocks[0]?.cnPrompt || c.blocks[0]?.items?.[0]?.q || c.prompt || c.blocks[0]?.text || "");
        return `
          <div class="index-item" data-cid="${c.id}" data-idx="${idx}">
            <div class="index-item-body">
              <div class="index-item-meta">
                <span class="badge-tag">${renderRichText(c.badge || c.sub)}</span>
                <span class="badge-tag">${c._blanks} 空</span>
                ${fBadge}
              </div>
              <div class="index-item-title">${assessmentTag(c.assessment)}${star}${renderRichText(c.title)}</div>
              <div class="index-item-preview">${renderRichText(preview)}</div>
            </div>
            <span class="index-status-dot ${st}"></span>
          </div>`;
      })
      .join("");
  }

  // ---------------- RENDER STUDY DECK (UPGRADED QUESTION-FIRST BLIND RECALL + SUB-FUZZY!) ----------------
  function startDeck(cardIds, label, startIndex = 0, { dailyScope = null, review = false, planQueue = "" } = {}) {
    ui.deck = cardIds.slice();
    ui.deckLabel = label;
    ui.deckIndex = Math.max(0, Math.min(startIndex, Math.max(0, ui.deck.length - 1)));
    ui.dailyScope = dailyScope;
    ui.reviewSession = review || planQueue ? new Set() : null;
    ui.planQueue = planQueue;
    ui.cardAllRevealed = false;
    ui.tab = "study";
    ui.subview = null;
    switchView();
    renderStudyCard();
    el.mainView.scrollTop = 0;
  }

  function shuffleArray(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function dailyCards(scope) {
    return (cardsBySubj[scope.subject] || []).filter((card) => scope.modules.includes(card.module));
  }

  function dailyScopeKey(scope) {
    return `${scope.subject}:${[...scope.modules].sort().join(",")}`;
  }

  function currentDailyPlan(scope, day = todayKey()) {
    if (!scope || progress.dailyStudy?.date !== day) return null;
    return progress.dailyStudy.plans[dailyScopeKey(scope)] || null;
  }

  function drawDailyCards(cards, count) {
    const unmastered = cards.filter((card) => progress.status[card.id] !== "mastered");
    return shuffleArray(unmastered.length >= count ? unmastered : cards)
      .slice(0, count).map((card) => card.id);
  }

  function dailyCardsRemaining(scope, plan) {
    const drawn = new Set([...plan.base, ...plan.extra]);
    return dailyCards(scope).filter((card) => !drawn.has(card.id));
  }

  function saveDailyPlan(scope, day) {
    if (progress.dailyStudy?.date !== day) progress.dailyStudy = { date: day, plans: {} };
    const key = dailyScopeKey(scope);
    let plan = progress.dailyStudy.plans[key];
    if (!plan) {
      plan = { base: drawDailyCards(dailyCards(scope), DAILY_TARGET), extra: [], done: [] };
      progress.dailyStudy.plans[key] = plan;
    } else {
      // A content update can retire a card while the day's draw is still active.
      const eligible = new Set(dailyCards(scope).map((card) => card.id));
      if ([...plan.base, ...plan.extra].some((id) => !eligible.has(id))) {
        plan.base = plan.base.filter((id) => eligible.has(id));
        plan.extra = plan.extra.filter((id) => eligible.has(id));
        plan.done = plan.done.filter((id) => eligible.has(id));
        plan.base.push(...drawDailyCards(dailyCardsRemaining(scope, plan), DAILY_TARGET - plan.base.length));
      }
    }
    persist();
    return plan;
  }

  function startDailyDeck(scope) {
    const plan = saveDailyPlan(scope, todayKey());
    const ids = [...plan.base, ...plan.extra];
    const firstPending = ids.findIndex((id) => !plan.done.includes(id));
    startDeck(ids, "今日随机抽背", firstPending < 0 ? ids.length - 1 : firstPending, { dailyScope: scope });
  }

  function renderDailyStudy() {
    const plan = currentDailyPlan(ui.dailyScope);
    $("dailyStudyPanel").classList.toggle("hidden", !plan);
    $("btnShuffleDeck").classList.toggle("hidden", !!ui.dailyScope);
    if (!plan) return;
    const baseDone = plan.base.filter((id) => plan.done.includes(id)).length;
    const extraDone = plan.extra.filter((id) => plan.done.includes(id)).length;
    const baseComplete = baseDone === plan.base.length;
    const hasRemaining = baseComplete && dailyCardsRemaining(ui.dailyScope, plan).length > 0;
    $("dailyStudyProgress").textContent = `今日已背 ${baseDone}/${plan.base.length}` +
      (plan.extra.length ? ` · 补充 ${extraDone}/${plan.extra.length}` : "");
    $("dailyStudyHint").textContent = baseComplete && !hasRemaining
      ? "所选范围已全部抽出"
      : `每天 ${spacedReview.resetLabel} 刷新`;
    $("btnDailySupplement").classList.toggle("hidden", !hasRemaining);
  }

  function renderStudyCard() {
    lantern.update();
    const mode = progress.prefs.maskMode || "cloze";
    document.querySelectorAll("#maskModeBar .mode-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.mode === mode);
    });
    $("studyDeckName").innerHTML = renderRichText(ui.deckLabel);
    renderDailyStudy();
    renderReviewSession();
    const clozeModeButton = $("maskModeBar").querySelector('[data-mode="cloze"]');

    if (!ui.deck.length) {
      visibleStudyCard = "";
      clozeModeButton.textContent = "关键词挖空";
      $("studyCardWrap").classList.add("hidden");
      $("studyEmpty").classList.remove("hidden");
      el.studyFooter.classList.add("hidden");
      $("studyCounter").textContent = "0 / 0";
      return;
    }

    $("studyCardWrap").classList.remove("hidden");
    $("studyEmpty").classList.add("hidden");
    if (ui.tab === "study") el.studyFooter.classList.remove("hidden");

    if (ui.deckIndex >= ui.deck.length) ui.deckIndex = ui.deck.length - 1;
    if (ui.deckIndex < 0) ui.deckIndex = 0;

    const card = cardById.get(ui.deck[ui.deckIndex]);
    if (ui.tab === "study" && progress.lastRead[card.subject] !== card.id) {
      progress.lastRead[card.subject] = card.id;
      persist();
    }
    document.documentElement.setAttribute("data-subject", card.subject || "politics");
    $("studyCounter").textContent = `${ui.deckIndex + 1} / ${ui.deck.length}`;
    const progFill = $("studyProgressFill");
    if (progFill) {
      progFill.style.width = `${Math.round(((ui.deckIndex + 1) / Math.max(1, ui.deck.length)) * 100)}%`;
    }
    if (visibleStudyCard !== card.id) {
      visibleStudyCard = card.id;
      motion.play($("studyCard"), ui.deckIndex < visibleStudyIndex ? "previous" : "card");
      visibleStudyIndex = ui.deckIndex;
    }

    const bookTag = $("cardBookTag");
    const bt = bookTagInfo(card);
    bookTag.textContent = bt.txt;
    bookTag.className = bt.cls;

    $("cardBadge").innerHTML = renderRichText(card.badge || "核心考点");
    $("cardSub").innerHTML = assessmentTag(card.chapterAssessment) + renderRichText(card.sub);
    $("cardTitle").innerHTML = renderRichText(card.title);
    const assessment = $("cardAssessment");
    assessment.classList.toggle("hidden", !card.assessment);
    assessment.dataset.assessment = card.assessment || "";
    assessment.innerHTML = renderRichText(card.assessment || "");
    assessment.setAttribute("aria-label", card.assessment ? `评级 ${card.assessment}` : "");
    const materialCues = $("cardMaterialCues");
    materialCues.open = false;
    materialCues.classList.toggle("hidden", !card.cues?.length);
    $("cardMaterialCueText").innerHTML = renderRichText(card.cues?.join("\n") || "");
    const sourceButton = $("cardSourcePdf");
    sourceButton.classList.toggle("hidden", !card.sourcePdf);
    if (card.sourcePdf) sourceButton.textContent = (card.book === "pol_sprint" ? "相关提纲 · 第 " : "核对原件 · 第 ") + card.sourcePdf.page + " 页";
    renderReviewCardMeta(card.id);

    const promptEl = $("cardPrompt");
    const hasRecall = card.blocks.some((block) => block.stage === "recall");
    clozeModeButton.textContent = hasRecall ? "按要点挖空" : "关键词挖空";
    if (card.prompt && !hasRecall) {
      promptEl.innerHTML = renderRichText(card.prompt);
      promptEl.classList.remove("hidden");
    } else {
      promptEl.classList.add("hidden");
    }

    const diagramsEl = $("cardDiagrams");
    if (diagramsEl) {
      if (card.diagrams && card.diagrams.length) {
        diagramsEl.innerHTML = card.diagrams
          .map(
            (fig, idx) => `
              <figure class="circuit-fig" data-zoom-src="${escapeHtml(fig.src)}" data-zoom-cap="${escapeHtml(fig.caption || card.title)}" tabindex="0" role="button" aria-label="点击放大查看${escapeHtml(fig.caption || "电路图")}">
                <div class="circuit-fig-canvas">
                  <img src="${escapeHtml(fig.src)}" alt="${escapeHtml(fig.caption || card.title)}" loading="eager" />
                </div>
                <figcaption class="circuit-fig-bar">
                  <span class="circuit-fig-badge">${escapeHtml(fig.badge || "840 标准图")}${card.diagrams.length > 1 ? ` ${idx + 1}/${card.diagrams.length}` : ""}</span>
                  <span class="circuit-fig-cap">${escapeHtml(fig.caption || "")}</span>
                  <span class="circuit-fig-zoom">放大 ⤢</span>
                </figcaption>
              </figure>`
          )
          .join("");
        diagramsEl.classList.remove("hidden");
      } else {
        diagramsEl.innerHTML = "";
        diagramsEl.classList.add("hidden");
      }
    }

    const st = progress.status[card.id] || "";
    const stEl = $("cardStatusDot");
    if (st === "mastered") {
      stEl.textContent = "已拿下";
      stEl.className = "status-badge mastered";
    } else if (st === "fuzzy") {
      stEl.textContent = "模糊巩固";
      stEl.className = "status-badge fuzzy";
    } else if (st === "weak") {
      stEl.textContent = "待强化";
      stEl.className = "status-badge weak";
    } else {
      stEl.textContent = "";
      stEl.className = "status-badge hidden";
    }

    const starBtn = $("btnStarCard");
    const isStarred = !!progress.starred[card.id];
    starBtn.textContent = isStarred ? "★" : "☆";
    starBtn.classList.toggle("starred", isStarred);

    $("btnMarkWeak").classList.toggle("selected", st === "weak");
    $("btnMarkFuzzy").classList.toggle("selected", st === "fuzzy");
    $("btnMarkMastered").classList.toggle("selected", st === "mastered");

    const examKey = examLibrary.idForCard(card);
    const exam = examLibrary.exams[examKey];
    const examPanel = $("cardExamOriginal");
    examPanel.classList.toggle("hidden", !exam);
    examPanel.innerHTML = exam ? `<details open>
      <summary>原题材料</summary>${examLibrary.renderMaterial(examKey, escapeHtml)}</details>` : "";
    const blocksEl = $("cardBlocks");
    const drillBlocks = [];
    const recallBlocks = [];
    const mnemonicBlocks = [];
    card.blocks.forEach((b, bi) => {
        const isRecall = b.stage === "recall";
        const isMnemonic = card.subject === "politics" && b.type === "mnemonic" && /口诀|顺口溜/.test(b.label);
        const dest = isRecall ? recallBlocks : hasRecall && isMnemonic ? mnemonicBlocks : drillBlocks;
        const isRefOnly = b.hideAll === false;
        const typeClsBase = `cblock type-${b.type || "point"}`;

        // CASE 1: Structured Q->A items (Every question stem stays 100% visible + each sub-item can be marked fuzzy!)
        if (b.items && b.items.length) {
          const rowsHtml = b.items
            .map((it, qi) => {
              const qaHidden = mode === "blind" && !ui.cardAllRevealed;
              const answerMode = mode === "blind" ? "read" : mode;
              const ansHtml = isRecall && !isMnemonic
                ? `<div class="recall-answer-lines">${it.a.split("\n").map((point) => `<p>${renderAnswerLine(point, answerMode, card.subject)}</p>`).join("")}</div>`
                : renderAnswerLine(it.a, answerMode, card.subject);
              const context = !exam && isRecall && it.context && (qi === 0 || it.context !== b.items[qi - 1].context)
                ? `<p class="recall-context">${renderRichText(it.context)}</p>` : "";
              const reference = (isRecall || isMnemonic) && it.reference
                ? `<div class="recall-source" data-post-answer hidden>
                    ${it.explanation ? `<p>${renderRichText(it.explanation)}</p>` : ""}
                    ${it.sourcePage
                      ? `<button class="chip-sm" type="button" data-item-source="${Number(it.sourcePage)}">核对${renderRichText(it.reference)}</button>`
                      : renderRichText(it.reference)}
                  </div>` : "";
              const question = isRecall && exam ? exam.questions[qi] || it.q : it.q;
              const guide = isRecall && exam ? examLibrary.renderGuide(examKey, qi, escapeHtml) : "";
              const previous = b.items[qi - 1];
              const showTopic = it.topic &&
                (it.topic !== previous?.topic || it.assessment !== previous?.assessment);
              const fkey = `${card.id}::qa::${bi}::${qi}`;
              const isFuz = !!progress.fuzzyItems[fkey];
              return `
                <div class="qa-row${qaHidden ? " qa-blind-hidden" : ""}${isFuz ? " is-sub-fuzzy" : ""}" data-qa-row="${bi}-${qi}" data-fkey="${escapeHtml(fkey)}">
                  ${context}
                  ${showTopic ? `<div class="qa-topic-row">
                    ${assessmentTag(it.assessment)}
                    <span class="qa-topic">${renderRichText(it.topic)}</span>
                  </div>` : ""}
                  <div class="qa-q">
                    <span class="qa-q-num">${qi + 1}</span>
                    <span class="qa-q-body">${it.topic ? "" : assessmentTag(it.assessment)}${renderRichText(question)}</span>
                    <button class="sub-fuzzy-btn${isFuz ? " active" : ""}" data-sfuzzy-qa="${bi}:${qi}" title="单独标此条为模糊">${isFuz ? "已标模糊" : "标模糊"}</button>
                  </div>
                  <button type="button" class="qa-veil" data-qatoggle="${bi}-${qi}">先口答，轻触核对 ${window.StudyText.blanks(it.a).length} 处</button>
                  <div class="qa-a">${ansHtml}${guide}${reference}${isMnemonic
            ? mnemonicDecode(it.bridge || it.decode, true, "口诀展开", it.decode || "")
            : mnemonicDecode(it.decode, true, "核对原卡")}</div>
                </div>`;
            })
            .join("");
          dest.push(`
            <div class="${typeClsBase}${isRecall ? " recall-block" : ""}" data-block-idx="${bi}" data-has-qa="1" data-ref="0">
              <div class="cblock-head">
                <span class="cblock-label">${renderRichText(b.label)}</span>
              </div>
              ${card.subject === "english" && b.items.some(item => item.a.includes("[")) ?
                '<div class="slot-guide"><span class="sticker" aria-hidden="true"></span>写作时可替换<span class="replace-slot">金色部分</span></div>' : ""}
              <div class="qa-list">${rowsHtml}</div>
            </div>`);
          return;
        }

        // CASE 2: Prose / Sentence / Essay / Timeline / Reference block
        const isBlindHidden = !isRefOnly && mode === "blind" && !ui.cardAllRevealed;
        const isCollapsed = isRefOnly;
        const innerHtml = renderClozeHtml(b.text, mode === "blind" ? "read" : mode);
        const fkey = `${card.id}::blk::${bi}`;
        const isFuz = !!progress.fuzzyItems[fkey];
        const typeCls = `${typeClsBase}${isBlindHidden ? " blind-hidden" : ""}${isCollapsed ? " collapsed" : ""}${isFuz ? " is-sub-fuzzy" : ""}`;

        let toggleBtn = "";
        if (isRefOnly) {
          toggleBtn = `<button class="cblock-toggle" data-ctoggle="${bi}">点击展开</button>`;
        } else if (mode === "blind") {
          toggleBtn = `<button class="cblock-toggle" data-btoggle="${bi}">${isBlindHidden ? "点击揭晓" : "重新遮挡"}</button>`;
        }
        const fuzzyBtn = !isRefOnly
          ? `<button class="sub-fuzzy-btn${isFuz ? " active" : ""}" data-sfuzzy-blk="${bi}" title="单独标此块为模糊">${isFuz ? "已标模糊" : "标模糊"}</button>`
          : "";

        const englishExplanation = card.subject === "english" && (b.postAnswer || b.hint);
        const cnBox = b.cnPrompt
          ? `<div class="cn-prompt-box">
               <div class="cn-prompt-text">${escapeHtml(b.cnPrompt)}</div>
               ${b.hint && !englishExplanation ? `<div class="cn-hint-text">提示 · ${escapeHtml(b.hint)}</div>` : ""}
             </div>`
          : "";

        // Concrete question box shown in Blind mode (and as cue for prose blocks)
        const qpBox =
          b.qPrompt && (mode === "blind" || (mode === "cloze" && !isRefOnly && !b.cnPrompt))
            ? `<div class="qprompt-box">${renderRichText(b.qPrompt)}</div>`
            : b.blindPrompt && mode === "blind"
            ? `<div class="qprompt-box">${renderRichText(b.blindPrompt)}</div>`
            : "";

        const veilLabel = b.cnPrompt
          ? "对照上方中文句口头汉译英，轻触揭晓完整英文"
          : b.blindPrompt
          ? "对照上方参考中文口头复述英文范文，轻触揭晓原文"
          : `先对着上方设问自己复述，轻触揭晓【${renderRichText(b.label)}】`;

        dest.push(`
          <div class="${typeCls}" data-block-idx="${bi}" data-has-qa="0" data-ref="${isRefOnly ? "1" : "0"}" data-fkey="${escapeHtml(fkey)}">
            <div class="cblock-head">
              <span class="cblock-label">${renderRichText(b.label)}</span>
              <div class="cblock-head-actions">${fuzzyBtn}${toggleBtn}</div>
            </div>
            ${cnBox}
            ${qpBox}
            ${!isRefOnly ? `<div class="blind-veil" data-btoggle="${bi}">${veilLabel}</div>` : ""}
            <div class="cblock-text">${innerHtml}${englishExplanation
              ? `<div class="cn-hint-text" data-post-answer hidden>讲解 · ${escapeHtml(englishExplanation)}</div>`
              : ""}</div>
          </div>`);
    });
    const drill = drillBlocks.join("");
    if (hasRecall) {
      const legacyPrompt = card.prompt && !exam ? `<p class="recall-context">${renderRichText(card.prompt)}</p>` : "";
      blocksEl.innerHTML = recallBlocks.join("") + mnemonicBlocks.join("") + (drill || legacyPrompt ? `<details class="study-drill"${mode === "read" ? " open" : ""}>
        <summary>分点练习与易错辨析</summary>
        ${legacyPrompt}${drill}
      </details>` : "");
      blocksEl.querySelector(".study-drill")?.addEventListener("toggle", updateRevealBarState);
    } else {
      blocksEl.innerHTML = drill;
    }

    const noteDetails = $("cardNoteDetails");
    const noteInput = $("cardNoteInput");
    const noteBadge = $("cardNoteBadge");
    const notePreview = $("cardNotePreview");
    if (noteDetails && noteInput) {
      const savedNote = progress.notes[card.id] || "";
      noteInput.value = savedNote;
      noteDetails.open = false;
      if (noteBadge) noteBadge.classList.toggle("hidden", !savedNote.trim());
      if (notePreview) {
        notePreview.innerHTML = savedNote.trim() ? renderRichText(savedNote.trim()) : "本地自动保存";
      }
    }

    updateRevealBarState();
  }

  const ICO_EYE = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>';
  const ICO_EYE_OFF = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c6.5 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.53 13.53 0 0 0 2 12s3.5 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" y1="2" x2="22" y2="22"/></svg>';

  function activeStudyElements(selector) {
    return Array.from($("cardBlocks").querySelectorAll(selector)).filter((item) => {
      const drill = item.closest(".study-drill");
      return !drill || drill.open;
    });
  }

  function updateRevealBarState() {
    const mode = progress.prefs.maskMode || "cloze";
    document.querySelectorAll("#cardBlocks [data-post-answer]").forEach((explanation) => {
      const block = explanation.closest(".qa-row") || explanation.closest(".cblock");
      explanation.hidden = block.matches(".blind-hidden, .qa-blind-hidden") ||
        !!block.querySelector(".cloze:not(.revealed):not(.read-mode)");
    });
    const btn = $("btnToggleCardReveal");
    const hint = $("revealHint");
    if (mode === "read") {
      btn.classList.add("hidden");
      hint.textContent = "原文通读模式 · 核心考点与高分搭配已下划线高亮";
      return;
    }
    btn.classList.remove("hidden");
    if (mode === "blind") {
      const qaRows = activeStudyElements(".qa-row");
      const proseBlocks = activeStudyElements('.cblock[data-ref="0"][data-has-qa="0"]');
      const totalTargets = qaRows.length + proseBlocks.length;
      const hiddenTargets =
        activeStudyElements(".qa-row.qa-blind-hidden").length +
        activeStudyElements('.cblock[data-ref="0"][data-has-qa="0"].blind-hidden').length;
      const allOpen = totalTargets > 0 && hiddenTargets === 0;
      ui.cardAllRevealed = allOpen;
      hint.textContent = allOpen
        ? "全部答案已展开 · 点击右侧重新遮挡"
        : `看题盲背 · 已揭晓 ${totalTargets - hiddenTargets}/${totalTargets} 题`;
      btn.innerHTML = allOpen ? `${ICO_EYE_OFF}<span>重新全部遮挡</span>` : `${ICO_EYE}<span>显示本卡全部</span>`;
    } else {
      const allClozes = activeStudyElements(".cloze");
      const revClozes = activeStudyElements(".cloze.revealed");
      const allOpen = allClozes.length > 0 && revClozes.length === allClozes.length;
      ui.cardAllRevealed = allOpen;
      hint.textContent = `已揭晓 ${revClozes.length}/${allClozes.length} 处`;
      btn.innerHTML = allOpen ? `${ICO_EYE_OFF}<span>重新全部遮挡</span>` : `${ICO_EYE}<span>显示本卡全部</span>`;
    }
  }

  function undoLastGrade() {
    const snap = lastGradeUndo;
    if (!snap) return;
    lastGradeUndo = null;
    if (snap.lantern) lantern.undo(snap.cid, snap.tk);
    if (snap.prevStatus === undefined) delete progress.status[snap.cid];
    else progress.status[snap.cid] = snap.prevStatus;
    if (snap.prevReview === undefined) delete progress.reviews[snap.cid];
    else progress.reviews[snap.cid] = snap.prevReview;
    if (snap.prevDailyCount === undefined) delete progress.dailyLog[snap.tk];
    else progress.dailyLog[snap.tk] = snap.prevDailyCount;
    if (snap.addedDailyDone && snap.dailyScope) {
      const plan = currentDailyPlan(snap.dailyScope, snap.tk);
      if (plan) plan.done = plan.done.filter((id) => id !== snap.cid);
    }
    if (snap.addedReviewSession && ui.reviewSession) {
      ui.reviewSession.delete(snap.cid);
    }
    persist();
    Bridge.haptic();
    const idx = ui.deck.indexOf(snap.cid);
    if (idx >= 0) ui.deckIndex = idx;
    else if (snap.prevDeckIndex >= 0 && snap.prevDeckIndex < ui.deck.length) ui.deckIndex = snap.prevDeckIndex;
    ui.cardAllRevealed = false;
    if (ui.tab === "study") {
      renderStudyCard();
      el.mainView.scrollTop = 0;
    } else {
      switchView();
    }
    showToast("已撤销本次自评");
  }

  function markCard(state, button) {
    if (!ui.deck.length) return;
    if (ui.planQueue && refreshDailyClock()) return;
    const tk = todayKey();
    const plan = currentDailyPlan(ui.dailyScope, tk);
    if (ui.dailyScope && !plan) {
      refreshDailyClock();
      return;
    }
    const cid = ui.deck[ui.deckIndex];
    const firstMark = plan && !plan.done.includes(cid);
    const hadSessionMark = ui.reviewSession ? ui.reviewSession.has(cid) : true;
    lastGradeUndo = {
      cid,
      tk,
      prevDeckIndex: ui.deckIndex,
      prevStatus: Object.prototype.hasOwnProperty.call(progress.status, cid) ? progress.status[cid] : undefined,
      prevReview: progress.reviews[cid] ? JSON.parse(JSON.stringify(progress.reviews[cid])) : undefined,
      prevDailyCount: Object.prototype.hasOwnProperty.call(progress.dailyLog, tk) ? progress.dailyLog[tk] : undefined,
      addedDailyDone: !!firstMark,
      dailyScope: ui.dailyScope,
      addedReviewSession: !!ui.reviewSession && !hadSessionMark,
    };

    if (firstMark) plan.done.push(cid);
    lastGradeUndo.lantern = lantern.earn(cid, 1, tk);
    progress.status[cid] = state;
    recordSpacedGrade(cid, state, tk);
    ui.reviewSession?.add(cid);
    progress.dailyLog[tk] = (progress.dailyLog[tk] || 0) + 1;
    persist();
    Bridge.haptic();
    motion.play(button, "confirm");

    const feedback = { mastered: "✓ 已标记「已拿下」", fuzzy: "◐ 已加入「模糊巩固」", weak: "已加入「薄弱待背」队列" };
    const exam = spacedReview.examPlan(progress.prefs, tk);
    const due = spacedReview.dueOn(progress.reviews[cid], exam);
    const nextReview = due ? due === tk ? " · 今天可重试" : ` · ${reviewDateLabel(due)}复习`
      : exam?.phase === "sprint" ? " · 考前复习已完成" : "";
    showToast(feedback[state] + nextReview + (lastGradeUndo.lantern ? " · " + lastGradeUndo.lantern : ""), undoLastGrade);
    let nextIndex = -1;
    if (progress.prefs.autoNext) {
      if (plan || ui.reviewSession) {
        const done = (id) => plan ? plan.done.includes(id) : ui.reviewSession.has(id);
        nextIndex = ui.deck.findIndex((id, index) => index > ui.deckIndex && !done(id));
        if (nextIndex < 0) nextIndex = ui.deck.findIndex((id) => !done(id));
      } else if (state === "mastered" && ui.deckIndex < ui.deck.length - 1) {
        nextIndex = ui.deckIndex + 1;
      }
    }
    if (nextIndex >= 0) {
      ui.deckIndex = nextIndex;
      ui.cardAllRevealed = false;
    }
    renderStudyCard();
    if (nextIndex >= 0 || ui.reviewSession?.size === ui.deck.length ||
        (firstMark && plan.base.includes(cid) && plan.base.every((id) => plan.done.includes(id)))) {
      el.mainView.scrollTop = 0;
    }
  }

  // ---------------- SHANHE JINIAN INTERACTIVE CHINA MAP STUDIO ----------------
  const SVG_NS = "http://www.w3.org/2000/svg";
  let mapCameraFrame = 0;
  let atlasLabels = [];

  function initShanheMapBase() {
    if (ui.mapInited || (!SHANHE && !conferenceAtlas)) return;
    ui.mapInited = true;

    const provLayer = $("mapProvLayer");
    const labelLayer = $("mapLabelLayer");
    provLayer.innerHTML = "";
    labelLayer.innerHTML = "";

    Object.entries(SHANHE?.map.provinces || {}).forEach(([code, d]) => {
      const p = document.createElementNS(SVG_NS, "path");
      p.setAttribute("d", d);
      p.setAttribute("class", "prov-path");
      provLayer.appendChild(p);
    });

    Object.entries(SHANHE?.map.centers || {}).forEach(([code, xy]) => {
      const nm = SHANHE.map.names[code];
      if (!nm) return;
      const t = document.createElementNS(SVG_NS, "text");
      t.setAttribute("x", xy[0]);
      t.setAttribute("y", xy[1]);
      t.setAttribute("class", "prov-label");
      t.textContent = nm;
      labelLayer.appendChild(t);
    });

    if (!SHANHE) {
      const path = (d, cls) => `<path d="${d}" class="${cls}" fill-rule="evenodd"/>`;
      const regions = Object.entries(conferenceAtlas.regions);
      provLayer.innerHTML = regions.map(([code, region], index) =>
        `<path d="${region.path}" class="prov-path" fill-rule="evenodd" data-region="${code}" data-tone="${index % 5}"/>`).join("");
      $("mapSeaLayer").innerHTML = path(conferenceAtlas.sea, "atlas-sea-line");
      $("mapInsetLayer").innerHTML = `<g transform="translate(858 610)">
        <rect width="120" height="146" rx="7" class="atlas-inset-frame"/>
        <svg y="3" width="120" height="136" viewBox="0 0 120 138" overflow="hidden">
          ${path(conferenceAtlas.inset.land, "atlas-inset-land")}${path(conferenceAtlas.inset.sea, "atlas-sea-line")}
        </svg>
        <text x="60" y="136" class="atlas-inset-label">南海诸岛</text>
      </g>`;
      const labels = [
        ...regions.map(([code, region]) => ({name: region.name, xy: region.label, code})),
        ...Object.entries(conferenceAtlas.cities).map(([name, city]) => ({name, ...city, city: true})),
      ];
      labelLayer.innerHTML = labels.map((label) => `<g class="${label.city ? "atlas-city" : "atlas-province"}">
        ${label.city ? `<circle class="atlas-city-dot" cx="${label.xy[0]}" cy="${label.xy[1]}"/>` : ""}
        <text class="${label.city ? "atlas-city-label" : "prov-label"}">${escapeHtml(label.name)}</text></g>`).join("");
      atlasLabels = labels.map((label, index) => ({...label, text: labelLayer.children[index].querySelector("text")}));
      layoutAtlasLabels();
    }

    // Touch pan support on SVG map
    const svg = $("shanheSvg");
    let dragStart = null;
    svg.addEventListener("pointerdown", (e) => {
      if (e.target.closest("[data-station-pin]")) return;
      cancelAnimationFrame(mapCameraFrame);
      dragStart = { x: e.clientX, y: e.clientY, vb: Object.assign({}, ui.mapViewBox) };
      svg.setPointerCapture(e.pointerId);
    });
    svg.addEventListener("pointermove", (e) => {
      if (!dragStart) return;
      const rect = svg.getBoundingClientRect();
      const dx = ((e.clientX - dragStart.x) / Math.max(1, rect.width)) * dragStart.vb.w;
      const dy = ((e.clientY - dragStart.y) / Math.max(1, rect.height)) * dragStart.vb.h;
      setMapViewBox(dragStart.vb.x - dx, dragStart.vb.y - dy, dragStart.vb.w);
    });
    for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) {
      svg.addEventListener(event, () => { dragStart = null; });
    }
  }

  function layoutAtlasLabels() {
    const {x, y, w, h} = ui.mapViewBox;
    const scale = w / 1000;
    const svg = $("shanheSvg");
    svg.style.setProperty("--atlas-label-scale", scale);
    svg.classList.toggle("atlas-detail", w < 620);
    $("mapInsetLayer").classList.toggle("hidden", w < 930);
    const placed = w < 930 ? [] : [[844, 595, 985, 760]];
    const arrival = $("mapActivePinLayer").querySelector(".pin-active-core");
    if (arrival) {
      const cx = arrival.cx.baseVal.value, cy = arrival.cy.baseVal.value;
      placed.push([cx - 26 * scale, cy - 69 * scale, cx + 26 * scale, cy + 8 * scale]);
    }
    for (const {xy: [px, py], city, code, major, name, text} of atlasLabels) {
      const font = (city ? 23 : 25) * scale;
      const halfWidth = (name.length * .53 + .15) * font;
      const inside = px >= x && px <= x + w && py >= y && py <= y + h;
      const eligible = inside && (!city || major || w < 730);
      const smallRegion = ["110000", "120000", "310000", "810000", "820000"].includes(code);
      const gap = 18 * scale;
      const side = halfWidth + gap * .58;
      const candidates = city ? [[side, 0], [-side, 0], [0, -gap], [0, gap]]
        : smallRegion ? [[side, -gap * .5], [-side, gap * .5], [0, gap], [0, -gap]]
          : [[0, 0], [0, -gap], [0, gap], [side, 0], [-side, 0]];
      text.classList.add("hidden");
      if (!eligible) continue;
      for (const [dx, dy] of candidates) {
        const cx = px + dx;
        const cy = py + dy;
        const box = [cx - halfWidth, cy - font * .53, cx + halfWidth, cy + font * .53];
        if (box[0] < x || box[1] < y || box[2] > x + w || box[3] > y + h ||
            placed.some(([l, t, r, b]) => box[0] < r && box[2] > l && box[1] < b && box[3] > t)) continue;
        placed.push(box);
        text.setAttribute("x", cx);
        text.setAttribute("y", cy);
        text.classList.remove("hidden");
        break;
      }
    }
  }

  function setMapViewBox(x, y, w, animate = false) {
    cancelAnimationFrame(mapCameraFrame);
    w = Math.max(SHANHE ? 240 : 145, Math.min(1000, w));
    const h = w * .78;
    const target = { x: Math.max(-28, Math.min(1028 - w, x)), y: Math.max(-25, Math.min(805 - h, y)), w, h };
    const draw = (box) => {
      ui.mapViewBox = box;
      $("shanheSvg").setAttribute("viewBox", [box.x, box.y, box.w, box.h].map((value) => value.toFixed(1)).join(" "));
    };
    if (animate && document.documentElement.dataset.motion !== "reduced") {
      const start = ui.mapViewBox;
      const began = performance.now();
      function frame(now) {
        const t = Math.min(1, (now - began) / 400);
        const eased = 1 - (1 - t) ** 3;
        draw(Object.fromEntries(Object.keys(target).map((key) => [key, start[key] + (target[key] - start[key]) * eased])));
        if (t < 1) mapCameraFrame = requestAnimationFrame(frame);
        else if (!SHANHE) layoutAtlasLabels();
      }
      mapCameraFrame = requestAnimationFrame(frame);
    } else {
      draw(target);
      if (!SHANHE) layoutAtlasLabels();
    }
  }

  function focusMapOnStation(st, zoomW = 460) {
    const [cx, cy] = st.xy;
    if (st.route && st.route.length >= 2) {
      const xs = st.route.map((p) => p[0]);
      const ys = st.route.map((p) => p[1]);
      const minX = Math.min(...xs), maxX = Math.max(...xs);
      const minY = Math.min(...ys), maxY = Math.max(...ys);
      const spanW = Math.min(1000, Math.max(zoomW, (maxX - minX) * 1.42, (maxY - minY) * 1.82));
      const midX = (minX + maxX) / 2;
      const midY = (minY + maxY) / 2;
      setMapViewBox(midX - spanW / 2, midY - (spanW * 0.78) / 2, spanW, true);
    } else {
      setMapViewBox(cx - zoomW / 2, cy - (zoomW * 0.78) / 2, zoomW, true);
    }
  }

  function clearMapOverlays() {
    for (const id of ["mapTrailLayer", "mapRouteLayer", "mapPinLayer", "mapActivePinLayer"]) $(id).replaceChildren();
  }

  function renderMapLayers(st) {
    clearMapOverlays();
    if (isMapDateRecall() && !ui.mapHeaderPlaceRevealed) return;
    const trailLayer = $("mapTrailLayer");
    const routeLayer = $("mapRouteLayer");
    const pinLayer = $("mapPinLayer");

    // 1. Historical footprint trail connecting stations up to current index
    if (ui.mapShowTrail && ui.mapIdx > 0 && !st.locationKind) {
      const pts = SHANHE.stations
        .slice(0, ui.mapIdx + 1)
        .filter((station) => !station.locationKind)
        .map((s) => `${s.xy[0]},${s.xy[1]}`)
        .join(" ");
      const poly = document.createElementNS(SVG_NS, "polyline");
      poly.setAttribute("points", pts);
      poly.setAttribute("class", "map-trail-line");
      trailLayer.appendChild(poly);
    }

    // 2. Current station's animated multi-stop route arrow (if any)
    if (st.route && st.route.length >= 2) {
      const d = st.route.map((p, i) => `${i === 0 ? "M" : "L"}${p[0]},${p[1]}`).join(" ");
      const rpath = document.createElementNS(SVG_NS, "path");
      rpath.setAttribute("d", d);
      rpath.setAttribute("class", "map-route-line");
      rpath.setAttribute("marker-end", "url(#mapRouteArrow)");
      routeLayer.appendChild(rpath);
    }

    // 3. Clickable station pins
    SHANHE.stations.forEach((s, i) => {
      if (i === ui.mapIdx || s.locationKind) return;
      const isMastered = progress.status[s.id] === "mastered";
      const c = document.createElementNS(SVG_NS, "circle");
      c.setAttribute("cx", s.xy[0]);
      c.setAttribute("cy", s.xy[1]);
      c.setAttribute("r", isMastered ? "6.2" : "4.6");
      c.setAttribute("class", isMastered ? "pin-past" : "pin-unlearned");
      c.setAttribute("data-station-pin", String(i));
      pinLayer.appendChild(c);
    });

    if (!st.locationKind) renderActiveMapPin(st);
  }

  function renderActiveMapPin(st) {
    if (!st.xy) return;
    const activeLayer = $("mapActivePinLayer");
    for (const offset of [false, true]) {
      const echo = document.createElementNS(SVG_NS, "ellipse");
      echo.setAttribute("cx", st.xy[0]);
      echo.setAttribute("cy", st.xy[1]);
      echo.setAttribute("rx", "17");
      echo.setAttribute("ry", "17");
      echo.setAttribute("class", offset ? "pin-active-echo echo-offset" : "pin-active-echo");
      activeLayer.appendChild(echo);
    }
    const ring = document.createElementNS(SVG_NS, "circle");
    ring.setAttribute("cx", st.xy[0]);
    ring.setAttribute("cy", st.xy[1]);
    ring.setAttribute("r", "15");
    ring.setAttribute("class", "pin-active-ring");
    activeLayer.appendChild(ring);

    const core = document.createElementNS(SVG_NS, "circle");
    core.setAttribute("cx", st.xy[0]);
    core.setAttribute("cy", st.xy[1]);
    core.setAttribute("r", "7.5");
    core.setAttribute("class", "pin-active-core");
    activeLayer.appendChild(core);
  }

  function selectMapStation(idx) {
    if (!Number.isInteger(idx) || idx < 0 || idx >= mapStations.length) return;
    ui.mapIdx = idx;
    ui.mapHeaderYearRevealed = false;
    ui.mapHeaderPlaceRevealed = false;
  }

  const mapDateParts = /\b((?:18|19|20)\d{2})(?:[.\-/](0?[1-9]|1[0-2])(?:[.\-/](0?[1-9]|[12]\d|3[01]))?)?|\/\s*(0?[1-9]|1[0-2])\b|[—–－-]\s*(0?[1-9]|1[0-2])\b/g;
  const allMapEntries = [...mapStations, ...conferenceLibrary.meetings];
  const meetingStations = conferenceLibrary.meetings.map((meeting, index) => ({
    ...meeting, index: index + 1, chapterKey: meeting.phase,
  }));
  const meetingTimeline = {
    stations: meetingStations,
    chapters: [...new Set(meetingStations.map((station) => station.phase))].map((phase) => ({
      key: phase, name: phase,
    })),
  };

  function currentStudyQuiz() {
    if (SHANHE) return SHANHE.stations[ui.mapIdx];
    const { current } = conferenceLibrary.selected(ui.conference);
    if (!current) return null;
    const index = meetingStations.findIndex((station) => station.id === current.id);
    const neighbors = [...meetingStations.slice(index + 1), ...meetingStations.slice(0, index).reverse()];
    const options = [...new Set(neighbors.map(mapStationDate))].filter((date) => date !== current.date).slice(0, 3);
    const answer = index % (options.length + 1);
    options.splice(answer, 0, mapStationDate(current));
    return {...current, quiz: {
      q: `${mapEventLabel(current, true, false)}的时间是？`, options, answer,
      explain: `${current.date} · ${current.points.join(" ")}`,
    }};
  }
  const mapDateScopes = new Map(allMapEntries.map((station) => {
    const years = new Set();
    const monthDays = new Map();
    for (const [, year, month, day, extraMonth, rangeEnd] of station.date.matchAll(mapDateParts)) {
      if (year) years.add(Number(year));
      const targetMonth = Number(month || extraMonth || rangeEnd);
      if (targetMonth) monthDays.set(targetMonth, Number(day) || 0);
    }
    return [station.id, { years, monthDays }];
  }));

  const calendarYear = String.raw`(?:18|19|20)\d{2}|[一二三四五六七八九〇零]{4}(?=年)`;
  const calendarMonth = String.raw`(?:0?[1-9]|1[0-2]|[一二三四五六七八九十]{1,3})`;
  const calendarDay = String.raw`(?:0?[1-9]|[12]\d|3[01]|[一二三四五六七八九十廿卅]{1,3})`;
  const mapCalendarPattern = new RegExp([
    String.raw`(?<![\d.])(?<year>` + calendarYear + String.raw`)(?!\d)(?:` +
      String.raw`[.\-/](?:0?[1-9]|1[0-2])(?:[.\-/](?:0?[1-9]|[12]\d|3[01]))?(?:[—–－-](?:0?[1-9]|1[0-2]))?(?!\d)|` +
      String.raw`年(?:` + calendarMonth + String.raw`月(?:` + calendarDay + String.raw`[日号])?|初|末|底)?|` +
      String.raw`\s*(?:底|春季?|夏季?|秋季?|冬季?))?`,
    String.raw`(?<!\d)(?<month>` + calendarMonth + String.raw`)月(?:(?<day>` + calendarDay +
      String.raw`)(?:[—–－-]` + calendarDay + String.raw`)?[日号])?`,
    String.raw`(?<![\d.])(?<dottedMonth>0?[1-9]|1[0-2])\.(?<dottedDay>0?[1-9]|[12]\d|3[01])` +
      String.raw`(?![\d.%％亿倍版])(?:[—–－-](?:0?[1-9]|[12]\d|3[01])(?!\d))?`,
  ].join("|"), "g");

  function calendarNumber(text) {
    if (!text) return 0;
    if (/^\d+$/.test(text)) return Number(text);
    const digits = "〇一二三四五六七八九";
    if (text.length === 4) return Number(Array.from(text, (ch) => digits.indexOf(ch === "零" ? "〇" : ch)).join(""));
    if (text[0] === "廿" || text[0] === "卅") return (text[0] === "廿" ? 20 : 30) + Math.max(0, digits.indexOf(text[1]));
    if (!text.includes("十")) return digits.indexOf(text);
    const [tens, units] = text.split("十");
    return (tens ? digits.indexOf(tens) : 1) * 10 + (units ? digits.indexOf(units) : 0);
  }

  function mapPlacePattern(place) {
    const names = place.split(/\s*[·、→♦]\s*|\s+(?=中国$)/)
      .map((part) => part.replace(/（[^）]*）|为索引点|周边|地区|下游|沿海|等地/g, "").trim())
      .filter((part) => part.length > 1 && !/^全国|^中国$|^抗美援朝$/.test(part));
    const alternatives = [...new Set(names)].sort((a, b) => b.length - a.length);
    return new RegExp(alternatives.map((name) => name.replace(/[$.*+?^(){}|[\]\\]/g, "\\$&")).join("|") || "(?!)", "g");
  }

  function mapStationDate(station) {
    return station.date.split(" ♦ ")[0];
  }

  function mapStationPlace(station) {
    const region = station.date.split(" ♦ ")[1];
    return [station.place, region, station.id === "deep_226" ? "北京" : ""].filter(Boolean).join(" · ");
  }

  const mapStationPlaces = new Map(allMapEntries.map((station) => [station.id, mapPlacePattern(mapStationPlace(station))]));
  const mapEventCues = new Map([
    ["虎门销烟", "林则徐主持集中销毁鸦片"],
    ["《南京条约》", "第一次鸦片战争后签订的不平等条约"],
    ["金田起义", "太平天国起义"],
    ["《马关条约》", "甲午中日战争后签订的不平等条约"],
    ["武昌起义", "辛亥革命首义"],
    ["南昌起义", "打响武装反抗国民党反动派第一枪"],
    ["井冈山", "建立第一个农村革命根据地"],
    ["遵义会议", "长征途中纠正军事和组织路线的会议"],
    ["西安事变", "张学良、杨虎城发动的逼蒋抗日事变"],
    ["延安整风", "中国共产党开展全党整风"],
    ["重庆谈判与《双十协定》", "抗战胜利后的国共谈判与《双十协定》"],
    ["挺进大别山", "刘邓大军千里跃进，转入战略进攻"],
    ["渡江战役与南京解放", "渡江战役与国民党统治中心的解放"],
    ["北京 · 南方谈话与中共十四大", "邓小平重要谈话与中共十四大"],
    ["进博会、APEC 深圳峰会与中俄美元首会晤", "进博会、APEC 峰会与中俄美元首会晤"],
  ]);

  function maskMapText(raw, station, hideDate, hidePlace) {
    let text = String(raw || "");
    if (hideDate && station) {
      const { years, monthDays } = mapDateScopes.get(station.id);
      text = text.replace(mapCalendarPattern, (match, ...args) => {
        const { year, month, day, dottedMonth, dottedDay } = args[args.length - 1];
        if (year) return years.has(calendarNumber(year)) ? "〔年份〕" : match;
        const targetMonth = calendarNumber(month || dottedMonth);
        const targetDay = calendarNumber(day || dottedDay);
        const expectedDay = monthDays.get(targetMonth);
        return expectedDay !== undefined && (!targetDay || !expectedDay || targetDay === expectedDay)
          ? "〔月日〕"
          : match;
      });
    }
    if (hidePlace && station) text = text.replace(mapStationPlaces.get(station.id), "〔地点〕");
    return text;
  }

  function mapEventLabel(st, hideDate, hidePlace) {
    const event = hidePlace ? mapEventCues.get(st.event) || st.event : st.event;
    return maskMapText(event, st, hideDate, false);
  }

  function isMapDateRecall() {
    return ui.mapSubTab === "recite" && ui.mapRecallMode === "blind_date";
  }

  function setMapRevealControl(id, canReveal) {
    const control = $(id);
    control.classList.toggle("clickable-reveal", canReveal);
    if (canReveal) control.setAttribute("role", "button");
    else control.removeAttribute("role");
    control.tabIndex = canReveal ? 0 : -1;
  }

  function conferenceMapPath(points, className, arrow = false) {
    if (points.length < 2) return "";
    const path = points.map(([x, y], index) => `${index ? "L" : "M"}${x},${y}`).join(" ");
    if (!arrow) return `<path d="${path}" class="${className}"/>`;
    return `<path d="${path}" class="${className}" pathLength="100" marker-end="url(#mapRouteArrow)"/>
      <path d="${path}" class="atlas-spark" aria-hidden="true"/>`;
  }

  function renderConferenceAtlas(current, list, index, hidden, autoFocus) {
    const hasPlace = !!current.xy;
    const concealed = hidden.place && hasPlace;
    $("mapChapterLbl").textContent = current.phase;
    $("mapYearBig").textContent = hidden.year ? "揭晓时间" : current.date;
    $("mapPlaceChip").textContent = concealed ? "揭晓会址" : current.place;
    $("mapPlaceChip").classList.toggle("hidden", !current.place);
    const canReveal = ui.conference.mode !== "blind_content";
    setMapRevealControl("mapYearBig", canReveal);
    setMapRevealControl("mapPlaceChip", canReveal && hasPlace);
    $("mapYearBig").setAttribute("aria-expanded", String(!hidden.year));
    $("mapPlaceChip").setAttribute("aria-expanded", String(!concealed));
    $("mapStationPos").textContent = `${String(index + 1).padStart(2, "0")} / ${list.length}`;
    $("btnConferenceMapPrev").disabled = index === 0;
    $("btnConferenceMapNext").disabled = index >= list.length - 1;
    $("btnMapFocus").disabled = !hasPlace;
    $("chkMapTrail").disabled = concealed;
    $("btnMapFocus").setAttribute("aria-label", concealed ? "揭晓并定位当前会址" : "定位当前会址");
    $("mapLocationNote").innerHTML = renderRichText(current.event);
    clearMapOverlays();
    if (concealed || !hasPlace) {
      if (autoFocus) setMapViewBox(0, 0, 1000);
      else layoutAtlasLabels();
      return;
    }

    const itinerary = (meeting) => meeting.route?.map((stop) => stop.xy) || [meeting.xy];
    const samePoint = (a, b) => a[0] === b[0] && a[1] === b[1];
    const traveled = list.slice(0, index + 1).filter((meeting) => meeting.xy);
    const points = traveled.flatMap(itinerary).filter((point, i, all) => i === 0 || !samePoint(point, all[i - 1]));
    const route = current.route || [];
    const start = route[0]?.xy || current.xy;
    const previous = traveled.at(-2);
    const last = previous ? itinerary(previous).at(-1) : null;
    const leg = last && !samePoint(last, start) ? [last, start] : [];
    const arrival = route.at(-1)?.xy || current.xy;

    if (ui.mapShowTrail) {
      $("mapTrailLayer").innerHTML = conferenceMapPath(points, "atlas-trail-line");
    }
    const routeStops = route.map(({name, xy: [x, y]}) => `<circle cx="${x}" cy="${y}" class="atlas-route-stop" aria-hidden="true"><title>${escapeHtml(name)}</title></circle>`).join("");
    $("mapRouteLayer").innerHTML =
      (ui.mapShowTrail ? conferenceMapPath(leg, "atlas-current-leg", true) : "") +
      conferenceMapPath(itinerary(current), "atlas-station-route", true) + routeStops;

    const groups = new Map();
    for (const meeting of list) {
      if (!meeting.xy) continue;
      if (!groups.has(meeting.city)) groups.set(meeting.city, []);
      groups.get(meeting.city).push(meeting);
    }
    $("mapPinLayer").innerHTML = Array.from(groups, ([city, meetings]) => {
      const [x, y] = meetings[0].xy;
      const active = meetings.some((meeting) => meeting.id === current.id);
      const mastered = meetings.every((meeting) => progress.status[meeting.id] === "mastered");
      const label = `${city}，${meetings.length} 站`;
      return `<g data-station-pin="${escapeHtml(city)}" role="button" tabindex="0" aria-label="${escapeHtml(label)}"
          class="atlas-pin${active ? " is-current" : ""}${mastered ? " is-mastered" : ""}" transform="translate(${x} ${y})">
          <title>${escapeHtml(label)}</title><circle class="atlas-pin-hit"/><circle class="atlas-pin-dot"/>
        </g>`;
    }).join("");
    renderActiveMapPin({xy: arrival});
    $("mapActivePinLayer").insertAdjacentHTML("beforeend", `
      <g transform="translate(${arrival[0]} ${arrival[1]})" aria-hidden="true">
        <g class="arrival-badge">
          <path d="M0 -9Q-25-33-23-43a23 23 0 1 1 46 0Q25-33 0-9Z" fill="#d95137" stroke="#fff6d6" stroke-width="4"/>
          <path d="M0-30C-27-43-8-59 0-49C8-59 27-43 0-30Z" fill="#fff3b7"/>
        </g>
      </g>`);
    layoutAtlasLabels();
    if (autoFocus) {
      const context = ui.mapShowTrail ? [...leg, ...itinerary(current)] : itinerary(current);
      focusMapOnStation({xy: arrival, route: context}, 325);
    }
  }

  function renderConferenceStudio(autoFocus) {
    initShanheMapBase();
    const { current, list, index } = conferenceLibrary.selected(ui.conference);
    if (!current) return;
    const hidden = conferenceLibrary.mask(ui.conference);
    if (progress.prefs.conferenceId !== current.id) {
      progress.prefs.conferenceId = current.id;
      persist();
    }
    $("topbarSub").textContent = "会名、时间、核心文件与结论";
    if (!SHANHE && conferenceAtlas) {
      renderConferenceAtlas(current, list, index, hidden, autoFocus);
    } else if (SHANHE) {
      $("mapChapterLbl").textContent = current.phase;
      $("mapYearBig").textContent = hidden.year ? "📅 揭晓时间" : current.date;
      $("mapPlaceChip").textContent = hidden.place ? "📍 揭晓地点" : current.place;
      for (const id of ["mapYearBig", "mapPlaceChip"]) setMapRevealControl(id, ui.conference.mode !== "blind_content");
      $("mapStationPos").textContent = `${String(index + 1).padStart(2, "0")} / ${list.length}`;
      const note = $("mapLocationNote");
      note.textContent = !hidden.place && !current.xy ? "该站无单一会址，按所列地点记忆。" : "";
      note.classList.toggle("hidden", !note.textContent);
      $("chkMapTrail").closest("label").classList.add("hidden");
      $("btnMapFocus").disabled = hidden.place || !current.xy;
      clearMapOverlays();
      if (hidden.place || !current.xy) setMapViewBox(0, 0, 1000);
      else {
        renderActiveMapPin(current);
        if (autoFocus) focusMapOnStation(current);
      }

    }

    conferenceLibrary.renderConference($("mapPanelConferences"), ui.conference, {
      escape: renderRichText,
      openPicker: openGroupedPicker,
      redact: maskMapText,
      mnemonic: mapMnemonic,
      progress,
      openSource: (page) => openSourcePdf("politics-english", page),
      redraw({ scroll, restoreFocus, focusMap, feedback } = {}) {
        renderConferenceStudio(!!focusMap);
        if (scroll) el.mainView.scrollTop = 0;
        if (restoreFocus) {
          const control = $("mapPanelConferences").querySelector(restoreFocus);
          control?.focus({ preventScroll: true });
          if (feedback === "reveal") motion.play(control?.closest(".cblock-text"));
          if (feedback === "confirm") motion.play(control, "confirm");
        }
      },
      mark(id, status) {
        progress.status[id] = status;
        const today = todayKey();
        progress.dailyLog[today] = (progress.dailyLog[today] || 0) + 1;
        persist();
        Bridge.haptic();
        showToast(status === "mastered" ? "✓ 已标为掌握" : "已加入薄弱会议");
      },
      star(id) {
        if (progress.starred[id]) delete progress.starred[id];
        else progress.starred[id] = true;
        persist();
        Bridge.haptic();
        showToast(progress.starred[id] ? "★ 已收藏会议" : "已取消收藏");
      },
    });
  }

  function returnToMapTimeline() {
    ui.mapSubTab = "timeline";
    ui.returnToTimeline = false;
    renderShanheStudio(false);
    const index = ui.timeline.returnIndex;
    const row = $("mapPanelTimeline").querySelector(`[data-timeline-station="${index}"]`);
    row?.scrollIntoView({ block: "center" });
    row?.focus({ preventScroll: true });
  }

  function renderShanheStudio(autoFocus = true) {
    if (!SHANHE) {
      $("mapPanelRecite").classList.add("hidden");
      const tab = ui.mapSubTab;
      el.topbarTitle.textContent = {conferences: "会议航图", timeline: "会议年表", quiz: "会议自测", toc: "会议目录"}[tab] || "会议";
      $("mapStudioCard").classList.toggle("hidden", tab !== "conferences" || !conferenceAtlas);
      $("mapSubtabs").classList.add("conference-subtabs");
      $("mapSubtabs").querySelectorAll(".msub-btn").forEach((button) => {
        button.classList.toggle("hidden", button.dataset.mtab === "recite");
        if (button.dataset.mtab === "toc") button.textContent = "会议目录";
        button.classList.toggle("active", button.dataset.mtab === tab);
      });
      $("mapPanelQuiz").classList.toggle("hidden", tab !== "quiz");
      $("mapPanelToc").classList.toggle("hidden", tab !== "toc");
      $("mapPanelTimeline").classList.toggle("hidden", tab !== "timeline");
      $("mapPanelConferences").classList.toggle("hidden", tab !== "conferences");
      $("btnReturnConferenceTimeline").classList.toggle("hidden", tab !== "conferences" || !ui.returnToTimeline);
      if (tab === "timeline") {
        $("topbarSub").textContent = "会议沿革 · 通读与互背";
        window.MapTimeline.render($("mapPanelTimeline"), meetingTimeline, ui.timeline, {
          escape: escapeHtml,
          label: mapEventLabel,
          date: mapStationDate,
          openPicker: openGroupedPicker,
          jump(index, mode) {
            ui.timeline.returnIndex = index;
            ui.returnToTimeline = true;
            ui.conference.mode = mode === "date" ? "blind_date" : mode === "event" ? "blind_content" : "cloze";
            conferenceLibrary.select(ui.conference, meetingStations[index].id, "");
            ui.mapSubTab = "conferences";
            renderShanheStudio();
            el.mainView.scrollTop = 0;
          },
        });
      } else if (tab === "quiz") {
        $("topbarSub").textContent = "会议时间 · 单选自测";
        const station = currentStudyQuiz();
        if (station) renderMapQuiz(station);
      } else if (tab === "toc") {
        $("topbarSub").textContent = "会议目录 · 按时期筛选";
        renderMapToc();
      } else renderConferenceStudio(autoFocus);
      return;
    }
    const timeline = ui.mapSubTab === "timeline";
    const conferences = ui.mapSubTab === "conferences";
    document.querySelectorAll("#mapSubtabs .msub-btn").forEach((button) => {
      button.classList.toggle("active", button.dataset.mtab === ui.mapSubTab);
    });
    $("mapStudioCard").classList.toggle("hidden", timeline);
    $("mapPanelRecite").classList.toggle("hidden", ui.mapSubTab !== "recite");
    $("mapPanelQuiz").classList.toggle("hidden", ui.mapSubTab !== "quiz");
    $("mapPanelToc").classList.toggle("hidden", ui.mapSubTab !== "toc");
    $("mapPanelTimeline").classList.toggle("hidden", !timeline);
    $("mapPanelConferences").classList.toggle("hidden", !conferences);
    if (timeline) {
      $("topbarSub").textContent = "会议年表 · 自测";
      window.MapTimeline.render($("mapPanelTimeline"), SHANHE, ui.timeline, {
        escape: escapeHtml,
        label: mapEventLabel,
        date: mapStationDate,
        openPicker: openGroupedPicker,
        jump(index, mode) {
          selectMapStation(index);
          ui.timeline.returnIndex = index;
          ui.returnToTimeline = true;
          ui.mapSubTab = "recite";
          ui.mapRecallMode = mode === "date" ? "blind_date" : mode === "event" ? "blind_content" : "cloze";
          renderShanheStudio(true);
          $("btnReturnTimeline").scrollIntoView({ block: "start" });
          $("btnReturnTimeline").focus({ preventScroll: true });
        },
      });
      return;
    }
    if (conferences) {
      renderConferenceStudio(autoFocus);
      return;
    }
    $("chkMapTrail").closest("label").classList.remove("hidden");
    $("btnReturnTimeline").classList.toggle("hidden", !ui.returnToTimeline);
    initShanheMapBase();
    const st = SHANHE.stations[ui.mapIdx];
    progress.prefs.mapIndex = ui.mapIdx;
    progress.prefs.mapStationId = st.id;
    progress.prefs.mapRecallMode = ui.mapRecallMode;
    persist();

    const dateMode = isMapDateRecall();
    const hideDate = dateMode && !ui.mapHeaderYearRevealed;
    const hidePlace = dateMode && !ui.mapHeaderPlaceRevealed;
    $("topbarSub").textContent = maskMapText("1839–2026.11 · 74 站地图时空背诵室", st, hideDate, false);
    $("mapChapterLbl").textContent = maskMapText(st.chapter, st, hideDate, false);
    const yrEl = $("mapYearBig");
    const plEl = $("mapPlaceChip");
    yrEl.textContent = hideDate ? "📅 揭晓年份" : mapStationDate(st);
    plEl.textContent = hidePlace ? "📍 揭晓地点" : mapStationPlace(st);
    for (const id of ["mapYearBig", "mapPlaceChip"]) setMapRevealControl(id, dateMode);
    const mapNote = $("mapLocationNote");
    mapNote.textContent = hidePlace ? "" : maskMapText(st.mapNote, st, hideDate, false);
    mapNote.classList.toggle("hidden", !mapNote.textContent);
    $("mapStationPos").textContent = `${String(st.index).padStart(2, "0")} / ${SHANHE.stations.length}`;

    // The focused map, trail and pin coordinates would reveal the location.
    ["btnMapFocus", "chkMapTrail"].forEach((id) => {
      $(id).disabled = hidePlace || !!st.locationKind;
    });
    renderMapLayers(st);
    if (hidePlace || !!st.locationKind) setMapViewBox(0, 0, 1000);
    else if (autoFocus) focusMapOnStation(st);

    // 1. Recite panel
    $("stHotBadge").classList.toggle("hidden", !st.hot);
    const status = progress.status[st.id] || "";
    const stBadge = $("stStatusBadge");
    if (status === "mastered") {
      stBadge.textContent = "已掌握";
      stBadge.className = "status-badge mastered";
    } else if (status === "weak" || status === "fuzzy") {
      stBadge.textContent = "待强化";
      stBadge.className = "status-badge weak";
    } else {
      stBadge.className = "status-badge hidden";
    }
    $("stEventTitle").textContent = dateMode ? mapEventLabel(st, hideDate, hidePlace) : `${st.date} · ${st.event}`;

    const starBtn = $("btnMapStar");
    const isStarred = !!progress.starred[st.id];
    starBtn.textContent = isStarred ? "★" : "☆";
    starBtn.classList.toggle("starred", isStarred);

    document.querySelectorAll("#mapRecallBar .chip-sm").forEach((b) => {
      b.classList.toggle("active", b.dataset.mmode === ui.mapRecallMode);
    });

    const isBlindContent = ui.mapRecallMode === "blind_content";
    const mBlocks = [];
    if (dateMode) {
      mBlocks.push({
        key: "date",
        type: "mnemonic",
        label: "时间与地点",
        html: `时间：<button type="button" class="map-ctrl-btn" data-map-reveal="year">${hideDate ? "回想时间后揭晓" : escapeHtml(mapStationDate(st))}</button>
        　｜　地点：<button type="button" class="map-ctrl-btn" data-map-reveal="place">${hidePlace ? "填写地点后揭晓" : escapeHtml(mapStationPlace(st))}</button>`,
        blind: false,
      });
    }
    if (st.fact) {
      mBlocks.push({
        key: "fact",
        type: "point",
        label: "核心史实",
        q: `❓【${st.event}】具体发生了什么关键事件/条约/决议？`,
        html: renderMapReciteText(st.fact, st, dateMode, hideDate, hidePlace, isBlindContent),
        blind: isBlindContent,
      });
    }
    if (st.kaodian) {
      mBlocks.push({
        key: "kaodian",
        type: "answer",
        label: "必背考点",
        q: `❓【${st.event}】真题必背的历史性质、地位与标志是什么？`,
        html: renderMapReciteText(st.kaodian, st, dateMode, hideDate, hidePlace, isBlindContent),
        blind: isBlindContent,
      });
    }
    if (st.fangkeng) {
      mBlocks.push({
        key: "fangkeng",
        type: "trap",
        label: "真题防坑辨析",
        q: `❓【${st.event}】考场最易踩雷混淆的防坑点是什么？`,
        html: renderMapReciteText(st.fangkeng, st, dateMode, hideDate, hidePlace, isBlindContent),
        blind: isBlindContent,
      });
    }

    $("mapStationBlocks").innerHTML = mBlocks
      .map((mb, bi) => {
        const fkey = `${st.id}::map::${mb.key}`;
        const isFuz = !!progress.fuzzyItems[fkey];
        const fuzzyBtn = mb.key !== "date"
          ? `<button class="sub-fuzzy-btn${isFuz ? " active" : ""}" data-sfuzzy-map="${mb.key}" data-mlabel="${escapeHtml(mb.label)}" title="单独标此栏为模糊">${isFuz ? "🟠 模糊" : "标模糊"}</button>`
          : "";
        return `
        <div class="cblock type-${mb.type}${mb.blind ? " blind-hidden" : ""}${isFuz ? " is-sub-fuzzy" : ""}" data-mblock="${bi}" data-fkey="${escapeHtml(fkey)}">
          <div class="cblock-head">
            <span class="cblock-label">${mb.label}</span>
            <div class="cblock-head-actions">
              ${fuzzyBtn}
              ${mb.blind ? `<button class="cblock-toggle" data-mbtoggle="${bi}">点击揭晓</button>` : ""}
            </div>
          </div>
          ${mb.blind ? `<div class="qprompt-box">${escapeHtml(mb.q)}</div>` : ""}
          <div class="blind-veil" data-mbtoggle="${bi}">🙈 对照上方问题口头复述，点击揭晓【${mb.label}】</div>
          <div class="cblock-text">${mb.html}</div>
        </div>`;
      })
      .join("") + (hideDate || hidePlace ? "" : mapMnemonic(st.id));

    // Causality Chain (Prev -> Next)
    const prevSt = ui.mapIdx > 0 ? SHANHE.stations[ui.mapIdx - 1] : null;
    const nextSt = ui.mapIdx < SHANHE.stations.length - 1 ? SHANHE.stations[ui.mapIdx + 1] : null;
    $("mapContextChain").innerHTML = `
      <button class="chain-btn" data-jump-st="${prevSt ? ui.mapIdx - 1 : ""}" ${prevSt ? "" : "disabled"}>
        <small>← 上一站（历史前因）</small>
        <span>${prevSt ? escapeHtml(dateMode ? mapEventLabel(prevSt, true, true) : `${prevSt.date} ${prevSt.event}`) : "已是第 1 站"}</span>
      </button>
      <button class="chain-btn" data-jump-st="${nextSt ? ui.mapIdx + 1 : ""}" ${nextSt ? "" : "disabled"}>
        <small>下一站（历史演进）→</small>
        <span>${nextSt ? escapeHtml(dateMode ? mapEventLabel(nextSt, true, true) : `${nextSt.date} ${nextSt.event}`) : `已是第 ${mapStations.length} 站`}</span>
      </button>`;

    const noteInput = $("mapNoteInput");
    noteInput.disabled = hideDate || hidePlace;
    noteInput.value = noteInput.disabled ? "" : progress.notes[st.id] || "";
    noteInput.placeholder = noteInput.disabled ? "年份与地点均揭晓后可查看和编辑笔记" : "写下你自己的因果串联或顺口溜……";
    updateMapRevealBtn();

    // 2. Quiz panel
    if (ui.mapSubTab === "quiz") renderMapQuiz(st);

    // 3. Directory panel
    if (ui.mapSubTab === "toc") renderMapToc();
  }

  function updateMapRevealBtn() {
    const btn = $("btnMapRevealAll");
    const bar = $("mapRevealBar");
    const hint = $("mapRevealHint");
    if (!btn) return;
    if (isMapDateRecall()) {
      btn.classList.add("hidden");
      if (bar) bar.classList.add("hidden");
      return;
    }
    btn.classList.remove("hidden");
    if (bar) bar.classList.remove("hidden");
    const isBlind = ui.mapRecallMode === "blind_content";
    if (isBlind) {
      const blocks = Array.from($("mapStationBlocks").querySelectorAll(".cblock[data-mblock]"));
      const hiddenCount = blocks.filter((b) => b.classList.contains("blind-hidden")).length;
      const openCount = blocks.length - hiddenCount;
      btn.textContent = blocks.length > 0 && hiddenCount === 0 ? "重新遮挡" : "显示全部";
      if (hint) hint.textContent = `看时地背考点 · 已揭晓 ${openCount}/${blocks.length} 栏`;
    } else {
      const clozes = Array.from($("mapStationBlocks").querySelectorAll(".cloze:not(.read-mode)"));
      const revealedCount = clozes.filter((c) => c.classList.contains("revealed")).length;
      btn.textContent = clozes.length > 0 && revealedCount === clozes.length ? "重新遮挡" : "显示全部";
      if (hint) hint.textContent = `点击色块核对 · 已揭晓 ${revealedCount}/${clozes.length} 处`;
    }
  }

  function renderMapReciteText(raw, station, dateMode, hideDate, hidePlace, isBlindContent) {
    if (dateMode) return renderRichText(maskMapText(stripClozeRaw(raw), station, hideDate, hidePlace));
    return renderClozeHtml(raw, isBlindContent ? "read" : "cloze", false, { useCardReveal: false });
  }

  function renderMapQuiz(st) {
    ui.quizAnswered = false;
    $("mapQuizQ").innerHTML = renderRichText(st.quiz.q);
    $("mapQuizFeedback").classList.add("hidden");
    $("mapQuizFeedback").textContent = "";
    $("btnQuizRetry").classList.add("hidden");
    const letters = ["A", "B", "C", "D"];
    $("mapQuizOpts").innerHTML = st.quiz.options
      .map((opt, idx) => `<button class="quiz-opt" data-qopt="${idx}"><strong>${renderRichText(letters[idx])}.</strong> ${renderRichText(opt)}</button>`)
      .join("");
  }

  function renderMapToc() {
    const map = SHANHE || meetingTimeline;
    document.querySelectorAll("#mapTocFilters .chip-sm").forEach((b) => {
      b.classList.toggle("active", b.dataset.mf === ui.mapTocFilter);
      if (!SHANHE && b.dataset.mf === "all") b.textContent = `全部 ${map.stations.length} 站`;
      if (!SHANHE && b.dataset.mf === "hot") b.classList.add("hidden");
    });
    const f = ui.mapTocFilter;
    let html = "";
    map.chapters.forEach((ch) => {
      const chStations = map.stations.filter((s) => {
        if (s.chapterKey !== ch.key) return false;
        if (f === "hot") return s.hot;
        if (f === "unmastered") return progress.status[s.id] !== "mastered";
        if (f === "weak") return progress.status[s.id] === "weak" || progress.status[s.id] === "fuzzy";
        if (f === "star") return !!progress.starred[s.id];
        return true;
      });
      if (!chStations.length) return;
      html += `<div class="toc-chapter-hd">${escapeHtml(ch.name)}（${chStations.length} 站）</div>`;
      html += chStations
        .map((s) => {
          const stCls = progress.status[s.id] || "";
          const current = SHANHE ? s.index - 1 === ui.mapIdx : s.id === ui.conference.id;
          const curCls = current ? " current" : "";
          return `
            <div class="toc-station-row${curCls}" data-toc-idx="${s.index - 1}">
              <span class="toc-st-date">${escapeHtml(mapStationDate(s))}</span>
              <div class="toc-st-main">
                <div class="toc-st-title">${s.hot ? "♦ " : ""}${renderRichText(s.event)}</div>
                <div class="toc-st-place">${escapeHtml(mapStationPlace(s))}</div>
              </div>
              <span class="index-status-dot ${stCls}"></span>
            </div>`;
        })
        .join("");
    });
    $("mapTocList").innerHTML = html || `<div class="empty-state"><div class="empty-title">该筛选条件下暂无站点</div></div>`;
  }

  // ---------------- RENDER SEARCH ----------------
  function cardMatchesSearch(card, terms) {
    const note = String(progress.notes[card.id] || "").toLowerCase();
    return terms.every((t) => card._plain.includes(t) || note.includes(t));
  }

  function searchMapMatches(terms) {
    if (ui.searchSubj !== "all" && ui.searchSubj !== "politics") return [];
    const hits = [];
    mapStations.forEach((st, idx) => {
      const hay = `${st.date} ${st.event} ${st.place || ""} ${st.chapter || ""} ${stripClozeRaw(st.fact || "")} ${stripClozeRaw(st.kaodian || "")} ${stripClozeRaw(st.fangkeng || "")} ${progress.notes[st.id] || ""}`.toLowerCase();
      if (terms.every((t) => hay.includes(t))) {
        hits.push({
          kind: "station",
          idx,
          id: st.id,
          title: st.event,
          meta: `${mapStationDate(st)} · ${mapStationPlace(st)}`,
          tag: "会议航图",
        });
      }
    });
    (conferenceLibrary?.meetings || []).forEach((m) => {
      const hay = `${m.event || ""} ${m.date || ""} ${m.place || ""} ${m.phase || ""} ${m.context || ""} ${(m.points || []).join(" ")} ${m.contrast || ""}`.toLowerCase();
      if (terms.every((t) => hay.includes(t))) {
        hits.push({
          kind: "conference",
          id: m.id,
          title: m.event,
          meta: `${m.date || ""} · ${m.place || ""}`,
          tag: "会议航图",
        });
      }
    });
    return hits;
  }

  function renderSearchDiscover() {
    const discEl = $("searchDiscover");
    if (!discEl) return;
    const recents = loadRecentSearches();
    const recentHtml = recents.length
      ? `<div class="discover-block">
          <div class="discover-head">
            <span>最近搜索</span>
            <button type="button" class="discover-clear" data-clear-recent="1">清空</button>
          </div>
          <div class="recent-chips">
            ${recents.map((t) => `<button type="button" class="recent-chip" data-recent-q="${escapeHtml(t)}">${escapeHtml(t)}</button>`).join("")}
          </div>
        </div>`
      : "";

    const starCnt = practiceCards.filter((c) => !!progress.starred[c.id]).length;
    const figCnt = practiceCards.filter((c) => c.diagrams && c.diagrams.length).length;
    const noteCnt = practiceCards.filter((c) => String(progress.notes[c.id] || "").trim().length > 0).length;
    const weakCnt = practiceCards.filter(
      (c) => progress.status[c.id] === "weak" || progress.status[c.id] === "fuzzy" || countCardFuzzyItems(c.id) > 0
    ).length;

    const collections = [
      { key: "star", title: "星标收藏", sub: `${starCnt} 张已收藏`, accent: "col-gold" },
      { key: "diagrams", title: "840 电路配图卡", sub: `${figCnt} 张含标准图`, accent: "col-teal" },
      { key: "notes", title: "我的笔记卡", sub: `${noteCnt} 张含手写笔记`, accent: "col-indigo" },
      { key: "weak", title: "待强化与模糊", sub: `${weakCnt} 张需巩固`, accent: "col-crimson" },
    ];

    discEl.innerHTML = `${recentHtml}
      <div class="discover-block">
        <div class="discover-head"><span>常用快捷队列</span></div>
        <div class="search-quick-grid">
          ${collections
            .map(
              (col) => `
              <button type="button" class="search-quick-card ${col.accent}" data-scol="${col.key}">
                <strong>${col.title}</strong>
                <span>${col.sub}</span>
              </button>`
            )
            .join("")}
        </div>
      </div>`;
  }

  function renderSearch() {
    const q = ui.searchQuery.trim().toLowerCase();
    $("btnClearSearch").classList.toggle("hidden", !q);
    document.querySelectorAll("#searchSubjFilter .chip-sm").forEach((b) => {
      b.classList.toggle("active", b.dataset.ssubj === ui.searchSubj);
    });

    const pool = ui.searchSubj === "all" ? ALL_CARDS : ALL_CARDS.filter((c) => c.subject === ui.searchSubj);
    const resEl = $("searchResults");
    const sumEl = $("searchSummary");
    const discEl = $("searchDiscover");
    const mapResEl = $("searchMapResults");
    const startBtn = $("btnSearchStartDeck");

    if (!q) {
      sumEl.textContent = `实时检索 ${pool.length} 张学习卡、笔记和会议记录`;
      if (startBtn) startBtn.classList.add("hidden");
      if (mapResEl) {
        mapResEl.innerHTML = "";
        mapResEl.classList.add("hidden");
      }
      if (discEl) {
        discEl.classList.remove("hidden");
        renderSearchDiscover();
      }
      resEl.innerHTML = "";
      return;
    }

    if (discEl) discEl.classList.add("hidden");
    const terms = q.split(/\s+/).filter(Boolean);
    const matches = pool.filter((c) => cardMatchesSearch(c, terms));
    const practiceMatches = matches.filter((c) => !examLibrary.isArchived(c));
    const mapHits = searchMapMatches(terms);

    const summaryParts = [`找到 ${matches.length} 张卡片`];
    if (mapHits.length) summaryParts.push(`${mapHits.length} 条会议记录`);
    if (matches.length > 60) summaryParts.push("展示前 60 条");
    sumEl.textContent = summaryParts.join(" · ");

    if (startBtn) {
      startBtn.classList.toggle("hidden", practiceMatches.length === 0);
      startBtn.textContent = `以此结果开背 (${practiceMatches.length})`;
    }

    const re = new RegExp(`(${terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
    const hl = (s) => renderRichText(s, false, re);

    if (mapResEl) {
      if (mapHits.length) {
        mapResEl.classList.remove("hidden");
        mapResEl.innerHTML = `
          <div class="search-map-head">时光航迹 · 会议直达（${mapHits.length}）</div>
          <div class="search-map-grid">
            ${mapHits
              .slice(0, 6)
              .map(
                (h) => `
                <button type="button" class="search-map-hit" data-map-kind="${h.kind}" data-map-idx="${h.idx ?? ""}" data-map-id="${escapeHtml(h.id)}">
                  <span class="search-map-tag">${h.tag}</span>
                  <strong>${hl(h.title)}</strong>
                  <small>${hl(h.meta)}</small>
                </button>`
              )
              .join("")}
          </div>`;
      } else {
        mapResEl.innerHTML = "";
        mapResEl.classList.add("hidden");
      }
    }

    if (!matches.length && !mapHits.length) {
      resEl.innerHTML = `<div class="empty-state"><div class="empty-title">未找到匹配内容</div><div class="empty-desc">试试更简短的关键词，或切换回「全部四科」检索。</div></div>`;
      return;
    }

    resEl.innerHTML = matches
      .slice(0, 60)
      .map((c) => {
        const st = progress.status[c.id] || "";
        const bt = bookTagInfo(c);
        const fCnt = countCardFuzzyItems(c.id);
        const fBadge = fCnt ? `<span class="card-fuzzy-pill">🟠 ${fCnt}模糊点</span>` : "";
        const noteText = String(progress.notes[c.id] || "").trim();
        const noteMatched = noteText && terms.some((t) => noteText.toLowerCase().includes(t) && !c._plain.includes(t));
        const noteBadge = noteMatched ? `<span class="badge-tag badge-note-hit">笔记命中</span>` : "";
        const recallQuestion = c.blocks.find((block) => block.stage === "recall")?.items[0]?.q;
        const rawPreview = noteMatched
          ? `笔记：${noteText}`
          : stripClozeRaw(recallQuestion || c.blocks[0]?.cnPrompt || c.blocks[0]?.items?.[0]?.q || c.prompt || c.blocks[0]?.text || "");
        const preview = rawPreview;
        return `
          <div class="index-item" data-search-cid="${c.id}">
            <div class="index-item-body">
              <div class="index-item-meta">
                <span class="${bt.cls}">${bt.txt}</span>
                <span class="badge-tag">${renderRichText(c.badge || c.sub)}</span>
                ${noteBadge}
                ${fBadge}
              </div>
              <div class="index-item-title">${assessmentTag(c.assessment)}${hl(c.title)}</div>
              <div class="index-item-preview">${hl(preview)}</div>
            </div>
            <span class="index-status-dot ${st}"></span>
          </div>`;
      })
      .join("");
  }

  // ---------------- SPACED REVIEW ----------------
  const reviewSubjects = { all: "全部", politics: "政治", english: "英语", math: "数学", circuit: "电路" };

  function reviewEntries(subject, plan) {
    return Object.entries(progress.reviews)
      .filter(([id]) => reviewCardIds.has(id) && (subject === "all" || cardById.get(id).subject === subject))
      .map(([id, schedule]) => ({ id, ...schedule, due: spacedReview.dueOn(schedule, plan) }))
      .filter((entry) => entry.due)
      .sort(spacedReview.compare);
  }

  function reviewDueToday(entries, day, plan) {
    const due = entries.filter((entry) => entry.due <= day);
    return plan?.phase === "sprint" && plan.days <= 3 ? due.sort(spacedReview.byRisk) : due;
  }

  function reviewDateLabel(day) {
    return `${Number(day.slice(5, 7))} 月 ${Number(day.slice(8, 10))} 日`;
  }

  function renderReviewHome() {
    const today = todayKey();
    const plan = spacedReview.examPlan(progress.prefs, today);
    const entries = reviewEntries("all", plan);
    const dueCount = entries.filter((entry) => entry.due <= today).length;
    $("heroTodayNum").textContent = progress.dailyLog[today] || 0;
    renderCalendarHeading();
    $("reviewHomeNote").textContent = dueCount ? `待复习 ${dueCount} 张` : "记忆曲线";
  }

  function calendarExam() {
    return spacedReview.examPlan(progress.prefs, spacedReview.dateKey());
  }

  function renderCalendarHeading() {
    const now = new Date();
    const plan = calendarExam();
    if (ui.tab === "home" && !ui.subview) el.topbarSub.textContent = `${now.getMonth()+1} 月 ${now.getDate()} 日  ·  星期${"日一二三四五六"[now.getDay()]}`;
    $("examDate").textContent = plan ? `${Number(plan.start.slice(0, 4)) + 1} 考研 · ${reviewDateLabel(plan.start)}` : "四科备考";
    $("examCountdown").innerHTML = !plan ? "今日学习" : plan.days > 0
      ? `距初试还有 <strong>${plan.days}</strong> 天` : "初试加油";
  }

  function renderExamSchedule(plan) {
    const label = $("reviewExamLabel");
    const detail = $("reviewExamDetail");
    if (!plan) {
      label.textContent = "待确认下一届初试日期";
      detail.textContent = "日期确认后按新考期倒排复习。";
      return;
    }
    label.textContent = plan.manual
      ? `初试首日 · ${plan.start.slice(0, 4)} 年 ${reviewDateLabel(plan.start)}（手动设置）`
      : `研招初试 · ${plan.start.slice(0, 4)} 年 ${reviewDateLabel(plan.start)}`;
    detail.textContent = plan.phase === "exam" ? "初试期间暂停到期任务，结束后恢复日常计划。"
      : plan.phase === "sprint" ? `距初试 ${plan.days} 天 · ${reviewDateLabel(plan.lastDay)}前补薄弱和模糊`
      : "考前 14 天自动切入冲刺计划。";
  }

  let checkingExamCalendar = false;
  let showExamSyncResult = false;

  function finishExamCalendar(html) {
    if (!checkingExamCalendar) return;
    checkingExamCalendar = false;
    $("btnSyncExamCalendar").disabled = false;
    const dates = spacedReview.parseExamAnnouncement(html);
    const today = spacedReview.dateKey();
    const previous = spacedReview.readExam(progress.prefs.syncedExam);
    if (dates && dates.end >= today && (!previous || dates.start.slice(0, 4) >= previous.start.slice(0, 4))) {
      progress.prefs.syncedExam = dates;
      prepareReviewExam(progress);
      persist();
      refreshExamView();
      if (showExamSyncResult) $("examCalendarStatus").textContent = `研招网初试日期已同步 · ${reviewDateLabel(dates.start)}`;
    } else if (showExamSyncResult) {
      $("examCalendarStatus").textContent = dates && dates.end < today
        ? "研招网当前仍显示已结束的考期。"
        : "暂时未能读取正式日期，可以查公告后手动填写。";
    }
  }

  function checkExamCalendar(manual = false) {
    if (checkingExamCalendar) return;
    const today = spacedReview.dateKey();
    const native = window.AndroidBridge && typeof window.AndroidBridge.fetchExamCalendar === "function";
    const last = progress.prefs.lastExamCheck;
    if (!manual && (!native ||
        (spacedReview.validDay(last) && last <= today && spacedReview.plusDays(last, 7) > today))) return;
    checkingExamCalendar = true;
    showExamSyncResult = manual;
    progress.prefs.lastExamCheck = today;
    persist();
    $("btnSyncExamCalendar").disabled = true;
    if (manual) $("examCalendarStatus").textContent = "正在读取研招网日期…";
    if (native) {
      window.AndroidBridge.fetchExamCalendar();
    } else {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      fetch(spacedReview.officialUrl, { credentials: "omit", signal: controller.signal })
        .then((response) => response.ok ? response.text() : "")
        .then(finishExamCalendar, () => finishExamCalendar(""))
        .finally(() => clearTimeout(timeout));
    }
  }

  function refreshExamView() {
    if (ui.tab === "stats") renderReviewDashboard();
    else if (ui.tab === "home" && !ui.subview) renderReviewHome();
    else if (ui.tab === "studyPlan") renderStudyPlan();
    else if (ui.tab === "study" && ui.deck.length) renderReviewCardMeta(ui.deck[ui.deckIndex]);
    if (ui.tab === "home" && !ui.subview) renderStudyPlanHome();
  }

  function syncManualExamInputs() {
    const dates = spacedReview.readExam(progress.prefs.manualExam);
    $("manualExamStart").value = dates?.start || "";
    $("manualExamEnd").value = dates?.end || "";
  }
  $("examCalendarForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const start = $("manualExamStart").value;
    const end = $("manualExamEnd").value || start;
    const dates = spacedReview.readExam({ start, end });
    if (!dates || end < spacedReview.dateKey()) {
      $("examCalendarStatus").textContent = "请填写尚未结束的初试日期，首日和末日需相隔 0–4 天。";
      return;
    }
    progress.prefs.manualExam = dates;
    prepareReviewExam(progress);
    persist();
    refreshExamView();
    $("examCalendarStatus").textContent = "已按所填初试日期更新。";
  });
  $("btnUseOfficialExam").addEventListener("click", () => {
    progress.prefs.manualExam = null;
    $("examCalendarForm").reset();
    prepareReviewExam(progress);
    persist();
    refreshExamView();
    $("examCalendarStatus").textContent = "已改为跟随研招网日期。";
  });
  $("btnSyncExamCalendar").addEventListener("click", () => checkExamCalendar(true));

  function renderReviewDashboard() {
    const today = todayKey();
    const plan = spacedReview.examPlan(progress.prefs, today);
    renderExamSchedule(calendarExam());
    const entries = reviewEntries(ui.reviewSubject, plan);
    const due = reviewDueToday(entries, today, plan);
    const late = entries.filter((entry) => entry.due < today).length;
    const vulnerable = due.filter((entry) => entry.grade !== "mastered").length;
    $("reviewTodayCount").textContent = due.length;
    $("reviewDueNote").textContent = plan?.phase === "exam" ? "初试结束后恢复日常计划。"
      : due.length ? `逾期 ${late} 张 · 薄弱或模糊 ${vulnerable} 张`
      : entries.length ? `下次复习 ${reviewDateLabel(entries[0].due)}`
      : plan?.phase === "sprint" ? "当前科目没有待安排的考前卡片。"
      : "评完第一张卡后，这里会显示复习日期。";
    $("btnStartReview").disabled = due.length === 0;
    $("reviewSubjects").innerHTML = Object.entries(reviewSubjects).map(([id, label]) => `
      <button class="chip-sm${ui.reviewSubject === id ? " active" : ""}" type="button" data-review-subject="${id}"
        aria-pressed="${ui.reviewSubject === id}">${label}</button>`).join("");

    const dayCount = plan?.phase === "sprint" ? plan.days : 7;
    ui.reviewDayOffset = Math.min(ui.reviewDayOffset, dayCount - 1);
    $("reviewCalendar").classList.toggle("hidden", plan?.phase === "exam");
    $("reviewForecastHeading").textContent = plan?.phase === "sprint" ? "考前复习安排" : "未来 7 天";
    const days = Array.from({ length: dayCount }, (_, offset) => spacedReview.plusDays(today, offset));
    const upcoming = days.map((day, offset) => offset === 0 ? due : entries.filter((entry) => entry.due === day));
    const largest = Math.max(1, ...upcoming.map((group) => group.length));
    $("reviewForecast").innerHTML = days.map((day, offset) => {
      const count = upcoming[offset].length;
      const label = offset === 0 ? "今天" : `${Number(day.slice(5, 7))}/${Number(day.slice(8, 10))}`;
      return `<button class="review-day" type="button" data-review-day="${offset}" aria-pressed="${ui.reviewDayOffset === offset}"
        aria-label="${label}，${count} 张" style="--review-bar:${(count / largest) * 100}%">
        <strong>${count}</strong><i aria-hidden="true"></i><span>${label}</span></button>`;
    }).join("");
    const selected = upcoming[ui.reviewDayOffset];
    const label = ui.reviewDayOffset === 0 ? "今日" : reviewDateLabel(days[ui.reviewDayOffset]);
    $("reviewListLabel").textContent = `查看${label}卡片（${selected.length}）`;
    $("reviewList").innerHTML = selected.length ? selected.map((entry) => {
      const card = cardById.get(entry.id);
      const stateLabel = { weak: "薄弱", fuzzy: "模糊", mastered: "已拿下" }[entry.grade];
      return `<button type="button" class="review-list-card" data-review-card="${entry.id}">
        <span><small>${reviewSubjects[card.subject]} · ${stateLabel}${entry.due < today ? " · 逾期" : ""}</small>
        <strong>${renderRichText(card.title)}</strong></span><span aria-hidden="true">›</span></button>`;
    }).join("") : '<p class="review-list-empty">当天没有安排卡片。</p>';
  }

  function openReviewPlan() {
    ui.tab = "stats";
    ui.subview = null;
    ui.reviewDayOffset = 0;
    switchView();
    el.mainView.scrollTop = 0;
  }

  function renderReviewSession() {
    const session = ui.reviewSession;
    $("reviewSessionPanel").classList.toggle("hidden", !session);
    if (!session) return;
    $("reviewSessionText").textContent = `本轮已${ui.planQueue === "new" ? "新背" : "复习"} ${session.size}/${ui.deck.length} 张`;
    const label = ui.planQueue ? "返回背诵计划" : "查看计划";
    $("btnReviewReturn").textContent = session.size === ui.deck.length ? `完成 · ${label}` : label;
  }

  function renderReviewCardMeta(id) {
    const entry = progress.reviews[id];
    $("reviewCardMeta").classList.toggle("hidden", !entry);
    if (!entry) return;
    const today = todayKey();
    const plan = spacedReview.examPlan(progress.prefs, today);
    const due = spacedReview.dueOn(entry, plan);
    $("reviewCardDate").textContent = plan?.phase === "exam" ? "初试期间 · 暂停到期任务"
      : !due ? "考前复习已完成"
      : due < today ? `待补复习 · 原定 ${reviewDateLabel(due)}`
      : due === today ? "今天可复习" : `下次复习 · ${reviewDateLabel(due)}`;
    const count = countCardFuzzyItems(id);
    const locate = $("btnReviewLocate");
    locate.classList.toggle("hidden", !count);
    locate.textContent = `定位模糊小点（${count}）`;
  }

  // ---------------- EXAM STUDY PLAN ----------------
  function studyPlanCards(modules) {
    return practiceCards.filter((card) => modules.includes(card.module));
  }

  function studyPlanSnapshot() {
    const today = todayKey();
    const exam = spacedReview.examPlan(progress.prefs, today);
    let plan = progress.studyPlan;
    if (!examStudy.active(plan, exam, today)) return { today, exam, plan, active: false };
    const cards = studyPlanCards(plan.modules);
    if (!cards.length) return { today, exam, plan, active: false };
    const arranged = examStudy.arrange(plan, cards, progress, exam, today, DAILY_TARGET);
    if (arranged !== plan) {
      progress.studyPlan = plan = arranged;
      persist();
    }
    const fresh = examStudy.newByDate(plan, cards, progress, today).get(today) || [];
    const due = examStudy.dueToday(cards, progress.reviews, exam, today);
    const seen = cards.filter((card) => examStudy.seen(progress, card.id)).length;
    return { today, exam, plan, cards, fresh, due, seen, active: true };
  }

  function renderStudyPlanHome() {
    const snapshot = studyPlanSnapshot();
    $("studyPlanHomeTitle").textContent = snapshot.active ? `今日计划 · ${snapshot.fresh.length + snapshot.due.length} 张` : "背诵计划";
  }

  function openStudyPlan() {
    ui.tab = "studyPlan";
    ui.subview = null;
    ui.planWeek = 0;
    switchView();
    el.mainView.scrollTop = 0;
  }

  function renderPlanDeadline() {
    const exam = calendarExam();
    $("studyPlanDeadline").textContent = examStudy.hasUpcomingExam(exam)
      ? `初试 ${reviewDateLabel(exam.start)} · 还有 ${exam.days} 天`
      : exam?.phase === "exam" ? "初试期间 · 考前计划已结束" : "待确认初试日期";
  }

  function renderStudyPlan() {
    const snapshot = studyPlanSnapshot();
    const { today, exam, plan, cards, fresh, due, seen } = snapshot;
    const canPlan = examStudy.hasUpcomingExam(exam);
    $("studyPlanDetails").classList.toggle("hidden", !snapshot.active);
    $("btnPlanExamDate").classList.toggle("hidden", canPlan);
    $("btnConfigurePlan").classList.toggle("hidden", !canPlan);
    $("btnConfigurePlan").textContent = snapshot.active ? "调整模块" : "选择模块";
    renderPlanDeadline();
    $("studyPlanSummary").textContent = snapshot.active
      ? `首轮已背 ${seen}/${cards.length} 张 · ${plan.modules.length} 个模块`
      : canPlan ? "选择想在考前背完的模块，自动排出每天的新背和复习。"
      : exam?.phase === "exam" ? "确认下一届初试日期后可创建新计划。" : "同步研招网或手动填写日期后，就能生成计划。";
    if (!snapshot.active) return;

    $("studyPlanModules").innerHTML = renderRichText(plan.modules.map((id) => moduleById.get(id)?.short).filter(Boolean).join("、"));
    $("studyPlanProgress").style.width = `${(seen / cards.length) * 100}%`;
    $("planNewCount").textContent = fresh.length;
    $("planReviewCount").textContent = due.length;
    $("btnPlanNew").disabled = !fresh.length;
    $("btnPlanReview").disabled = !due.length;
    const pendingDates = cards.filter(({ id }) => !examStudy.seen(progress, id)).map(({ id }) => plan.newDates[id]).sort();
    $("studyPlanLastNew").textContent = pendingDates.length
      ? `按当前进度，${reviewDateLabel(pendingDates[pendingDates.length - 1])}完成首轮。` : "所选模块已完成首轮，后续按到期计划复习。";

    const lastWeek = Math.floor((exam.days - 1) / 7);
    ui.planWeek = Math.min(ui.planWeek, lastWeek);
    const first = spacedReview.plusDays(today, ui.planWeek * 7);
    const last = spacedReview.plusDays(today, Math.min(exam.days - 1, ui.planWeek * 7 + 6));
    $("btnPlanPrevWeek").disabled = ui.planWeek === 0;
    $("btnPlanNextWeek").disabled = ui.planWeek === lastWeek;
    $("studyPlanWeek").textContent = first === last ? reviewDateLabel(first)
      : `${reviewDateLabel(first)} – ${reviewDateLabel(last)}`;
    const rows = examStudy.project(plan, cards, progress, exam, today, first, last);
    $("studyPlanDays").innerHTML = rows.map(({ day, fresh, due }) => `
      <tr${day === today ? ' class="plan-today"' : ""}>
        <th scope="row">${day === today ? "今天" : reviewDateLabel(day)}</th>
        <td>${fresh} 张</td><td>${due} 张</td>
      </tr>`).join("");
  }

  function startPlanQueue(kind) {
    const plan = studyPlanSnapshot();
    if (!plan.active) return renderStudyPlan();
    const ids = kind === "new" ? plan.fresh : plan.due;
    if (ids.length) startDeck(ids, kind === "new" ? "计划 · 今日新背" : "计划 · 今日复习",
      0, { planQueue: kind });
    else renderStudyPlan();
  }

  // ---------------- RENDER STATS & FUZZY SUB-POINTS NOTEBOOK ----------------
  function renderFuzzyNotebook() {
    const entries = Object.values(progress.fuzzyItems).sort((a, b) => (b.ts || 0) - (a.ts || 0));
    $("fuzzyNbCount").textContent = entries.length;
    $("btnDrillFuzzySub").classList.toggle("hidden", fuzzyCardIds().length === 0);

    const listEl = $("fuzzyNotebookList");
    if (!entries.length) {
      listEl.innerHTML = `<div class="fuzzy-nb-empty">暂无标记的模糊小知识点。<br/>背诵时点击任意小问、公式或知识块右上角的「标模糊」即可单独收集到这里！</div>`;
      return;
    }

    const subjNames = { politics: "政治", english: "英语二", math: "数学二", circuit: "840电路", map: "会议航图" };
    listEl.innerHTML = entries
      .map((it) => {
        const sLbl = subjNames[it.subject] || "考点";
        return `
          <div class="fuzzy-nb-item" data-nb-key="${escapeHtml(it.key)}">
            <div class="fuzzy-nb-meta">
              <span class="fuzzy-nb-subj fsubj-${it.subject || "politics"}">${sLbl}</span>
              <span>${renderRichText(it.cardTitle || "")}</span>
              <span>· ${it.needsReview ? "旧版标记，待重新定位" : renderRichText(it.label || "")}</span>
            </div>
            <div class="fuzzy-nb-q">${renderRichText(it.q || it.snippet || "")}</div>
            <div class="fuzzy-nb-actions">
              <button class="btn-nb-done" data-nb-done="${escapeHtml(it.key)}">✓ 已搞定</button>
              <button class="btn-nb-go" data-nb-go="${escapeHtml(it.key)}">${it.needsReview ? "查看对应卡 ›" : "直达背这条 ›"}</button>
            </div>
          </div>`;
      })
      .join("");
  }

  function renderActivityStrip() {
    const stripEl = $("activityStrip");
    if (!stripEl) return;
    const today = todayKey();
    const todayCount = progress.dailyLog[today] || 0;
    let streak = 0;
    let cursor = todayCount > 0 ? today : spacedReview.plusDays(today, -1);
    while ((progress.dailyLog[cursor] || 0) > 0 && streak < 365) {
      streak++;
      cursor = spacedReview.plusDays(cursor, -1);
    }
    const days = Array.from({ length: 7 }, (_, i) => spacedReview.plusDays(today, i - 6));
    const counts = days.map((d) => progress.dailyLog[d] || 0);
    const total7 = counts.reduce((sum, n) => sum + n, 0);
    const max7 = Math.max(1, ...counts);

    stripEl.innerHTML = `
      <div class="activity-head">
        <span class="activity-title">近 7 天自检热力 · 共 <strong>${total7}</strong> 次</span>
        <span class="activity-streak${streak > 0 ? " is-active" : ""}">${streak > 0 ? `连续 ${streak} 天` : "今日开背打卡"}</span>
      </div>
      <div class="activity-bars" role="img" aria-label="近 7 天自检次数分布，共 ${total7} 次">
        ${days
          .map((d, i) => {
            const cnt = counts[i];
            const pct = cnt > 0 ? Math.max(16, Math.round((cnt / max7) * 100)) : 6;
            const isToday = d === today;
            const lbl = isToday ? "今" : `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
            return `
              <div class="activity-col${cnt > 0 ? " has-data" : ""}${isToday ? " is-today" : ""}">
                <em class="activity-val">${cnt || ""}</em>
                <div class="activity-bar-track"><span class="activity-bar-fill" style="height:${pct}%"></span></div>
                <span class="activity-lbl">${lbl}</span>
              </div>`;
          })
          .join("")}
      </div>`;
  }

  function renderModuleStatsList() {
    document.querySelectorAll("#statsSubjFilter .chip-sm").forEach((b) => {
      b.classList.toggle("active", b.dataset.stsubj === ui.statsSubj);
    });
    const subjTags = {
      politics: '<span class="mstat-tag fsubj-politics">政治</span>',
      english: '<span class="mstat-tag fsubj-english">英语</span>',
      math: '<span class="mstat-tag fsubj-math">数学</span>',
      circuit: '<span class="mstat-tag fsubj-circuit">电路</span>',
    };
    const mods = ui.statsSubj === "all" ? ALL_MODULES : ALL_MODULES.filter((m) => m.subject === ui.statsSubj);
    $("moduleStatsList").innerHTML = mods
      .map((m) => {
        const mc = moduleCards(m.id);
        const ms = calcStats(mc);
        const pct = ms.total ? Math.round((ms.mastered / ms.total) * 100) : 0;
        const badge = subjTags[m.subject] || subjTags.politics;
        return `
          <div class="mstat-row" data-stat-mid="${m.id}">
            <div class="mstat-top">
              <span class="mstat-name">${badge}${renderRichText(m.name)}</span>
              <small>${ms.mastered}/${ms.total} · 待强 ${ms.weak + ms.fuzzy} <b class="mstat-pct">${pct}%</b></small>
            </div>
            <div class="prog-track"><div class="prog-fill" style="width:${pct}%;background:${m.color}"></div></div>
          </div>`;
      })
      .join("");
  }

  function renderStats() {
    renderReviewDashboard();
    $("statsTotalHeading").textContent = `四科背诵掌控度（${practiceCards.length} 卡）`;
    $("aboutCoverage").textContent = `政治 ${polCards.length} 卡 · 英语二 ${engCards.length} 卡 · 数学二 ${mathCards.length} 卡 · 840 电路 ${cirCards.length} 卡`;
    const st = calcStats(practiceCards);
    const tot = Math.max(1, st.total);
    $("barMastered").style.width = `${(st.mastered / tot) * 100}%`;
    $("barFuzzy").style.width = `${(st.fuzzy / tot) * 100}%`;
    $("barWeak").style.width = `${(st.weak / tot) * 100}%`;

    $("legMastered").textContent = st.mastered;
    $("legFuzzy").textContent = st.fuzzy;
    $("legWeak").textContent = st.weak;
    $("legNew").textContent = st.fresh;

    renderActivityStrip();
    renderFuzzyNotebook();
    renderModuleStatsList();
  }

  // ---------------- NAVIGATION ----------------
  function switchView() {
    const isSub = ui.tab === "home" && ui.subview === "moduleList";
    const stickers = { study: 1, map: 7, stats: 0, search: 2, studyPlan: 5, quiz: 3 };
    $("pageSticker").classList.toggle("hidden", !isSub && ui.tab === "home");
    $("pageSticker").style.setProperty("--sprite", isSub ? 5 : stickers[ui.tab]);
    const currentView = isSub ? el.views.moduleList : el.views[ui.tab];
    Object.values(el.views).forEach((view) => view.classList.toggle("active", view === currentView));

    if (isSub) {
      el.btnBack.classList.remove("hidden");
      if (el.brandLogo) el.brandLogo.classList.add("hidden");
      const mod = moduleById.get(ui.activeModuleId);
      el.topbarTitle.innerHTML = renderRichText(mod ? (mod.short || mod.name) : "专题列表");
      el.topbarSub.innerHTML = mod ? renderRichText(mod.name) : "";
      el.studyFooter.classList.add("hidden");
    } else {
      el.btnBack.classList.add("hidden");
      if (el.brandLogo) el.brandLogo.classList.toggle("hidden", ui.tab !== "home");
      if (ui.tab === "home") {
        el.topbarTitle.textContent = "小研舟";
        renderHome();
      } else if (ui.tab === "quiz") {
        el.btnBack.classList.remove("hidden");
        el.topbarTitle.textContent = "考点快测";
        el.topbarSub.textContent = quizSubjects[ui.subject] + " · 单选练习";
        renderQuiz();
      } else if (ui.tab === "study") {
        if (ui.dailyScope && !currentDailyPlan(ui.dailyScope)) {
          startDailyDeck(ui.dailyScope);
          return;
        }
        el.topbarTitle.textContent = "挖空抽背";
        el.topbarSub.textContent = "语义提示挖空 · 细分小点可标模糊";
        renderStudyCard();
      } else if (ui.tab === "studyPlan") {
        document.documentElement.setAttribute("data-subject", ui.subject);
        el.btnBack.classList.remove("hidden");
        el.topbarTitle.textContent = "考前背诵计划";
        el.topbarSub.textContent = "每日新背与复习";
        renderStudyPlan();
      } else if (ui.tab === "map") {
        document.documentElement.setAttribute("data-subject", "politics");
        el.topbarTitle.textContent = "会议年表";
        renderShanheStudio(true);
      } else if (ui.tab === "search") {
        el.topbarTitle.textContent = "四科速查";
        el.topbarSub.textContent = `${ALL_CARDS.length} 张四科卡实时全文检索`;
        renderSearch();
      } else if (ui.tab === "stats") {
        el.topbarTitle.textContent = "复盘与设置";
        el.topbarSub.textContent = `今日已自检 ${progress.dailyLog[todayKey()] || 0} 次`;
        renderStats();
      }
      el.studyFooter.classList.toggle("hidden", ui.tab !== "study" || !ui.deck.length);
    }

    const navTab = ["studyPlan", "quiz"].includes(ui.tab) ? "home" : ui.tab;
    el.tabbar.querySelectorAll(".tab-btn").forEach((button) => {
      const selected = button.dataset.tab === navTab;
      button.classList.toggle("active", selected);
      if (selected) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
  }

  let groupedPickerOptions = [];
  let pickerReturnFocus = null;

  function showDeckModal(title) {
    pickerReturnFocus = document.activeElement;
    $("deckModalTitle").innerHTML = renderRichText(title);
    el.deckModal.classList.remove("hidden");
    el.deckModalBody.scrollTop = 0;
    const focusTarget = el.deckModalBody.querySelector(".deck-option[aria-current=true]") || $("btnCloseModal");
    focusTarget.focus({ preventScroll: true });
    if (focusTarget !== $("btnCloseModal")) focusTarget.scrollIntoView({ block: "nearest" });
  }

  function closeDeckModal() {
    wordStudy.stop();
    if (el.deckModal.classList.contains("lf-open")) lantern.stop();
    el.deckModal.classList.remove("lf-open");
    el.deckModal.classList.add("hidden");
    $("deckModalFooter").classList.add("hidden");
    $("deckModalFooter").replaceChildren();
    groupedPickerOptions = [];
    pickerReturnFocus?.focus({ preventScroll: true });
    pickerReturnFocus = null;
  }

  function openGroupedPicker({ title, groups }) {
    groupedPickerOptions = [];
    el.deckModalBody.innerHTML = groups.map(({ label, options }) => {
      const heading = label ? `<div class="modal-section-label">${escapeHtml(label)}</div>` : "";
      return heading + options.map((option) => {
        const i = groupedPickerOptions.push(option.select) - 1;
        return `<button type="button" class="deck-option"${option.selected ? ' aria-current="true"' : ""}
          data-grouped-pick="${i}"><span>${renderRichText(option.label)}</span>
          ${option.selected ? '<small class="picker-current">✓ 当前</small>' : option.detail ? `<small>${renderRichText(option.detail)}</small>` : ""}
        </button>`;
      }).join("");
    }).join("");
    showDeckModal(title);
  }

  function moduleChecklist(cards, selected, groupLabel) {
    const counts = new Map();
    for (const card of cards) {
      counts.set(card.module, (counts.get(card.module) || 0) + 1);
    }
    const groups = new Map();
    for (const module of ALL_MODULES.filter((entry) => counts.has(entry.id))) {
      const label = groupLabel(module);
      if (!groups.has(label)) groups.set(label, []);
      groups.get(label).push(`
        <label class="daily-module-option">
          <input type="checkbox" name="module" value="${escapeHtml(module.id)}"${selected.has(module.id) ? " checked" : ""}>
          <span>${renderRichText(module.name)}</span><small>${counts.get(module.id)} 张</small>
        </label>`);
    }
    return [...groups].map(([label, rows]) => `
      <div class="modal-section-label">${escapeHtml(label)}</div>${rows.join("")}
    `).join("");
  }

  function openDailyModulePicker() {
    const subject = ui.subject;
    const cards = cardsBySubj[subject];
    const available = new Set(cards.map((card) => card.module));
    const saved = (progress.prefs.dailyModules?.[subject] || []).filter((id) => available.has(id));
    const selected = new Set(saved.length ? saved : available);
    el.deckModalBody.innerHTML = `
      <form id="dailyModuleForm">
        <div class="daily-picker-tools">
          <span>选择当前科目的知识模块</span>
          <button type="button" id="btnDailySelectAll">全选</button>
          <button type="button" id="btnDailySelectNone">清空</button>
        </div>
        ${moduleChecklist(cards, selected, (module) => bookTagInfo(module).txt)}
      </form>`;
    const footer = $("deckModalFooter");
    footer.innerHTML = `<p id="dailyModuleSummary" aria-live="polite"></p>
      <button id="btnStartDaily" class="btn-primary-solid" type="submit" form="dailyModuleForm">开始今日抽背</button>`;
    footer.classList.remove("hidden");

    const form = $("dailyModuleForm");
    const checkboxes = [...form.querySelectorAll('input[name="module"]')];
    const getScope = () => ({ subject, modules: checkboxes.filter((box) => box.checked).map((box) => box.value) });
    const update = () => {
      const scope = getScope();
      const count = Math.min(DAILY_TARGET, dailyCards(scope).length);
      const plan = currentDailyPlan(scope);
      $("dailyModuleSummary").textContent = count
        ? `已选 ${scope.modules.length} 个模块 · 今日 ${plan?.base.length ?? count} 张 · ${spacedReview.resetLabel} 刷新`
        : "请至少选择一个模块";
      $("btnStartDaily").disabled = !count;
      $("btnStartDaily").textContent = plan ? "继续今日抽背" : "开始今日抽背";
    };
    form.addEventListener("change", update);
    for (const [id, checked] of [["btnDailySelectAll", true], ["btnDailySelectNone", false]]) {
      $(id).addEventListener("click", () => {
        for (const box of checkboxes) box.checked = checked;
        update();
      });
    }
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const scope = getScope();
      if (!scope.modules.length) return;
      progress.prefs.dailyModules = { ...progress.prefs.dailyModules, [subject]: scope.modules };
      closeDeckModal();
      startDailyDeck(scope);
    });
    update();
    showDeckModal("随机开背");
  }

  function openStudyPlanPicker() {
    const snapshot = studyPlanSnapshot();
    if (!examStudy.hasUpcomingExam(snapshot.exam)) return renderStudyPlan();
    const selected = new Set(snapshot.plan?.modules || []);
    el.deckModalBody.innerHTML = `
      <form id="examStudyForm">
        <div class="daily-picker-tools">
          <span>可跨科多选知识模块</span>
          <button type="button" id="btnPlanSelectAll">全选</button>
          <button type="button" id="btnPlanSelectNone">清空</button>
        </div>
        ${moduleChecklist(practiceCards, selected, (module) => reviewSubjects[module.subject])}
      </form>`;
    const footer = $("deckModalFooter");
    footer.innerHTML = `<p id="planSelectionSummary" aria-live="polite"></p>
      <button id="btnSaveStudyPlan" class="btn-primary-solid" type="submit" form="examStudyForm">生成计划</button>`;
    footer.classList.remove("hidden");
    const form = $("examStudyForm");
    const boxes = [...form.querySelectorAll('input[name="module"]')];
    const getModules = () => boxes.filter((box) => box.checked).map((box) => box.value);
    const update = () => {
      const modules = getModules();
      const cards = studyPlanCards(modules);
      const pending = cards.filter((card) => !examStudy.seen(progress, card.id)).length;
      $("planSelectionSummary").textContent = cards.length
        ? `已选 ${modules.length} 个模块 · 共 ${cards.length} 张 · 待新背 ${pending} 张` : "请至少选择一个模块";
      $("btnSaveStudyPlan").disabled = !cards.length;
    };
    for (const [id, checked] of [["btnPlanSelectAll", true], ["btnPlanSelectNone", false]]) {
      $(id).addEventListener("click", () => {
        for (const box of boxes) box.checked = checked;
        update();
      });
    }
    form.addEventListener("change", update);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const today = todayKey();
      const exam = spacedReview.examPlan(progress.prefs, today);
      const modules = getModules();
      if (!examStudy.hasUpcomingExam(exam) || !modules.length) {
        closeDeckModal();
        renderStudyPlan();
        return;
      }
      const previous = progress.studyPlan;
      const same = previous?.examStart === exam.start &&
        modules.length === previous.modules.length && modules.every((id) => previous.modules.includes(id));
      if (!same) {
        const next = { modules, examStart: exam.start, newDates: previous?.newDates || {} };
        progress.studyPlan = examStudy.arrange(next, studyPlanCards(modules), progress, exam, today, DAILY_TARGET, true);
        persist();
      }
      closeDeckModal();
      openStudyPlan();
    });
    update();
    showDeckModal("选择考前背诵模块");
  }

  function openDailySupplement() {
    if (refreshDailyClock()) return;
    const scope = ui.dailyScope;
    const plan = currentDailyPlan(scope);
    if (!plan || !plan.base.every((id) => plan.done.includes(id))) return;
    const available = dailyCardsRemaining(scope, plan);
    if (!available.length) return;
    el.deckModalBody.innerHTML = `
      <form id="dailySupplementForm" class="daily-supplement-form">
        <p>所选模块今天还有 ${available.length} 张可补背。</p>
        <label for="dailySupplementCount">补背张数</label>
        <input id="dailySupplementCount" type="number" inputmode="numeric" min="1" max="${available.length}"
          step="1" value="${Math.min(5, available.length)}" required>
      </form>`;
    const footer = $("deckModalFooter");
    footer.innerHTML = '<button id="btnStartSupplement" class="btn-primary-solid" type="submit" form="dailySupplementForm">开始补背</button>';
    footer.classList.remove("hidden");
    $("dailySupplementForm").addEventListener("submit", (event) => {
      event.preventDefault();
      if (refreshDailyClock() || currentDailyPlan(scope) !== plan) return;
      const count = $("dailySupplementCount").valueAsNumber;
      if (!Number.isInteger(count) || count < 1 || count > available.length) return;
      plan.extra.push(...drawDailyCards(available, count));
      closeDeckModal();
      startDailyDeck(scope);
    });
    showDeckModal("补充背诵");
  }

  let calendarDate = spacedReview.dateKey();
  let dailyClockDate = todayKey();
  let dailyClockTimer;
  function refreshDailyClock() {
    const now = new Date();
    const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    clearTimeout(dailyClockTimer);
    const nextChange = Math.min(nextMidnight, spacedReview.nextReset(now));
    dailyClockTimer = setTimeout(refreshDailyClock, nextChange - now);

    // Midnight only changes calendar labels. Keep the current deck and check-in until reset.
    const previousCalendarDate = calendarDate;
    calendarDate = spacedReview.dateKey(now);
    const date = todayKey(now);
    if (dailyClockDate === date) {
      if (calendarDate !== previousCalendarDate) {
        if (ui.tab === "home" && !ui.subview) renderCalendarHeading();
        else if (ui.tab === "stats") renderExamSchedule(calendarExam());
        else if (ui.tab === "studyPlan") renderPlanDeadline();
      }
      return false;
    }
    dailyClockDate = date;
    wordStudy.refresh();
    lantern.update();
    if (prepareReviewExam(progress, date)) persist();
    checkExamCalendar();
    if (!el.deckModal.classList.contains("hidden")) {
      if ($("dailySupplementForm")) closeDeckModal();
      else $("dailyModuleForm")?.dispatchEvent(new Event("change"));
    }
    if (ui.tab === "study" && ui.dailyScope) {
      startDailyDeck(ui.dailyScope);
      showToast("已刷新今日随机抽背");
    } else {
      if (progress.dailyStudy?.date !== date && progress.dailyStudy) {
        progress.dailyStudy = null;
        persist();
      }
      if (ui.tab === "study" && ui.planQueue) {
        openStudyPlan();
        return true;
      }
      if ((ui.tab === "home" && !ui.subview) || ui.tab === "stats" || ui.tab === "studyPlan") switchView();
      if (ui.tab === "study" && ui.deck.length) renderReviewCardMeta(ui.deck[ui.deckIndex]);
    }
    return true;
  }

  // ---------------- DECK PICKER MODAL ----------------
  function openDeckModal() {
    const weakIds = practiceCards.filter((c) => progress.status[c.id] === "weak" || progress.status[c.id] === "fuzzy").map((c) => c.id);
    const fuzzySubCardIds = fuzzyCardIds();
    const unmIds = practiceCards.filter((c) => progress.status[c.id] !== "mastered").map((c) => c.id);
    const starIds = practiceCards.filter((c) => !!progress.starred[c.id]).map((c) => c.id);

    const presets = [
      { key: "sprint_all", name: "政治 · 考前精简", count: sprintDeck.length },
      { key: "xiao4_all", name: "肖四马原 · 四套八问与原理", count: sprintRequired.length },
      { key: "fuzzy_sub", name: "🟠 含「模糊小点」的卡片专项", count: fuzzySubCardIds.length },
      { key: "pol_all", name: "📕 考研政治全部卡片", count: polCards.length },
      { key: "eng_all", name: "📘 英语二全部卡片", count: engCards.length },
      { key: "math_all", name: "📐 数学二公式与方法全部卡片", count: mathCards.length },
      { key: "cir_all", name: "⚡ 专业课 · 840电路原理全部卡片", count: cirCards.length },
      { key: "weak", name: "🔥 四科薄弱与模糊卡片", count: weakIds.length },
      { key: "unmastered", name: "📌 四科尚未拿下卡片", count: unmIds.length },
      { key: "star", name: "★ 我的星标收藏", count: starIds.length },
    ];

    const groups = [
      { label: "专业课 · 电气工程 840 电路原理", icon: "⚡", mods: ALL_MODULES.filter((m) => m.subject === "circuit") },
      { label: "数学二 · 公式、结论与方法", icon: "📐", mods: ALL_MODULES.filter((m) => m.subject === "math") },
      { label: "英语二 · 写作、词汇与真题复盘", icon: "📘", mods: ALL_MODULES.filter((m) => m.subject === "english") },
      { label: "考研政治 · 专题与真题", icon: "📕", mods: ALL_MODULES.filter((m) => m.subject === "politics") },
    ];

    el.deckModalBody.innerHTML =
      `<div class="modal-section-label">快捷抽背队列</div>` +
      presets
        .map((p) => `<button class="deck-option" data-dpreset="${p.key}"><span>${p.name}</span><small>${p.count} 卡</small></button>`)
        .join("") +
      groups
        .map(
          (g) =>
            `<div class="modal-section-label">${g.label}</div>` +
            g.mods
              .map((m) => `<button class="deck-option" data-dmod="${m.id}"><span>${g.icon} ${renderRichText(m.name)}</span><small>${m.count} 卡</small></button>`)
              .join("")
        )
        .join("");
    showDeckModal("选择抽背范围");
  }

  let deckOutlineFilter = "all";
  function renderCurrentDeckOutline() {
    const counts = { all: ui.deck.length, pending: 0, weak: 0 };
    const subjBadge = { politics: "政治", english: "英语", math: "数学", circuit: "电路" };
    const stLabel = { mastered: "已拿下", fuzzy: "模糊", weak: "薄弱" };
    const items = [];
    ui.deck.forEach((cid, idx) => {
      const card = cardById.get(cid);
      if (!card) return;
      const st = progress.status[cid] || "";
      const isPending = st !== "mastered";
      const isWeak = st === "weak" || st === "fuzzy" || countCardFuzzyItems(cid) > 0;
      if (isPending) counts.pending++;
      if (isWeak) counts.weak++;
      if (deckOutlineFilter === "pending" && !isPending) return;
      if (deckOutlineFilter === "weak" && !isWeak) return;
      items.push({ cid, idx, card, st, hasNote: !!String(progress.notes[cid] || "").trim() });
    });

    const filtersHtml = `
      <div class="deck-outline-filters">
        <button type="button" class="chip-sm${deckOutlineFilter === "all" ? " active" : ""}" data-outline-filter="all">全部 (${counts.all})</button>
        <button type="button" class="chip-sm${deckOutlineFilter === "pending" ? " active" : ""}" data-outline-filter="pending">未拿下 (${counts.pending})</button>
        <button type="button" class="chip-sm${deckOutlineFilter === "weak" ? " active" : ""}" data-outline-filter="weak">薄弱/模糊 (${counts.weak})</button>
      </div>`;

    const listHtml = items.length
      ? items
          .map(({ idx, card, st, hasNote }) => {
            const isCur = idx === ui.deckIndex;
            const stTxt = stLabel[st] || "未背";
            return `
              <button type="button" class="deck-option deck-outline-item" data-outline-idx="${idx}"${isCur ? ' aria-current="true"' : ""}>
                <span class="outline-left">
                  <em class="outline-num">${String(idx + 1).padStart(2, "0")}</em>
                  <span class="outline-meta-wrap">
                    <span class="outline-title">${renderRichText(card.title)}</span>
                    <small class="outline-sub">${subjBadge[card.subject] || "考点"} · ${renderRichText(card.sub || "")}${hasNote ? " · 含笔记" : ""}</small>
                  </span>
                </span>
                <small class="outline-status${st ? ` st-${st}` : ""}">${isCur ? "当前" : stTxt}</small>
              </button>`;
          })
          .join("")
      : `<div class="empty-state" style="padding:28px 16px"><div class="empty-title">当前筛选下暂无卡片</div></div>`;

    el.deckModalBody.innerHTML = filtersHtml + listHtml;
  }

  function openCurrentDeckOutline() {
    if (!ui.deck.length) return;
    deckOutlineFilter = "all";
    renderCurrentDeckOutline();
    showDeckModal(`本组目录 · ${ui.deckLabel}`);
  }

  document.addEventListener("keydown", (event) => {
    if ((event.key === "Enter" || event.key === " ") && event.target.matches(".cloze[role=button]")) {
      event.preventDefault();
      event.target.click();
      return;
    }
    if (ui.tab !== "study" || !ui.deck.length) return;
    if (!el.deckModal.classList.contains("hidden")) return;
    if (imgZoomModal && !imgZoomModal.classList.contains("hidden")) {
      if (event.key === "Escape") closeDiagramZoom();
      return;
    }
    const tag = event.target?.tagName || "";
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || event.target?.isContentEditable) return;
    if (event.altKey) return;

    if ((event.key === "z" || event.key === "Z") && lastGradeUndo) {
      event.preventDefault();
      undoLastGrade();
      return;
    }
    if (event.ctrlKey || event.metaKey) return;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      prevCard();
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      nextCard();
    } else if (event.key === " " && !event.target.closest("button, a, summary, [role=button]")) {
      const btn = $("btnToggleCardReveal");
      if (btn && !btn.classList.contains("hidden")) {
        event.preventDefault();
        btn.click();
      }
    } else if (event.key === "1") {
      markCard("weak", $("btnMarkWeak"));
    } else if (event.key === "2") {
      markCard("fuzzy", $("btnMarkFuzzy"));
    } else if (event.key === "3") {
      markCard("mastered", $("btnMarkMastered"));
    } else if (event.key === "s" || event.key === "S") {
      $("btnStarCard").click();
    }
  });

  // ---------------- EVENT LISTENERS ----------------
  document.querySelectorAll("#tabbar .tab-btn").forEach((b) => {
    b.addEventListener("click", () => {
      if (b.dataset.tab === "study" && !visibleStudyCard) {
        const cards = ui.subject === "politics" ? sprintDeck : cardsBySubj[ui.subject] || polCards;
        const ids = cards.map(card => card.id);
        const label = ui.subject === "politics" ? "政治 · 考前精简" : quizSubjects[ui.subject] + " (" + ids.length + ")";
        return startDeck(ids, label, ids.indexOf(progress.lastRead[ui.subject]));
      }
      if (b.dataset.tab === "map" && ui.tab !== "map") selectMapStation(ui.mapIdx);
      ui.tab = b.dataset.tab;
      ui.subview = null;
      switchView();
      el.mainView.scrollTop = 0;
    });
  });

  $("shanhePromoBanner").addEventListener("click", () => {
    selectMapStation(ui.mapIdx);
    ui.tab = "map";
    ui.subview = null;
    Bridge.haptic();
    switchView();
    el.mainView.scrollTop = 0;
  });

  el.btnBack.addEventListener("click", () => {
    if (ui.tab === "quiz") return exitQuiz();
    if (ui.tab === "studyPlan") {
      ui.tab = "home";
      switchView();
    } else if (ui.subview === "moduleList") {
      ui.subview = null;
      switchView();
    }
  });

  el.btnThemeCycle.addEventListener("click", () => {
    const idx = THEMES.findIndex((t) => t.id === progress.prefs.theme);
    progress.prefs.theme = THEMES[(idx + 1) % THEMES.length].id;
    persist();
    applyThemeAndFont();
    Bridge.haptic();
  });

  el.btnFontCycle.addEventListener("click", () => {
    const idx = FONTS.findIndex((f) => f.id === progress.prefs.font);
    progress.prefs.font = FONTS[(idx + 1) % FONTS.length].id;
    persist();
    applyThemeAndFont();
    Bridge.haptic();
  });

  $("subjectSwitcher").addEventListener("click", (e) => {
    const btn = e.target.closest(".subj-btn");
    if (!btn) return;
    ui.subject = btn.dataset.subj;
    ui.homeBook = "all";
    progress.prefs.subject = ui.subject;
    persist();
    Bridge.haptic();
    renderHome();
    motion.play($("subjectPanel"), "panel");
  });

  $("bookSegment").addEventListener("click", (e) => {
    const btn = e.target.closest(".seg-btn");
    if (!btn) return;
    ui.homeBook = btn.dataset.book;
    renderHome();
  });

  $("moduleList").addEventListener("click", (e) => {
    const link = e.target.closest("[data-document]");
    if (link) return openSourcePdf(link.dataset.document, Number(link.dataset.page));
    const card = e.target.closest(".module-card");
    if (card) openModuleList(card.dataset.mid);
  });

  $("fuzzyMiniBanner").addEventListener("click", () => {
    ui.tab = "stats";
    ui.subview = null;
    Bridge.haptic();
    switchView();
    el.mainView.scrollTop = 0;
  });

  $("btnQuickRandom").addEventListener("click", openDailyModulePicker);
  $("btnDailySupplement").addEventListener("click", openDailySupplement);
  $("btnReviewHome").addEventListener("click", openReviewPlan);
  $("btnReviewReturn").addEventListener("click", () => {
    if (ui.planQueue) openStudyPlan();
    else openReviewPlan();
  });
  $("btnStudyPlanHome").addEventListener("click", () => {
    const snapshot = studyPlanSnapshot();
    openStudyPlan();
    if (!snapshot.active && examStudy.hasUpcomingExam(snapshot.exam)) openStudyPlanPicker();
  });
  $("btnConfigurePlan").addEventListener("click", openStudyPlanPicker);
  $("btnPlanExamDate").addEventListener("click", () => {
    openReviewPlan();
    $("examCalendarSettings").open = true;
  });
  $("btnPlanNew").addEventListener("click", () => startPlanQueue("new"));
  $("btnPlanReview").addEventListener("click", () => startPlanQueue("review"));
  $("btnPlanPrevWeek").addEventListener("click", () => {
    ui.planWeek = Math.max(0, ui.planWeek - 1);
    renderStudyPlan();
  });
  $("btnPlanNextWeek").addEventListener("click", () => {
    ui.planWeek++;
    renderStudyPlan();
  });
  $("btnStartReview").addEventListener("click", () => {
    const today = todayKey();
    const plan = spacedReview.examPlan(progress.prefs, today);
    const due = reviewDueToday(reviewEntries(ui.reviewSubject, plan), today, plan);
    if (due.length) startDeck(due.map((entry) => entry.id), "今日到期复习", 0, { review: true });
    else renderReviewDashboard();
  });
  $("reviewSubjects").addEventListener("click", (event) => {
    const button = event.target.closest("[data-review-subject]");
    if (!button) return;
    ui.reviewSubject = button.dataset.reviewSubject;
    ui.reviewDayOffset = 0;
    renderReviewDashboard();
    $("reviewSubjects").querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
  });
  $("reviewForecast").addEventListener("click", (event) => {
    const button = event.target.closest("[data-review-day]");
    if (!button) return;
    ui.reviewDayOffset = Number(button.dataset.reviewDay);
    $("reviewListDetails").open = true;
    renderReviewDashboard();
    $("reviewForecast").querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
  });
  $("reviewList").addEventListener("click", (event) => {
    const button = event.target.closest("[data-review-card]");
    if (button) startDeck([button.dataset.reviewCard], "复习计划", 0, { review: true });
  });
  $("btnReviewLocate").addEventListener("click", () => {
    const id = ui.deck[ui.deckIndex];
    const entries = Object.values(progress.fuzzyItems).filter((entry) => entry.cardId === id);
    const point = entries.find((entry) => !entry.needsReview && entry.subject !== "map");
    if (point) {
      ui.pendingFuzzyKey = point.key;
      highlightPendingFuzzy("#cardBlocks");
      updateRevealBarState();
    } else {
      const stationPoint = entries.find((entry) => entry.subject === "map");
      if (stationPoint) jumpToFuzzyItem(stationPoint.key);
      else {
        openReviewPlan();
        $("fuzzyNotebookCard").scrollIntoView({ block: "start" });
      }
    }
  });

  $("btnQuickWeak").addEventListener("click", () => {
    const base = cardsBySubj[ui.subject] || polCards;
    const weakIds = base
      .filter(needsPractice)
      .map((c) => c.id);
    if (!weakIds.length) {
      showToast("当前学科暂无薄弱项或模糊小点，先去抽背标几条吧！");
      return;
    }
    startDeck(shuffleArray(weakIds), `🔥 攻克薄弱与模糊 (${weakIds.length})`, 0);
  });

  $("moduleSubChips").addEventListener("click", (e) => {
    const btn = e.target.closest(".chip-sm");
    if (!btn) return;
    ui.activeSubFilter = btn.dataset.sub;
    renderModuleList();
  });

  $("statusFilterPills").addEventListener("click", (e) => {
    const btn = e.target.closest(".chip-sm");
    if (!btn) return;
    ui.activeStatusFilter = btn.dataset.st;
    renderModuleList();
  });

  $("btnStartModuleShuffle").addEventListener("click", () => {
    const filtered = getFilteredModuleCards();
    if (!filtered.length) return;
    const mod = moduleById.get(ui.activeModuleId);
    startDeck(shuffleArray(filtered.map((c) => c.id)), `${mod.short} · 随机 (${filtered.length})`, 0);
  });

  $("cardIndexList").addEventListener("click", (e) => {
    const item = e.target.closest(".index-item");
    if (!item) return;
    const filtered = getFilteredModuleCards();
    const ids = filtered.map((c) => c.id);
    const idx = ids.indexOf(item.dataset.cid);
    const mod = moduleById.get(ui.activeModuleId);
    startDeck(ids, `${mod.short} (${ids.length})`, Math.max(0, idx));
  });

  // Study controls
  $("maskModeBar").addEventListener("click", (e) => {
    const btn = e.target.closest(".mode-btn");
    if (!btn) return;
    progress.prefs.maskMode = btn.dataset.mode;
    ui.cardAllRevealed = false;
    persist();
    Bridge.haptic();
    renderStudyCard();
  });

  $("btnToggleCardReveal").addEventListener("click", () => {
    const mode = progress.prefs.maskMode || "cloze";
    ui.cardAllRevealed = !ui.cardAllRevealed;
    if (mode === "blind") {
      activeStudyElements(".qa-row").forEach((row) => {
        row.classList.toggle("qa-blind-hidden", !ui.cardAllRevealed);
      });
      activeStudyElements('.cblock[data-ref="0"][data-has-qa="0"]').forEach((blk) => {
        blk.classList.toggle("blind-hidden", !ui.cardAllRevealed);
        const btn = blk.querySelector(".cblock-toggle");
        if (btn) btn.textContent = ui.cardAllRevealed ? "重新遮挡" : "点击揭晓";
      });
    } else {
      activeStudyElements(".cloze").forEach((sp) => {
        sp.classList.toggle("revealed", ui.cardAllRevealed);
      });
    }
    Bridge.haptic();
    updateRevealBarState();
  });

  $("cardBlocks").addEventListener("click", (e) => {
    const itemSource = e.target.closest("[data-item-source]");
    if (itemSource) {
      const source = cardById.get(ui.deck[ui.deckIndex])?.sourcePdf;
      if (source) openSourcePdf(source.id, Number(itemSource.dataset.itemSource));
      return;
    }
    // 1. Sub-knowledge-point fuzzy toggle (QA item or Block)
    const sfQa = e.target.closest("[data-sfuzzy-qa]");
    if (sfQa && ui.deck.length) {
      e.stopPropagation();
      const card = cardById.get(ui.deck[ui.deckIndex]);
      const [bi, qi] = sfQa.dataset.sfuzzyQa.split(":").map(Number);
      const blk = card && card.blocks[bi];
      const it = blk && blk.items && blk.items[qi];
      if (it) {
        const key = `${card.id}::qa::${bi}::${qi}`;
        toggleFuzzyItem({
          key,
          cardId: card.id,
          subject: card.subject,
          cardTitle: card.title,
          label: `第 ${qi + 1} 条`,
          q: it.q,
          snippet: stripClozeRaw(it.a).slice(0, 60),
        });
        const nowActive = !!progress.fuzzyItems[key];
        sfQa.classList.toggle("active", nowActive);
        sfQa.textContent = nowActive ? "🟠 模糊" : "标模糊";
        const row = sfQa.closest(".qa-row");
        if (row) row.classList.toggle("is-sub-fuzzy", nowActive);
      }
      return;
    }
    const sfBlk = e.target.closest("[data-sfuzzy-blk]");
    if (sfBlk && ui.deck.length) {
      e.stopPropagation();
      const card = cardById.get(ui.deck[ui.deckIndex]);
      const bi = Number(sfBlk.dataset.sfuzzyBlk);
      const blk = card && card.blocks[bi];
      if (blk) {
        const key = `${card.id}::blk::${bi}`;
        toggleFuzzyItem({
          key,
          cardId: card.id,
          subject: card.subject,
          cardTitle: card.title,
          label: blk.label,
          q: blk.cnPrompt || blk.qPrompt || stripClozeRaw(blk.text).slice(0, 64),
          snippet: stripClozeRaw(blk.text).slice(0, 64),
        });
        const nowActive = !!progress.fuzzyItems[key];
        sfBlk.classList.toggle("active", nowActive);
        sfBlk.textContent = nowActive ? "🟠 模糊" : "标模糊";
        const blkEl = sfBlk.closest(".cblock");
        if (blkEl) blkEl.classList.toggle("is-sub-fuzzy", nowActive);
      }
      return;
    }

    const clozeEl = e.target.closest(".cloze");
    if (clozeEl && !clozeEl.classList.contains("read-mode")) {
      if (clozeEl.classList.toggle("revealed")) motion.play(clozeEl.querySelector(".blank-answer"));
      Bridge.haptic();
      updateRevealBarState();
      return;
    }
    const qatoggle = e.target.closest("[data-qatoggle]");
    if (qatoggle) {
      const row = qatoggle.closest(".qa-row");
      if (row) {
        row.classList.remove("qa-blind-hidden");
        motion.play(row.querySelector(".qa-a"));
        Bridge.haptic();
        updateRevealBarState();
      }
      return;
    }
    // Tap question text in blind mode to toggle its answer
    const qaQ = e.target.closest(".qa-q");
    if (qaQ && progress.prefs.maskMode === "blind") {
      const row = qaQ.closest(".qa-row");
      if (row) {
        if (!row.classList.toggle("qa-blind-hidden")) motion.play(row.querySelector(".qa-a"));
        Bridge.haptic();
        updateRevealBarState();
      }
      return;
    }
    const ctoggle = e.target.closest("[data-ctoggle]");
    if (ctoggle) {
      const blk = ctoggle.closest(".cblock");
      if (blk) {
        const nowCollapsed = blk.classList.toggle("collapsed");
        ctoggle.textContent = nowCollapsed ? "点击展开" : "收起";
        Bridge.haptic();
      }
      return;
    }
    const btoggle = e.target.closest("[data-btoggle]");
    if (btoggle) {
      const blk = btoggle.closest(".cblock");
      if (blk) {
        const nowHidden = blk.classList.toggle("blind-hidden");
        if (!nowHidden) motion.play(blk.querySelector(".cblock-text"));
        const btn = blk.querySelector(".cblock-toggle");
        if (btn) btn.textContent = nowHidden ? "点击揭晓" : "重新遮挡";
        Bridge.haptic();
        updateRevealBarState();
      }
    }
  });

  $("btnStarCard").addEventListener("click", () => {
    if (!ui.deck.length) return;
    const cid = ui.deck[ui.deckIndex];
    if (progress.starred[cid]) {
      delete progress.starred[cid];
      showToast("已取消星标");
    } else {
      progress.starred[cid] = true;
      showToast("★ 已加入星标收藏");
    }
    persist();
    Bridge.haptic();
    renderStudyCard();
  });

  function prevCard() {
    if ((ui.dailyScope || ui.planQueue) && refreshDailyClock()) return;
    if (ui.deckIndex > 0) {
      ui.deckIndex--;
      ui.cardAllRevealed = false;
      renderStudyCard();
      el.mainView.scrollTop = 0;
    } else {
      showToast("已经是第一张了");
    }
  }

  function nextCard() {
    if ((ui.dailyScope || ui.planQueue) && refreshDailyClock()) return;
    if (ui.deckIndex < ui.deck.length - 1) {
      ui.deckIndex++;
      ui.cardAllRevealed = false;
      renderStudyCard();
      el.mainView.scrollTop = 0;
    } else {
      showToast("🎉 已到达本组最后一张！");
    }
  }

  $("btnPrevCard").addEventListener("click", prevCard);
  $("btnNextCard").addEventListener("click", nextCard);
  $("btnMarkWeak").addEventListener("click", (event) => markCard("weak", event.currentTarget));
  $("btnMarkFuzzy").addEventListener("click", (event) => markCard("fuzzy", event.currentTarget));
  $("btnMarkMastered").addEventListener("click", (event) => markCard("mastered", event.currentTarget));

  $("btnShuffleDeck").addEventListener("click", () => {
    if (ui.dailyScope || ui.deck.length <= 1) return;
    ui.deck = shuffleArray(ui.deck);
    ui.deckIndex = 0;
    ui.cardAllRevealed = false;
    Bridge.haptic();
    showToast("🔀 已随机打乱当前卡片顺序");
    renderStudyCard();
    el.mainView.scrollTop = 0;
  });

  // Shanhe Map Studio Event Listeners
  $("btnMapFocus").addEventListener("click", () => {
    const onConference = ui.mapSubTab === "conferences";
    const station = onConference ? conferenceLibrary.selected(ui.conference).current : mapStations[ui.mapIdx];
    if (!station?.xy) return;
    if (!SHANHE && onConference) {
      ui.conference.revealed.add("place");
      renderConferenceStudio(false);
      focusMapOnStation({xy: station.xy, route: station.route?.map((stop) => stop.xy)}, 265);
    } else focusMapOnStation(station, 440);
    motion.play($("btnMapFocus"), "confirm");
    Bridge.haptic();
  });
  $("btnMapOverview").addEventListener("click", () => {
    setMapViewBox(0, 0, 1000, true);
    Bridge.haptic();
  });
  for (const [id, ratio] of [["btnMapZoomIn", .78], ["btnMapZoomOut", 1.28]]) {
    $(id).addEventListener("click", () => {
      const {x, y, w, h} = ui.mapViewBox;
      const width = Math.max(SHANHE ? 240 : 145, Math.min(1000, w * ratio));
      setMapViewBox(x + (w - width) / 2, y + (h - width * .78) / 2, width, true);
    });
  }
  $("chkMapTrail").addEventListener("change", (e) => {
    ui.mapShowTrail = !!e.target.checked;
    if (SHANHE) renderMapLayers(SHANHE.stations[ui.mapIdx]);
    else renderConferenceStudio(false);
  });

  function jumpFromAtlas(id, showPlace) {
    conferenceLibrary.select(ui.conference, id);
    if (showPlace) ui.conference.revealed.add("place");
    Bridge.haptic();
    renderConferenceStudio(true);
  }

  for (const [id, direction] of [["btnConferenceMapPrev", -1], ["btnConferenceMapNext", 1]]) {
    $(id).addEventListener("click", () => {
      const {list, index} = conferenceLibrary.selected(ui.conference);
      if (list[index + direction]) {
        jumpFromAtlas(list[index + direction].id, !conferenceLibrary.mask(ui.conference).place);
      }
    });
  }

  function activateMapPin(e) {
    const pin = e.target.closest("[data-station-pin]");
    if (!pin) return;
    const key = pin.dataset.stationPin;
    if (!SHANHE && ui.mapSubTab === "conferences") {
      const {list} = conferenceLibrary.selected(ui.conference);
      const city = list.filter((meeting) => meeting.city === key);
      if (city.length === 1) jumpFromAtlas(city[0].id, true);
      if (city.length > 1) {
        openGroupedPicker({title: `${key} · 选择会址`, groups: [{options: city.map((meeting) => ({
          label: mapEventLabel(meeting, conferenceLibrary.mask(ui.conference).year, false),
          selected: ui.conference.id === meeting.id,
          select: () => jumpFromAtlas(meeting.id, true),
        }))}]});
      }
      return;
    }
    selectMapStation(Number(key));
    Bridge.haptic();
    renderShanheStudio(true);
  }

  $("shanheSvg").addEventListener("click", activateMapPin);
  $("shanheSvg").addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && e.target.closest("[data-station-pin]")) {
      e.preventDefault();
      activateMapPin(e);
    }
  });

  $("mapSubtabs").addEventListener("click", (e) => {
    const btn = e.target.closest(".msub-btn");
    if (!btn) return;
    ui.mapSubTab = btn.dataset.mtab;
    ui.returnToTimeline = false;
    renderShanheStudio(true);
    el.mainView.scrollTop = 0;
  });

  $("btnReturnTimeline").addEventListener("click", returnToMapTimeline);
  $("btnReturnConferenceTimeline").addEventListener("click", returnToMapTimeline);

  function toggleMapReveal(field) {
    if (ui.mapSubTab === "conferences") {
      const state = ui.conference;
      if (state.mode === "blind_content") return;
      if (state.revealed.has(field)) state.revealed.delete(field);
      else state.revealed.add(field);
      Bridge.haptic();
      renderConferenceStudio(field === "place");
      return;
    }
    if (!isMapDateRecall()) return;
    if (field === "year") ui.mapHeaderYearRevealed = !ui.mapHeaderYearRevealed;
    else ui.mapHeaderPlaceRevealed = !ui.mapHeaderPlaceRevealed;
    Bridge.haptic();
    renderShanheStudio(field === "place");
  }

  [["mapYearBig", "year"], ["mapPlaceChip", "place"]].forEach(([id, field]) => {
    $(id).addEventListener("click", () => toggleMapReveal(field));
    $(id).addEventListener("keydown", (event) => {
      if ($(id).getAttribute("role") === "button" && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        toggleMapReveal(field);
      }
    });
  });

  $("mapRecallBar").addEventListener("click", (e) => {
    const btn = e.target.closest(".chip-sm");
    if (!btn) return;
    ui.mapRecallMode = btn.dataset.mmode;
    selectMapStation(ui.mapIdx);
    Bridge.haptic();
    renderShanheStudio(false);
  });

  $("btnMapRevealAll").addEventListener("click", () => {
    if (isMapDateRecall()) return;
    const isBlind = ui.mapRecallMode === "blind_content";
    if (isBlind) {
      const blocks = Array.from($("mapStationBlocks").querySelectorAll(".cblock[data-mblock]"));
      const shouldReveal = blocks.some((b) => b.classList.contains("blind-hidden"));
      blocks.forEach((b) => {
        b.classList.toggle("blind-hidden", !shouldReveal);
        const t = b.querySelector(".cblock-toggle");
        if (t) t.textContent = shouldReveal ? "重新遮挡" : "点击揭晓";
      });
    } else {
      const clozes = Array.from($("mapStationBlocks").querySelectorAll(".cloze:not(.read-mode)"));
      const shouldReveal = clozes.some((c) => !c.classList.contains("revealed"));
      clozes.forEach((c) => c.classList.toggle("revealed", shouldReveal));
    }
    Bridge.haptic();
    updateMapRevealBtn();
  });

  $("mapStationBlocks").addEventListener("click", (e) => {
    const reveal = e.target.closest("[data-map-reveal]");
    if (reveal) {
      toggleMapReveal(reveal.dataset.mapReveal);
      $("mapStationBlocks").querySelector(`[data-map-reveal="${reveal.dataset.mapReveal}"]`).focus();
      return;
    }
    const sfMap = e.target.closest("[data-sfuzzy-map]");
    if (sfMap && SHANHE) {
      e.stopPropagation();
      const st = SHANHE.stations[ui.mapIdx];
      const mkey = sfMap.dataset.sfuzzyMap;
      const mlbl = sfMap.dataset.mlabel || mkey;
      const key = `${st.id}::map::${mkey}`;
      const rawTxt = st[mkey] || "";
      toggleFuzzyItem({
        key,
        cardId: st.id,
        subject: "map",
        cardTitle: `${st.date} · ${st.event}`,
        label: mlbl,
        q: `【${st.event}】${mlbl}`,
        snippet: stripClozeRaw(rawTxt).slice(0, 64),
      });
      const nowActive = !!progress.fuzzyItems[key];
      sfMap.classList.toggle("active", nowActive);
      sfMap.textContent = nowActive ? "🟠 模糊" : "标模糊";
      const blkEl = sfMap.closest(".cblock");
      if (blkEl) blkEl.classList.toggle("is-sub-fuzzy", nowActive);
      return;
    }
    const clozeEl = e.target.closest(".cloze");
    if (clozeEl && !clozeEl.classList.contains("read-mode")) {
      if (clozeEl.classList.toggle("revealed")) motion.play(clozeEl.querySelector(".blank-answer"));
      Bridge.haptic();
      updateMapRevealBtn();
      return;
    }
    const mb = e.target.closest("[data-mbtoggle]");
    if (mb) {
      const blk = mb.closest(".cblock");
      if (blk) {
        const hidden = blk.classList.toggle("blind-hidden");
        if (!hidden) motion.play(blk.querySelector(".cblock-text"));
        const btn = blk.querySelector(".cblock-toggle");
        if (btn) btn.textContent = hidden ? "点击揭晓" : "重新遮挡";
        Bridge.haptic();
        updateMapRevealBtn();
      }
    }
  });

  $("mapContextChain").addEventListener("click", (e) => {
    const btn = e.target.closest(".chain-btn");
    if (!btn || !btn.dataset.jumpSt) return;
    selectMapStation(Number(btn.dataset.jumpSt));
    Bridge.haptic();
    renderShanheStudio(true);
  });

  $("mapNoteInput").addEventListener("input", (e) => {
    if (!SHANHE || e.target.disabled) return;
    const st = SHANHE.stations[ui.mapIdx];
    progress.notes[st.id] = e.target.value;
    persist();
  });

  $("btnMapStar").addEventListener("click", () => {
    if (!SHANHE) return;
    const st = SHANHE.stations[ui.mapIdx];
    if (progress.starred[st.id]) delete progress.starred[st.id];
    else progress.starred[st.id] = true;
    persist();
    Bridge.haptic();
    renderShanheStudio(false);
  });

  $("btnMapPrev").addEventListener("click", () => {
    if (ui.mapIdx > 0) {
      selectMapStation(ui.mapIdx - 1);
      renderShanheStudio(true);
    } else showToast("已是第 1 站");
  });
  $("btnMapNext").addEventListener("click", () => {
    if (SHANHE && ui.mapIdx < SHANHE.stations.length - 1) {
      selectMapStation(ui.mapIdx + 1);
      renderShanheStudio(true);
    } else showToast("🎉 已走完全部 74 站！");
  });
  $("btnMapWeak").addEventListener("click", () => {
    if (!SHANHE) return;
    const st = SHANHE.stations[ui.mapIdx];
    progress.status[st.id] = "weak";
    recordSpacedGrade(st.id, "weak");
    progress.dailyLog[todayKey()] = (progress.dailyLog[todayKey()] || 0) + 1;
    persist();
    Bridge.haptic();
    showToast("🔥 已标入薄弱，稍后重点回炉");
    renderShanheStudio(false);
  });
  $("btnMapMastered").addEventListener("click", () => {
    if (!SHANHE) return;
    const st = SHANHE.stations[ui.mapIdx];
    progress.status[st.id] = "mastered";
    recordSpacedGrade(st.id, "mastered");
    progress.dailyLog[todayKey()] = (progress.dailyLog[todayKey()] || 0) + 1;
    persist();
    Bridge.haptic();
    showToast("✓ 本站已点亮掌握！");
    if (progress.prefs.autoNext && ui.mapIdx < SHANHE.stations.length - 1) {
      selectMapStation(ui.mapIdx + 1);
      renderShanheStudio(true);
    } else {
      renderShanheStudio(false);
    }
  });

  $("mapQuizOpts").addEventListener("click", (e) => {
    if (ui.quizAnswered) return;
    const btn = e.target.closest(".quiz-opt");
    const st = btn && currentStudyQuiz();
    if (!st) return;
    ui.quizAnswered = true;
    const chosen = Number(btn.dataset.qopt);
    const ok = chosen === st.quiz.answer;

    document.querySelectorAll("#mapQuizOpts .quiz-opt").forEach((b, i) => {
      if (i === st.quiz.answer) b.classList.add("correct");
      else if (i === chosen && !ok) b.classList.add("wrong");
    });

    const fb = $("mapQuizFeedback");
    fb.innerHTML = `<strong>${ok ? "✓ 回答正确！" : "✗ 选错了，已自动加入薄弱！"}</strong><br>${renderRichText(st.quiz.explain)}`;
    fb.classList.remove("hidden");
    motion.play(fb);
    motion.play(btn, "confirm");
    motion.burst(btn, ok ? "success" : "retry", e.detail ? { x: e.clientX, y: e.clientY } : null);
    $("btnQuizRetry").classList.remove("hidden");

    progress.dailyLog[todayKey()] = (progress.dailyLog[todayKey()] || 0) + 1;
    if (!ok) {
      progress.status[st.id] = "weak";
    } else if (progress.status[st.id] !== "mastered") {
      progress.status[st.id] = "mastered";
    }
    recordSpacedGrade(st.id, ok ? "mastered" : "weak");
    persist();
    Bridge.haptic();
    if (SHANHE) renderMapLayers(st);
  });

  $("btnQuizRetry").addEventListener("click", () => {
    const station = currentStudyQuiz();
    if (station) renderMapQuiz(station);
  });
  $("btnQuizNextStation").addEventListener("click", () => {
    if (!SHANHE) {
      const { list, index } = conferenceLibrary.selected(ui.conference);
      if (list[index + 1]) {
        conferenceLibrary.select(ui.conference, list[index + 1].id);
        renderShanheStudio();
      } else showToast("已完成本阶段会议自测");
      return;
    }
    if (SHANHE && ui.mapIdx < SHANHE.stations.length - 1) {
      selectMapStation(ui.mapIdx + 1);
      renderShanheStudio(true);
    } else showToast("🎉 已完成全部 74 站自测！");
  });

  $("mapTocFilters").addEventListener("click", (e) => {
    const btn = e.target.closest(".chip-sm");
    if (!btn) return;
    ui.mapTocFilter = btn.dataset.mf;
    renderMapToc();
  });
  $("mapTocList").addEventListener("click", (e) => {
    const row = e.target.closest(".toc-station-row");
    if (!row) return;
    const index = Number(row.dataset.tocIdx);
    if (SHANHE) {
      selectMapStation(index);
      ui.mapSubTab = "recite";
    } else {
      conferenceLibrary.select(ui.conference, meetingStations[index].id, "");
      ui.mapSubTab = "conferences";
    }
    Bridge.haptic();
    renderShanheStudio(true);
    el.mainView.scrollTop = 0;
  });

  // Deck picker & current deck outline modal
  $("btnDeckPicker").addEventListener("click", openDeckModal);
  $("btnDeckOutline").addEventListener("click", openCurrentDeckOutline);
  $("cardNoteInput").addEventListener("input", (e) => {
    if (!ui.deck.length) return;
    const cid = ui.deck[ui.deckIndex];
    const val = e.target.value;
    if (val.trim()) progress.notes[cid] = val;
    else delete progress.notes[cid];
    const noteBadge = $("cardNoteBadge");
    const notePreview = $("cardNotePreview");
    if (noteBadge) noteBadge.classList.toggle("hidden", !val.trim());
    if (notePreview) {
      notePreview.innerHTML = val.trim() ? renderRichText(val.trim()) : "本地自动保存";
    }
    persist();
  });
  $("btnCloseModal").addEventListener("click", closeDeckModal);
  el.deckModal.addEventListener("click", (e) => {
    if (e.target === el.deckModal) closeDeckModal();
  });
  el.deckModal.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeDeckModal();
  });

  el.deckModalBody.addEventListener("click", (e) => {
    const outFilter = e.target.closest("[data-outline-filter]");
    if (outFilter) {
      deckOutlineFilter = outFilter.dataset.outlineFilter;
      renderCurrentDeckOutline();
      return;
    }
    const btn = e.target.closest(".deck-option");
    if (!btn) return;
    if (btn.dataset.outlineIdx !== undefined) {
      const targetIdx = Number(btn.dataset.outlineIdx);
      closeDeckModal();
      if (Number.isInteger(targetIdx) && targetIdx >= 0 && targetIdx < ui.deck.length) {
        ui.deckIndex = targetIdx;
        ui.cardAllRevealed = false;
        Bridge.haptic();
        renderStudyCard();
        el.mainView.scrollTop = 0;
      }
      return;
    }
    if (btn.dataset.groupedPick !== undefined) {
      const select = groupedPickerOptions[Number(btn.dataset.groupedPick)];
      closeDeckModal();
      select?.();
      return;
    }
    closeDeckModal();
    const preset = btn.dataset.dpreset;
    const mid = btn.dataset.dmod;
    if (preset) {
      if (preset === "sprint_all") {
        startDeck(sprintDeck.map(c => c.id), "政治 · 考前精简");
      } else if (preset === "xiao4_all") {
        const ids = sprintRequired.map((c) => c.id);
        startDeck(ids, `肖四马原必背 (${ids.length})`);
      } else if (preset === "fuzzy_sub") {
        const ids = fuzzyCardIds();
        if (!ids.length) { showToast("暂无标记的模糊小点卡片"); return; }
        startDeck(ids, `🟠 含模糊小点 (${ids.length} 卡)`);
      } else if (preset === "pol_all") startDeck(polCards.map((c) => c.id), `考研政治 (${polCards.length})`);
      else if (preset === "eng_all") startDeck(engCards.map((c) => c.id), `英语二范文 (${engCards.length})`);
      else if (preset === "math_all") startDeck(mathCards.map((c) => c.id), `数学二公式 (${mathCards.length})`);
      else if (preset === "cir_all") startDeck(cirCards.map((c) => c.id), `840电路原理 (${cirCards.length})`);
      else if (preset === "weak") {
        const ids = practiceCards.filter((c) => progress.status[c.id] === "weak" || progress.status[c.id] === "fuzzy").map((c) => c.id);
        startDeck(ids, `薄弱与模糊 (${ids.length})`);
      } else if (preset === "unmastered") {
        const ids = practiceCards.filter((c) => progress.status[c.id] !== "mastered").map((c) => c.id);
        startDeck(ids, `未拿下卡片 (${ids.length})`);
      } else if (preset === "star") {
        const ids = practiceCards.filter((c) => !!progress.starred[c.id]).map((c) => c.id);
        startDeck(ids, `星标收藏 (${ids.length})`);
      }
    } else if (mid) {
      const mod = moduleById.get(mid);
      const ids = moduleCards(mid).map((c) => c.id);
      startDeck(ids, `${mod.short} (${ids.length})`);
    }
  });

  $("btnResetDeckAll").addEventListener("click", () => {
    startDeck(practiceCards.map((c) => c.id), `四科全部 (${practiceCards.length})`);
  });

  // Touch swipe on Study card (guarded against horizontal formula/table scroll & text inputs)
  let touchX = 0, touchY = 0, swipeBlocked = false;
  function isHorizontalScrollableTarget(target, boundary) {
    if (!target || !(target instanceof Element)) return false;
    if (target.closest("textarea, input, select, .circuit-fig")) return true;
    let node = target;
    while (node && node !== boundary) {
      if (node.scrollWidth > node.clientWidth + 6) {
        const ov = getComputedStyle(node).overflowX;
        if (ov === "auto" || ov === "scroll") return true;
      }
      node = node.parentElement;
    }
    return false;
  }
  $("studyCardWrap").addEventListener("touchstart", (e) => {
    if (e.touches.length !== 1) {
      swipeBlocked = true;
      return;
    }
    swipeBlocked = isHorizontalScrollableTarget(e.target, $("studyCardWrap"));
    touchX = e.touches[0].clientX;
    touchY = e.touches[0].clientY;
  }, { passive: true });
  $("studyCardWrap").addEventListener("touchend", (e) => {
    if (swipeBlocked || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - touchX;
    const dy = e.changedTouches[0].clientY - touchY;
    if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.6) {
      if (dx < 0) nextCard();
      else prevCard();
    }
  }, { passive: true });

  // Search
  let searchTimer = null;
  $("searchInput").addEventListener("input", (e) => {
    ui.searchQuery = e.target.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(renderSearch, 120);
  });
  $("searchInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && ui.searchQuery.trim()) {
      saveRecentSearch(ui.searchQuery);
      clearTimeout(searchTimer);
      renderSearch();
    }
  });
  $("btnClearSearch").addEventListener("click", () => {
    ui.searchQuery = "";
    $("searchInput").value = "";
    renderSearch();
    $("searchInput").focus();
  });
  $("searchSubjFilter").addEventListener("click", (e) => {
    const btn = e.target.closest(".chip-sm");
    if (!btn) return;
    ui.searchSubj = btn.dataset.ssubj;
    renderSearch();
  });
  $("hotTags").addEventListener("click", (e) => {
    const btn = e.target.closest(".hot-chip");
    if (!btn) return;
    ui.searchQuery = btn.textContent;
    $("searchInput").value = ui.searchQuery;
    saveRecentSearch(ui.searchQuery);
    renderSearch();
  });
  $("searchDiscover").addEventListener("click", (e) => {
    if (e.target.closest("[data-clear-recent]")) {
      clearRecentSearches();
      renderSearchDiscover();
      return;
    }
    const recentBtn = e.target.closest("[data-recent-q]");
    if (recentBtn) {
      ui.searchQuery = recentBtn.dataset.recentQ;
      $("searchInput").value = ui.searchQuery;
      renderSearch();
      return;
    }
    const colBtn = e.target.closest("[data-scol]");
    if (!colBtn) return;
    const key = colBtn.dataset.scol;
    if (key === "star") {
      const ids = practiceCards.filter((c) => !!progress.starred[c.id]).map((c) => c.id);
      if (!ids.length) { showToast("暂无星标收藏卡片，背诵时点击右上角 ☆ 即可收藏"); return; }
      startDeck(ids, `★ 星标收藏 (${ids.length})`);
    } else if (key === "diagrams") {
      const ids = practiceCards.filter((c) => c.diagrams && c.diagrams.length).map((c) => c.id);
      startDeck(ids, `840 电路配图卡 (${ids.length})`);
    } else if (key === "notes") {
      const ids = practiceCards.filter((c) => String(progress.notes[c.id] || "").trim().length > 0).map((c) => c.id);
      if (!ids.length) { showToast("还没有卡片笔记，在抽背页展开「我的记忆笔记」即可记录"); return; }
      startDeck(ids, `我的笔记卡 (${ids.length})`);
    } else if (key === "weak") {
      const ids = practiceCards.filter(
        (c) => progress.status[c.id] === "weak" || progress.status[c.id] === "fuzzy" || countCardFuzzyItems(c.id) > 0
      ).map((c) => c.id);
      if (!ids.length) { showToast("当前暂无待强化或模糊卡片"); return; }
      startDeck(shuffleArray(ids), `待强化与模糊 (${ids.length})`);
    }
  });
  $("btnSearchStartDeck").addEventListener("click", () => {
    const q = ui.searchQuery.trim().toLowerCase();
    if (!q) return;
    saveRecentSearch(ui.searchQuery);
    const pool = ui.searchSubj === "all" ? ALL_CARDS : ALL_CARDS.filter((c) => c.subject === ui.searchSubj);
    const terms = q.split(/\s+/).filter(Boolean);
    const matches = pool.filter((c) => !examLibrary.isArchived(c) && cardMatchesSearch(c, terms)).map((c) => c.id);
    if (!matches.length) return;
    Bridge.haptic();
    startDeck(matches, `检索：${ui.searchQuery.trim()}`, 0);
  });
  $("searchMapResults").addEventListener("click", (e) => {
    const btn = e.target.closest(".search-map-hit");
    if (!btn) return;
    saveRecentSearch(ui.searchQuery);
    Bridge.haptic();
    if (btn.dataset.mapKind === "station") {
      selectMapStation(Number(btn.dataset.mapIdx));
      ui.mapSubTab = "recite";
      ui.returnToTimeline = false;
      ui.tab = "map";
      ui.subview = null;
      switchView();
      el.mainView.scrollTop = 0;
    } else if (btn.dataset.mapKind === "conference") {
      conferenceLibrary.select(ui.conference, btn.dataset.mapId, "");
      ui.mapSubTab = "conferences";
      ui.returnToTimeline = false;
      ui.tab = "map";
      ui.subview = null;
      switchView();
      el.mainView.scrollTop = 0;
    }
  });
  $("searchResults").addEventListener("click", (e) => {
    const item = e.target.closest(".index-item");
    if (!item) return;
    saveRecentSearch(ui.searchQuery);
    const cid = item.dataset.searchCid;
    const found = cardById.get(cid);
    const pool = ui.searchSubj === "all" ? ALL_CARDS : ALL_CARDS.filter((c) => c.subject === ui.searchSubj);
    const terms = ui.searchQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const matches = pool.filter((c) => !examLibrary.isArchived(c) && cardMatchesSearch(c, terms)).map((c) => c.id);
    const idx = Math.max(0, matches.indexOf(cid));
    startDeck(matches, `检索：${ui.searchQuery.trim()}`, idx);
  });

  // Fuzzy Sub-Points Notebook interactions
  $("btnDrillFuzzySub").addEventListener("click", () => {
    const ids = fuzzyCardIds();
    if (!ids.length) {
      showToast("暂无卡片类模糊小点");
      return;
    }
    startDeck(ids, `🟠 模糊小点专项 (${ids.length} 卡)`, 0);
  });
  $("fuzzyNotebookList").addEventListener("click", (e) => {
    const doneBtn = e.target.closest("[data-nb-done]");
    if (doneBtn) {
      const k = doneBtn.dataset.nbDone;
      removeFuzzyItem(k);
      persist();
      Bridge.haptic();
      showToast("✓ 已从模糊小点本移除");
      renderFuzzyNotebook();
      renderReviewDashboard();
      updateFuzzyMiniBanner();
      return;
    }
    const goBtn = e.target.closest("[data-nb-go]");
    if (goBtn) {
      jumpToFuzzyItem(goBtn.dataset.nbGo);
    }
  });

  // Stats & Settings
  const STATS_SECTIONS = ["reviewDashboard", "statsOverviewCard", "fuzzyNotebookCard", "moduleStatsCard", "settingsCard"];
  function syncStatsQuickNav() {
    if (ui.tab !== "stats") return;
    const scrollPos = el.mainView.scrollTop + 72;
    let activeId = STATS_SECTIONS[0];
    for (const id of STATS_SECTIONS) {
      const node = $(id);
      if (node && node.offsetTop <= scrollPos) activeId = id;
    }
    document.querySelectorAll("#statsQuickNav .chip-sm").forEach((b) => {
      b.classList.toggle("active", b.dataset.sjump === activeId);
    });
  }
  el.mainView.addEventListener("scroll", syncStatsQuickNav, { passive: true });

  $("statsQuickNav").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-sjump]");
    if (!btn) return;
    document.querySelectorAll("#statsQuickNav .chip-sm").forEach((b) => {
      b.classList.toggle("active", b === btn);
    });
    const target = $(btn.dataset.sjump);
    if (target) {
      const top = Math.max(0, target.offsetTop - 58);
      const reduced = document.documentElement.getAttribute("data-motion") === "reduced";
      el.mainView.scrollTo({ top, behavior: reduced ? "auto" : "smooth" });
    }
  });

  $("statsSubjFilter").addEventListener("click", (e) => {
    const btn = e.target.closest(".chip-sm");
    if (!btn) return;
    ui.statsSubj = btn.dataset.stsubj;
    renderModuleStatsList();
  });

  $("moduleStatsList").addEventListener("click", (e) => {
    const row = e.target.closest(".mstat-row");
    if (!row) return;
    const mid = row.dataset.statMid;
    const mod = moduleById.get(mid);
    const unm = moduleCards(mid).filter((c) => progress.status[c.id] !== "mastered").map((c) => c.id);
    const ids = unm.length ? unm : moduleCards(mid).map((c) => c.id);
    startDeck(ids, `${mod.short} · 强化 (${ids.length})`, 0);
  });

  $("themePicker").addEventListener("click", (e) => {
    const btn = e.target.closest(".chip-sm");
    if (!btn) return;
    progress.prefs.theme = btn.dataset.t;
    persist();
    applyThemeAndFont();
  });
  $("fontPicker").addEventListener("click", (e) => {
    const btn = e.target.closest(".chip-sm");
    if (!btn) return;
    progress.prefs.font = btn.dataset.f;
    persist();
    applyThemeAndFont();
  });
  $("chkAutoNext").addEventListener("change", (e) => {
    progress.prefs.autoNext = !!e.target.checked;
    persist();
  });
  $("chkMotion").addEventListener("change", (event) => {
    progress.prefs.motion = event.target.checked;
    motion.setPreference(progress.prefs.motion);
    persist();
  });
  $("btnExportProgress").addEventListener("click", () => {
    const ok = Bridge.copyText(JSON.stringify(progress));
    showToast(ok ? "✓ 已复制进度 JSON 到剪贴板" : "导出失败");
  });
  const importPanel = $("progressImport");
  const importInput = $("progressImportText");
  const importStatus = $("progressImportStatus");
  const importButton = $("btnApplyImport");
  let pendingImport = null;

  function setImportOpen(open) {
    importPanel.classList.toggle("hidden", !open);
    $("btnImportProgress").setAttribute("aria-expanded", String(open));
    if (open) importInput.focus();
    else {
      importInput.value = "";
      pendingImport = null;
      importButton.disabled = true;
      importStatus.textContent = "";
    }
  }

  $("btnImportProgress").addEventListener("click", () => setImportOpen(importPanel.classList.contains("hidden")));
  importInput.addEventListener("input", () => {
    pendingImport = null;
    importButton.disabled = true;
    importStatus.textContent = "";
  });
  $("btnPreviewImport").addEventListener("click", () => {
    try {
      pendingImport = window.ProgressImport.parse(importInput.value, cardById, mapStations,
        (backup) => window.migrateStudyMarks(backup, cardById, studyMarkLayout, stripClozeRaw), studyMarkLayout.version || 0,
        new Set(conferenceLibrary.meetings.map((meeting) => meeting.id)), studyMarkLayout.cardAliases || {});
      const { changes, needsReview, skipped, restoreStation, restoreStudyPlan } = window.ProgressImport.merge(progress, pendingImport);
      const changed = Object.values(changes).some(Boolean) || restoreStation || restoreStudyPlan;
      const summary = changed
        ? `将合并 ${changes.status} 条学习状态、${changes.starred} 条收藏、${changes.fuzzyItems} 条模糊小点、${changes.notes} 条笔记、${changes.dailyLog} 天的自检次数、${changes.reviews} 条复习计划、${changes.quizResults} 条快测记录。`
          + (changes.wordReviews || changes.wordStars || changes.wordPages ?
            `刷词另有 ${changes.wordReviews} 条评级、${changes.wordStars} 条收藏、${changes.wordPages} 个导入词。` : "")
          + (changes.lanterns ? `另有 ${changes.lanterns} 条点灯记录。` : "")
        : "没有新的进度可合并。";
      importStatus.textContent = summary
        + (changes.archivedProgress ? `另有 ${changes.archivedProgress} 条已退役资料的进度会归档，并随导出的 JSON 备份保留。` : "")
        + (restoreStation ? "将恢复上次打开的地图站点。" : "")
        + (restoreStudyPlan ? "将恢复考前背诵计划。" : "")
        + (changes.dailyStudy ? "将恢复今日抽背队列及已背进度。" : "")
        + (needsReview ? `其中 ${needsReview} 条旧版模糊小点会保留在模糊小点本，待重新定位。` : "")
        + (skipped ? `已略过 ${skipped} 条无法识别的记录。` : "");
      importButton.disabled = !changed;
    } catch (error) {
      pendingImport = null;
      importButton.disabled = true;
      importStatus.textContent = error.message;
    }
  });
  importButton.addEventListener("click", () => {
    if (!pendingImport) return;
    const result = window.ProgressImport.merge(progress, pendingImport);
    spacedReview.seed(result.progress, reviewCardIds, todayKey());
    prepareReviewExam(result.progress);
    if (result.restoreStation) {
      const index = mapStations.findIndex((station) => station.id === result.progress.prefs.mapStationId);
      result.progress.prefs.mapIndex = index;
    }
    if (!Bridge.save(result.progress)) {
      importStatus.textContent = "保存失败。请保留原备份并重试。";
      return;
    }
    progress = result.progress;
    lastGradeUndo = null;
    if (result.restoreConference) ui.conference.id = progress.prefs.conferenceId;
    syncManualExamInputs();
    if (result.restoreStation) selectMapStation(progress.prefs.mapIndex);
    setImportOpen(false);
    switchView();
    renderHome();
    showToast("✓ 进度已合并");
  });

  let resetConfirm = false;
  $("btnResetProgress").addEventListener("click", () => {
    if (!resetConfirm) {
      resetConfirm = true;
      showToast("再点一次确认清空所有背诵记录");
      setTimeout(() => (resetConfirm = false), 3000);
      return;
    }
    resetConfirm = false;
    progress.status = {};
    progress.lastRead = {};
    progress.quizResults = {};
    progress.lanterns = {};
    progress.wordReviews = {}; progress.wordStars = {}; progress.wordPages = {};
    delete progress.prefs.lanternBear;
    delete progress.prefs.ferryRecord;
    delete progress.prefs.surgeRecord;
    lastGradeUndo = null;
    quizRound = null;
    progress.starred = {};
    progress.fuzzyItems = {};
    progress.notes = {};
    progress.dailyLog = {};
    progress.reviews = {};
    progress.archivedProgress = defaultProgress().archivedProgress;
    progress.dailyStudy = null;
    progress.studyPlan = null;
    persist();
    renderStats();
    renderHome();
    showToast("已清空所有学习记录");
  });

  // Fullscreen Circuit Diagram Lightbox
  const imgZoomModal = $("imgZoomModal");
  const imgZoomEl = $("imgZoomEl");
  const imgZoomSheet = $("imgZoomSheet");
  const imgZoomCaption = $("imgZoomCaption");
  const btnZoomScale = $("btnZoomScale");
  const ZOOM_LEVELS = [1, 1.6, 2.2];
  let zoomIdx = 0;

  function applyDiagramZoomLevel() {
    const scale = ZOOM_LEVELS[zoomIdx];
    imgZoomSheet.style.width = scale === 1 ? "100%" : `${Math.round(scale * 100)}%`;
    const nextScale = ZOOM_LEVELS[(zoomIdx + 1) % ZOOM_LEVELS.length];
    btnZoomScale.textContent = scale === 1 ? "1.6×" : scale === 1.6 ? "2.2×" : "1.0×";
    btnZoomScale.setAttribute("title", `切换至 ${nextScale}×`);
  }

  function openDiagramZoom(src, caption) {
    if (!imgZoomModal || !imgZoomEl) return;
    zoomIdx = 0;
    imgZoomEl.src = src;
    imgZoomEl.alt = caption || "840 标准电路配图";
    imgZoomCaption.textContent = caption || "840 标准电路配图";
    applyDiagramZoomLevel();
    imgZoomModal.classList.remove("hidden");
    const stage = $("imgZoomStage");
    if (stage) {
      stage.scrollTop = 0;
      stage.scrollLeft = 0;
    }
    Bridge.haptic();
  }

  function closeDiagramZoom() {
    if (!imgZoomModal) return;
    imgZoomModal.classList.add("hidden");
  }

  const cardDiagramsEl = $("cardDiagrams");
  if (cardDiagramsEl) {
    cardDiagramsEl.addEventListener("click", (e) => {
      const fig = e.target.closest(".circuit-fig");
      if (!fig) return;
      openDiagramZoom(fig.dataset.zoomSrc, fig.dataset.zoomCap);
    });
  }
  if ($("btnCloseZoom")) $("btnCloseZoom").addEventListener("click", closeDiagramZoom);
  if (btnZoomScale) {
    btnZoomScale.addEventListener("click", () => {
      zoomIdx = (zoomIdx + 1) % ZOOM_LEVELS.length;
      applyDiagramZoomLevel();
      Bridge.haptic();
    });
  }
  if (imgZoomModal) {
    imgZoomModal.addEventListener("click", (e) => {
      if (e.target === imgZoomModal || e.target === $("imgZoomStage")) {
        closeDiagramZoom();
      }
    });
  }

  window.handleAndroidBack = function () {
    if (ui.tab === "stats" && !importPanel.classList.contains("hidden")) {
      setImportOpen(false);
      return true;
    }
    if (imgZoomModal && !imgZoomModal.classList.contains("hidden")) {
      closeDiagramZoom();
      return true;
    }
    if (!el.deckModal.classList.contains("hidden")) {
      closeDeckModal();
      return true;
    }
    if (ui.tab === "map" && (ui.mapSubTab === "recite" || ui.mapSubTab === "conferences") && ui.returnToTimeline) {
      returnToMapTimeline();
      return true;
    }
    if (ui.subview === "moduleList") {
      ui.subview = null;
      switchView();
      return true;
    }
    if (ui.tab === "quiz") return exitQuiz();
    if (ui.tab === "study" && ui.planQueue) {
      openStudyPlan();
      return true;
    }
    if (ui.tab !== "home") {
      ui.tab = "home";
      switchView();
      return true;
    }
    return false;
  };

  applyThemeAndFont();
  syncManualExamInputs();
  switchView();
  refreshDailyClock();
  window.refreshDailyStudyClock = refreshDailyClock;
  if (location.hash === "#words") {
    document.querySelector('#subjectSwitcher [data-subj="english"]').click();
    $("wordsHome").click();
  }
  window.receiveExamCalendar = finishExamCalendar;
  checkExamCalendar();
  window.addEventListener("focus", refreshDailyClock);
  window.addEventListener("pageshow", refreshDailyClock);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refreshDailyClock();
  });
})();
