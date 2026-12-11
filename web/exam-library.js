(function (exports) {
  "use strict";

  const originals = exports.POLITICS_EXAM_ORIGINALS;
  const guides = exports.POLITICS_RECENT_EXAM_GUIDES || {};
  const exams = originals?.exams || {};
  const firstTrainingYear = 2022;
  const trainingModule = "daily_past_essays";

  function idForCard(card) {
    if (!card || card.module !== trainingModule) return "";
    const question = card.title.match(/^(20\d{2})\s+第\s*(\d+)\s*题/);
    return question ? question[1] + "_" + question[2] : "";
  }

  function isArchived(card) {
    const key = idForCard(card);
    return !!key && Number(key.slice(0, 4)) < firstTrainingYear;
  }

  function label(key) {
    const [year, number] = key.split("_");
    const optional = number.endsWith("a") ? "（Ⅰ）" : number.endsWith("b") ? "（Ⅱ）" : "";
    return `${year} 年第 ${parseInt(number, 10)} 题${optional}`;
  }

  function renderMaterial(key, escape) {
    const entry = exams[key];
    if (!entry) return "";
    function paragraphs(text, figures = []) {
      const at = (index) => figures.filter((fig) => fig.afterParagraph === index).map((fig) =>
        `<figure class="exam-figure"><img src="${escape(fig.src)}" alt="${escape(fig.alt)}" loading="lazy"><figcaption>${escape(fig.alt)}</figcaption></figure>`).join("");
      return at(0) + text.map((paragraph, i) => `<p>${escape(paragraph)}</p>${at(i + 1)}`).join("");
    }
    const note = entry.note ? `<p class="exam-source-note">${escape(entry.note)}</p>` : "";
    const material = entry.material.length ? paragraphs(entry.material, entry.figures) : "";
    // Primary transcription and supplementary recollections have separate provenance.
    const supplement = entry.materialSupplement;
    return `${note}${material ? `<div class="exam-text">${material}</div>` : ""}
      ${supplement?.material?.length ? `<section class="exam-supplement"><h3>回忆版材料参考</h3>
        <p class="exam-source-note">${escape(supplement.note || "")}
        ${supplement.pages?.length ? `逐问解析本第 ${escape(supplement.pages.join("、"))} 页。` : ""}</p>
        <div class="exam-text">${paragraphs(supplement.material)}</div></section>` : ""}
      <p class="exam-source-note">${escape(originals.source.label)} · PDF 第 ${escape(entry.pages.join("、"))} 页</p>`;
  }

  function renderGuide(key, idx, escape) {
    const prompt = guides[key]?.prompts?.[idx];
    return prompt ? `<div class="exam-review" data-post-answer hidden>
      <strong>作答后自查</strong><p>${escape(prompt.task)}</p>
      <ul>${prompt.check.map((point) => `<li>${escape(point)}</li>`).join("")}</ul></div>` : "";
  }

  exports.ExamLibrary = { exams, guides, idForCard, isArchived, label, renderMaterial, renderGuide, trainingModule };
})(window);
