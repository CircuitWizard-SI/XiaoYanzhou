// Math and cloze delimiters share braces. Treat a complete formula as one token
// before looking at the double braces or the vertical bar of a cloze cue.
(function (exports) {
  "use strict";

  function escaped(text, position) {
    let slashes = 0;
    while (position > 0 && text[--position] === "\\") slashes++;
    return slashes % 2 === 1;
  }

  function tokens(text, visit) {
    const marks = /\$|\\\[|\{\{|\}\}|\|/g;
    let match;
    while ((match = marks.exec(text))) {
      const mark = match[0];
      if (escaped(text, match.index)) continue;
      if (mark === "$" || mark === "\\[") {
        const close = mark === "$" ? "$" : "\\]";
        let end = text.indexOf(close, marks.lastIndex);
        while (end >= 0 && escaped(text, end)) end = text.indexOf(close, end + close.length);
        if (end === -1) continue;
        const until = end + close.length;
        visit("math", match.index, until, text.slice(marks.lastIndex, end), mark === "\\[");
        marks.lastIndex = until;
      } else {
        visit(mark, match.index, marks.lastIndex);
      }
    }
  }

  function blanks(text) {
    const entries = [];
    let from = -1;
    let separator = -1;
    tokens(text, (kind, at, end) => {
      if (kind === "{{") {
        from = at;
        separator = -1;
      } else if (from >= 0 && kind === "|") {
        separator = at;
      } else if (from >= 0 && kind === "}}") {
        const answer = text.slice(from + 2, separator < 0 ? at : separator);
        const cue = separator < 0 ? "" : text.slice(separator + 1, at).trim();
        if (answer) entries.push({ from, end, answer, cue });
        from = -1;
      }
    });
    return entries;
  }

  function plain(text) {
    let result = "", pos = 0;
    for (const field of blanks(text)) {
      result += text.slice(pos, field.from) + field.answer;
      pos = field.end;
    }
    return (result + text.slice(pos)).replace(/\*\*/g, "");
  }

  function math(text, renderText, renderFormula) {
    let result = "", pos = 0;
    tokens(text, (kind, at, end, content, display) => {
      if (kind !== "math") return;
      result += renderText(text.slice(pos, at)) + renderFormula(content, display);
      pos = end;
    });
    return result + renderText(text.slice(pos));
  }

  // Only for English answers. A slot may contain a cloze, or be inside one.
  // Keep complete clozes intact for the caller, including their hidden answers.
  function template(text, render) {
    const parts = /\{\{.*?\}\}|\[([^\[\]\n]+)\]/g;
    let result = "", pos = 0;
    for (const match of text.matchAll(parts)) {
      if (!match[1]) continue;
      result += render(text.slice(pos, match.index));
      result += '<span class="replace-slot">' + render(match[1].trim()) + '</span>';
      pos = match.index + match[0].length;
    }
    return result + render(text.slice(pos));
  }

  exports.StudyText = { blanks, plain, math, template };
})(typeof module === "object" && module.exports ? module.exports : window);
