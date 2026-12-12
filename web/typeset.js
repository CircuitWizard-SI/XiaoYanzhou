// Keep the original strings for search, note anchors and backup migration.
// Expand the handouts' unmarked notation only when typesetting it.
(function (root) {
  "use strict";
  const shorthand = {
    "x→0⁺": "x\\to 0^+", "eˣ−1": "e^x-1", "ln(1+x)": "\\ln(1+x)",
    "arctan x": "\\arctan x", "arcsin x": "\\arcsin x", "sin x": "\\sin x",
    "tan x": "\\tan x", "cos x": "\\cos x", "r=a sin 3θ": "r=a\\sin 3\\theta",
    "r²=a² cos 2θ": "r^2=a^2\\cos 2\\theta", "D₁": "D_1", "D₂": "D_2",
    "Ax+By+C=0": "Ax+By+C=0", "n−1": "n-1", "r(B)": "r(B)", "r(A)": "r(A)",
    "Ax=0": "Ax=0", "Bx=0": "Bx=0", "ax₁+bx₂=e": "ax_1+bx_2=e",
    "cx₁+dx₂=f": "cx_1+dx_2=f", "0⁺": "0^+", "Bf": "B_f", "Qf": "Q_f",
    "H(s)=(b₁s+b₀)/(s²+a₁s+a₀)": "H(s)=\\frac{b_1s+b_0}{s^2+a_1s+a_0}",
    "H(s)": "H(s)", "tan(βl)=2−√3": "\\tan(\\beta l)=2-\\sqrt{3}",
    "f=10⁸ Hz": "f=10^8\\,\\mathrm{Hz}", "v=3×10⁸ m/s": "v=3\\times 10^8\\,\\mathrm{m/s}",
    "sL": "sL", "1/(sC)": "\\frac{1}{sC}", "Z₂": "Z_2", "Δ": "\\Delta",
    "A→B": "A\\to B", "c : v": "c:v", "AB": "AB", "BA": "BA",
    "×": "\\times", "→": "\\to", "⇒": "\\Rightarrow", "≈": "\\approx", "≤": "\\le", "≥": "\\ge",
  };
  const escaped = Object.keys(shorthand).sort((a,b) => b.length - a.length)
    .map(key => key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const token = new RegExp(escaped.join("|") + "|[A-Z][>=][A-Z]|[0-9]+(?:\\.[0-9]+)?%|[a-zA-Z]+(?:[’'][a-zA-Z]+)*", "g");
  const macros = { "\\dd": "\\,\\mathrm{d}", "\\e": "\\mathrm{e}", "\\jj": "\\mathrm{j}", "\\R": "\\mathbb{R}" };
  const cache = new Map();
  const escape = text => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  function formula(tex, display, word = false) {
    const source = display && /\\(?:frac|dfrac|sum|int|iint|oint|lim|prod|begin)/.test(tex)
      ? "\\displaystyle " + tex : tex;
    const key = (word ? "word:" : "math:") + source;
    if (cache.has(key)) return cache.get(key);
    const markup = root.katex.renderToString(source, {
      throwOnError: true, strict: "error", trust: false, maxSize: 20, maxExpand: 1000,
      macros: { ...macros }, output: word ? "html" : "htmlAndMathml",
    });
    const html = '<span class="' + (word ? "tex-word" : "katex-wrap") + '">' + markup + "</span>";
    if (cache.size >= 800) cache.delete(cache.keys().next().value);
    cache.set(key, html);
    return html;
  }

  function render(value, display = false, highlight = null) {
    const mark = (raw, html) => highlight && raw.search(highlight) !== -1 ? '<mark class="hl">' + html + "</mark>" : html;
    const plain = s => highlight ? s.split(highlight).map(t => mark(t, escape(t))).join("") : escape(s);
    function text(segment) {
      let start = 0, out = "";
      for (const match of segment.matchAll(token)) {
        const raw = match[0];
        const word = /^[a-zA-Z]+(?:[’'][a-zA-Z]+)*$/.test(raw) && !Object.prototype.hasOwnProperty.call(shorthand, raw) && (raw.length > 1 || /^[aI]$/.test(raw));
        const tex = Object.prototype.hasOwnProperty.call(shorthand, raw) ? shorthand[raw]
          : word ? "\\text{" + raw + "}" : raw.replace("%", "\\%");
        out += plain(segment.slice(start, match.index)) + mark(raw, formula(tex, false, word));
        start = match.index + raw.length;
      }
      return out + plain(segment.slice(start));
    }
    return root.StudyText.math(String(value || ""), segment => segment.split("**").map((part, i) =>
      i % 2 ? '<strong class="cue">' + text(part) + "</strong>" : text(part)).join(""),
      (tex, block) => {
        try { return mark(tex, formula(tex, display || block)); }
        catch (error) {
          // An invalid expression in a personal note must not disable the view.
          console.warn("Invalid LaTeX", error.message);
          return '<span class="tex-error">公式格式有误</span>';
        }
      });
  }
  root.Typeset = { render };
})(window);
