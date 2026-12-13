(function (exports) {
  "use strict";

  const masteryIntervals = [3, 7, 14, 30, 60, 90];
  const priority = { weak: 0, fuzzy: 1, mastered: 2 };
  const validGrade = (value) => Object.prototype.hasOwnProperty.call(priority, value);
  const officialUrl = "https://yz.chsi.com.cn/yzwb/";
  const firstConfirmedExam = { start: "2026-12-19", end: "2026-12-20" };

  function dateKey(date = new Date()) {
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${date.getFullYear()}-${month}-${day}`;
  }

  function plusDays(day, offset) {
    const [year, month, date] = day.split("-").map(Number);
    return dateKey(new Date(year, month - 1, date + offset, 12));
  }

  // Use local calendar boundaries so changing UTC offsets never shifts the reset hour.
  const resetHour = 2;
  const resetLabel = String(resetHour).padStart(2, "0") + ":00";

  function studyDay(now = new Date()) {
    const day = dateKey(now);
    return now.getHours() < resetHour ? plusDays(day, -1) : day;
  }

  function nextReset(now = new Date()) {
    const offset = now.getHours() < resetHour ? 0 : 1;
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, resetHour);
  }

  function validDay(day) {
    return typeof day === "string" && /^[1-9]\d{3}-\d{2}-\d{2}$/.test(day) && plusDays(day, 0) === day;
  }

  function daysBetween(start, end) {
    const startUtc = Date.parse(`${start}T00:00:00Z`);
    const endUtc = Date.parse(`${end}T00:00:00Z`);
    return (endUtc - startUtc) / 86400000;
  }

  function readExam(dates) {
    if (!dates || !validDay(dates.start) || !validDay(dates.end) ||
        dates.end < dates.start || daysBetween(dates.start, dates.end) > 4) return null;
    return { start: dates.start, end: dates.end };
  }

  function parseExamAnnouncement(html) {
    const text = html.replace(/<[^>]*>|&nbsp;|\s/g, "");
    const match = text.match(/初试时间为(\d{4})年(\d{1,2})月(\d{1,2})日(?:至|—|－)(?:(\d{4})年)?(?:(\d{1,2})月)?(\d{1,2})日/);
    if (!match) return null;
    const [, startYear, startMonth, startDay, endYear, endMonth, endDay] = match;
    if (![Number(startYear), Number(startYear) + 1].some((year) => text.includes(`${year}年全国硕士研究生招生`))) return null;
    const format = (year, month, day) => `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
    const inferredEndYear = endMonth && Number(endMonth) < Number(startMonth) ? Number(startYear) + 1 : startYear;
    return readExam({ start: format(startYear, startMonth, startDay),
      end: format(endYear || inferredEndYear, endMonth || startMonth, endDay) });
  }

  function examPlan(prefs, day) {
    const official = readExam(prefs.syncedExam) || firstConfirmedExam;
    const manual = readExam(prefs.manualExam);
    const exam = manual && manual.end >= day ? manual : official.end >= day ? official : null;
    if (!exam) return null;
    const days = daysBetween(day, exam.start);
    const phase = days <= 0 ? "exam" : days <= 14 ? "sprint" : "regular";
    return { ...exam, phase, days, manual: exam === manual, steadyThrough: plusDays(exam.start, -3), lastDay: plusDays(exam.start, -1) };
  }

  function dueOn(entry, plan) {
    if (!entry || plan?.phase === "exam") return "";
    if (plan?.phase === "sprint" && entry.exam?.start === plan.start) return entry.exam.due;
    return entry.due;
  }

  function read(entry) {
    if (!entry || !validGrade(entry.grade) || !validDay(entry.due) ||
        (entry.last !== "" && (!validDay(entry.last) || entry.last > entry.due)) ||
        !Number.isInteger(entry.step) || entry.step < 0 || entry.step > masteryIntervals.length) return null;
    const validSprint = validDay(entry.exam?.start) &&
      (entry.exam.due === "" || (validDay(entry.exam.due) && entry.exam.due < entry.exam.start));
    return { grade: entry.grade, due: entry.due, last: entry.last, step: entry.step,
      ...(validSprint ? { exam: { start: entry.exam.start, due: entry.exam.due } } : {}) };
  }

  function regularGrade(previous, result, day) {
    const step = previous?.step || 0;
    if (result === "weak") return { grade: result, step: 0, due: day, last: day };
    if (result === "fuzzy") {
      const repeated = previous?.grade === "fuzzy" && previous.last === day;
      return { grade: result, step: repeated ? step : Math.max(0, step - 1), due: plusDays(day, 1), last: day };
    }
    // A second look before a scheduled review does not extend the interval.
    if (previous?.grade === "mastered" && previous.due > day) return previous;
    const nextStep = Math.min(step + 1, masteryIntervals.length);
    return { grade: result, step: nextStep, due: plusDays(day, masteryIntervals[nextStep - 1]), last: day };
  }

  function grade(previous, result, day, plan) {
    const record = regularGrade(previous, result, day);
    if (plan?.phase !== "sprint") return record;
    const sprint = previous?.exam?.start === plan.start ? previous.exam : null;
    if (result === "mastered" && previous?.grade === "mastered" && sprint && (!sprint.due || sprint.due > day)) {
      return { ...record, exam: sprint };
    }
    let due = day;
    if (result === "fuzzy") due = earlier(plusDays(day, 1), plan.lastDay);
    if (result === "mastered") {
      const intervals = plan.days >= 8 ? [2, 4, 6] : [1, 2, 3];
      const interval = intervals[Math.min(Math.max(0, record.step - 1), intervals.length - 1)];
      due = day < plan.steadyThrough ? earlier(plusDays(day, interval), plan.steadyThrough) : "";
    }
    return { ...record, exam: { start: plan.start, due } };
  }

  function earlier(a, b) { return a < b ? a : b; }

  function prepareSprint(reviews, day, plan) {
    if (plan?.phase !== "sprint") return false;
    const pending = [];
    const load = new Map();
    const days = Math.max(0, daysBetween(day, plan.steadyThrough) + 1);
    for (let offset = 0; offset < days; offset++) load.set(plusDays(day, offset), 0);
    let changed = false;
    const assign = (entry, due) => {
      entry.exam = { start: plan.start, due };
      const date = due && (due < day ? day : due);
      if (load.has(date)) load.set(date, load.get(date) + 1);
      changed = true;
    };
    for (const entry of Object.values(reviews)) {
      if (entry.exam?.start === plan.start) {
        const date = entry.exam.due && (entry.exam.due < day ? day : entry.exam.due);
        if (load.has(date)) load.set(date, load.get(date) + 1);
      } else if (entry.grade === "weak") {
        assign(entry, earlier(entry.due, day));
      } else if (entry.grade === "fuzzy") {
        assign(entry, earlier(entry.due, earlier(plusDays(day, 1), plan.lastDay)));
      } else if (entry.due <= plan.steadyThrough || entry.due <= day) {
        assign(entry, entry.due);
      } else if (load.size) {
        pending.push(entry);
      } else {
        assign(entry, "");
      }
    }
    pending.sort((a, b) => a.last.localeCompare(b.last) || a.step - b.step);
    for (const entry of pending) {
      const available = [...load].filter(([date]) => date > entry.last);
      const byLoad = available.length ? available : [...load];
      const [date] = byLoad.reduce((best, option) => option[1] < best[1] ? option : best);
      assign(entry, date);
    }
    return changed;
  }

  function seed(state, eligibleIds, day) {
    const pending = new Map(Object.entries(state.status));
    for (const { cardId } of Object.values(state.fuzzyItems)) {
      if (pending.get(cardId) !== "weak") pending.set(cardId, "fuzzy");
    }
    let changed = false;
    for (const id of Object.keys(state.reviews)) {
      if (!eligibleIds.has(id) || !read(state.reviews[id])) {
        delete state.reviews[id];
        changed = true;
      }
    }
    for (const [id, result] of pending) {
      if (!eligibleIds.has(id) || !validGrade(result)) continue;
      const entry = state.reviews[id];
      if (!entry) {
        state.reviews[id] = { grade: result, step: 0, due: day, last: "" };
        changed = true;
      } else if (result === "fuzzy" && entry.grade === "mastered" && entry.due > plusDays(day, 1)) {
        state.reviews[id] = grade(entry, result, day);
        changed = true;
      }
    }
    return changed;
  }

  function compare(a, b) {
    return a.due.localeCompare(b.due) || priority[a.grade] - priority[b.grade];
  }

  function byRisk(a, b) { return priority[a.grade] - priority[b.grade] || compare(a, b); }

  exports.SpacedReview = { dateKey, studyDay, nextReset, resetLabel, plusDays, daysBetween, read, grade, seed, compare, byRisk, validDay,
    officialUrl, readExam, examPlan, dueOn, prepareSprint, parseExamAnnouncement };
})(typeof module === "object" && module.exports ? module.exports : window);
