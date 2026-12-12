(function () {
  "use strict";

  const modes = [["read", "通读时间轴"], ["date", "看事件背时间"], ["event", "看时间背事件"]];
  const chapterName = (value) => value.replace(/（[^）]*）\s*$/, "");

  function render(host, map, state, helpers) {
    const { escape: esc, label, date, jump, openPicker } = helpers;
    const active = map.chapters.find((chapter) => chapter.key === state.chapter);
    const chapters = active ? [active] : map.chapters;
    const title = active ? chapterName(active.name) : "全部阶段";
    const showDates = state.mode !== "date";
    const visible = map.stations.filter(s => !active || s.chapterKey === state.chapter);
    const rich = window.Typeset.render;
    const year = station => date(station).slice(0, 4);
    // Keep the full interval when a meeting spans months or years.
    const intervals = {
      "1935.1.15—17": "1月15—17日", "1938.9.29—11.6": "9月29日—11月6日",
      "1944.5—1945.4": "5月—1945年4月", "1945.4.23—6.11": "4月23日—6月11日",
      "1961.1 / 1962.1—2": "1月、1962年1—2月", "1978.5 / 1978.11—12": "5月、11—12月",
      "1978.12.18—22": "12月18—22日", "1992.1—2": "1—2月",
    };
    function calendar(station) {
      const raw = date(station);
      const match = /^(\d{4})\.(\d+)(?:\.(\d+))?$/.exec(raw);
      const detail = match ? match[2] + "月" + (match[3] ? match[3] + "日" : "")
        : intervals[raw] || raw.slice(4).replace(/^\./, "").trim();
      const previous = map.stations[station.index - 2];
      const repeat = showDates && previous && previous.chapterKey === station.chapterKey && year(previous) === year(station);
      return `<span class="axis-year${repeat ? " same-year" : ""}">${esc(year(station))}</span>
        ${detail ? `<span class="axis-date">${esc(detail)}</span>` : ""}`;
    }

    function row(station) {
      const index = station.index - 1;
      const masked = state.mode !== "read" && !state.revealed.has(index);
      const name = rich(label(station, state.mode === "date", false));
      const place = station.place ? `<small><svg viewBox="0 0 16 18" aria-hidden="true"><path d="M8 17Q1 10 1 7a7 7 0 1 1 14 0Q15 10 8 17Z" fill="currentColor"/><circle cx="8" cy="7" r="2.6" fill="var(--surface)"/></svg>${rich(station.place)}</small>` : "";
      const event = `<strong>${name}</strong>${place}`;
      const reveal = (hint, answer) => `<button type="button" class="recall-timeline-blank${masked ? "" : " is-revealed"}"
        data-timeline-reveal="${index}" aria-expanded="${!masked}">${masked ? hint : answer}</button>`;
      return `<li class="recall-timeline-row${masked ? " masked" : ""}${state.returnIndex === index ? " last-visit" : ""}">
        <div class="axis-time">${showDates ? calendar(station) : reveal("揭晓时间", calendar(station))}</div>
        <span class="axis-node" aria-hidden="true"></span>
        <div class="axis-event">
          ${state.mode === "event" ? reveal("揭晓会议", event) : ""}
          <button class="recall-timeline-jump" type="button" data-timeline-station="${index}" aria-label="打开第 ${station.index} 站详情">
            ${state.mode !== "event" ? `<span>${event}</span>` : ""}
            <span class="axis-arrow" aria-hidden="true">›</span>
          </button>
        </div>
      </li>`;
    }
    // Space six jump targets along the ruler, including the last station.
    const milestones = Array.from({ length: Math.min(6, visible.length) }, (_, i) =>
      visible[Math.round(i * (visible.length - 1) / Math.max(1, Math.min(5, visible.length - 1)))]);
    host.innerHTML = `<div class="station-card recall-timeline">
      <div class="station-top-row">
        <h2 class="station-title">${showDates ? year(visible[0]) + " — " + year(visible.at(-1)) : "时间自测"}<span class="sticker" style="--sprite:0" aria-hidden="true"></span></h2>
        <button type="button" class="deck-pill recall-timeline-picker" data-timeline-picker aria-haspopup="dialog">
          <span>${esc(title)}</span><span aria-hidden="true">⌄</span>
        </button>
      </div>
      <div class="map-recall-bar" aria-label="时间轴练习方式">
        ${modes.map(([key, title]) => `<button type="button" class="chip-sm${state.mode === key ? " active" : ""}" data-timeline-mode="${key}" aria-pressed="${state.mode === key}">${title}</button>`).join("")}
      </div>
      ${showDates ? `<nav class="axis-ruler" aria-label="按年份跳转">${milestones.map(s =>
        `<button data-axis-to="${s.index - 1}" type="button">${year(s)}</button>`).join("")}</nav>` : ""}
      ${chapters.map((chapter) => {
        const group = visible.filter(s => s.chapterKey === chapter.key);
        return `<section class="recall-timeline-section">
          <h3><span class="sticker" aria-hidden="true"></span>${esc(chapterName(chapter.name))}<small>${group.length} 站</small></h3>
          <ol>${group.map(row).join("")}</ol>
        </section>`;
      }).join("")}
    </div>`;
    host.onclick = (event) => {
      const action = event.target.closest("button");
      if (!action) return;
      const { timelineMode, timelineReveal, timelineStation } = action.dataset;
      if (action.hasAttribute("data-axis-to")) {
        const target = host.querySelector('[data-timeline-station="' + action.dataset.axisTo + '"]');
        target.closest("li").scrollIntoView({ block: "start", behavior: document.documentElement.dataset.motion === "full" ? "smooth" : "instant" });
        target.focus({ preventScroll: true });
      } else if (timelineMode) {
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
