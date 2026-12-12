(function (exports) {
  "use strict";

  const source = exports.SHANHE_CONFERENCES;
  const locations = exports.CONFERENCE_ATLAS?.locations || {};
  const meetings = (source?.stations || []).map((meeting) => ({ ...meeting, ...locations[meeting.event] }));
  const modes = [
    ["cloze", "按项挖空"],
    ["blind_content", "看时地背考点"],
    ["blind_date", "看会名背时地"],
  ];

  function selected(state) {
    const list = state.phase ? meetings.filter((meeting) => meeting.phase === state.phase) : meetings;
    const current = list.find((meeting) => meeting.id === state.id) || list[0];
    return { current, list, index: list.indexOf(current) };
  }

  function select(state, id, phase = state.phase) {
    state.phase = phase;
    state.id = id;
    state.revealed = new Set();
  }

  function mask(state) {
    const recallDate = state.mode !== "blind_content";
    return {
      year: recallDate && !state.revealed.has("year"),
      place: recallDate && !state.revealed.has("place"),
      content: !state.revealed.has("content"),
      contrast: !state.revealed.has("contrast"),
    };
  }

  function renderConference(host, state, helpers) {
    const { current, list, index } = selected(state);
    if (!current) {
      host.textContent = "会议资料加载失败。";
      return;
    }
    state.id = current.id;
    const hidden = mask(state);
    const { escape, openPicker, redraw, redact, mnemonic, progress, mark, star, openSource } = helpers;
    const title = redact(current.event, current, hidden.year, false);
    const field = (name, label, html) => {
      const off = hidden[name];
      const cue = off ? `核对${label}` : `重新遮挡${label}`;
      return `<button type="button" data-conference-reveal="${name}" aria-expanded="${!off}" aria-label="${cue}"
        class="cloze conference-blank has-cue${name === "year" ? " cue-date" : ""}${off ? "" : " revealed"}"
        data-cue="${cue}"><span class="${off ? "blank-cue" : ""}">${cue}</span></button>${off ? "" : html}`;
    };
    const answer = (value) => escape(redact(value, current, hidden.year, hidden.place));
    const review = (name, label, html) => state.mode === "blind_date" ? html : field(name, label, html);
    const status = progress.status[current.id];
    const statusName = status === "mastered" ? "已掌握" : status === "weak" || status === "fuzzy" ? "待强化" : "";
    const isStarred = !!progress.starred[current.id];
    host.innerHTML = `<div class="station-card">
      <div class="station-top-row">
        <div class="station-title-wrap">
          ${statusName ? `<span class="status-badge ${status === "mastered" ? "mastered" : "weak"}">${statusName}</span>` : ""}
          <h2 class="station-title" id="conferenceTitle">${escape(title)}</h2>
        </div>
        <button type="button" class="star-btn${isStarred ? " starred" : ""}" data-conference-star
          aria-pressed="${isStarred}" aria-label="收藏会议">${isStarred ? "★" : "☆"}</button>
      </div>
      <div class="study-meta-row conference-deck">
        <button type="button" class="deck-pill" data-conference-picker="meeting" aria-haspopup="dialog"><span>${escape(state.phase || "全部会议")} · ${list.length} 站</span>
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
        </button>
        <button type="button" class="chip-sm" data-conference-picker="phase" aria-haspopup="dialog">切换时期</button>
      </div>
      <div class="map-recall-bar" aria-label="会议自测模式">
        ${modes.map(([key, label]) => `<button type="button" class="chip-sm${state.mode === key ? " active" : ""}"
          data-conference-mode="${key}" aria-pressed="${state.mode === key}">${current.place ? label : label.replace("时地", "时间")}</button>`).join("")}
      </div>
      <div class="card-blocks">
        ${state.mode !== "blind_content" ? `<div class="cblock type-mnemonic">
          <div class="cblock-head"><span class="cblock-label">${current.place ? "时间与地点" : "会议时间"}</span></div>
          <div class="cblock-text conference-coords">
            <div><span>时间</span>${field("year", "时间", `<span class="conference-value">${escape(current.date)}</span>`)}</div>
            ${current.place ? `<div><span>地点</span>${field("place", "地点", `<span class="conference-value">${escape(current.place)}</span>`)}</div>` : ""}
          </div></div>` : ""}
        <div class="cblock type-point">
          <div class="cblock-head"><span class="cblock-label">核心内容与意义</span></div>
          <div class="cblock-text">
            ${current.context ? `<div class="qprompt-box">${answer(current.context)}</div>` : ""}
            ${review("content", "要点", `<ol class="recall-points conference-points">${current.points.map((point) => `<li>${answer(point)}</li>`).join("")}</ol>`)}
          </div>
        </div>
        ${current.contrast ? `<div class="cblock type-trap">
          <div class="cblock-head"><span class="cblock-label">易混辨析</span></div>
          <div class="cblock-text">${review("contrast", "辨析", `<p class="conference-comparison">${answer(current.contrast)}</p>`)}</div>
        </div>` : ""}
        ${hidden.year || (current.place && hidden.place) ? "" : mnemonic(current.id)}
      </div>
      <div class="map-action-bar">
        <button type="button" data-conference-step="-1" class="nav-arrow-btn" aria-label="上一个会议"${index === 0 ? " disabled" : ""}>‹</button>
        <button type="button" data-conference-mark="weak" class="eval-btn eval-weak${status === "weak" ? " selected" : ""}"><span class="eval-main">薄弱</span></button>
        <button type="button" data-conference-mark="mastered" class="eval-btn eval-mastered${status === "mastered" ? " selected" : ""}"><span class="eval-main">✓ 已掌握</span></button>
        <button type="button" data-conference-step="1" class="nav-arrow-btn" aria-label="下一个会议"${index === list.length - 1 ? " disabled" : ""}>›</button>
      </div>
      <button type="button" class="chip-sm conference-source" data-conference-source>核对原件 · 第 ${escape(current.sourcePage)} 页</button>
    </div>`;

    function go(id, phase = state.phase) {
      select(state, id, phase);
      redraw({ scroll: true, focusMap: true });
    }

    host.onclick = (event) => {
      const button = event.target.closest("button");
      if (!button || button.disabled) return;
      const { conferenceMode, conferenceReveal, conferenceStep, conferencePicker, conferenceMark } = button.dataset;
      if (button.hasAttribute("data-conference-source")) {
        openSource(current.sourcePage);
      } else if (conferencePicker === "phase") {
        const phases = [...new Set(meetings.map((meeting) => meeting.phase))];
        openPicker({ title: "选择会议时期", groups: [{ options: ["", ...phases].map((phase) => ({
          label: phase || "全部时期", detail: `${phase ? meetings.filter((meeting) => meeting.phase === phase).length : meetings.length} 站`,
          selected: phase === state.phase, select: () => go("", phase),
        })) }] });
      } else if (conferencePicker === "meeting") {
        const phases = [...new Set(list.map((meeting) => meeting.phase))];
        openPicker({ title: "选择会议", groups: phases.map((phase) => ({
          label: phase,
          options: list.filter((meeting) => meeting.phase === phase).map((meeting) => ({
            label: redact(meeting.event, meeting, state.mode !== "blind_content", false),
            detail: progress.status[meeting.id] === "mastered" ? "已掌握" : progress.status[meeting.id] === "weak" ? "待强化" : "",
            selected: meeting.id === state.id, select: () => go(meeting.id),
          })),
        })) });
      } else if (conferenceMode && conferenceMode !== state.mode) {
        state.mode = conferenceMode;
        state.revealed.clear();
        redraw({ restoreFocus: `[data-conference-mode="${conferenceMode}"]`, focusMap: true });
      } else if (conferenceReveal) {
        const reveal = !state.revealed.has(conferenceReveal);
        if (reveal) state.revealed.add(conferenceReveal);
        else state.revealed.delete(conferenceReveal);
        redraw({
          restoreFocus: `[data-conference-reveal="${conferenceReveal}"]`,
          focusMap: conferenceReveal === "place",
          feedback: reveal ? "reveal" : "",
        });
      } else if (conferenceStep && list[index + Number(conferenceStep)]) {
        go(list[index + Number(conferenceStep)].id);
      } else if (conferenceMark) {
        mark(current.id, conferenceMark);
        redraw({ restoreFocus: `[data-conference-mark="${conferenceMark}"]`, feedback: "confirm" });
      } else if ("conferenceStar" in button.dataset) {
        star(current.id);
        redraw({ restoreFocus: "[data-conference-star]" });
      }
    };
  }

  exports.MapSpecials = { meetings, select, selected, mask, renderConference };
})(window);
