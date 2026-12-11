(function () {
  "use strict";

  const modes = [["date", "看事件背时间"], ["event", "看时间背事件"], ["read", "通读时间轴"]];
  const chapterName = (value) => value.replace(/（[^）]*）\s*$/, "");

  function render(host, map, state, helpers) {
    const { escape: esc, label, date, jump, openPicker } = helpers;
    const active = map.chapters.find((chapter) => chapter.key === state.chapter);
    const chapters = active ? [active] : map.chapters;
    const title = active ? chapterName(active.name) : "全部阶段";
    function row(station) {
      const index = station.index - 1;
      const masked = state.mode !== "read" && !state.revealed.has(index);
      const reverse = state.mode === "event";
      const known = reverse ? date(station) : label(station, state.mode === "date", false);
      const answer = reverse ? label(station, false, false) : date(station);
      return `<li class="recall-timeline-row">
        <div class="recall-timeline-card">
          <div class="recall-timeline-body">
            <strong>${esc(known)}</strong>
            ${state.mode === "read" ? `<span class="recall-timeline-answer">${esc(answer)}</span>` :
              `<button type="button" class="recall-timeline-blank${masked ? "" : " is-revealed"}"
                data-timeline-reveal="${index}" aria-expanded="${!masked}">
                ${masked ? (reverse ? "揭晓事件" : "揭晓时间") : esc(answer)}
              </button>`}
          </div>
          <button class="map-ctrl-btn recall-timeline-jump" type="button" data-timeline-station="${index}" aria-label="打开第 ${station.index} 站详情">
            <span>进站</span><span aria-hidden="true">›</span>
          </button>
        </div>
      </li>`;
    }

    host.innerHTML = `<div class="station-card recall-timeline">
      <div class="station-top-row">
        <h2 class="station-title">历史时间轴</h2>
        <button type="button" class="deck-pill recall-timeline-picker" data-timeline-picker aria-haspopup="dialog">
          <span>${esc(title)}</span><span aria-hidden="true">⌄</span>
        </button>
      </div>
      <div class="map-recall-bar" aria-label="时间轴练习方式">
        ${modes.map(([key, title]) => `<button type="button" class="chip-sm${state.mode === key ? " active" : ""}" data-timeline-mode="${key}" aria-pressed="${state.mode === key}">${title}</button>`).join("")}
      </div>
      ${chapters.map((chapter) => `<section class="recall-timeline-section">
        <h3 class="toc-chapter-hd">${esc(chapterName(chapter.name))}</h3>
        <ol>${map.stations.filter((station) => station.chapterKey === chapter.key).map(row).join("")}</ol>
      </section>`).join("")}
    </div>`;

    host.onclick = (event) => {
      const action = event.target.closest("button");
      if (!action) return;
      const { timelineMode, timelineReveal, timelineStation } = action.dataset;
      if (timelineMode) {
        if (state.mode === timelineMode) return;
        state.mode = timelineMode;
        state.revealed.clear();
        render(host, map, state, helpers);
        host.querySelector(`[data-timeline-mode="${timelineMode}"]`)?.focus({preventScroll: true});
      } else if (timelineReveal !== undefined) {
        const index = Number(timelineReveal);
        if (state.revealed.has(index)) state.revealed.delete(index);
        else state.revealed.add(index);
        const rendered = document.createElement("template");
        rendered.innerHTML = row(map.stations[index]);
        const next = rendered.content.firstElementChild;
        action.closest("li").replaceWith(next);
        const control = next.querySelector("[data-timeline-reveal]");
        control.focus({ preventScroll: true });
        if (state.revealed.has(index)) window.YanzhouMotion.play(control);
      } else if (timelineStation !== undefined) {
        jump(Number(timelineStation), state.mode);
      } else if (action.hasAttribute("data-timeline-picker")) {
        const options = [{key: "", name: "全部阶段"}, ...map.chapters];
        openPicker({
          title: "选择时间轴阶段",
          groups: [{label: "历史阶段", options: options.map((item) => ({
            label: chapterName(item.name),
            selected: state.chapter === item.key,
            select: () => {
              state.chapter = item.key;
              render(host, map, state, helpers);
              host.querySelector("[data-timeline-picker]")?.focus();
            },
          }))}],
        });
      }
    };
  }

  window.MapTimeline = { render };
})();
