(function () {
  "use strict";

  const root = document.documentElement;
  const system = window.matchMedia("(prefers-reduced-motion: reduce)");
  const motionSetting = document.getElementById("chkMotion");
  const motionDescription = document.getElementById("motionDescription");
  const layer = document.getElementById("motionFX");
  const running = new Map();
  const ease = "cubic-bezier(.2, .7, .22, 1)";
  const effects = {
    card: {
      duration: 360,
      frames: [
        { opacity: .48, transform: "perspective(640px) translate3d(32px, 9px, 0) rotateY(-7deg) scale(.985)" },
        { opacity: 1, transform: "perspective(640px) translate3d(0, 0, 0) rotateY(0) scale(1)" },
      ],
    },
    previous: {
      duration: 360,
      frames: [
        { opacity: .48, transform: "perspective(640px) translate3d(-32px, 9px, 0) rotateY(7deg) scale(.985)" },
        { opacity: 1, transform: "perspective(640px) translate3d(0, 0, 0) rotateY(0) scale(1)" },
      ],
    },
    panel: {
      duration: 430,
      frames: [
        { opacity: .68, transform: "translateY(8px) scale(.985)" },
        { opacity: 1, transform: "translateY(0) scale(1)" },
      ],
    },
    reveal: {
      duration: 400,
      frames: [{ opacity: .3 }, { opacity: 1, offset: .65 }, { opacity: 1 }],
    },
    confirm: {
      duration: 475,
      frames: [
        { transform: "scale(.96)", boxShadow: "inset 0 0 0 0 currentColor" },
        { transform: "scale(1.075)", boxShadow: "inset 0 0 0 2px currentColor", offset: .36 },
        { transform: "scale(1)", boxShadow: "inset 0 0 0 0 currentColor" },
      ],
    },
  };

  function refresh() {
    root.dataset.motion = motionSetting.checked && !system.matches ? "full" : "reduced";
    motionSetting.disabled = system.matches;
    motionDescription.textContent = system.matches
      ? "正在遵循系统的减少动效设置"
      : "控制界面循环动效、页间过渡和点击粒子";
    if (root.dataset.motion === "reduced") {
      running.forEach((animation) => animation.cancel());
      running.clear();
      layer.replaceChildren();
    }
  }

  if (typeof system.addEventListener === "function") system.addEventListener("change", refresh);
  else system.addListener(refresh);

  function setPreference(enabled) {
    motionSetting.checked = enabled;
    refresh();
  }

  const ambient = document.querySelectorAll("[data-ambient]");
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => entry.target.classList.toggle("ambient-visible", entry.isIntersecting));
    }, { threshold: .08 });
    ambient.forEach((element) => observer.observe(element));
  } else ambient.forEach((element) => element.classList.add("ambient-visible"));

  document.addEventListener("visibilitychange", () => {
    root.classList.toggle("motion-background", document.hidden);
    if (document.hidden) layer.replaceChildren();
  });

  function play(element, effect = "reveal") {
    if (root.dataset.motion !== "full" || document.hidden || !element?.animate) return;
    running.get(element)?.cancel();
    const { frames, duration } = effects[effect];
    const animation = element.animate(frames, { duration, easing: ease });
    running.set(element, animation);
    const remove = () => {
      if (running.get(element) === animation) running.delete(element);
    };
    animation.onfinish = remove;
    animation.oncancel = remove;
  }

  function burst(target, tone = "", pointer) {
    if (!target || document.hidden || root.dataset.motion !== "full") return;
    const rect = pointer ? null : target.getBoundingClientRect();
    if (rect && (!rect.width || !rect.height)) return;
    const x = pointer ? pointer.x : rect.left + rect.width / 2;
    const y = pointer ? pointer.y : rect.top + rect.height / 2;
    const particle = document.createElement("span");
    particle.className = tone ? `motion-burst ${tone}` : "motion-burst";
    particle.style.setProperty("--burst-x", `${x}px`);
    particle.style.setProperty("--burst-y", `${y}px`);
    const count = tone === "success" ? 12 : 7;
    for (let index = 0; index < count; index++) {
      const spark = document.createElement("i");
      spark.style.setProperty("--spark-angle", `${index * (360 / count) + 12}deg`);
      spark.style.setProperty("--spark-size", `${5 + (index % 3) * 3}px`);
      particle.append(spark);
    }
    if (layer.childElementCount >= 4) layer.firstElementChild.remove();
    particle.addEventListener("animationend", (event) => {
      if (event.animationName === "burst-window") particle.remove();
    });
    layer.append(particle);
  }

  document.addEventListener("click", (event) => {
    const target = event.target.closest("button, .cloze[role=button], .index-item, .module-card, #shanhePromoBanner");
    if (!target || target.disabled || target.matches(".quiz-opt")) return;
    const tone = target.matches(".eval-mastered") ? "success" : target.matches(".eval-weak") ? "retry" : "";
    const pointer = event.detail ? { x: event.clientX, y: event.clientY } : null;
    burst(target, tone, pointer);
  }, true);

  window.YanzhouMotion = { setPreference, play, burst };
})();
