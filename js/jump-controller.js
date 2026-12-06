(function (global) {
  "use strict";

  const formatShortSurahName =
    global.MushafUtils && typeof global.MushafUtils.formatShortSurahName === "function"
      ? global.MushafUtils.formatShortSurahName
      : function fallbackFormatShortSurahName(name) {
          return String(name || "")
            .replace(/^surah\s+/i, "")
            .trim();
        };

  class JumpController {
    constructor(app, views) {
      this.app = app;
      this.VIEWS = views;

      this.originView = views.MUSHAF;
      this.step = "select"; // "select" | "surah" | "ayah" | "juz" | "subpage"
      this.numberStr = "";
      this.selectedIndex = 0;

      this.selectedSurah = 1;
      this.selectedPage = 1;
      this.backKeyLocked = false;

      this.invalidFeedbackMax = null;
      this.invalidFeedbackTimer = null;
    }

    resetBackKeyTracking() {
      this.backKeyLocked = false;
    }

    clearInvalidFeedback() {
      if (this.invalidFeedbackTimer) {
        clearTimeout(this.invalidFeedbackTimer);
        this.invalidFeedbackTimer = null;
      }
      this.invalidFeedbackMax = null;
    }

    triggerInvalidInputFeedback(maxAllowed) {
      if (this.invalidFeedbackTimer) {
        clearTimeout(this.invalidFeedbackTimer);
      }
      this.invalidFeedbackMax = maxAllowed;
      this.app.render();

      if (this.app && typeof this.app.showToast === "function") {
        this.app.showToast(`Max ${maxAllowed}`, 1600);
      }

      const box = this.app.elJumpNumberDisplay;
      if (box) {
        box.classList.remove("is-invalid");
        void box.offsetWidth;
        box.classList.add("is-invalid");
      }

      this.invalidFeedbackTimer = setTimeout(() => {
        this.invalidFeedbackTimer = null;
        this.invalidFeedbackMax = null;
        if (this.app.currentView === this.VIEWS.JUMP) {
          this.app.render();
        }
      }, 950);
    }

    open(initialDigit = "") {
      this.clearInvalidFeedback();
      this.originView = this.app.currentView;
      this.step = "select";

      if (initialDigit >= "1" && initialDigit <= "9") {
        this.numberStr = String(initialDigit);
      } else {
        this.numberStr = "";
      }

      this.selectedIndex = 0;
      this.app.currentView = this.VIEWS.JUMP;
      this.app.render();
    }

    closeToOrigin() {
      this.clearInvalidFeedback();
      this.numberStr = "";
      this.selectedIndex = 0;
      this.app.currentView = this.originView;
      this.app.render();
    }

    isPlayerJump() {
      return this.originView === this.VIEWS.PLAYER;
    }

    isVisualRangePicking() {
      return Boolean(this.app && typeof this.app.isRangePicking === "function" && this.app.isRangePicking());
    }

    getParsedNumber() {
      if (!this.numberStr) return 0;
      const n = parseInt(this.numberStr, 10);
      return Number.isFinite(n) && n >= 1 ? n : 0;
    }

    getReferenceSurahAndAyah(curAyah) {
      return {
        surah: curAyah.surah,
        ayah: curAyah.ayah
      };
    }

    getCurrentJuzNumber(curAyah) {
      return this.app.packManager.getJuzForFlatIndex(
        curAyah ? curAyah._flatIndex : 0
      );
    }

    getMaxAllowedNumber(curAyah) {
      const pm = this.app.packManager;

      if (this.step === "surah") {
        return pm.getSurahCount() || 114;
      }

      if (this.step === "ayah") {
        const sInfo = pm.getSurahInfo(this.selectedSurah);
        return sInfo && sInfo.ayahs ? sInfo.ayahs.length : 1;
      }

      if (this.step === "juz") {
        return 30;
      }

      const showReaderJumps = !this.isPlayerJump();
      const totalPages = showReaderJumps ? pm.getPageCount() : 0;
      const totalJuz = showReaderJumps ? 30 : 0;
      const totalSurahs = pm.getSurahCount();
      const ref = this.getReferenceSurahAndAyah(curAyah);
      const refSurahInfo = pm.getSurahInfo(ref.surah);
      const maxRefAyah =
        refSurahInfo && refSurahInfo.ayahs ? refSurahInfo.ayahs.length : 0;

      return Math.max(totalSurahs, maxRefAyah, totalPages, totalJuz, 1);
    }

    buildStepOptions(curAyah) {
      const pm = this.app.packManager;
      const num = this.getParsedNumber();
      const showReaderJumps = !this.isPlayerJump();
      const ref = this.getReferenceSurahAndAyah(curAyah);
      const refSurahInfo = pm.getSurahInfo(ref.surah);
      const options = [];

      // 1. Top-level Quick Jump
      if (this.step === "select") {
        if (!this.numberStr || num < 1) {
          const curSurahInfo = pm.getSurahInfo(ref.surah);
          const curSurahName = curSurahInfo
            ? formatShortSurahName(curSurahInfo.surahNameEn)
            : `Surah ${ref.surah}`;
          const totalAyahs =
            curSurahInfo && curSurahInfo.ayahs ? curSurahInfo.ayahs.length : 0;

          options.push({
            type: "category-surah",
            primary: "Surah",
            secondary: `${ref.surah}. ${curSurahName}`
          });

          options.push({
            type: "category-ayah",
            primary: "Ayah",
            secondary: `${ref.surah}:${ref.ayah} (1\u2013${totalAyahs})`
          });

          if (showReaderJumps) {
            const curJuz = this.getCurrentJuzNumber(curAyah);
            options.push({
              type: "category-juz",
              primary: "Juz",
              secondary: `Juz ${curJuz} of 30`
            });
          }

          return options;
        }

        // Numeric input: Surah -> Ayah -> Page -> Juz
        const totalPages = pm.getPageCount();
        const totalSurahs = pm.getSurahCount();

        if (num <= totalSurahs) {
          const sInfo = pm.getSurahInfo(num);
          const sName = sInfo ? formatShortSurahName(sInfo.surahNameEn) : `Surah ${num}`;
          const ayahCount = sInfo ? sInfo.ayahs.length : 0;
          options.push({
            type: "surah",
            surahNumber: num,
            primary: `${num}. ${sName}`,
            secondary: `${ayahCount} ayahs`
          });
        }

        if (refSurahInfo && num <= refSurahInfo.ayahs.length) {
          const entry = refSurahInfo.ayahs[num - 1];
          const sName = formatShortSurahName(refSurahInfo.surahNameEn);
          options.push({
            type: "ayah",
            surahNumber: ref.surah,
            ayahNumber: num,
            flatIndex: entry.ayah._flatIndex,
            primary: `${sName} \u2022 ${ref.surah}:${num}`,
            secondary: "Current surah"
          });
        }

        if (showReaderJumps && num <= totalPages) {
          const pageObj = pm.getPage(num - 1);
          const firstAyah = pageObj && pageObj.ayahs && pageObj.ayahs[0];
          const surahLabel = firstAyah
            ? formatShortSurahName(pm.getSurahInfo(firstAyah.surah).surahNameEn)
            : "";
          options.push({
            type: "page",
            pageNumber: num,
            primary: `Page ${num}`,
            secondary: surahLabel
          });
        }

        if (showReaderJumps && num <= 30) {
          const juzInfo = pm.getJuzStartInfo(num);
          let secondary = `Juz ${num} of 30`;
          if (juzInfo) {
            const jSurahInfo = pm.getSurahInfo(juzInfo.surah);
            const jSurahName = jSurahInfo
              ? formatShortSurahName(jSurahInfo.surahNameEn)
              : "";
            secondary = `${jSurahName} ${juzInfo.surah}:${juzInfo.ayah} \u2022 Page ${juzInfo.pageNumber}`;
          }
          options.push({
            type: "juz",
            juzNumber: num,
            juzInfo,
            primary: `Juz ${num}`,
            secondary
          });
        }

        return options;
      }

      // 2. Surah Subview
      if (this.step === "surah") {
        const totalSurahs = pm.getSurahCount();
        const prefix = this.numberStr;
        const exactMatches = [];
        const prefixMatches = [];

        for (let sNum = 1; sNum <= totalSurahs; sNum++) {
          const sStr = String(sNum);
          if (prefix && !sStr.startsWith(prefix)) {
            continue;
          }

          const sInfo = pm.getSurahInfo(sNum);
          const sName = sInfo ? formatShortSurahName(sInfo.surahNameEn) : `Surah ${sNum}`;
          const ayahCount = sInfo && sInfo.ayahs ? sInfo.ayahs.length : 0;
          const item = {
            type: "surah",
            surahNumber: sNum,
            primary: `${sNum}. ${sName}`,
            secondary: `${ayahCount} ayahs`
          };

          if (prefix && sStr === prefix) {
            exactMatches.push(item);
          } else {
            prefixMatches.push(item);
          }
        }

        return exactMatches.concat(prefixMatches);
      }

      // 3. Ayah Subview
      if (this.step === "ayah") {
        const sInfo = pm.getSurahInfo(this.selectedSurah);
        if (sInfo && Array.isArray(sInfo.ayahs) && sInfo.ayahs.length > 0) {
          const sName = formatShortSurahName(sInfo.surahNameEn);
          const prefix = this.numberStr;
          const exactMatches = [];
          const prefixMatches = [];

          for (let i = 0; i < sInfo.ayahs.length; i++) {
            const entry = sInfo.ayahs[i];
            const ayahNum = entry.ayah.ayah;
            const ayahStr = String(ayahNum);

            if (prefix && !ayahStr.startsWith(prefix)) {
              continue;
            }

            const pageObj = pm.getPage(entry.pageIndex);
            const pageNum = pageObj ? pageObj.pageNumber : entry.pageIndex + 1;
            const item = {
              type: "ayah",
              surahNumber: this.selectedSurah,
              ayahNumber: ayahNum,
              flatIndex: entry.ayah._flatIndex,
              primary: `${sName} \u2022 ${this.selectedSurah}:${ayahNum}`,
              secondary: `Page ${pageNum}`
            };

            if (prefix && ayahStr === prefix) {
              exactMatches.push(item);
            } else {
              prefixMatches.push(item);
            }
          }

          return exactMatches.concat(prefixMatches);
        }
        return options;
      }

      // 4. Juz Subview
      if (this.step === "juz") {
        const prefix = this.numberStr;
        const exactMatches = [];
        const prefixMatches = [];

        for (let jNum = 1; jNum <= 30; jNum++) {
          const jStr = String(jNum);
          if (prefix && !jStr.startsWith(prefix)) {
            continue;
          }

          const juzInfo = pm.getJuzStartInfo(jNum);
          let secondary = `Juz ${jNum} of 30`;
          if (juzInfo) {
            const jSurahInfo = pm.getSurahInfo(juzInfo.surah);
            const jSurahName = jSurahInfo
              ? formatShortSurahName(jSurahInfo.surahNameEn)
              : "";
            secondary = `${jSurahName} ${juzInfo.surah}:${juzInfo.ayah} \u2022 Page ${juzInfo.pageNumber}`;
          }

          const item = {
            type: "juz",
            juzNumber: jNum,
            juzInfo,
            primary: `Juz ${jNum}`,
            secondary
          };

          if (prefix && jStr === prefix) {
            exactMatches.push(item);
          } else {
            prefixMatches.push(item);
          }
        }

        return exactMatches.concat(prefixMatches);
      }

      // 5. Subpage Subview
      if (this.step === "subpage") {
        const subpages = this.app.getSubpagesForMadinahPage(this.selectedPage);
        subpages.forEach((sp) => {
          const firstSeg = sp.screen && sp.screen.segments && sp.screen.segments[0];
          const ayahRef = firstSeg
            ? `${firstSeg.ayahObj.surah}:${firstSeg.ayahObj.ayah}`
            : "";
          options.push({
            type: "subpage",
            subpageInfo: sp,
            primary: `Subpage ${this.selectedPage}.${sp.subPageNumber}`,
            secondary: ayahRef
          });
        });
      }

      return options;
    }

    executeSelection(option) {
      if (!option) return;
      this.clearInvalidFeedback();

      const curAyah = this.app.getCurrentAyah();
      const ref = this.getReferenceSurahAndAyah(curAyah);

      if (option.type === "category-surah") {
        this.step = "surah";
        this.numberStr = "";
        this.selectedIndex = Math.max(0, (ref.surah || 1) - 1);
        this.app.render();
        return;
      }

      if (option.type === "category-ayah") {
        this.step = "ayah";
        this.selectedSurah = ref.surah || 1;
        this.numberStr = "";
        this.selectedIndex = Math.max(0, (ref.ayah || 1) - 1);
        this.app.render();
        return;
      }

      if (option.type === "category-juz") {
        this.step = "juz";
        this.numberStr = "";
        this.selectedIndex = Math.max(0, this.getCurrentJuzNumber(curAyah) - 1);
        this.app.render();
        return;
      }

      if (option.type === "surah") {
        this.step = "ayah";
        this.selectedSurah = option.surahNumber;
        this.numberStr = "";
        this.selectedIndex =
          option.surahNumber === ref.surah ? Math.max(0, (ref.ayah || 1) - 1) : 0;
        this.app.render();
        return;
      }

      if (option.type === "ayah") {
        const entry = this.app.packManager.getFlatAyah(option.flatIndex);
        if (!entry) return;

        if (this.isPlayerJump() && this.app.audioPlayer) {
          this.app.audioPlayer.clearRange();
        }

        this.app.pageIndex = entry.pageIndex;
        this.app.ayahIndex = entry.ayahIndexOnPage;
        this.app.listSmoothScroll = false;
        this.app.syncScreenToActiveAyah();
        this.app.schedulePersistState();
        this.app.currentView = this.originView;
        this.app.render();

        if (this.isPlayerJump() && this.app.audioPlayer) {
          this.app.audioPlayer.loadAyahByFlatIndex(option.flatIndex, true);
        }
        return;
      }

      if (option.type === "page") {
        const subpages = this.app.getSubpagesForMadinahPage(option.pageNumber);
        if (subpages.length > 1) {
          this.step = "subpage";
          this.selectedPage = option.pageNumber;
          this.selectedIndex = 0;
          this.app.render();
          return;
        }
        const pos = this.app.packManager.findPosition(option.pageNumber, 1, 1);
        this.app.pageIndex = pos.pageIndex;
        this.app.ayahIndex = pos.ayahIndex;
        this.app.syncScreenToActiveAyah(1);
        this.app.schedulePersistState();
        this.closeToOrigin();
        return;
      }

      if (option.type === "subpage") {
        const sp = option.subpageInfo;
        const firstSeg = sp.screen && sp.screen.segments && sp.screen.segments[0];
        if (firstSeg) {
          this.app.pageIndex = firstSeg.pageIndex;
          this.app.ayahIndex = firstSeg.ayahIndex;
        }
        this.app.ownerPageIndex = sp.ownerPageIndex;
        this.app.screenIndex = sp.screenIndex;
        this.app.schedulePersistState();
        this.closeToOrigin();
        return;
      }

      if (option.type === "juz") {
        const juzInfo =
          option.juzInfo || this.app.packManager.getJuzStartInfo(option.juzNumber);
        if (!juzInfo) return;
        this.app.pageIndex = juzInfo.pageIndex;
        this.app.ayahIndex = juzInfo.ayahIndex;
        this.app.listSmoothScroll = false;
        this.app.syncScreenToActiveAyah();
        this.app.schedulePersistState();
        this.closeToOrigin();
      }
    }

    handleKeyDown(e) {
      const key = e.key;
      const curAyah = this.app.getCurrentAyah();
      const options = this.buildStepOptions(curAyah);
      const isTextEntryStep =
        this.step === "select" ||
        this.step === "surah" ||
        this.step === "ayah" ||
        this.step === "juz";

      if (key >= "0" && key <= "9" && isTextEntryStep) {
        e.preventDefault();
        const maxAllowed = this.getMaxAllowedNumber(curAyah);

        if (this.numberStr === "" && key === "0") {
          this.triggerInvalidInputFeedback(maxAllowed);
          return;
        }

        const candidate = this.numberStr + key;
        const parsed = parseInt(candidate, 10);

        if (!Number.isFinite(parsed) || parsed < 1 || parsed > maxAllowed) {
          this.triggerInvalidInputFeedback(maxAllowed);
          return;
        }

        this.clearInvalidFeedback();
        this.numberStr = String(parsed);
        this.selectedIndex = 0;
        this.app.render();
        return;
      }

      if (key === "Backspace" || key === "Escape") {
        e.preventDefault();
        if (e.repeat) return;
        this.clearInvalidFeedback();

        if (key === "Backspace" && isTextEntryStep && this.numberStr.length > 0) {
          this.numberStr = this.numberStr.slice(0, -1);
          if (this.numberStr === "") {
            const ref = this.getReferenceSurahAndAyah(curAyah);
            if (this.step === "surah") {
              this.selectedIndex = Math.max(0, (ref.surah || 1) - 1);
            } else if (this.step === "ayah") {
              this.selectedIndex =
                this.selectedSurah === ref.surah ? Math.max(0, (ref.ayah || 1) - 1) : 0;
            } else if (this.step === "juz") {
              this.selectedIndex = Math.max(0, this.getCurrentJuzNumber(curAyah) - 1);
            } else {
              this.selectedIndex = 0;
            }
          } else {
            this.selectedIndex = 0;
          }
          this.app.render();
          return;
        }

        if (
          this.step === "surah" ||
          this.step === "ayah" ||
          this.step === "juz" ||
          this.step === "subpage"
        ) {
          this.step = "select";
          this.numberStr = "";
          this.selectedIndex = 0;
          this.app.render();
          return;
        }

        this.closeToOrigin();
        return;
      }

      if (key === "SoftLeft" || key === "F1") {
        e.preventDefault();
        this.closeToOrigin();
        return;
      }

      if ((key === "SoftRight" || key === "F2") && this.isPlayerJump()) {
        e.preventDefault();
        this.clearInvalidFeedback();
        this.app.openRangeView();
        return;
      }

      if (key === "ArrowDown" || key === "ArrowUp") {
        e.preventDefault();
        if (options.length > 0) {
          const delta = key === "ArrowDown" ? 1 : -1;
          this.selectedIndex =
            (this.selectedIndex + delta + options.length) % options.length;
          this.app.render();
        }
        return;
      }

      if (key === "Enter" || key === "SoftCenter") {
        e.preventDefault();
        const chosen = options[this.selectedIndex];
        if (chosen) {
          this.executeSelection(chosen);
        }
      }
    }

    render(curScreen, curActiveAyah) {
      const app = this.app;
      const pm = app.packManager;
      const options = this.buildStepOptions(curActiveAyah);

      let headerTitleText = "";
      let inputDisplayText = this.numberStr || "\u00A0";
      const isVisualRange = this.isVisualRangePicking();
      const visualTargetTag = isVisualRange
        ? (app.rangePickTarget === "end" ? "End" : "Start")
        : "";
      const hasRangeContext = isVisualRange;

      if (this.step === "surah") {
        const totalSurahs = pm.getSurahCount() || 114;
        headerTitleText = hasRangeContext
          ? `${visualTargetTag}: Surah (1-${totalSurahs})`
          : `Surah (1-${totalSurahs})`;
      } else if (this.step === "ayah") {
        const sInfo = pm.getSurahInfo(this.selectedSurah);
        const sName = sInfo ? formatShortSurahName(sInfo.surahNameEn) : "";
        const totalAyahs = sInfo && sInfo.ayahs ? sInfo.ayahs.length : 0;
        headerTitleText = hasRangeContext
          ? `${visualTargetTag}: ${sName} (1-${totalAyahs})`
          : `${sName} (1-${totalAyahs})`;
      } else if (this.step === "juz") {
        headerTitleText = "Juz (1-30)";
      } else if (this.step === "subpage") {
        headerTitleText = `Page ${this.selectedPage}`;
        inputDisplayText = String(this.selectedPage);
      } else if (hasRangeContext) {
        headerTitleText =
          visualTargetTag === "End" ? "Jump: End Ayah" : "Jump: Start Ayah";
      } else {
        headerTitleText = curActiveAyah
          ? `Jump (${curActiveAyah.surah}:${curActiveAyah.ayah})`
          : "Jump";
      }

      const hasInvalid = this.invalidFeedbackMax !== null;
      if (app.elHeaderPage) {
        app.elHeaderPage.classList.remove("is-hidden");
        app.elHeaderPage.classList.remove("is-invalid");
        app.elHeaderPage.textContent = headerTitleText;
      }
      if (app.elJumpNumberDisplay) {
        app.elJumpNumberDisplay.classList.toggle("is-invalid", hasInvalid);
        app.elJumpNumberDisplay.textContent = inputDisplayText;
      }

      if (app.elJumpStepSubtitle) {
        app.elJumpStepSubtitle.hidden = true;
        app.elJumpStepSubtitle.textContent = "";
      }

      if (this.selectedIndex >= options.length) {
        this.selectedIndex = 0;
      }

      const container = app.elJumpOptionsList;
      if (container) {
        container.innerHTML = "";
        options.forEach((opt, idx) => {
          const row = document.createElement("div");
          row.className = "kai-list-row jump-option-row";
          if (idx === this.selectedIndex) {
            row.classList.add("is-focused");
          }

          const textWrap = document.createElement("div");
          textWrap.className = "kai-list-row-text";

          const primary = document.createElement("div");
          primary.className = "kai-list-row-primary";
          primary.textContent = opt.primary;
          textWrap.appendChild(primary);

          if (opt.secondary) {
            const secondary = document.createElement("div");
            secondary.className = "kai-list-row-secondary";
            secondary.textContent = opt.secondary;
            textWrap.appendChild(secondary);
          }

          row.appendChild(textWrap);
          container.appendChild(row);
        });

        const focusedRow = container.querySelector(".jump-option-row.is-focused");
        if (focusedRow && typeof focusedRow.scrollIntoView === "function") {
          focusedRow.scrollIntoView({ block: "nearest" });
        }
      }

      app.elSoftLeft.textContent = "Cancel";
      app.elSoftCenter.textContent = options.length > 0 ? "Select" : "";
      app.elSoftRight.textContent = this.isPlayerJump() ? "Range" : "";
    }
  }

  global.JumpController = JumpController;
})(window);
