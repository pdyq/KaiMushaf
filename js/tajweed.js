(function (global) {
  "use strict";

  const MAX_CACHE_ENTRIES = 600;
  const htmlCache = new Map();

  const BASE_LETTER_RE = /[\u0621-\u064A\u066E-\u066F\u0671-\u06D3\u06D5]/;
  const COMBINING_MARK_RE = /[\u064B-\u065F\u0670\u06D6-\u06ED\u08F0-\u08F2]/;
  const TANWEEN_RE = /[\u064B\u064C\u064D\u08F0\u08F1\u08F2]/;
  const VOWEL_OR_SHADDAH_RE = /[\u064E\u064F\u0650\u0651]/;
  const SUKUN_RE = /[\u0652\u06E1]/;

  const SUN_LETTERS = new Set([
    "\u062A", "\u062B", "\u062F", "\u0630", "\u0631", "\u0632", "\u0633",
    "\u0634", "\u0635", "\u0636", "\u0637", "\u0638", "\u0644", "\u0646"
  ]);

  const IKHFA_LETTERS = new Set([
    "\u062A", "\u062B", "\u062C", "\u062F", "\u0630", "\u0632", "\u0633",
    "\u0634", "\u0635", "\u0636", "\u0637", "\u0638", "\u0641", "\u0642", "\u0643"
  ]);

  const IDGHAM_GHUNNAH_LETTERS = new Set([
    "\u064A", "\u0649", "\u06CC", "\u0648", "\u0645", "\u0646"
  ]);

  const IDGHAM_NO_GHUNNAH_LETTERS = new Set([
    "\u0631", "\u0644"
  ]);

  const QALQALAH_LETTERS = new Set([
    "\u0642", "\u0637", "\u0628", "\u062C", "\u062F"
  ]);

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function mapExternalRuleToClass(rawRule) {
    const r = String(rawRule || "").toLowerCase();
    if (r.includes("ghunnah") || r === "g") return "tj-ghunnah";
    if (r.includes("ikhfa") || r === "f" || r === "c") return "tj-ikhfa";
    if (r.includes("iqlab") || r === "i") return "tj-iqlab";
    if (
      r.includes("idgham_wo") ||
      r.includes("silent") ||
      r.includes("ham_wasl") ||
      r.includes("laam_shams") ||
      r === "s" ||
      r === "u" ||
      r === "l"
    ) {
      return "tj-silent";
    }
    if (r.includes("idgham") || r === "a" || r === "w") return "tj-idgham";
    if (r.includes("qalqalah") || r === "q") return "tj-qalqalah";
    if (
      r.includes("madd_6") ||
      r.includes("madd_muttasil") ||
      r.includes("madd_munfasil") ||
      r === "m" ||
      r === "o"
    ) {
      return "tj-madd-6";
    }
    if (r.includes("madd") || r === "n" || r === "p") return "tj-madd-2";
    return "";
  }

  function convertTaggedMarkupToHtml(rawText) {
    if (rawText.includes("<tajweed")) {
      return rawText.replace(
        /<tajweed\s+class=["']?([^"'>\s]+)["']?[^>]*>([\s\S]*?)<\/tajweed>/gi,
        (_match, ruleName, inner) => {
          const cls = mapExternalRuleToClass(ruleName);
          const safeInner = escapeHtml(inner);
          return cls ? `<span class="${cls}">${safeInner}</span>` : safeInner;
        }
      );
    }

    if (/\[[a-z](?::\d+)?\[/i.test(rawText)) {
      let out = "";
      let lastIdx = 0;
      const bracketRe = /\[([a-z])(?::\d+)?\[([^\]]+)\]/gi;
      let m;
      while ((m = bracketRe.exec(rawText)) !== null) {
        if (m.index > lastIdx) {
          out += escapeHtml(rawText.slice(lastIdx, m.index));
        }
        const cls = mapExternalRuleToClass(m[1]);
        const safeInner = escapeHtml(m[2]);
        out += cls ? `<span class="${cls}">${safeInner}</span>` : safeInner;
        lastIdx = m.index + m[0].length;
      }
      if (lastIdx < rawText.length) {
        out += escapeHtml(rawText.slice(lastIdx));
      }
      return out;
    }

    return null;
  }

  function adaptTextForScript(text, scriptId) {
    const id = String(scriptId || "uthmani").toLowerCase();
    if (id.startsWith("indopak")) {
      return String(text)
        .replace(/\u0671/g, "\u0627")
        .replace(/\u06DF/g, "\u0652");
    }
    return String(text);
  }

  function classifyCluster(cluster, nextCluster) {
    const base = cluster.base;
    const marks = cluster.marks;

    // 1. Necessary / Obligatory Madd (4–6 counts)
    if (marks.indexOf("\u0653") !== -1 || marks.indexOf("\u06E4") !== -1) {
      return "tj-madd-6";
    }

    // 2. Permissible / 2-count Madd (Dagger Alif, Small Waw/Ya)
    if (
      marks.indexOf("\u0670") !== -1 ||
      marks.indexOf("\u06E5") !== -1 ||
      marks.indexOf("\u06E6") !== -1
    ) {
      return "tj-madd-2";
    }

    // 3. Silent Letters: Hamzat al-Wasl & Lam Shamsiyyah
    if (base === "\u0671") {
      return "tj-silent";
    }
    if (
      base === "\u0644" &&
      marks === "" &&
      nextCluster &&
      SUN_LETTERS.has(nextCluster.base) &&
      nextCluster.marks.indexOf("\u0651") !== -1
    ) {
      return "tj-silent";
    }

    // 4. Ghunnah on Noon or Meem with Shaddah
    if ((base === "\u0646" || base === "\u0645") && marks.indexOf("\u0651") !== -1) {
      return "tj-ghunnah";
    }

    // 5. Noon Sakinah or Tanween rules
    const hasTanween = TANWEEN_RE.test(marks);
    const isNoonSakinah =
      base === "\u0646" &&
      (SUKUN_RE.test(marks) || !VOWEL_OR_SHADDAH_RE.test(marks));

    if ((hasTanween || isNoonSakinah) && nextCluster) {
      const nextBase = nextCluster.base;
      if (
        marks.indexOf("\u06E2") !== -1 ||
        marks.indexOf("\u06ED") !== -1 ||
        nextBase === "\u0628"
      ) {
        return "tj-iqlab";
      }
      if (IDGHAM_GHUNNAH_LETTERS.has(nextBase)) {
        return "tj-idgham";
      }
      if (IDGHAM_NO_GHUNNAH_LETTERS.has(nextBase)) {
        return "tj-silent";
      }
      if (IKHFA_LETTERS.has(nextBase)) {
        return "tj-ikhfa";
      }
    }

    // 6. Meem Sakinah rules (Ikhfa Shafawi & Idgham Shafawi)
    const isMeemSakinah =
      base === "\u0645" &&
      (SUKUN_RE.test(marks) || !VOWEL_OR_SHADDAH_RE.test(marks));

    if (isMeemSakinah && nextCluster) {
      if (nextCluster.base === "\u0628") {
        return "tj-ikhfa";
      }
      if (nextCluster.base === "\u0645") {
        return "tj-idgham";
      }
    }

    // 7. Qalqalah (ق ط ب ج د with Sukun)
    if (QALQALAH_LETTERS.has(base) && SUKUN_RE.test(marks)) {
      return "tj-qalqalah";
    }

    return "";
  }

  function highlightUnicodeArabicTajweed(text) {
    const clusters = [];
    let i = 0;
    const len = text.length;

    while (i < len) {
      const ch = text[i];
      if (BASE_LETTER_RE.test(ch)) {
        const start = i;
        i++;
        let marks = "";
        while (i < len && COMBINING_MARK_RE.test(text[i])) {
          marks += text[i];
          i++;
        }
        clusters.push({
          base: ch,
          marks,
          start,
          end: i,
          ruleClass: ""
        });
      } else {
        i++;
      }
    }

    if (clusters.length === 0) {
      return escapeHtml(text);
    }

    for (let c = 0; c < clusters.length; c++) {
      const next = c + 1 < clusters.length ? clusters[c + 1] : null;
      clusters[c].ruleClass = classifyCluster(clusters[c], next);
    }

    for (let c = 1; c < clusters.length; c++) {
      const prev = clusters[c - 1];
      const curr = clusters[c];
      if (
        prev.end === curr.start &&
        prev.base === "\u0644" &&
        (curr.base === "\u0627" || curr.base === "\u0622") &&
        (curr.ruleClass === "tj-madd-6" || curr.ruleClass === "tj-madd-2") &&
        !prev.ruleClass
      ) {
        prev.ruleClass = curr.ruleClass;
      }
    }

    let html = "";
    let cursor = 0;
    let cIdx = 0;

    while (cIdx < clusters.length) {
      const cl = clusters[cIdx];
      if (cl.start > cursor) {
        html += escapeHtml(text.slice(cursor, cl.start));
      }

      if (!cl.ruleClass) {
        html += escapeHtml(text.slice(cl.start, cl.end));
        cursor = cl.end;
        cIdx++;
        continue;
      }

      let spanEnd = cl.end;
      const cls = cl.ruleClass;
      while (
        cIdx + 1 < clusters.length &&
        clusters[cIdx + 1].start === spanEnd &&
        clusters[cIdx + 1].ruleClass === cls
      ) {
        cIdx++;
        spanEnd = clusters[cIdx].end;
      }

      html += `<span class="${cls}">${escapeHtml(text.slice(cl.start, spanEnd))}</span>`;
      cursor = spanEnd;
      cIdx++;
    }

    if (cursor < len) {
      html += escapeHtml(text.slice(cursor));
    }

    return html;
  }

  function getActiveScriptId() {
    return (
      (document.documentElement && document.documentElement.getAttribute("data-script")) ||
      "uthmani"
    );
  }

  function resolveAyahSourceText(ayahOrText, scriptId) {
    if (!ayahOrText) return "";
    if (typeof ayahOrText === "string") {
      return ayahOrText;
    }

    const id = String(scriptId || getActiveScriptId()).toLowerCase();
    if (id === "indopak-tajweed" && ayahOrText.textIndopakTajweed) {
      return ayahOrText.textIndopakTajweed;
    }
    if (id.startsWith("indopak") && ayahOrText.textIndopak) {
      return ayahOrText.textIndopak;
    }
    if (id === "uthmani-tajweed" && ayahOrText.textTajweed) {
      return ayahOrText.textTajweed;
    }
    if (ayahOrText.textUthmani) {
      return ayahOrText.textUthmani;
    }
    return ayahOrText.text || "";
  }

  function renderAyahHtml(ayahOrText, scriptId = getActiveScriptId()) {
    const resolvedScript = String(scriptId || "uthmani").toLowerCase();
    const raw = resolveAyahSourceText(ayahOrText, resolvedScript);
    if (!raw) return "";

    const cacheKey = `${resolvedScript}:${raw}`;
    const cached = htmlCache.get(cacheKey);
    if (cached !== undefined) {
      return cached;
    }

    const useTajweed = resolvedScript.endsWith("-tajweed");
    let resultHtml;

    const convertedMarkup = convertTaggedMarkupToHtml(raw);
    if (convertedMarkup !== null) {
      resultHtml = convertedMarkup;
    } else {
      const adapted = adaptTextForScript(raw, resolvedScript);
      resultHtml = useTajweed
        ? highlightUnicodeArabicTajweed(adapted)
        : escapeHtml(adapted);
    }

    if (htmlCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = htmlCache.keys().next().value;
      htmlCache.delete(oldestKey);
    }
    htmlCache.set(cacheKey, resultHtml);

    return resultHtml;
  }

  global.MushafScriptHelper = Object.freeze({
    getActiveScriptId,
    adaptTextForScript,
    renderAyahHtml
  });
})(window);