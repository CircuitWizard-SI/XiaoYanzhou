(function (exports) {
  "use strict";

  const fields = ["status", "starred", "fuzzyItems", "notes", "dailyLog", "reviews", "quizResults", "lanterns", "wordPages", "wordStars", "wordReviews"];
  const archivedFields = ["status", "starred", "fuzzyItems", "notes", "reviews"];
  const owns = (obj, name) => Object.prototype.hasOwnProperty.call(obj, name);
  const maxLength = 2 * 1024 * 1024;
  const markKey = /^(?:v150::)?([a-z0-9_-]+)::(qa::\d+::\d+|blk::\d+|map::(fact|kaodian|fangkeng))$/;
  const safeId = (value) => typeof value === "string" && /^[a-z0-9_-]+$/.test(value) &&
    !["__proto__", "prototype", "constructor"].includes(value);
  const dateKey = /^\d{4}-\d{2}-\d{2}$/;

  function isRecord(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function emptyArchive() {
    return { status: {}, starred: {}, fuzzyItems: {}, notes: {}, reviews: {}, studyPlans: [], dailyStudies: [] };
  }

  function archiveRecord(archive, field, key, value) {
    if (!archivedFields.includes(field)) return false;
    if (field === "status" && ["mastered", "fuzzy", "weak"].includes(value)) {
      if (!safeId(key)) return false;
      archive.status[key] = value;
    } else if (field === "starred" && value === true) {
      if (!safeId(key)) return false;
      archive.starred[key] = true;
    } else if (field === "notes" && typeof value === "string") {
      if (!safeId(key)) return false;
      archive.notes[key] = value;
    } else if (field === "reviews" && exports.SpacedReview.read(value)) {
      if (!safeId(key)) return false;
      archive.reviews[key] = exports.SpacedReview.read(value);
    } else if (field === "fuzzyItems") {
      const found = key.match(markKey);
      if (!found || !safeId(found[1]) || found[1] !== value?.cardId || !isRecord(value)) return false;
      // A valid old mark can refer to a card or map station intentionally
      // removed from the active library. Keep its original snapshot intact.
      archive.fuzzyItems[key] = value;
    } else {
      return false;
    }
    return true;
  }

  function readArchive(source) {
    const archive = emptyArchive();
    if (!isRecord(source)) return archive;
    for (const field of archivedFields) {
      if (!isRecord(source[field])) continue;
      for (const [key, value] of Object.entries(source[field])) {
        if (field === "fuzzyItems" && archiveRecord(archive, field, key, value)) continue;
        if (safeId(key) && field !== "fuzzyItems") {
          if (field === "status" && ["mastered", "fuzzy", "weak"].includes(value) ||
              field === "starred" && value === true || field === "notes" && typeof value === "string" ||
              field === "reviews" && exports.SpacedReview.read(value)) {
            archive[field][key] = field === "reviews" ? exports.SpacedReview.read(value) : value;
          }
        }
      }
    }
    if (Array.isArray(source.studyPlans)) {
      archive.studyPlans = source.studyPlans.filter((plan) => isRecord(plan) && Array.isArray(plan.modules) &&
        isRecord(plan.newDates) && typeof plan.examStart === "string").slice(0, 20);
    }
    if (Array.isArray(source.dailyStudies)) {
      archive.dailyStudies = source.dailyStudies.filter(value => isRecord(value) &&
        dateKey.test(value.date) && isRecord(value.plans)).slice(0, 20);
    }
    return archive;
  }

  function canonicalCardId(id, cards, aliases) {
    if (!safeId(id)) return "";
    let current = id;
    const seen = new Set();
    while (!cards.has(current) && safeId(aliases?.[current])) {
      if (seen.has(current)) return "";
      seen.add(current);
      current = aliases[current];
    }
    return cards.has(current) ? current : "";
  }

  function earlierReview(previous, next) {
    if (!previous) return next;
    const due = value => value.exam?.due || value.due;
    const risk = { weak: 0, fuzzy: 1, mastered: 2 };
    return due(next) < due(previous) || due(next) === due(previous) && risk[next.grade] < risk[previous.grade]
      ? next : previous;
  }

  function readDailyStudy(source, cards, aliases) {
    if (!isRecord(source) || !dateKey.test(source.date) || !isRecord(source.plans)) return null;
    const result = { date: source.date, plans: {} };
    const moduleIds = new Set([...cards.values()].map(card => card.module));
    for (const [scope, plan] of Object.entries(source.plans)) {
      const [subject, sourceModules] = scope.split(":");
      if (!["politics", "english", "math", "circuit"].includes(subject) || !sourceModules ||
          !isRecord(plan) || ![plan.base, plan.extra, plan.done].every(Array.isArray)) continue;
      const mapIds = ids => [...new Set(ids.map(id => canonicalCardId(id, cards, aliases)).filter(Boolean))];
      const base = mapIds(plan.base);
      const extra = mapIds(plan.extra).filter(id => !base.includes(id));
      const modules = [...new Set([...sourceModules.split(",").filter(id => moduleIds.has(id)),
        ...[...base, ...extra].map(id => cards.get(id).module)])].sort();
      if (!modules.length || !base.length && !extra.length) continue;
      const key = `${subject}:${modules.join(",")}`;
      const done = mapIds(plan.done).filter(id => base.includes(id) || extra.includes(id));
      const prior = result.plans[key];
      result.plans[key] = prior ? {
        base: [...new Set([...prior.base, ...base])],
        extra: [...new Set([...prior.extra, ...extra])].filter(id => !prior.base.includes(id) && !base.includes(id)),
        done: [...new Set([...prior.done, ...done])],
      } : { base, extra, done };
    }
    return Object.keys(result.plans).length ? result : null;
  }

  function relocateRetiredMark(key, value, cards, stations, aliases) {
    const found = key.match(markKey);
    if (!found || !isRecord(value) || value.cardId !== found[1]) return null;
    const id = found[1];
    const canonical = canonicalCardId(id, cards, aliases);
    if (!canonical || cards.has(id)) return null;
    const plain = text => String(text || "").replace(/\{\{([^|}]+)(?:\|[^}]*)?\}\}/g, "$1");
    const norm = text => plain(text).replace(/[\s，。；：、,.!?！？“”"'《》]/g, "");
    const snippet = norm(value.snippet);
    const station = stations.get(id);
    const text = (name, fallback = "") => typeof value[name] === "string" ? value[name].slice(0, 4000) : fallback;
    const record = { key, cardId: id, subject: "politics",
      cardTitle: text("cardTitle", station?.event || cards.get(canonical).title),
      label: text("label"), q: text("q"), snippet: text("snippet"),
      ts: Number.isSafeInteger(value.ts) ? value.ts : 0 };
    const choices = station && snippet.length >= 8 ? ["fact", "kaodian", "fangkeng"].filter(field => {
      const content = norm(station[field]);
      return content && (content.includes(snippet) || snippet.includes(content));
    }) : [];
    if (choices.length === 1) {
      const field = choices[0];
      return { ...record, key: `${id}::map::${field}`, subject: "map", needsReview: false,
        snippet: plain(station[field]).slice(0, 4000) };
    }
    // Keep the snapshot visible, but never guess a new question's array index.
    return { ...record, key: key.startsWith("v150::") ? key : `v150::${key}`,
      subject: "politics", needsReview: true };
  }

  function parse(text, cards, stations, migrate, currentLayout, extraIds = new Set(), aliases = {}, sizeLimit = maxLength) {
    if (text.length > sizeLimit) throw new Error("备份内容超过 2 MB。");
    let source;
    try {
      source = JSON.parse(text.trim());
    } catch {
      throw new Error("无法读取 JSON。请从备份复制完整内容，包括开头和结尾的花括号。");
    }
    if (!isRecord(source) || !fields.some((key) => owns(source, key)) ||
        fields.some((key) => owns(source, key) && !isRecord(source[key]))) {
      throw new Error("这份 JSON 的格式与研舟进度备份不符。");
    }
    const layout = source.markLayoutVersion ?? 0;
    if (!Number.isInteger(layout) || layout < 0 || layout > currentLayout) {
      throw new Error("这份备份需要更新版本的研舟。");
    }

    const stationById = new Map(stations.map((station) => [station.id, station]));
    const backup = { wordReviews: {}, wordStars: {}, wordPages: {}, lanterns: {}, quizResults: {}, status: {}, starred: {}, fuzzyItems: {}, notes: {}, dailyLog: {}, reviews: {},
      archivedProgress: readArchive(source.archivedProgress), markLayoutVersion: layout };
    let skipped = 0;
    let archived = 0;
    let normalizedStudyPlan = source.studyPlan;
    for (const field of fields) {
      const aliased = {};
      for (const [key, value] of Object.entries(source[field] || {})) {
        const knownId = cards.has(key) || stationById.has(key) || extraIds.has(key);
        const canonicalId = cards.has(key) ? key : canonicalCardId(key, cards, aliases) || (knownId ? key : "");
        if (field === "wordPages" || field === "wordStars" || field === "wordReviews") {
          if (!exports.WordStudy?.valid(key)) { skipped++; continue; }
          if (field === "wordPages" && Number.isInteger(value) && value > 0 && value <= 10000) backup.wordPages[key] = value;
          else if (field === "wordStars" && value === true) backup.wordStars[key] = true;
          else if (field === "wordReviews" && exports.SpacedReview.read(value)) backup.wordReviews[key] = exports.SpacedReview.read(value);
          else skipped++;
        } else if (field === "lanterns") {
          const date = key.slice(0, 10), id = key.slice(11);
          if (key[10] === ":" && exports.SpacedReview.validDay(date) && cards.has(id) &&
              Number.isInteger(value) && value > 0 && value <= 7) backup.lanterns[key] = value;
          else skipped++;
        } else if (field === "quizResults" && cards.has(key) && typeof value === "boolean" && exports.QUICK_QUIZ?.some(([id]) => id === key)) {
          backup.quizResults[key] = value;
        } else if (field === "status" && knownId && ["mastered", "fuzzy", "weak"].includes(value)) {
          backup.status[key] = value;
        } else if (field === "status" && canonicalId && ["mastered", "fuzzy", "weak"].includes(value)) {
          archiveRecord(backup.archivedProgress, field, key, value);
          aliased[canonicalId] ??= value;
          archived++;
        } else if (field === "starred" && knownId && value === true) {
          backup.starred[key] = true;
        } else if (field === "starred" && canonicalId && value === true) {
          archiveRecord(backup.archivedProgress, field, key, value);
          aliased[canonicalId] = true;
          archived++;
        } else if (field === "notes" && knownId && typeof value === "string") {
          backup.notes[key] = value;
        } else if (field === "notes" && canonicalId && typeof value === "string") {
          archiveRecord(backup.archivedProgress, field, key, value);
          aliased[canonicalId] ??= value;
          archived++;
        } else if (field === "dailyLog" && dateKey.test(key) && Number.isSafeInteger(value) && value >= 0) {
          backup.dailyLog[key] = value;
        } else if (field === "reviews" && cards.has(key)) {
          const review = exports.SpacedReview.read(value);
          if (review) backup.reviews[key] = review;
          else skipped++;
        } else if (field === "reviews" && canonicalId) {
          const review = exports.SpacedReview.read(value);
          if (review) {
            archiveRecord(backup.archivedProgress, field, key, review);
            aliased[canonicalId] = earlierReview(aliased[canonicalId], review);
            archived++;
          } else skipped++;
        } else if (field === "fuzzyItems") {
          const mark = readMark(key, value, cards, stationById);
          const relocated = mark || relocateRetiredMark(key, value, cards, stationById, aliases);
          if (relocated) {
            const prior = backup.fuzzyItems[relocated.key];
            if (prior && (prior.ts || 0) !== (relocated.ts || 0)) {
              const older = (prior.ts || 0) < (relocated.ts || 0) ? prior : relocated;
              archiveRecord(backup.archivedProgress, field, older.key, older);
            }
            if (!prior || (relocated.ts || 0) >= (prior.ts || 0)) backup.fuzzyItems[relocated.key] = relocated;
            if (!mark && relocated.key !== key && archiveRecord(backup.archivedProgress, field, key, value)) archived++;
          } else if (archiveRecord(backup.archivedProgress, field, key, value)) archived++;
          else skipped++;
        } else if (["status", "starred", "notes", "reviews"].includes(field) && !knownId &&
                   archiveRecord(backup.archivedProgress, field, key, value)) {
          archived++;
        } else {
          skipped++;
        }
        // A station can keep its map progress and still have a former ordinary
        // card's notes/favorite follow its canonical knowledge card.
        if (knownId && !cards.has(key) && cards.has(canonicalId) &&
            (field === "notes" && typeof value === "string" || field === "starred" && value === true)) {
          archiveRecord(backup.archivedProgress, field, key, value);
          aliased[canonicalId] ??= value;
        }
      }
      // A direct record for the retained card wins over any older alias.
      for (const [id, value] of Object.entries(aliased)) {
        if (!owns(backup[field], id)) backup[field][id] = value;
      }
    }
    for (const plan of backup.archivedProgress.studyPlans) {
      if (isRecord(plan)) archived++;
    }
    if (isRecord(source.studyPlan) && Array.isArray(source.studyPlan.modules) && isRecord(source.studyPlan.newDates)) {
      const moduleIds = new Set([...cards.values()].map((card) => card.module));
      const modules = source.studyPlan.modules.filter((id) => typeof id === "string" && moduleIds.has(id));
      for (const id of Object.keys(source.studyPlan.newDates)) {
        if (cards.has(id)) continue;
        const canonical = canonicalCardId(id, cards, aliases);
        const module = cards.get(canonical)?.module;
        if (module && !modules.includes(module)) modules.push(module);
      }
      const dates = Object.entries(source.studyPlan.newDates).flatMap(([id, day]) => {
        const canonicalId = cards.has(id) ? id : canonicalCardId(id, cards, aliases);
        return canonicalId && modules.includes(cards.get(canonicalId).module) &&
          exports.SpacedReview.validDay(day) && day < source.studyPlan.examStart
          ? [[canonicalId, day]] : [];
      });
      const normalizedDates = {};
      // Direct dates for a retained card take precedence over dates from aliases.
      for (const [id, day] of dates) {
        if (cards.has(id) && owns(source.studyPlan.newDates, id)) normalizedDates[id] = day;
      }
      for (const [id, day] of dates) normalizedDates[id] ??= day;
      const hadDiscardedParts = JSON.stringify({ ...source.studyPlan, modules, newDates: normalizedDates }) !== JSON.stringify(source.studyPlan);
      if (hadDiscardedParts && !backup.archivedProgress.studyPlans.some((plan) => JSON.stringify(plan) === JSON.stringify(source.studyPlan))) {
        backup.archivedProgress.studyPlans.push(source.studyPlan);
        archived++;
      }
      normalizedStudyPlan = { ...source.studyPlan, modules, newDates: normalizedDates };
    }
    const dailyStudy = readDailyStudy(source.dailyStudy, cards, aliases);
    if (dailyStudy && JSON.stringify(dailyStudy) !== JSON.stringify(source.dailyStudy) &&
        !backup.archivedProgress.dailyStudies.some(value => JSON.stringify(value) === JSON.stringify(source.dailyStudy))) {
      backup.archivedProgress.dailyStudies.push(source.dailyStudy);
    }
    migrate(backup);
    const prefs = source.prefs;
    const byId = stationById.get(prefs?.mapStationId);
    const byIndex = Number.isInteger(prefs?.mapIndex) ? stations[prefs.mapIndex] : undefined;
    const studyPlan = exports.ExamStudy.read(normalizedStudyPlan, cards);
    const manualExam = exports.SpacedReview.readExam(prefs?.manualExam);
    const syncedExam = exports.SpacedReview.readExam(prefs?.syncedExam);
    const dailyModules = {};
    const moduleIds = new Set([...cards.values()].map(card => card.module));
    for (const [subject, ids] of Object.entries(prefs?.dailyModules || {})) {
      if (["politics", "english", "math", "circuit"].includes(subject) && Array.isArray(ids))
        dailyModules[subject] = [...new Set(ids.filter(id => moduleIds.has(id)))];
    }
    for (const [scope, plan] of Object.entries(source.dailyStudy?.plans || {})) {
      const [subject, selected] = scope.split(":");
      const saved = prefs?.dailyModules?.[subject];
      if (!selected || !Array.isArray(saved) || selected.split(",").sort().join(",") !== [...saved].sort().join(",")) continue;
      const normalized = readDailyStudy({ date: source.dailyStudy.date, plans: { [scope]: plan } }, cards, aliases);
      const key = normalized && Object.keys(normalized.plans)[0];
      if (key) dailyModules[subject] = key.split(":")[1].split(",");
    }
    return { backup, skipped, archived, stationId: byId?.id || byIndex?.id || "", studyPlan, dailyStudy, dailyModules,
      conferenceId: extraIds.has(prefs?.conferenceId) ? prefs.conferenceId : "",
      manualExam: manualExam?.start === studyPlan?.examStart ? manualExam : null,
      syncedExam: syncedExam?.start === studyPlan?.examStart ? syncedExam : null };
  }

  function readMark(key, value, cards, stations) {
    const found = key.match(markKey);
    if (!found || !isRecord(value) || value.cardId !== found[1]) return null;
    const [, cardId, , mapBlock] = found;
    const target = mapBlock ? stations.get(cardId) : cards.get(cardId);
    if (!target || (mapBlock && !target[mapBlock])) return null;
    const text = (name, fallback = "") => typeof value[name] === "string" ? value[name].slice(0, 4000) : fallback;
    return {
      key,
      cardId,
      subject: mapBlock ? "map" : target.subject,
      cardTitle: text("cardTitle", target.title || target.event),
      label: text("label"),
      q: text("q"),
      snippet: text("snippet"),
      ts: Number.isSafeInteger(value.ts) ? value.ts : 0,
      needsReview: !mapBlock && key.startsWith("v150::"),
    };
  }

  function merge(current, parsed) {
    const { backup, skipped, stationId, studyPlan } = parsed;
    const progress = { ...current, prefs: { ...current.prefs } };
    const changes = {};
    for (const field of fields) {
      const before = current[field] || {};
      const entries = { ...before };
      changes[field] = 0;
      for (const [key, value] of Object.entries(backup[field])) {
        if (field === "lanterns") {
          const bits = (before[key] || 0) | value;
          if (bits !== before[key]) changes[field]++;
          entries[key] = bits;
        } else if (!owns(before, key) || (field === "dailyLog" && value > before[key])) {
          entries[key] = value;
          changes[field]++;
        }
      }
      progress[field] = entries;
    }
    const archived = readArchive(current.archivedProgress);
    let archivedCount = 0;
    for (const field of archivedFields) {
      for (const [key, value] of Object.entries(backup.archivedProgress[field] || {})) {
        if (!owns(archived[field], key)) {
          archived[field][key] = value;
          archivedCount++;
        }
      }
    }
    for (const plan of backup.archivedProgress.studyPlans || []) {
      if (!archived.studyPlans.some((item) => JSON.stringify(item) === JSON.stringify(plan))) {
        archived.studyPlans.push(plan);
        archivedCount++;
      }
    }
    for (const daily of backup.archivedProgress.dailyStudies || []) {
      if (!archived.dailyStudies.some(value => JSON.stringify(value) === JSON.stringify(daily))) {
        archived.dailyStudies.push(daily);
        archivedCount++;
      }
    }
    progress.archivedProgress = archived;
    changes.archivedProgress = archivedCount;
    const restoreStation = stationId && !current.prefs.mapStationId && !current.prefs.mapIndex;
    if (restoreStation) progress.prefs.mapStationId = stationId;
    const restoreStudyPlan = !!studyPlan && !current.studyPlan;
    if (restoreStudyPlan) {
      progress.studyPlan = studyPlan;
      if (!progress.prefs.manualExam && parsed.manualExam) progress.prefs.manualExam = parsed.manualExam;
      if (!progress.prefs.syncedExam && parsed.syncedExam) progress.prefs.syncedExam = parsed.syncedExam;
    }
    changes.dailyStudy = 0;
    if (parsed.dailyStudy) {
      if (!isRecord(current.dailyStudy) || parsed.dailyStudy.date > current.dailyStudy.date) {
        progress.dailyStudy = parsed.dailyStudy;
        changes.dailyStudy = Object.keys(parsed.dailyStudy.plans).length;
      } else if (parsed.dailyStudy.date === current.dailyStudy.date) {
        const plans = { ...current.dailyStudy.plans };
        for (const [key, plan] of Object.entries(parsed.dailyStudy.plans)) {
          if (!owns(plans, key)) { plans[key] = plan; changes.dailyStudy++; }
        }
        progress.dailyStudy = { date: current.dailyStudy.date, plans };
      }
    }
    const dailyModules = { ...progress.prefs.dailyModules };
    for (const [subject, modules] of Object.entries(parsed.dailyModules || {})) {
      if (!dailyModules[subject]?.length) dailyModules[subject] = modules;
    }
    progress.prefs.dailyModules = dailyModules;
    const restoreConference = !!parsed.conferenceId && !progress.prefs.conferenceId;
    if (restoreConference) progress.prefs.conferenceId = parsed.conferenceId;
    const needsReview = Object.keys(backup.fuzzyItems).filter((key) =>
      !owns(current.fuzzyItems, key) && backup.fuzzyItems[key].needsReview).length;
    return { progress, changes, needsReview, skipped, archived: archivedCount, restoreStation: !!restoreStation, restoreStudyPlan, restoreConference };
  }

  function migrateCurrent(current, cards, stations, migrate, currentLayout, extraIds = new Set(), aliases = {}) {
    const parsed = parse(JSON.stringify(current), cards, stations, migrate, currentLayout, extraIds, aliases, Infinity);
    const base = { ...current, studyPlan: null, dailyStudy: parsed.dailyStudy ? null : current.dailyStudy };
    for (const field of fields) base[field] = {};
    const normalized = merge(base, parsed).progress;
    normalized.prefs = { ...current.prefs };
    if (Object.keys(parsed.dailyModules || {}).length)
      normalized.prefs.dailyModules = { ...current.prefs.dailyModules, ...parsed.dailyModules };
    normalized.markLayoutVersion = parsed.backup.markLayoutVersion;
    return normalized;
  }

  exports.ProgressImport = { parse, merge, migrateCurrent };
})(typeof module === "object" && module.exports ? module.exports : window);
