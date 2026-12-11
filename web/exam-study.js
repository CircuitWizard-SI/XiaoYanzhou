(function (exports, review) {
  "use strict";

  function seen(state, id) {
    return !!(state.status[id] || state.reviews[id]);
  }

  function hasUpcomingExam(exam) {
    return !!exam && exam.days > 0;
  }

  function active(plan, exam, today) {
    return hasUpcomingExam(exam) && !!plan && plan.examStart > today;
  }

  function firstPassDeadline(exam, today) {
    return today <= exam.steadyThrough ? exam.steadyThrough : exam.lastDay;
  }

  function arrange(plan, cards, state, exam, today, target, force = false) {
    if (!active(plan, exam, today)) return plan;
    const deadline = firstPassDeadline(exam, today);
    const pending = cards.filter((card) => !seen(state, card.id));
    const assigned = plan.newDates;
    const needsChange = force || plan.examStart !== exam.start || pending.some(({ id }) =>
      !review.validDay(assigned[id]) || assigned[id] < today || assigned[id] > deadline);
    if (!needsChange) return plan;

    const newDates = {};
    for (const { id } of cards) if (seen(state, id) && assigned[id]) newDates[id] = assigned[id];
    const available = review.daysBetween(today, deadline) + 1;
    const days = Math.min(available, Math.ceil(pending.length / target));
    if (days > 0) {
      const modules = new Map();
      for (const card of pending) {
        if (!modules.has(card.module)) modules.set(card.module, []);
        modules.get(card.module).push(card.id);
      }
      // Interleave modules while preserving the sequence within each module.
      const order = [...modules.values()].flatMap((ids) =>
        ids.map((id, index) => ({ id, position: (index + 0.5) / ids.length })))
        .sort((a, b) => a.position - b.position);
      const perDay = Math.floor(pending.length / days);
      const extra = pending.length % days;
      let index = 0;
      for (let offset = 0; offset < days; offset++) {
        const day = review.plusDays(today, offset);
        const count = perDay + Number(offset < extra);
        for (let i = 0; i < count; i++) newDates[order[index++].id] = day;
      }
    }
    return { modules: plan.modules, examStart: exam.start, newDates };
  }

  function dueToday(cards, reviews, exam, today) {
    return cards
      .map(({ id }) => ({ id, grade: reviews[id]?.grade, due: review.dueOn(reviews[id], exam) }))
      .filter((entry) => entry.due && entry.due <= today)
      .sort(exam?.phase === "sprint" && exam.days <= 3 ? review.byRisk : review.compare)
      .map((entry) => entry.id);
  }

  function newByDate(plan, cards, state, today) {
    const schedule = new Map();
    for (const { id } of cards) {
      const date = plan.newDates[id];
      if (!date || date < today || seen(state, id)) continue;
      if (!schedule.has(date)) schedule.set(date, []);
      schedule.get(date).push(id);
    }
    return schedule;
  }

  function keepFirstReview(record, exam, today) {
    if (exam?.phase !== "sprint" || record.exam?.due !== "" || today >= exam.lastDay) return record;
    return { ...record, exam: { start: exam.start, due: review.plusDays(today, 1) } };
  }

  function project(plan, cards, state, exam, today, firstDay, lastDay) {
    const assignments = newByDate(plan, cards, state, today);
    const reviews = {};
    for (const { id } of cards) {
      if (state.reviews[id]) reviews[id] = { ...state.reviews[id] };
    }
    const rows = [];
    const prefs = { manualExam: { start: exam.start, end: exam.end } };
    for (let day = today; day <= lastDay; day = review.plusDays(day, 1)) {
      const mode = review.examPlan(prefs, day);
      if (mode.phase === "sprint") review.prepareSprint(reviews, day, mode);
      const due = dueToday(cards, reviews, mode, day);
      const fresh = assignments.get(day) || [];
      if (day >= firstDay) rows.push({ day, fresh: fresh.length, due: due.length });
      for (const id of due) reviews[id] = review.grade(reviews[id], "mastered", day, mode);
      for (const id of fresh) reviews[id] = keepFirstReview(review.grade(null, "mastered", day, mode), mode, day);
    }
    return rows;
  }

  function read(plan, cards) {
    if (!plan || !Array.isArray(plan.modules) || !review.validDay(plan.examStart) ||
        !plan.newDates || typeof plan.newDates !== "object") return null;
    const modules = new Set([...cards.values()].map((card) => card.module));
    const selected = [...new Set(plan.modules.filter((id) => modules.has(id)))];
    if (!selected.length) return null;
    const newDates = {};
    for (const [id, day] of Object.entries(plan.newDates)) {
      if (selected.includes(cards.get(id)?.module) && review.validDay(day) && day < plan.examStart) newDates[id] = day;
    }
    return { modules: selected, examStart: plan.examStart, newDates };
  }

  exports.ExamStudy = { active, hasUpcomingExam, arrange, dueToday, newByDate, project, read, seen, keepFirstReview };
})(typeof module === "object" && module.exports ? module.exports : window,
  typeof module === "object" && module.exports ? require("./spaced-review.js").SpacedReview : window.SpacedReview);
