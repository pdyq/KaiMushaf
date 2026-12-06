(function (global) {
  "use strict";

  const formatAyahEnd =
    global.MushafUtils && typeof global.MushafUtils.formatAyahEnd === "function"
      ? global.MushafUtils.formatAyahEnd
      : function fallbackFormatAyahEnd(num, prefix = "") {
          return `${prefix}${num}`;
        };

  const formatSurahCalligraphyCode =
    global.MushafUtils && typeof global.MushafUtils.formatSurahCalligraphyCode === "function"
      ? global.MushafUtils.formatSurahCalligraphyCode
      : function fallbackFormatSurahCalligraphyCode(surahNumber) {
          const num = Math.max(1, Math.min(114, Number(surahNumber) || 1));
          return `surah${String(num).padStart(3, "0")}`;
        };

  const BISMILLAH_TEXT = "بِسۡمِ ٱللَّهِ ٱلرَّحۡمَـٰنِ ٱلرَّحِيمِ";
  const DIACRITICS_REGEX = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g;
  const PAGE_CACHE_LIMIT = 64;
  const SCREEN_CACHE_LIMIT = 6;

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function setLru(map, key, value, limit) {
    if (map.has(key)) {
      map.delete(key);
    }
    map.set(key, value);
    while (map.size > limit) {
      map.delete(map.keys().next().value);
    }
  }

  function getLru(map, key) {
    if (!map.has(key)) return undefined;
    const value = map.get(key);
    map.delete(key);
    map.set(key, value);
    return value;
  }

  function getActiveScriptId() {
    return (
      (global.MushafScriptHelper &&
        typeof global.MushafScriptHelper.getActiveScriptId === "function" &&
        global.MushafScriptHelper.getActiveScriptId()) ||
      (document.documentElement &&
        document.documentElement.getAttribute("data-script")) ||
      "uthmani"
    );
  }

  function getBaseScriptId(scriptId = getActiveScriptId()) {
    return String(scriptId || "uthmani").toLowerCase().startsWith("indopak")
      ? "indopak"
      : "uthmani";
  }

  function renderScriptHtml(ayahOrText, scriptId) {
    if (
      global.MushafScriptHelper &&
      typeof global.MushafScriptHelper.renderAyahHtml === "function"
    ) {
      return global.MushafScriptHelper.renderAyahHtml(ayahOrText, scriptId);
    }
    const raw =
      typeof ayahOrText === "string"
        ? ayahOrText
        : (ayahOrText && (ayahOrText.text || ayahOrText.textUthmani)) || "";
    return escapeHtml(raw);
  }

  function adaptTextForScript(text, scriptId) {
    if (
      global.MushafScriptHelper &&
      typeof global.MushafScriptHelper.adaptTextForScript === "function"
    ) {
      return global.MushafScriptHelper.adaptTextForScript(text, scriptId);
    }
    return String(text || "");
  }

  class MushafLayoutEngine {
    constructor(packManager) {
      this.packManager = packManager;

      this.pageLayoutCache = new Map();
      this.pageTokensCache = new Map();
      this.screenFragmentCache = new Map();
      this.serializedLayouts = {};
      this.serializedOrder = [];
      this.preReadySerializedKeys = new Set();
      this.fontsReady = false;
      this.layoutCacheDirty = false;
      this.layoutSaveTimer = null;
      this.cachedViewportHeight = 272;

      this.elMeasure = document.createElement("div");
      this.elMeasure.className = "mushaf-page-content mushaf-measure-box";
      this.elMeasure.setAttribute("dir", "rtl");
      this.elMeasure.setAttribute("aria-hidden", "true");
      this.elMeasure.style.position = "fixed";
      this.elMeasure.style.top = "-9999px";
      this.elMeasure.style.left = "-9999px";
      this.elMeasure.style.width = "230px";
      document.body.appendChild(this.elMeasure);

      this.fontConfig = {
        fatihahMaxPx: 20.5,
        singleMaxPx: 19.5,
        singleMinPx: 16.5,
        twoSplitMaxPx: 18.8,
        twoSplitMinPx: 15.0,
        threeSplitMaxPx: 18.2,
        threeSplitMinPx: 13.0
      };
    }

    measureViewportMaxHeight(mushafViewEl) {
      const styles = global.getComputedStyle(mushafViewEl);
      const h =
        mushafViewEl.clientHeight -
        parseFloat(styles.paddingTop) -
        parseFloat(styles.paddingBottom);
      this.cachedViewportHeight = h > 0 ? h : 272;
      return this.cachedViewportHeight;
    }

    getViewportMaxHeight() {
      return this.cachedViewportHeight;
    }

    getViewportSignature() {
      return `${getBaseScriptId()}:230x${this.getViewportMaxHeight()}_v5`;
    }

    loadSerializedCache() {
      if (global.LayoutCacheStorage) {
        this.serializedLayouts = global.LayoutCacheStorage.loadAll(
          this.packManager.activePack.id,
          this.getViewportSignature()
        );
      } else {
        this.serializedLayouts = {};
      }
      this.serializedOrder = Object.keys(this.serializedLayouts).map(Number);
      while (this.serializedOrder.length > PAGE_CACHE_LIMIT) {
        const oldest = this.serializedOrder.shift();
        delete this.serializedLayouts[oldest];
      }
    }

    clearMemoryCache(clearSerialized = false) {
      this.pageLayoutCache.clear();
      this.pageTokensCache.clear();
      this.screenFragmentCache.clear();
      if (clearSerialized) {
        this.serializedLayouts = {};
        this.serializedOrder = [];
        this.preReadySerializedKeys.clear();
        this.loadSerializedCache();
      }
    }

    markFontsReady() {
      this.fontsReady = true;
      this.pageLayoutCache.clear();
      this.pageTokensCache.clear();
      this.screenFragmentCache.clear();
      if (this.preReadySerializedKeys.size > 0) {
        this.preReadySerializedKeys.forEach((pageIndex) => {
          delete this.serializedLayouts[pageIndex];
          const idx = this.serializedOrder.indexOf(Number(pageIndex));
          if (idx !== -1) this.serializedOrder.splice(idx, 1);
        });
        this.preReadySerializedKeys.clear();
        this.scheduleLayoutCacheSave();
      }
    }

    addSerializedLayout(pageIndex, data) {
      this.serializedLayouts[pageIndex] = data;
      const existing = this.serializedOrder.indexOf(pageIndex);
      if (existing !== -1) {
        this.serializedOrder.splice(existing, 1);
      }
      this.serializedOrder.push(pageIndex);
      while (this.serializedOrder.length > PAGE_CACHE_LIMIT) {
        const oldest = this.serializedOrder.shift();
        delete this.serializedLayouts[oldest];
      }
      if (!this.fontsReady) {
        this.preReadySerializedKeys.add(pageIndex);
        return;
      }
      this.scheduleLayoutCacheSave();
    }

    getCachedScreenFragment(key) {
      const fragment = getLru(this.screenFragmentCache, key);
      return fragment ? fragment.cloneNode(true) : null;
    }

    hasCachedScreenFragment(key) {
      return this.screenFragmentCache.has(key);
    }

    cacheScreenFragment(key, fragment) {
      setLru(
        this.screenFragmentCache,
        key,
        fragment.cloneNode(true),
        SCREEN_CACHE_LIMIT
      );
    }

    hasLayout(pageIndex) {
      return this.pageLayoutCache.has(pageIndex);
    }

    flushLayoutCacheNow() {
      if (this.layoutSaveTimer) {
        clearTimeout(this.layoutSaveTimer);
        this.layoutSaveTimer = null;
      }
      if (!this.layoutCacheDirty || !this.fontsReady || !global.LayoutCacheStorage) {
        return;
      }
      this.layoutCacheDirty = false;
      global.LayoutCacheStorage.saveAll(
        this.packManager.activePack.id,
        this.getViewportSignature(),
        this.serializedLayouts
      );
    }

    scheduleLayoutCacheSave() {
      if (!this.fontsReady) return;
      this.layoutCacheDirty = true;
      if (this.layoutSaveTimer) {
        clearTimeout(this.layoutSaveTimer);
      }
      this.layoutSaveTimer = setTimeout(() => {
        this.flushLayoutCacheNow();
      }, 5000);
    }

    // --- Tokenization & Height Estimation ---

    getPageTokens(pageIndex) {
      const cachedTokens = getLru(this.pageTokensCache, pageIndex);
      if (cachedTokens) {
        return cachedTokens;
      }

      const page = this.packManager.getPage(pageIndex);
      const tokens = [];

      page.ayahs.forEach((ayahObj, ayahIndex) => {
        const words = ayahObj.text.trim().split(/\s+/);
        words.forEach((word, wIdx) => {
          const baseChars = word.replace(DIACRITICS_REGEX, "").length || 1;
          const isEnd = wIdx === words.length - 1;
          tokens.push({
            pageIndex,
            pageNumber: page.pageNumber,
            ayahIndex,
            ayahObj,
            word,
            baseUnits: baseChars + (isEnd ? 2.4 : 0) + 1.0,
            tokenIndex: tokens.length,
            hasSurahHeader: wIdx === 0 && Boolean(ayahObj.isSurahStart),
            showAyahEnd: isEnd
          });
        });
      });

      setLru(this.pageTokensCache, pageIndex, tokens, PAGE_CACHE_LIMIT);
      return tokens;
    }

    estimateTokensHeight(tokens, fontSizePx) {
      if (!tokens || tokens.length === 0) return 0;
      const charsPerLine = Math.max(12, 230 / (fontSizePx * 0.51));
      const lineHeightPx = fontSizePx * 1.5;

      let totalHeight = 0;
      let currentLineUnits = 0;
      let lineCount = 0;

      for (let i = 0; i < tokens.length; i++) {
        const tok = tokens[i];
        if (tok.hasSurahHeader) {
          if (currentLineUnits > 0) {
            lineCount += 1;
            currentLineUnits = 0;
          }
          totalHeight += tok.ayahObj.showBismillah ? 46 : 25;
        }

        if (currentLineUnits + tok.baseUnits > charsPerLine && currentLineUnits > 0) {
          lineCount += 1;
          currentLineUnits = tok.baseUnits;
        } else {
          currentLineUnits += tok.baseUnits;
        }
      }

      if (currentLineUnits > 0) {
        lineCount += 1;
      }

      return totalHeight + lineCount * lineHeightPx;
    }

    tokensToSegments(tokens) {
      const segments = [];
      tokens.forEach((tok) => {
        const last = segments[segments.length - 1];
        if (
          last &&
          last.pageIndex === tok.pageIndex &&
          last.ayahIndex === tok.ayahIndex
        ) {
          last.text += ` ${tok.word}`;
          last.showAyahEnd = tok.showAyahEnd;
        } else {
          segments.push({
            pageIndex: tok.pageIndex,
            pageNumber: tok.pageNumber,
            ayahIndex: tok.ayahIndex,
            ayahObj: tok.ayahObj,
            text: tok.word,
            hasSurahHeader: tok.hasSurahHeader,
            showAyahEnd: tok.showAyahEnd
          });
        }
      });
      return segments;
    }

    tokensToRanges(tokens) {
      const ranges = [];
      tokens.forEach((tok) => {
        const last = ranges[ranges.length - 1];
        if (last && last[0] === tok.pageIndex && last[2] === tok.tokenIndex) {
          last[2] = tok.tokenIndex + 1;
        } else {
          ranges.push([tok.pageIndex, tok.tokenIndex, tok.tokenIndex + 1]);
        }
      });
      return ranges;
    }

    rangesToSegments(ranges) {
      const tokens = [];
      ranges.forEach(([pIdx, startTok, endTok]) => {
        const pageToks = this.getPageTokens(pIdx);
        for (let i = startTok; i < endTok; i++) {
          tokens.push(pageToks[i]);
        }
      });
      return this.tokensToSegments(tokens);
    }

    createAyahMarkerElement(ayahNumber) {
      const ayahPrefix = this.packManager.activePack.ayahEndPrefix ?? "";
      const marker = document.createElement("span");
      marker.className = "ayah-marker";
      const formatted = formatAyahEnd(ayahNumber, ayahPrefix);

      if (ayahNumber >= 100) {
        const digitsOnly = formatted.replace(/\u06DD/g, "");
        marker.classList.add("three-digit");
        marker.setAttribute("data-num", digitsOnly);
        marker.textContent = "\u06DD";
      } else {
        marker.textContent = formatted;
      }

      return marker;
    }

    buildSegmentsFragment(
      segments,
      activePageIndex,
      activeAyahIndex,
      probeLastLine = false,
      scriptId = getActiveScriptId(),
      renderHtml = true
    ) {
      const frag = document.createDocumentFragment();
      let totalWords = 0;
      const segWordsList = probeLastLine
        ? segments.map((s) => {
            const w = adaptTextForScript(s.text, scriptId).trim().split(/\s+/);
            totalWords += w.length;
            return w;
          })
        : null;

      let globalWordIdx = 0;

      segments.forEach((seg, segIdx) => {
        const ayahObj = seg.ayahObj;

        if (seg.hasSurahHeader) {
          const headerBlock = document.createElement("div");
          headerBlock.className = "surah-header-block";

          const titleBanner = document.createElement("div");
          titleBanner.className = "surah-title-banner";

          const titleCenter = document.createElement("span");
          titleCenter.className = "surah-banner-title surah-calligraphy";
          titleCenter.textContent = formatSurahCalligraphyCode(ayahObj.surah);

          titleBanner.appendChild(titleCenter);
          headerBlock.appendChild(titleBanner);

          if (ayahObj.showBismillah) {
            const bismillah = document.createElement("div");
            bismillah.className = "bismillah-line";
            bismillah.innerHTML = renderScriptHtml(BISMILLAH_TEXT, scriptId);
            headerBlock.appendChild(bismillah);
          }

          frag.appendChild(headerBlock);
        }

        const span = document.createElement("span");
        span.className = "ayah-span";
        span.setAttribute("data-page-idx", String(seg.pageIndex));
        span.setAttribute("data-ayah-idx", String(seg.ayahIndex));
        if (seg.pageIndex === activePageIndex && seg.ayahIndex === activeAyahIndex) {
          span.classList.add("highlighted");
        }

        if (probeLastLine) {
          const words = segWordsList[segIdx];
          let plainBuffer = "";

          const flushBuffer = () => {
            if (plainBuffer) {
              span.appendChild(document.createTextNode(plainBuffer));
              plainBuffer = "";
            }
          };

          words.forEach((word, wIdx) => {
            const isFirst = globalWordIdx === 0;
            const isPenult = globalWordIdx === totalWords - 2;
            const isLast = globalWordIdx === totalWords - 1;
            const isSegEnd = wIdx === words.length - 1;

            if (isFirst || isPenult || isLast) {
              flushBuffer();
              const probe = document.createElement("span");
              const classes = [];
              if (isFirst) classes.push("probe-first");
              if (isPenult) classes.push("probe-penult");
              if (isLast) classes.push("probe-last");
              probe.className = classes.join(" ");

              if (isSegEnd && seg.showAyahEnd) {
                probe.appendChild(document.createTextNode(`${word}\u00A0`));
                probe.appendChild(this.createAyahMarkerElement(ayahObj.ayah));
              } else {
                probe.textContent = word;
              }
              span.appendChild(probe);
              span.appendChild(document.createTextNode(" "));
            } else if (isSegEnd && seg.showAyahEnd) {
              flushBuffer();
              span.appendChild(document.createTextNode(`${word}\u00A0`));
              span.appendChild(this.createAyahMarkerElement(ayahObj.ayah));
              span.appendChild(document.createTextNode(" "));
            } else {
              plainBuffer += `${word} `;
            }

            globalWordIdx += 1;
          });

          flushBuffer();
        } else {
          const sourceForSegment =
            seg.text === ayahObj.text ? ayahObj : seg.text;
          if (renderHtml) {
            if (seg.showAyahEnd) {
              span.innerHTML = `${renderScriptHtml(sourceForSegment, scriptId)}\u00A0`;
              span.appendChild(this.createAyahMarkerElement(ayahObj.ayah));
              span.appendChild(document.createTextNode(" "));
            } else {
              span.innerHTML = `${renderScriptHtml(sourceForSegment, scriptId)} `;
            }
          } else {
            const plainText = adaptTextForScript(seg.text, scriptId);
            if (seg.showAyahEnd) {
              span.appendChild(document.createTextNode(`${plainText}\u00A0`));
              span.appendChild(this.createAyahMarkerElement(ayahObj.ayah));
              span.appendChild(document.createTextNode(" "));
            } else {
              span.appendChild(document.createTextNode(`${plainText} `));
            }
          }
        }

        frag.appendChild(span);
      });

      return frag;
    }

    measureSegmentsHeight(segments, fontSizePx) {
      this.elMeasure.style.fontSize = `${fontSizePx}px`;
      this.elMeasure.innerHTML = "";
      this.elMeasure.appendChild(
        this.buildSegmentsFragment(
          segments,
          -1,
          -1,
          false,
          getActiveScriptId(),
          false
        )
      );
      return this.elMeasure.scrollHeight;
    }

    hasSingleWordLastLine(tokens, fontSizePx) {
      if (!tokens || tokens.length < 2) return false;
      const segs = this.tokensToSegments(tokens);
      this.elMeasure.style.fontSize = `${fontSizePx}px`;
      this.elMeasure.innerHTML = "";
      this.elMeasure.appendChild(this.buildSegmentsFragment(segs, -1, -1, true));

      const firstEl = this.elMeasure.querySelector(".probe-first");
      const lastEl = this.elMeasure.querySelector(".probe-last");
      if (!firstEl || !lastEl) return false;

      const penultEl = this.elMeasure.querySelector(".probe-penult") || firstEl;
      const hasMultipleLines = Math.abs(lastEl.offsetTop - firstEl.offsetTop) > 4;
      const lastWordAloneOnLine = Math.abs(lastEl.offsetTop - penultEl.offsetTop) > 4;

      return hasMultipleLines && lastWordAloneOnLine;
    }

    resolveScreenFontWithoutWidow(tokens, baseFontSizePx, minAllowedPx = 12.8) {
      if (!this.hasSingleWordLastLine(tokens, baseFontSizePx)) {
        return baseFontSizePx;
      }

      for (let step = 1; step <= 8; step++) {
        const candidatePx = Number((baseFontSizePx - step * 0.2).toFixed(2));
        if (candidatePx < minAllowedPx) break;
        if (!this.hasSingleWordLastLine(tokens, candidatePx)) {
          return candidatePx;
        }
      }

      return baseFontSizePx;
    }

    // --- Fast Hybrid Sub-Page Splitting ---

    computeFastWordCuts(tokens, targetCount, fontSizePx) {
      const totalEst = this.estimateTokensHeight(tokens, fontSizePx);
      const cuts = [0];

      for (let k = 1; k < targetCount; k++) {
        const targetEst = (totalEst * k) / targetCount;
        let low = cuts[k - 1] + 6;
        let high = tokens.length - (targetCount - k) * 6;
        if (low > high) return null;

        let bestIdx = low;
        let bestDiff = Infinity;
        while (low <= high) {
          const mid = Math.floor((low + high) / 2);
          const est = this.estimateTokensHeight(tokens.slice(0, mid), fontSizePx);
          const diff = Math.abs(est - targetEst);
          if (diff < bestDiff) {
            bestDiff = diff;
            bestIdx = mid;
          }
          if (est < targetEst) low = mid + 1;
          else high = mid - 1;
        }
        cuts.push(bestIdx);
      }

      cuts.push(tokens.length);
      return cuts;
    }

    tryVerifyAndFixSplit(tokens, targetCount, fontSizePx, maxHeight) {
      if (tokens.length < targetCount * 6) return null;

      const cuts = this.computeFastWordCuts(tokens, targetCount, fontSizePx);
      if (!cuts) return null;

      for (let i = 1; i < targetCount; i++) {
        const cut = cuts[i];
        for (let delta = 0; delta <= 6; delta++) {
          if (cut - delta > cuts[i - 1] + 5 && tokens[cut - delta - 1].showAyahEnd) {
            cuts[i] = cut - delta;
            break;
          }
          if (cut + delta < cuts[i + 1] - 5 && tokens[cut + delta - 1].showAyahEnd) {
            cuts[i] = cut + delta;
            break;
          }
        }
      }

      for (let pass = 0; pass < 2; pass++) {
        let adjusted = false;
        for (let i = 0; i < targetCount; i++) {
          const slice = tokens.slice(cuts[i], cuts[i + 1]);
          const h = this.measureSegmentsHeight(this.tokensToSegments(slice), fontSizePx);
          if (h > maxHeight) {
            const excessWords = Math.max(1, Math.ceil(((h - maxHeight) / h) * slice.length));
            if (i < targetCount - 1 && cuts[i + 1] - excessWords - cuts[i] >= 6) {
              cuts[i + 1] -= excessWords;
              adjusted = true;
            } else if (i > 0 && cuts[i] + excessWords <= cuts[i + 1] - 6) {
              cuts[i] += excessWords;
              adjusted = true;
            } else {
              return null;
            }
          }
        }
        if (!adjusted) break;
      }

      for (let i = 1; i < targetCount; i++) {
        const slice = tokens.slice(cuts[i - 1], cuts[i]);
        if (this.hasSingleWordLastLine(slice, fontSizePx)) {
          for (const shift of [-1, 1, -2, 2]) {
            const newCut = cuts[i] + shift;
            if (newCut - cuts[i - 1] < 6 || cuts[i + 1] - newCut < 6) continue;
            const candA = tokens.slice(cuts[i - 1], newCut);
            const candB = tokens.slice(newCut, cuts[i + 1]);
            if (
              !this.hasSingleWordLastLine(candA, fontSizePx) &&
              this.measureSegmentsHeight(this.tokensToSegments(candA), fontSizePx) <= maxHeight &&
              this.measureSegmentsHeight(this.tokensToSegments(candB), fontSizePx) <= maxHeight
            ) {
              cuts[i] = newCut;
              break;
            }
          }
        }
      }

      const chunks = [];
      for (let i = 0; i < targetCount; i++) {
        const slice = tokens.slice(cuts[i], cuts[i + 1]);
        const h = this.measureSegmentsHeight(this.tokensToSegments(slice), fontSizePx);
        if (h > maxHeight || this.hasSingleWordLastLine(slice, fontSizePx)) {
          return null;
        }
        chunks.push(slice);
      }

      return chunks;
    }

    findBestFontForTokens(tokens, targetCount, minPx, maxPx, maxHeight) {
      let estFont = minPx;
      let low = minPx;
      let high = maxPx;
      for (let i = 0; i < 6; i++) {
        const mid = Number(((low + high) / 2).toFixed(2));
        if (this.estimateTokensHeight(tokens, mid) <= maxHeight * targetCount * 0.9) {
          estFont = mid;
          low = mid + 0.1;
        } else {
          high = mid - 0.1;
        }
      }

      const candidates = [
        Math.min(maxPx, Number((estFont + 0.35).toFixed(2))),
        estFont
      ];
      for (
        let px = Number((estFont - 0.35).toFixed(2));
        px >= minPx;
        px = Number((px - 0.35).toFixed(2))
      ) {
        candidates.push(px);
      }
      if (candidates[candidates.length - 1] !== minPx) {
        candidates.push(minPx);
      }

      for (let i = 0; i < candidates.length; i++) {
        const fontPx = candidates[i];
        const chunks = this.tryVerifyAndFixSplit(tokens, targetCount, fontPx, maxHeight);
        if (chunks) {
          return { fontSizePx: fontPx, tokenChunks: chunks };
        }
      }

      return null;
    }

    computeNextPageBridge(lastChunkTokens, fontSizePx, maxHeight, nextPageIndex) {
      const totalPages = this.packManager.getPageCount();
      if (nextPageIndex >= totalPages) return null;

      const baseH = this.measureSegmentsHeight(
        this.tokensToSegments(lastChunkTokens),
        fontSizePx
      );
      if (maxHeight - baseH < 28) return null;

      const nextTokens = this.getPageTokens(nextPageIndex);
      if (nextTokens.length === 0) return null;
      if (nextTokens[0].hasSurahHeader) return null;

      const minBorrow = nextTokens[0].hasSurahHeader
        ? Math.min(4, nextTokens.length)
        : Math.min(3, nextTokens.length);

      let low = minBorrow;
      let high = nextTokens.length;
      let bestK = 0;

      while (low <= high) {
        const mid = Math.floor((low + high) / 2);
        const combinedSegs = this.tokensToSegments(
          lastChunkTokens.concat(nextTokens.slice(0, mid))
        );
        if (this.measureSegmentsHeight(combinedSegs, fontSizePx) <= maxHeight) {
          bestK = mid;
          low = mid + 1;
        } else {
          high = mid - 1;
        }
      }

      while (bestK >= minBorrow) {
        const leavesTinyNextStart =
          bestK < nextTokens.length && nextTokens.length - bestK < 4;
        const createsWidow = this.hasSingleWordLastLine(
          lastChunkTokens.concat(nextTokens.slice(0, bestK)),
          fontSizePx
        );
        if (!leavesTinyNextStart && !createsWidow) {
          break;
        }
        bestK -= 1;
      }

      if (bestK < minBorrow) return null;

      return {
        borrowedTokens: nextTokens.slice(0, bestK),
        nextEntryState: {
          skipTokens: bestK,
          firstSubPageNum: 2
        }
      };
    }

    tryHydrateFromSerializedCache(pageIndex, expectedEntryState) {
      const raw = this.serializedLayouts[pageIndex];
      if (!raw || !Array.isArray(raw.e) || !Array.isArray(raw.n) || !Array.isArray(raw.s)) {
        return null;
      }
      if (
        expectedEntryState &&
        (raw.e[0] !== expectedEntryState.skipTokens ||
          raw.e[1] !== expectedEntryState.firstSubPageNum)
      ) {
        return null;
      }

      try {
        const screens = raw.s.map((item) => ({
          fontSizePx: item.f,
          pageLabel: item.l,
          subPageByPageNumber: item.m,
          segments: this.rangesToSegments(item.r)
        }));

        const layout = {
          screens,
          nextEntryState: {
            skipTokens: raw.n[0],
            firstSubPageNum: raw.n[1]
          }
        };
        setLru(this.pageLayoutCache, pageIndex, layout, PAGE_CACHE_LIMIT);
        return layout;
      } catch (_err) {
        return null;
      }
    }

    pageStartsSurah(pageIndex) {
      const page = this.packManager.getPage(pageIndex);
      return Boolean(page && page.ayahs[0] && page.ayahs[0].isSurahStart);
    }

    getPageLayout(pageIndex) {
      const cached = getLru(this.pageLayoutCache, pageIndex);
      if (cached) {
        return cached;
      }

      if (
        pageIndex > 0 &&
        !this.pageStartsSurah(pageIndex) &&
        !this.pageLayoutCache.has(pageIndex - 1)
      ) {
        const hydrated = this.tryHydrateFromSerializedCache(pageIndex, null);
        if (hydrated) {
          return hydrated;
        }
        this.computeSinglePageLayout(pageIndex - 1);
      }

      return this.computeSinglePageLayout(pageIndex);
    }

    computeSinglePageLayout(pageIndex) {
      const cached = getLru(this.pageLayoutCache, pageIndex);
      if (cached) {
        return cached;
      }

      const page = this.packManager.getPage(pageIndex);
      const isFatihahPage = page.pageNumber === 1;
      const pageStartsSurah = this.pageStartsSurah(pageIndex);

      const entryState =
        !isFatihahPage &&
        !pageStartsSurah &&
        pageIndex > 0 &&
        this.pageLayoutCache.has(pageIndex - 1)
          ? this.pageLayoutCache.get(pageIndex - 1).nextEntryState
          : { skipTokens: 0, firstSubPageNum: 1 };

      const hydrated = this.tryHydrateFromSerializedCache(pageIndex, entryState);
      if (hydrated) {
        return hydrated;
      }

      const allTokens = this.getPageTokens(pageIndex);
      const remainingTokens = allTokens.slice(entryState.skipTokens);

      if (remainingTokens.length === 0) {
        const emptyLayout = {
          screens: [],
          nextEntryState: { skipTokens: 0, firstSubPageNum: 1 }
        };
        setLru(this.pageLayoutCache, pageIndex, emptyLayout, PAGE_CACHE_LIMIT);
        this.addSerializedLayout(pageIndex, {
          e: [entryState.skipTokens, entryState.firstSubPageNum],
          n: [0, 1],
          s: []
        });
        return emptyLayout;
      }

      const maxHeight = this.getViewportMaxHeight();
      const remainingSegs = this.tokensToSegments(remainingTokens);
      let chosen = null;

      if (isFatihahPage) {
        let bestPx = this.fontConfig.singleMinPx;
        for (
          let px = this.fontConfig.fatihahMaxPx;
          px >= 14.0;
          px = Number((px - 0.35).toFixed(2))
        ) {
          if (this.measureSegmentsHeight(remainingSegs, px) <= maxHeight) {
            bestPx = px;
            break;
          }
        }
        chosen = { fontSizePx: bestPx, tokenChunks: [remainingTokens] };
      }

      if (
        !chosen &&
        this.measureSegmentsHeight(remainingSegs, this.fontConfig.singleMinPx) <= maxHeight
      ) {
        let bestPx = this.fontConfig.singleMinPx;
        for (
          let px = this.fontConfig.singleMaxPx;
          px >= this.fontConfig.singleMinPx;
          px = Number((px - 0.35).toFixed(2))
        ) {
          if (
            this.measureSegmentsHeight(remainingSegs, px) <= maxHeight &&
            !this.hasSingleWordLastLine(remainingTokens, px)
          ) {
            bestPx = px;
            break;
          }
        }
        chosen = { fontSizePx: bestPx, tokenChunks: [remainingTokens] };
      }

      if (!chosen) {
        chosen = this.findBestFontForTokens(
          remainingTokens,
          2,
          this.fontConfig.twoSplitMinPx,
          this.fontConfig.twoSplitMaxPx,
          maxHeight
        );
      }

      if (!chosen) {
        chosen = this.findBestFontForTokens(
          remainingTokens,
          3,
          this.fontConfig.threeSplitMinPx,
          this.fontConfig.threeSplitMaxPx,
          maxHeight
        );
      }

      if (!chosen) {
        const fallbackCuts = this.computeFastWordCuts(
          remainingTokens,
          3,
          this.fontConfig.threeSplitMinPx
        );
        const fallbackChunks = fallbackCuts
          ? [
              remainingTokens.slice(fallbackCuts[0], fallbackCuts[1]),
              remainingTokens.slice(fallbackCuts[1], fallbackCuts[2]),
              remainingTokens.slice(fallbackCuts[2], fallbackCuts[3])
            ]
          : [remainingTokens];
        chosen = { fontSizePx: this.fontConfig.threeSplitMinPx, tokenChunks: fallbackChunks };
      }

      const lastIdx = chosen.tokenChunks.length - 1;
      const bridge = isFatihahPage
        ? null
        : this.computeNextPageBridge(
            chosen.tokenChunks[lastIdx],
            chosen.fontSizePx,
            maxHeight,
            pageIndex + 1
          );

      let nextEntryState = { skipTokens: 0, firstSubPageNum: 1 };
      if (bridge) {
        chosen.tokenChunks[lastIdx] = chosen.tokenChunks[lastIdx].concat(
          bridge.borrowedTokens
        );
        nextEntryState = bridge.nextEntryState;
      }

      const serializedScreens = [];
      const screens = chosen.tokenChunks.map((chunkTokens, idx) => {
        const subNum = entryState.firstSubPageNum + idx;
        const subPageByPageNumber = { [page.pageNumber]: subNum };
        let pageLabel = `${page.pageNumber}.${subNum}`;

        if (idx === lastIdx && bridge) {
          const nextPage = this.packManager.getPage(pageIndex + 1);
          subPageByPageNumber[nextPage.pageNumber] = 1;
          pageLabel = `${page.pageNumber}.${subNum}/${nextPage.pageNumber}.1`;
        }

        const screenFontPx = this.resolveScreenFontWithoutWidow(
          chunkTokens,
          chosen.fontSizePx
        );

        serializedScreens.push({
          f: screenFontPx,
          l: pageLabel,
          m: subPageByPageNumber,
          r: this.tokensToRanges(chunkTokens)
        });

        return {
          pageLabel,
          subPageByPageNumber,
          fontSizePx: screenFontPx,
          segments: this.tokensToSegments(chunkTokens)
        };
      });

      const layout = { screens, nextEntryState };
      setLru(this.pageLayoutCache, pageIndex, layout, PAGE_CACHE_LIMIT);
      this.addSerializedLayout(pageIndex, {
        e: [entryState.skipTokens, entryState.firstSubPageNum],
        n: [nextEntryState.skipTokens, nextEntryState.firstSubPageNum],
        s: serializedScreens
      });
      return layout;
    }
  }

  global.MushafLayoutEngine = MushafLayoutEngine;
})(window);