// v1.5 marks used array offsets. A corrected card can reuse an offset for a
// different question, so only resolve a mark with its old text or a source map.
(function (exports) {
  "use strict";

  function migrateMarks(progress, cards, mapping, plain) {
    if (!mapping || progress.markLayoutVersion >= mapping.version) return false;
    const oldSectionLayout = (progress.markLayoutVersion || 0) < 1;
    const current = {};
    function targets(card) {
      const result = [];
      card.blocks.forEach((block, bi) => {
        if (block.items?.length) {
          block.items.forEach((it, qi) => result.push({
            key: card.id + "::qa::" + bi + "::" + qi, cardId: card.id, subject: card.subject,
            cardTitle: card.title, label: "第 " + (qi + 1) + " 条", q: it.q, snippet: plain(it.a).slice(0, 60)
          }));
        } else if (block.hideAll !== false) {
          result.push({ key: card.id + "::blk::" + bi, cardId: card.id, subject: card.subject,
            cardTitle: card.title, label: block.label, q: block.cnPrompt || block.qPrompt || plain(block.text).slice(0, 64),
            snippet: plain(block.text).slice(0, 64) });
        }
      });
      return result;
    }
    const byCard = new Map();
    function available(id) {
      if (!byCard.has(id)) byCard.set(id, cards.has(id) ? targets(cards.get(id)) : []);
      return byCard.get(id);
    }
    function remember(old, target) {
      const existing = current[target.key];
      if (!existing || (old.ts || 0) >= (existing.ts || 0))
        current[target.key] = Object.assign({}, old, target);
    }
    for (const [key, old] of Object.entries(progress.fuzzyItems)) {
      if (old.subject === "map" || old.needsReview) {
        current[key] = old;
        continue;
      }
      const split = mapping.splitQuestions?.[key];
      if (split && split.question === old.q) {
        const matches = available(old.cardId).filter((item) => split.targets.includes(item.key));
        if (matches.length === split.targets.length) {
          matches.forEach((target) => remember(old, target));
          continue;
        }
      }
      let target;
      if (oldSectionLayout && Object.prototype.hasOwnProperty.call(mapping.fuzzyItems, key)) {
        const mapped = mapping.fuzzyItems[key];
        if (mapped) target = available(mapped.split("::")[0]).find((it) => it.key === mapped);
      } else {
        const choices = available(old.cardId);
        const same = choices.find((it) => it.key === key && it.q === old.q && it.snippet === old.snippet);
        const matching = choices.filter((it) => (it.q === old.q && old.q) || (it.snippet === old.snippet && old.snippet));
        target = same || (matching.length === 1 && matching[0]);
      }
      if (target) {
        remember(old, target);
      } else {
        const archived = "v150::" + key;
        current[archived] = Object.assign({}, old, { key: archived, needsReview: true });
      }
    }
    progress.fuzzyItems = current;
    progress.markLayoutVersion = mapping.version;
    return true;
  }

  exports.migrateStudyMarks = migrateMarks;
})(typeof module === "object" && module.exports ? module.exports : window);
