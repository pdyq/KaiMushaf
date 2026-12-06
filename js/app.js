(function (global) {
  "use strict";

  const VIEWS = Object.freeze({
    MUSHAF: "mushaf",
    LIST: "list",
    PLAYER: "player",
    RANGE: "range",
    BOOKMARKS: "bookmarks",
    JUMP: "jump",
    DOWNLOAD: "download",
    LIST_SETTINGS: "list settings",
    PLAYER_SETTINGS: "player settings",
    GLOBAL_SETTINGS: "global settings",
    TRANSLATION_LANGUAGES: "translation languages",
    TRANSLATION_LIST: "translation list"
  });

  const BISMILLAH_TEXT = "بِسۡمِ ٱللَّهِ ٱلرَّحۡمَـٰنِ ٱلرَّحِيمِ";
  const RESTART_AYAH_THRESHOLD_SEC = 0.6;

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  const formatShortSurahName = global.MushafUtils.formatShortSurahName;
  const formatSurahCalligraphyCode = global.MushafUtils.formatSurahCalligraphyCode;

  function formatPlaybackTime(seconds) {
    const totalSec = Math.max(0, Math.floor(Number(seconds) || 0));
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function getActiveScriptId() {
    if (
      global.MushafScriptHelper &&
      typeof global.MushafScriptHelper.getActiveScriptId === "function"
    ) {
      return global.MushafScriptHelper.getActiveScriptId();
    }
    return (
      (document.documentElement &&
        document.documentElement.getAttribute("data-script")) ||
      "uthmani"
    );
  }

  function renderScriptHtml(ayahOrText, scriptId = getActiveScriptId()) {
    if (
      global.MushafScriptHelper &&
      typeof global.MushafScriptHelper.renderAyahHtml === "function"
    ) {
      return global.MushafScriptHelper.renderAyahHtml(ayahOrText, scriptId);
    }
    const raw =
      typeof ayahOrText === "string"
        ? ayahOrText
        : (ayahOrText && (ayahOrText.textUthmani || ayahOrText.text)) || "";
    return escapeHtml(raw);
  }

  function isStarShortcutKey(e) {
    return (
      e.key === "*" ||
      e.key === "Star" ||
      e.keyCode === 170 ||
      (e.shiftKey && e.code === "Digit8")
    );
  }

  function isHashShortcutKey(e) {
    return (
      e.key === "#" ||
      e.key === "Hash" ||
      e.keyCode === 163 ||
      (e.shiftKey && e.code === "Digit3")
    );
  }

  function isMainReaderViewName(viewName) {
    return (
      viewName === VIEWS.MUSHAF ||
      viewName === VIEWS.LIST ||
      viewName === VIEWS.PLAYER
    );
  }

  class KaiMushafApp {
    constructor() {
      this.VIEWS = VIEWS;
      this.currentView = VIEWS.MUSHAF;

      this.pageIndex = 0;
      this.ayahIndex = 0;
      this.ownerPageIndex = 0;
      this.screenIndex = 0;

      this.renderedScreenKey = null;
      this.renderedListSurah = null;
      this.renderedListEditionId = null;
      this.renderedListScriptId = null;
      this.renderedListDisplayMode = null;
      this.renderedListTranslationState = null;
      this.listTranslationInFlight = false;

      this.listSmoothScroll = false;
      this.playerFocused = false;

      // Translation download prompt state
      this.translationPromptRequested = new Set();
      this.listTranslationRequestKey = null;

      // Range setup screen & visual picker state
      this.rangeOriginView = VIEWS.PLAYER;
      this.rangeDraftStartFlat = 0;
      this.rangeDraftEndFlat = 0;
      this.rangeFocusIndex = 0; // 0 = Start, 1 = End
      this.rangeSheetOpen = false;
      this.rangeSheetIndex = 0; // 0 = Play Once, 1 = Repeat
      this.rangePickTarget = null; // null | "start" | "end"
      this.rangeSavedReaderPos = null;

      this.prewarmTimer = null;
      this.persistTimer = null;
      this.toastTimer = null;
      this.cacheDomElements();
      this.dialogController = new global.DialogController(this);
      this.initServices();
      this.restoreSavedState();
      this.bindEvents();
    }

    cacheDomElements() {
      this.elApp = document.getElementById("app");
      this.elHeader = document.getElementById("mushaf-header");
      this.elHeaderPage = document.getElementById("header-page");
      this.elHeaderSurah = document.getElementById("header-surah");
      this.elToast = document.getElementById("kai-toast");

      this.elMushafView = document.getElementById("mushaf-view");
      this.elMushafPageContent = document.getElementById("mushaf-page-content");

      this.elListView = document.getElementById("list-view");

      this.elPlayerView = document.getElementById("player-view");
      this.elPlayerDisc = document.getElementById("player-disc");
      this.elPlayerDiscSurah = document.getElementById("player-disc-surah");
      this.elPlayerTitle = document.getElementById("player-title");
      this.elPlayerReciterName = document.getElementById("player-reciter-name");
      this.elPlayerRangePill = document.getElementById("player-range-pill");
      this.elPlayerTimeElapsed = document.getElementById("player-time-elapsed");
      this.elPlayerTimeDuration = document.getElementById("player-time-duration");
      this.elPlayerRangeHint = document.getElementById("player-range-hint");
      this.elPlayerBtnPlay = document.getElementById("btn-player-play");
      this.elPlayerBtnPause = document.getElementById("btn-player-pause");
      this.elPlayerClearHint = document.getElementById("player-clear-hint");

      this.elRangeView = document.getElementById("range-view");
      this.elRangeBtnStart = document.getElementById("range-btn-start");
      this.elRangeStartValue = document.getElementById("range-start-value");
      this.elRangeStartSurah = document.getElementById("range-start-surah");
      this.elRangeBtnEnd = document.getElementById("range-btn-end");
      this.elRangeEndValue = document.getElementById("range-end-value");
      this.elRangeEndSurah = document.getElementById("range-end-surah");
      this.elRangeConfirmBackdrop = document.getElementById("range-confirm-backdrop");
      this.elRangeSheetTitle = document.getElementById("range-sheet-title");
      this.elRangeSheetOptOnce = document.getElementById("range-sheet-opt-once");
      this.elRangeSheetOptRepeat = document.getElementById("range-sheet-opt-repeat");

      this.elBookmarksView = document.getElementById("bookmarks-view");

      this.elJumpView = document.getElementById("jump-view");
      this.elJumpNumberDisplay = document.getElementById("jump-number-display");
      this.elJumpStepSubtitle = document.getElementById("jump-step-subtitle");
      this.elJumpOptionsList = document.getElementById("jump-options-list");

      this.elPlaybackNavbarProgress = document.getElementById("playback-navbar-progress");
      this.elPlaybackNavbarProgressFill = document.getElementById(
        "playback-navbar-progress-fill"
      );

      this.elSoftLeft = document.getElementById("softkey-left");
      this.elSoftCenter = document.getElementById("softkey-center");
      this.elSoftRight = document.getElementById("softkey-right");
    }

    initServices() {
      this.packManager = new global.PackManager();
      const saved = global.ReaderStorage
        ? global.ReaderStorage.load()
        : { packId: "hafs-uthmani", pageNumber: 1, subPageNumber: 1, surah: 1, ayah: 1 };

      this.packManager.loadPack(saved.packId);

      this.layoutEngine = new global.MushafLayoutEngine(this.packManager);
      if (this.elMushafView) {
        this.layoutEngine.measureViewportMaxHeight(this.elMushafView);
      }
      this.layoutEngine.loadSerializedCache();

      this.translationManager = new global.TranslationManager();
      this.translationStore = new global.TranslationStore(
        this.translationManager,
        this.packManager
      );

      this.audioPlayer = global.AudioPlayerManager
        ? new global.AudioPlayerManager(this)
        : null;

      this.jumpController = new global.JumpController(this, VIEWS);
      this.bookmarkController = global.BookmarkController
        ? new global.BookmarkController(this, VIEWS)
        : null;
      this.settingsController = new global.SettingsController(this, VIEWS);

      this.tutorialController = global.TutorialController
        ? new global.TutorialController(this)
        : null;
    }

    restoreSavedState() {
      const saved = global.ReaderStorage
        ? global.ReaderStorage.load()
        : { pageNumber: 1, subPageNumber: 1, surah: 1, ayah: 1 };

      const pos = this.packManager.findPosition(
        saved.pageNumber,
        saved.surah,
        saved.ayah
      );
      this.pageIndex = pos.pageIndex;
      this.ayahIndex = pos.ayahIndex;
      this.syncScreenToActiveAyah(saved.subPageNumber);
    }

    async init() {
      this.render();
      if (this.tutorialController && this.tutorialController.shouldAutoLaunch()) {
        this.tutorialController.open({ fromSettings: false });
      }
      this.schedulePrewarm(450);

      if (document.fonts && document.fonts.ready) {
        document.fonts.ready
          .then(() => {
            if (this.layoutEngine && this.elMushafView) {
              this.layoutEngine.measureViewportMaxHeight(this.elMushafView);
              this.layoutEngine.markFontsReady();
              this.syncScreenToActiveAyah(this.getActiveSubPageNumber());
              this.renderedScreenKey = null;
              this.render();
            }
          })
          .catch(() => {});
      }
    }

    // --- State & Persistence ---

    getCurrentPageObj() {
      return this.packManager.getPage(this.pageIndex) || this.packManager.getPage(0);
    }

    getCurrentAyah() {
      const page = this.getCurrentPageObj();
      return page.ayahs[this.ayahIndex] || page.ayahs[0];
    }

    getCurrentScreen() {
      const layout = this.layoutEngine.getPageLayout(this.ownerPageIndex);
      if (!layout || !Array.isArray(layout.screens) || layout.screens.length === 0) {
        return null;
      }
      if (this.screenIndex >= layout.screens.length) {
        this.screenIndex = layout.screens.length - 1;
      }
      if (this.screenIndex < 0) {
        this.screenIndex = 0;
      }
      return layout.screens[this.screenIndex];
    }

    getActiveSubPageNumber() {
      const screen = this.getCurrentScreen();
      const pageObj = this.getCurrentPageObj();
      if (
        screen &&
        screen.subPageByPageNumber &&
        screen.subPageByPageNumber[pageObj.pageNumber] !== undefined
      ) {
        return screen.subPageByPageNumber[pageObj.pageNumber];
      }
      return 1;
    }

    persistStateNow() {
      if (this.persistTimer) {
        clearTimeout(this.persistTimer);
        this.persistTimer = null;
      }
      if (!global.ReaderStorage) return;

      const pageObj = this.getCurrentPageObj();
      const ayahObj = this.getCurrentAyah();
      global.ReaderStorage.save({
        packId: this.packManager.activePack.id,
        pageNumber: pageObj.pageNumber,
        subPageNumber: this.getActiveSubPageNumber(),
        surah: ayahObj.surah,
        ayah: ayahObj.ayah
      });
    }

    schedulePersistState() {
      if (this.isRangePicking()) return;
      if (this.persistTimer) {
        clearTimeout(this.persistTimer);
      }
      this.persistTimer = setTimeout(() => {
        this.persistStateNow();
      }, 300);
    }

    showToast(message, durationMs = 2000) {
      if (!this.elToast || !message) return;
      if (this.toastTimer) {
        clearTimeout(this.toastTimer);
        this.toastTimer = null;
      }

      this.elToast.textContent = String(message);
      this.elToast.hidden = false;
      this.elToast.classList.remove("is-visible");
      void this.elToast.offsetWidth;
      this.elToast.classList.add("is-visible");

      this.toastTimer = setTimeout(() => {
        this.toastTimer = null;
        if (this.elToast) {
          this.elToast.classList.remove("is-visible");
          this.elToast.hidden = true;
        }
      }, durationMs);
    }

    // --- Layout & Screen Mapping ---

    findScreenLocationForAyah(targetPageIndex, targetAyahIndex) {
      const targetPage = this.packManager.getPage(targetPageIndex);
      const targetStartsSurah = Boolean(
        targetPage && targetPage.ayahs[0] && targetPage.ayahs[0].isSurahStart
      );

      if (this.layoutEngine.hasLayout(targetPageIndex)) {
        const cachedMatch = this.findScreenInLayout(
          this.layoutEngine.getPageLayout(targetPageIndex),
          targetPageIndex,
          targetPageIndex,
          targetAyahIndex
        );
        if (cachedMatch) {
          return cachedMatch;
        }
      }

      if (targetPageIndex > 0 && !targetStartsSurah) {
        const prevLayout = this.layoutEngine.getPageLayout(targetPageIndex - 1);
        if (prevLayout && prevLayout.screens.length > 0) {
          const lastIdx = prevLayout.screens.length - 1;
          const lastScreen = prevLayout.screens[lastIdx];
          const inBridged = lastScreen.segments.some(
            (seg) =>
              seg.pageIndex === targetPageIndex && seg.ayahIndex === targetAyahIndex
          );
          if (inBridged) {
            return {
              ownerPageIndex: targetPageIndex - 1,
              screenIndex: lastIdx,
              screen: lastScreen
            };
          }
        }
      }

      const layout = this.layoutEngine.getPageLayout(targetPageIndex);
      const match = this.findScreenInLayout(
        layout,
        targetPageIndex,
        targetPageIndex,
        targetAyahIndex
      );
      if (match) {
        return match;
      }

      return {
        ownerPageIndex: targetPageIndex,
        screenIndex: 0,
        screen: layout && layout.screens.length > 0 ? layout.screens[0] : null
      };
    }

    findScreenInLayout(layout, ownerPageIndex, targetPageIndex, targetAyahIndex) {
      if (!layout || !layout.screens || layout.screens.length === 0) {
        return null;
      }
      for (let sIdx = 0; sIdx < layout.screens.length; sIdx++) {
        const scr = layout.screens[sIdx];
        const found = scr.segments.some(
          (seg) =>
            seg.pageIndex === targetPageIndex && seg.ayahIndex === targetAyahIndex
        );
        if (found) {
          return {
            ownerPageIndex,
            screenIndex: sIdx,
            screen: scr
          };
        }
      }
      return null;
    }

    getSubpagesForMadinahPage(pageNumber) {
      const targetPageIndex = pageNumber - 1;
      const totalPages = this.packManager.getPageCount();
      if (targetPageIndex < 0 || targetPageIndex >= totalPages) {
        return [];
      }

      const results = [];

      if (targetPageIndex > 0) {
        const prevLayout = this.layoutEngine.getPageLayout(targetPageIndex - 1);
        if (prevLayout && prevLayout.screens.length > 0) {
          const lastIdx = prevLayout.screens.length - 1;
          const lastScreen = prevLayout.screens[lastIdx];
          if (
            lastScreen.subPageByPageNumber &&
            lastScreen.subPageByPageNumber[pageNumber] !== undefined
          ) {
            results.push({
              subPageNumber: lastScreen.subPageByPageNumber[pageNumber],
              ownerPageIndex: targetPageIndex - 1,
              screenIndex: lastIdx,
              screen: lastScreen
            });
          }
        }
      }

      const layout = this.layoutEngine.getPageLayout(targetPageIndex);
      if (layout && Array.isArray(layout.screens)) {
        layout.screens.forEach((screen, sIdx) => {
          if (
            screen.subPageByPageNumber &&
            screen.subPageByPageNumber[pageNumber] !== undefined
          ) {
            results.push({
              subPageNumber: screen.subPageByPageNumber[pageNumber],
              ownerPageIndex: targetPageIndex,
              screenIndex: sIdx,
              screen
            });
          }
        });
      }

      return results;
    }

    clearRangeIfOutOfBounds(flatIndex) {
      if (!this.audioPlayer || !this.audioPlayer.hasRangeEndpoint()) return;
      if (
        flatIndex < this.audioPlayer.rangeStartFlatIndex ||
        flatIndex > this.audioPlayer.rangeEndFlatIndex
      ) {
        this.audioPlayer.clearRange();
      }
    }

    syncScreenToActiveAyah(preferredSubPage = null) {
      const loc = this.findScreenLocationForAyah(this.pageIndex, this.ayahIndex);
      this.ownerPageIndex = loc.ownerPageIndex;
      this.screenIndex = loc.screenIndex;

      if (typeof preferredSubPage === "number" && preferredSubPage >= 1 && !loc.screen) {
        const pageObj = this.getCurrentPageObj();
        const subpages = this.getSubpagesForMadinahPage(pageObj.pageNumber);
        const match = subpages.find((sp) => sp.subPageNumber === preferredSubPage);
        if (match) {
          this.ownerPageIndex = match.ownerPageIndex;
          this.screenIndex = match.screenIndex;
        }
      }

      if (this.isRangePicking()) {
        return;
      }

      const curAyah = this.getCurrentAyah();
      if (curAyah) {
        this.clearRangeIfOutOfBounds(curAyah._flatIndex);
      }

      if (this.audioPlayer && this.audioPlayer.isPlayMode) {
        this.audioPlayer.syncToCurrentAyah();
      }
    }

    jumpToFlatAyahFromAudio(flatIndex) {
      const totalFlat = this.packManager.getFlatAyahCount();
      if (flatIndex < 0 || flatIndex >= totalFlat) return;

      const entry = this.packManager.getFlatAyah(flatIndex);
      this.pageIndex = entry.pageIndex;
      this.ayahIndex = entry.ayahIndexOnPage;
      this.listSmoothScroll = true;

      const loc = this.findScreenLocationForAyah(this.pageIndex, this.ayahIndex);
      this.ownerPageIndex = loc.ownerPageIndex;
      this.screenIndex = loc.screenIndex;

      this.schedulePersistState();
      this.render();
      this.schedulePrewarm(450);
    }

    jumpToBookmark(bookmarkEntry, returnView = VIEWS.MUSHAF) {
      if (!bookmarkEntry) return;

      let targetPageIndex = 0;
      let targetAyahIndex = 0;

      const surahInfo = this.packManager.getSurahInfo(bookmarkEntry.surah);
      if (surahInfo && Array.isArray(surahInfo.ayahs)) {
        const match =
          surahInfo.ayahs.find((item) => item.ayah.ayah === bookmarkEntry.ayah) ||
          surahInfo.ayahs[0];
        if (match) {
          targetPageIndex = match.pageIndex;
          targetAyahIndex = match.ayahIndexOnPage;
        }
      } else {
        const pos = this.packManager.findPosition(
          bookmarkEntry.pageNumber || 1,
          bookmarkEntry.surah,
          bookmarkEntry.ayah
        );
        targetPageIndex = pos.pageIndex;
        targetAyahIndex = pos.ayahIndex;
      }

      this.pageIndex = targetPageIndex;
      this.ayahIndex = targetAyahIndex;
      this.listSmoothScroll = false;
      this.currentView = returnView;

      this.syncScreenToActiveAyah();
      this.schedulePersistState();
      this.render();
      this.schedulePrewarm(450);
    }

    // --- Dedicated Range View & Visual Picker Helpers ---

    isRangePicking() {
      return Boolean(this.rangePickTarget);
    }

    captureRangeSavedReaderPos() {
      const curAyah = this.getCurrentAyah();
      this.rangeSavedReaderPos = {
        pageIndex: this.pageIndex,
        ayahIndex: this.ayahIndex,
        ownerPageIndex: this.ownerPageIndex,
        screenIndex: this.screenIndex,
        flatIndex: curAyah ? curAyah._flatIndex : 0
      };
    }

    restoreRangeSavedReaderPos() {
      if (!this.rangeSavedReaderPos) return;
      this.pageIndex = this.rangeSavedReaderPos.pageIndex;
      this.ayahIndex = this.rangeSavedReaderPos.ayahIndex;
      this.ownerPageIndex = this.rangeSavedReaderPos.ownerPageIndex;
      this.screenIndex = this.rangeSavedReaderPos.screenIndex;
      this.renderedScreenKey = null;
      this.renderedListSurah = null;
    }

    focusReaderOnFlatIndex(flatIndex) {
      const totalFlat = this.packManager.getFlatAyahCount();
      if (totalFlat <= 0) return;

      const clamped = Math.max(0, Math.min(totalFlat - 1, flatIndex));
      const entry = this.packManager.getFlatAyah(clamped);
      if (!entry) return;

      this.pageIndex = entry.pageIndex;
      this.ayahIndex = entry.ayahIndexOnPage;
      const loc = this.findScreenLocationForAyah(this.pageIndex, this.ayahIndex);
      this.ownerPageIndex = loc.ownerPageIndex;
      this.screenIndex = loc.screenIndex;
    }

    openRangeVisualPicker(target) {
      this.rangeSheetOpen = false;
      this.rangePickTarget = target === "end" ? "end" : "start";

      if (!this.rangeSavedReaderPos) {
        this.captureRangeSavedReaderPos();
      }

      this.focusReaderOnFlatIndex(this.rangeDraftStartFlat);

      this.listSmoothScroll = false;
      this.currentView = VIEWS.MUSHAF;
      this.renderedScreenKey = null;
      this.renderedListSurah = null;
      this.render();
      this.schedulePrewarm(450);
    }

    cancelRangeVisualPicker() {
      this.rangePickTarget = null;
      this.restoreRangeSavedReaderPos();
      this.currentView = VIEWS.RANGE;
      this.render();
    }

    confirmRangeVisualPicker() {
      if (!this.rangePickTarget) return;
      const target = this.rangePickTarget;
      const pickedAyah = this.getCurrentAyah();
      const pickedFlat = pickedAyah ? pickedAyah._flatIndex : 0;
      this.rangePickTarget = null;
      this.restoreRangeSavedReaderPos();
      this.applyRangePickedFlatIndex(target, pickedFlat);
    }

    getLastFlatIndexOfSurahForFlat(flatIndex) {
      const entry = this.packManager.getFlatAyah(flatIndex);
      if (!entry) return flatIndex;
      const surahInfo = this.packManager.getSurahInfo(entry.ayah.surah);
      if (!surahInfo || surahInfo.ayahs.length === 0) return flatIndex;
      return surahInfo.ayahs[surahInfo.ayahs.length - 1].ayah._flatIndex;
    }

    getRangeReferenceSurah(target) {
      const flat =
        target === "end" ? this.rangeDraftEndFlat : this.rangeDraftStartFlat;
      const entry = this.packManager.getFlatAyah(flat);
      return entry ? entry.ayah.surah : this.getCurrentAyah().surah;
    }

    getRangeReferenceAyah(target) {
      const flat =
        target === "end" ? this.rangeDraftEndFlat : this.rangeDraftStartFlat;
      const entry = this.packManager.getFlatAyah(flat);
      return entry ? entry.ayah.ayah : this.getCurrentAyah().ayah;
    }

    openRangeView() {
      if (!this.audioPlayer) {
        return;
      }

      this.rangePickTarget = null;
      this.captureRangeSavedReaderPos();

      if (isMainReaderViewName(this.currentView)) {
        this.rangeOriginView = this.currentView;
      }

      if (!this.audioPlayer.isPlayMode) {
        this.audioPlayer.isPlayMode = true;
        if (typeof this.audioPlayer.syncToCurrentAyah === "function") {
          this.audioPlayer.syncToCurrentAyah();
        }
      }

      const curAyah = this.getCurrentAyah();
      const startFlat = curAyah ? curAyah._flatIndex : 0;

      if (this.audioPlayer.hasRangeEndpoint()) {
        this.rangeDraftStartFlat = this.audioPlayer.rangeStartFlatIndex;
        this.rangeDraftEndFlat = this.audioPlayer.rangeEndFlatIndex;
        this.rangeSheetIndex = this.audioPlayer.rangeRepeat ? 1 : 0;
      } else {
        this.rangeDraftStartFlat = startFlat;
        this.rangeDraftEndFlat = this.getLastFlatIndexOfSurahForFlat(startFlat);
        this.rangeSheetIndex = 0;
      }

      this.rangeFocusIndex = 0;
      this.rangeSheetOpen = false;
      this.currentView = VIEWS.RANGE;
      this.render();
    }

    applyRangePickedFlatIndex(target, pickedFlatIndex) {
      if (target === "start") {
        this.rangeDraftStartFlat = pickedFlatIndex;
        if (this.rangeDraftEndFlat < this.rangeDraftStartFlat) {
          this.rangeDraftEndFlat = this.getLastFlatIndexOfSurahForFlat(pickedFlatIndex);
        }
        this.rangeFocusIndex = 0;
      } else {
        this.rangeDraftEndFlat = Math.max(this.rangeDraftStartFlat, pickedFlatIndex);
        this.rangeFocusIndex = 1;
      }

      this.rangePickTarget = null;
      this.rangeSheetOpen = false;
      this.currentView = VIEWS.RANGE;
      this.render();
    }

    startRangePlayback(startFlatIndex, endFlatIndex, repeatEnabled) {
      const totalFlat = this.packManager.getFlatAyahCount();
      if (!this.audioPlayer || startFlatIndex < 0 || endFlatIndex >= totalFlat) {
        return;
      }

      const entry = this.packManager.getFlatAyah(startFlatIndex);
      if (!entry) return;

      this.rangePickTarget = null;
      this.rangeSavedReaderPos = null;
      this.pageIndex = entry.pageIndex;
      this.ayahIndex = entry.ayahIndexOnPage;
      this.listSmoothScroll = false;

      const loc = this.findScreenLocationForAyah(this.pageIndex, this.ayahIndex);
      this.ownerPageIndex = loc.ownerPageIndex;
      this.screenIndex = loc.screenIndex;

      this.audioPlayer.isPlayMode = true;
      this.audioPlayer.setRange(startFlatIndex, endFlatIndex, repeatEnabled);
      this.currentView = this.rangeOriginView || VIEWS.PLAYER;
      this.schedulePersistState();
      this.render();
      this.audioPlayer.loadAyahByFlatIndex(startFlatIndex, true);
    }

    schedulePrewarm(delayMs = 450) {
      if (this.prewarmTimer) {
        clearTimeout(this.prewarmTimer);
        this.prewarmTimer = null;
      }
      this.prewarmTimer = setTimeout(() => {
        this.prewarmTimer = null;
        if (this.currentView !== VIEWS.MUSHAF) return;

        const totalPages = this.packManager.getPageCount();
        const candidates = [this.ownerPageIndex + 1, this.ownerPageIndex - 1];
        for (let i = 0; i < candidates.length; i++) {
          const idx = candidates[i];
          if (idx >= 0 && idx < totalPages && !this.layoutEngine.hasLayout(idx)) {
            this.layoutEngine.getPageLayout(idx);
          }
        }

        const scriptId = getActiveScriptId();
        const curLayout = this.layoutEngine.getPageLayout(this.ownerPageIndex);
        let nextOwner = this.ownerPageIndex;
        let nextScreen = this.screenIndex + 1;
        if (!curLayout.screens[nextScreen]) {
          nextOwner += 1;
          nextScreen = 0;
        }
        if (nextOwner < totalPages) {
          this.prebuildScreenFragment(nextOwner, nextScreen, scriptId);
        }
      }, delayMs);
    }

    prebuildScreenFragment(ownerPageIndex, screenIndex, scriptId) {
      if (this.currentView !== VIEWS.MUSHAF) return;
      const layout = this.layoutEngine.getPageLayout(ownerPageIndex);
      const screen = layout && layout.screens[screenIndex];
      if (!screen) return;
      const key = `${ownerPageIndex}:${screenIndex}:${scriptId}`;
      if (this.layoutEngine.hasCachedScreenFragment(key)) return;
      const fragment = this.layoutEngine.buildSegmentsFragment(
        screen.segments,
        -1,
        -1,
        false,
        scriptId
      );
      this.layoutEngine.cacheScreenFragment(key, fragment);
    }

    onMushafScriptChange(nextScript, prevScript) {
      this.renderedScreenKey = null;
      this.renderedListSurah = null;
      this.renderedListScriptId = null;
      this.renderedListDisplayMode = null;
      this.renderedListTranslationState = null;

      if (prevScript && nextScript && prevScript.baseScript !== nextScript.baseScript) {
        const currentSub = this.getActiveSubPageNumber();
        this.layoutEngine.clearMemoryCache(true);
        this.syncScreenToActiveAyah(currentSub);
        this.schedulePrewarm(450);
      }
    }

    // --- Navigation ---

    stepScreen(delta) {
      const totalPages = this.packManager.getPageCount();
      const wrap = !this.isRangePicking();
      let nextOwner = this.ownerPageIndex;
      let nextScreenIdx = this.screenIndex + delta;

      if (delta > 0) {
        let guard = 0;
        while (true) {
          const layout = this.layoutEngine.getPageLayout(nextOwner);
          if (nextScreenIdx < layout.screens.length) {
            break;
          }
          if (nextOwner + 1 >= totalPages) {
            if (!wrap) {
              return;
            }
            nextOwner = 0;
          } else {
            nextOwner += 1;
          }
          nextScreenIdx = 0;
          if (++guard > totalPages + 1) {
            return;
          }
        }
      } else if (delta < 0) {
        let guard = 0;
        while (nextScreenIdx < 0) {
          if (nextOwner - 1 >= 0) {
            nextOwner -= 1;
          } else if (wrap) {
            nextOwner = totalPages - 1;
          } else {
            return;
          }
          const prevLayout = this.layoutEngine.getPageLayout(nextOwner);
          if (prevLayout.screens.length > 0) {
            nextScreenIdx = prevLayout.screens.length - 1;
            break;
          }
          if (++guard > totalPages + 1) {
            return;
          }
        }
      }

      const targetLayout = this.layoutEngine.getPageLayout(nextOwner);
      const targetScreen = targetLayout.screens[nextScreenIdx];
      if (!targetScreen || !targetScreen.segments || targetScreen.segments.length === 0) {
        return;
      }

      const prevPageIndex = this.pageIndex;
      const prevAyahIndex = this.ayahIndex;
      const firstSeg = targetScreen.segments[0];

      this.pageIndex = firstSeg.pageIndex;
      this.ayahIndex = firstSeg.ayahIndex;

      const startLoc = this.findScreenLocationForAyah(
        firstSeg.pageIndex,
        firstSeg.ayahIndex
      );
      const startsOnEarlierScreen =
        startLoc.ownerPageIndex !== nextOwner ||
        startLoc.screenIndex !== nextScreenIdx;
      const alreadyOnSameAyah =
        prevPageIndex === firstSeg.pageIndex &&
        prevAyahIndex === firstSeg.ayahIndex;

      if (startsOnEarlierScreen && !alreadyOnSameAyah) {
        this.ownerPageIndex = startLoc.ownerPageIndex;
        this.screenIndex = startLoc.screenIndex;
      } else {
        this.ownerPageIndex = nextOwner;
        this.screenIndex = nextScreenIdx;
      }

      if (!this.isRangePicking()) {
        const curAyah = this.getCurrentAyah();
        if (curAyah) {
          this.clearRangeIfOutOfBounds(curAyah._flatIndex);
        }

        if (this.audioPlayer && this.audioPlayer.isPlayMode) {
          this.audioPlayer.syncToCurrentAyah();
        }
      }

      this.schedulePersistState();
      this.render();
      this.schedulePrewarm(450);
    }

    stepAyah(delta, smoothScroll = false, wrap = true) {
      const currentAyah = this.getCurrentAyah();
      const totalFlat = this.packManager.getFlatAyahCount();
      if (totalFlat <= 0) return;

      let nextFlatIdx = currentAyah._flatIndex + delta;
      if (wrap) {
        nextFlatIdx = ((nextFlatIdx % totalFlat) + totalFlat) % totalFlat;
      } else if (nextFlatIdx < 0 || nextFlatIdx >= totalFlat) {
        return;
      }

      const nextEntry = this.packManager.getFlatAyah(nextFlatIdx);
      this.pageIndex = nextEntry.pageIndex;
      this.ayahIndex = nextEntry.ayahIndexOnPage;
      this.listSmoothScroll = smoothScroll;

      this.syncScreenToActiveAyah();
      this.schedulePersistState();
      this.render();
      this.schedulePrewarm(450);
    }

    stepSurah(delta, wrap = true) {
      const currentAyah = this.getCurrentAyah();
      const totalSurahs = this.packManager.getSurahCount();
      if (totalSurahs <= 0) return;

      let targetSurah = currentAyah.surah + delta;
      if (wrap) {
        targetSurah =
          (((targetSurah - 1) % totalSurahs) + totalSurahs) % totalSurahs + 1;
      } else if (targetSurah < 1 || targetSurah > totalSurahs) {
        return;
      }

      const surahInfo = this.packManager.getSurahInfo(targetSurah);
      if (!surahInfo || surahInfo.ayahs.length === 0) {
        return;
      }

      const firstEntry = surahInfo.ayahs[0];
      this.pageIndex = firstEntry.pageIndex;
      this.ayahIndex = firstEntry.ayahIndexOnPage;
      this.listSmoothScroll = false;

      this.syncScreenToActiveAyah();
      this.schedulePersistState();
      this.render();
    }

    openMushafView() {
      this.currentView = VIEWS.MUSHAF;
      this.syncScreenToActiveAyah();
      this.renderedScreenKey = null;
      this.render();
      this.schedulePrewarm(450);
    }

    openListView() {
      this.currentView = VIEWS.LIST;
      this.listSmoothScroll = false;
      this.renderedListSurah = null;
      this.render();
    }

    openPlayerView() {
      this.currentView = VIEWS.PLAYER;
      if (this.audioPlayer && this.audioPlayer.isPlayMode) {
        this.audioPlayer.syncToCurrentAyah();
      }
      this.render();
    }

    openPlaybackConfirm() {
      const curAyah = this.getCurrentAyah();
      if (!curAyah || !this.audioPlayer || !this.dialogController) return;
      const surahInfo = this.packManager.getSurahInfo(curAyah.surah);
      const surahName = surahInfo
        ? formatShortSurahName(surahInfo.surahNameEn)
        : `Surah ${curAyah.surah}`;

      this.dialogController.open({
        title: "Start Recitation?",
        primary: `${surahName} \u2022 ${curAyah.surah}:${curAyah.ayah}`,
        secondary: this.audioPlayer.getActiveReciter().name,
        confirmLabel: "OK",
        onConfirm: () => this.confirmAndStartPlaybackInPlayer()
      });
    }

    confirmAndStartPlaybackInPlayer() {
      this.currentView = VIEWS.PLAYER;
      this.playerFocused = true;
      if (this.audioPlayer) {
        this.audioPlayer.isPlayMode = true;
        this.audioPlayer.play();
      }
      this.render();
    }

    runDownloadTask(options) {
      return this.settingsController.runDownloadTask(options);
    }

    // --- Event Handling ---

    bindEvents() {
      document.addEventListener("keydown", (e) => {
        if (this.tutorialController && this.tutorialController.beforeAppKeyDown(e)) {
          return;
        }
        this.handleKeyDown(e);
        if (this.tutorialController) {
          this.tutorialController.afterAppKeyDown(e);
        }
      });
      document.addEventListener("keyup", (e) => {
        if (e.key === "Backspace" || e.key === "Escape") {
          this.jumpController.resetBackKeyTracking();
        }
      });

      if (this.elPlayerRangeHint) {
        this.elPlayerRangeHint.addEventListener("click", () => {
          if (this.audioPlayer) {
            this.openRangeView();
          }
        });
      }
      if (this.elPlayerBtnPlay) {
        this.elPlayerBtnPlay.addEventListener("click", () => {
          if (this.audioPlayer) {
            this.audioPlayer.play();
          }
        });
      }
      if (this.elPlayerBtnPause) {
        this.elPlayerBtnPause.addEventListener("click", () => {
          if (this.audioPlayer && this.audioPlayer.isPlayMode) {
            this.audioPlayer.pause();
          }
        });
      }
      if (this.elPlayerClearHint) {
        this.elPlayerClearHint.addEventListener("click", () => {
          if (this.audioPlayer && this.audioPlayer.isPlayMode) {
            this.audioPlayer.clearAudio();
          }
        });
      }

      global.addEventListener("beforeunload", () => {
        if (!this.isRangePicking()) {
          this.persistStateNow();
        }
        this.layoutEngine.flushLayoutCacheNow();
      });
    }

    handleKeyDown(e) {
      if (this.dialogController && this.dialogController.isOpen()) {
        this.dialogController.handleKeyDown(e);
        return;
      }

      if (this.currentView === VIEWS.DOWNLOAD) {
        this.settingsController.handleDownloadKeyDown(e);
        return;
      }

      if (this.settingsController.isSettingsView(this.currentView)) {
        this.settingsController.handleSettingsKeyDown(e);
        return;
      }

      if (this.currentView === VIEWS.JUMP) {
        this.jumpController.handleKeyDown(e);
        return;
      }

      if (this.currentView === VIEWS.BOOKMARKS && this.bookmarkController) {
        this.bookmarkController.handleKeyDown(e);
        return;
      }

      if (this.currentView === VIEWS.RANGE) {
        this.handleRangeKeyDown(e);
        return;
      }

      // Bookmarks (* to save, # to recall) in Mushaf & List views (disabled during range picking)
      if (
        !this.isRangePicking() &&
        (this.currentView === VIEWS.MUSHAF ||
          this.currentView === VIEWS.LIST) &&
        this.bookmarkController
      ) {
        if (isStarShortcutKey(e)) {
          e.preventDefault();
          if (!e.repeat) {
            this.bookmarkController.openSave(this.currentView);
          }
          return;
        }

        if (isHashShortcutKey(e)) {
          e.preventDefault();
          if (!e.repeat) {
            this.bookmarkController.openRecall(this.currentView);
          }
          return;
        }
      }

      // Player view shortcuts (* for Range, # to Clear Audio) once focused
      if (
        this.currentView === VIEWS.PLAYER &&
        this.audioPlayer &&
        this.playerFocused
      ) {
        if (isStarShortcutKey(e)) {
          e.preventDefault();
          if (!e.repeat) {
            this.openRangeView();
          }
          return;
        }

        if (this.audioPlayer.isPlayMode && isHashShortcutKey(e)) {
          e.preventDefault();
          if (!e.repeat) {
            this.audioPlayer.clearAudio();
          }
          return;
        }
      }

      if (this.currentView === VIEWS.PLAYER) {
        this.handlePlayerKeyDown(e);
        return;
      }

      if (this.currentView === VIEWS.LIST) {
        this.handleListKeyDown(e);
        return;
      }

      this.handleMushafKeyDown(e);
    }

    handleMushafKeyDown(e) {
      const key = e.key;
      const picking = this.isRangePicking();

      if (key === "ArrowLeft") {
        e.preventDefault();
        this.stepScreen(1);
        return;
      }
      if (key === "ArrowRight") {
        e.preventDefault();
        this.stepScreen(-1);
        return;
      }
      if (key === "ArrowDown") {
        e.preventDefault();
        this.stepAyah(1, false, true);
        return;
      }
      if (key === "ArrowUp") {
        e.preventDefault();
        this.stepAyah(-1, false, true);
        return;
      }
      if (key === "SoftLeft" || key === "F1") {
        e.preventDefault();
        if (picking) {
          this.currentView = VIEWS.LIST;
          this.listSmoothScroll = false;
          this.renderedListSurah = null;
          this.render();
        } else {
          this.openListView();
        }
        return;
      }
      if (key === "Backspace" || key === "Escape") {
        if (picking) {
          e.preventDefault();
          if (!e.repeat) {
            this.cancelRangeVisualPicker();
          }
        }
        return;
      }
      if (key === "Enter" || key === "SoftCenter") {
        e.preventDefault();
        if (e.repeat) return;
        if (picking) {
          this.confirmRangeVisualPicker();
          return;
        }
        if (!this.audioPlayer) return;
        if (!this.audioPlayer.isPlayMode) {
          this.openPlaybackConfirm();
        } else {
          this.audioPlayer.togglePlayPause();
        }
        return;
      }
      if (key === "SoftRight" || key === "F2") {
        e.preventDefault();
        if (picking) {
          if (!e.repeat) {
            this.cancelRangeVisualPicker();
          }
        } else {
          this.settingsController.openMushafSettings();
        }
        return;
      }
      if (key >= "0" && key <= "9") {
        e.preventDefault();
        this.jumpController.open(key);
      }
    }

    handleListKeyDown(e) {
      const key = e.key;
      const picking = this.isRangePicking();

      if (key === "ArrowDown") {
        e.preventDefault();
        if (!this.scrollWithinActiveListAyah(1)) {
          this.stepAyah(1, true, true);
        }
        return;
      }
      if (key === "ArrowUp") {
        e.preventDefault();
        if (!this.scrollWithinActiveListAyah(-1)) {
          this.stepAyah(-1, true, true);
        }
        return;
      }
      if (key === "ArrowLeft") {
        e.preventDefault();
        this.stepSurah(1, true);
        return;
      }
      if (key === "ArrowRight") {
        e.preventDefault();
        this.stepSurah(-1, true);
        return;
      }
      if (key === "SoftLeft" || key === "F1") {
        e.preventDefault();
        if (picking) {
          this.currentView = VIEWS.MUSHAF;
          this.syncScreenToActiveAyah();
          this.renderedScreenKey = null;
          this.render();
          this.schedulePrewarm(450);
        } else {
          this.openPlayerView();
        }
        return;
      }
      if (key === "Backspace" || key === "Escape") {
        e.preventDefault();
        if (!e.repeat) {
          if (picking) {
            this.cancelRangeVisualPicker();
          } else {
            this.openMushafView();
          }
        }
        return;
      }
      if (key === "Enter" || key === "SoftCenter") {
        e.preventDefault();
        if (e.repeat) return;
        if (picking) {
          this.confirmRangeVisualPicker();
          return;
        }
        if (!this.audioPlayer) return;
        if (!this.audioPlayer.isPlayMode) {
          this.openPlaybackConfirm();
        } else {
          this.audioPlayer.togglePlayPause();
        }
        return;
      }
      if (key === "SoftRight" || key === "F2") {
        e.preventDefault();
        if (picking) {
          if (!e.repeat) {
            this.cancelRangeVisualPicker();
          }
        } else {
          this.settingsController.openListSettings();
        }
        return;
      }
      if (key >= "0" && key <= "9") {
        e.preventDefault();
        this.jumpController.open(key);
      }
    }

    handleRangeKeyDown(e) {
      const key = e.key;

      if (this.rangeSheetOpen) {
        if (key === "ArrowUp" || key === "ArrowDown") {
          e.preventDefault();
          this.rangeSheetIndex = this.rangeSheetIndex === 0 ? 1 : 0;
          this.render();
          return;
        }
        if (key === "SoftLeft" || key === "F1" || key === "Backspace" || key === "Escape") {
          e.preventDefault();
          this.rangeSheetOpen = false;
          this.render();
          return;
        }
        if (key === "Enter" || key === "SoftCenter") {
          e.preventDefault();
          this.rangeSheetOpen = false;
          this.startRangePlayback(
            this.rangeDraftStartFlat,
            this.rangeDraftEndFlat,
            this.rangeSheetIndex === 1
          );
          return;
        }
        return;
      }

      if (key === "SoftLeft" || key === "F1" || key === "Backspace" || key === "Escape") {
        e.preventDefault();
        this.rangePickTarget = null;
        this.restoreRangeSavedReaderPos();
        this.rangeSavedReaderPos = null;
        this.currentView = this.rangeOriginView || VIEWS.PLAYER;
        this.render();
        return;
      }

      if (key === "SoftRight" || key === "F2") {
        e.preventDefault();
        this.rangeSheetOpen = true;
        this.render();
        return;
      }

      if (key === "ArrowDown" || key === "ArrowUp") {
        e.preventDefault();
        this.rangeFocusIndex = this.rangeFocusIndex === 0 ? 1 : 0;
        this.render();
        return;
      }

      if (key === "Enter" || key === "SoftCenter") {
        e.preventDefault();
        this.openRangeVisualPicker(this.rangeFocusIndex === 0 ? "start" : "end");
      }
    }

    handlePlayerKeyDown(e) {
      const key = e.key;
      const player = this.audioPlayer;

      if (key === "SoftLeft" || key === "F1") {
        e.preventDefault();
        this.openMushafView();
        return;
      }
      if (key === "Backspace" || key === "Escape") {
        e.preventDefault();
        if (!e.repeat) {
          this.openMushafView();
        }
        return;
      }
      if (key === "Enter" || key === "SoftCenter") {
        e.preventDefault();
        if (!this.playerFocused) {
          this.playerFocused = true;
          this.render();
          return;
        }
        if (player) {
          if (!player.isPlayMode) {
            player.play();
          } else {
            player.togglePlayPause();
          }
        }
        return;
      }
      if (key === "SoftRight" || key === "F2") {
        e.preventDefault();
        this.settingsController.openPlayerSettings();
        return;
      }

      if (!this.playerFocused) {
        e.preventDefault();
        return;
      }

      // Range-locked D-Pad navigation (NO wrap-arounds within range)
      if (player && player.hasRangeEndpoint()) {
        const curFlat = this.getCurrentAyah()._flatIndex;

        if (key === "ArrowDown") {
          e.preventDefault();
          if (curFlat >= player.rangeEndFlatIndex) {
            player.finishRangeOnce();
          } else {
            this.stepAyah(1, false, false);
          }
          return;
        }

        if (key === "ArrowUp") {
          e.preventDefault();
          const hasPlayedBriefly =
            player.isPlaying &&
            (player.currentTime >= RESTART_AYAH_THRESHOLD_SEC ||
              player.isPlayingBasmala);

          if (hasPlayedBriefly) {
            player.restartCurrentAyah();
          } else if (curFlat > player.rangeStartFlatIndex) {
            this.stepAyah(-1, false, false);
          } else {
            player.restartCurrentAyah();
          }
          return;
        }

        if (key === "ArrowLeft" || key === "ArrowRight") {
          e.preventDefault();
          return;
        }
      } else {
        // Standard Player navigation (with wrap-around)
        if (key === "ArrowUp") {
          e.preventDefault();
          this.stepAyah(-1, false, true);
          return;
        }
        if (key === "ArrowDown") {
          e.preventDefault();
          this.stepAyah(1, false, true);
          return;
        }
        if (key === "ArrowLeft") {
          e.preventDefault();
          this.stepSurah(1, true);
          return;
        }
        if (key === "ArrowRight") {
          e.preventDefault();
          this.stepSurah(-1, true);
          return;
        }
      }

      if (key >= "0" && key <= "9") {
        e.preventDefault();
        this.jumpController.open(key);
      }
    }

    // --- Rendering ---

    updateViewVisibility() {
      const isSettings = this.settingsController.isSettingsView(this.currentView);

      if (this.elMushafView) {
        this.elMushafView.hidden = this.currentView !== VIEWS.MUSHAF;
      }
      if (this.elListView) {
        this.elListView.hidden = this.currentView !== VIEWS.LIST;
      }
      if (this.elPlayerView) {
        this.elPlayerView.hidden = this.currentView !== VIEWS.PLAYER;
      }
      if (this.elRangeView) {
        this.elRangeView.hidden = this.currentView !== VIEWS.RANGE;
      }
      if (this.elBookmarksView) {
        this.elBookmarksView.hidden = this.currentView !== VIEWS.BOOKMARKS;
      }
      if (this.elJumpView) {
        this.elJumpView.hidden = this.currentView !== VIEWS.JUMP;
      }
      if (this.settingsController.elSettingsView) {
        this.settingsController.elSettingsView.hidden = !isSettings;
      }
      if (this.settingsController.elDownloadView) {
        this.settingsController.elDownloadView.hidden =
          this.currentView !== VIEWS.DOWNLOAD;
      }
      if (this.elHeader) {
        this.elHeader.hidden = false;
      }
    }

    updatePlaybackProgressVisibility() {
      if (!this.elPlaybackNavbarProgress) return;
      const player = this.audioPlayer;
      const isReader =
        this.currentView === VIEWS.MUSHAF ||
        this.currentView === VIEWS.LIST ||
        this.currentView === VIEWS.RANGE ||
        this.currentView === VIEWS.PLAYER;
      const playerReady =
        this.currentView !== VIEWS.PLAYER || this.playerFocused;
      const isPlaybackActive = Boolean(
        !this.isRangePicking() &&
          player &&
          player.isPlayMode &&
          isReader &&
          playerReady
      );
      this.elPlaybackNavbarProgress.hidden = !isPlaybackActive;
    }

    renderMushafHeader(curScreen, curActiveAyah) {
      if (this.isRangePicking()) {
        this.elHeaderPage.classList.remove("is-hidden");
        this.elHeaderPage.textContent = this.rangePickTarget === "end" ? "Select End Ayah" : "Select Start Ayah";
        this.elHeaderSurah.classList.remove("surah-calligraphy");
        this.elHeaderSurah.textContent = "";
        return;
      }
      this.elHeaderPage.classList.remove("is-hidden");
      this.elHeaderPage.textContent = curScreen ? curScreen.pageLabel : "1.1";
      if (curActiveAyah && curActiveAyah.surah) {
        this.elHeaderSurah.classList.add("surah-calligraphy");
        this.elHeaderSurah.textContent = formatSurahCalligraphyCode(
          curActiveAyah.surah
        );
      } else {
        this.elHeaderSurah.classList.remove("surah-calligraphy");
        this.elHeaderSurah.textContent = "";
      }
    }

    updateHeaderTone() {
      if (!this.elApp) return;
      const tutorialOpen = Boolean(
        this.tutorialController && this.tutorialController.isActive()
      );
      const usePaper =
        this.currentView === VIEWS.MUSHAF && !tutorialOpen;
      this.elApp.setAttribute("data-header-tone", usePaper ? "paper" : "surface");
    }

    render() {
      this.updateViewVisibility();
      this.updateHeaderTone();
      this.updatePlaybackProgressVisibility();

      if (this.elHeaderPage && this.currentView !== VIEWS.JUMP) {
        this.elHeaderPage.classList.remove("is-invalid");
      }

      if (this.currentView === VIEWS.DOWNLOAD) {
        this.elHeaderPage.classList.remove("is-hidden");
        this.elHeaderSurah.classList.remove("surah-calligraphy");
        this.elHeaderSurah.textContent = "";
        this.settingsController.renderDownloadView();
        return this.finishRender();
      }

      if (this.settingsController.isSettingsView(this.currentView)) {
        this.settingsController.renderSettingsView();
        return this.finishRender();
      }

      if (this.currentView === VIEWS.BOOKMARKS && this.bookmarkController) {
        this.bookmarkController.render();
        return this.finishRender();
      }

      const curScreen = this.getCurrentScreen();
      const curActiveAyah = this.getCurrentAyah();

      if (this.currentView === VIEWS.JUMP) {
        this.elHeaderPage.classList.remove("is-hidden");
        this.elHeaderSurah.classList.remove("surah-calligraphy");
        this.elHeaderSurah.textContent = "";
        this.jumpController.render(curScreen, curActiveAyah);
        return this.finishRender();
      }

      if (this.currentView === VIEWS.RANGE) {
        this.renderRangeView();
        return this.finishRender();
      }

      if (this.currentView === VIEWS.PLAYER) {
        this.renderPlayerView(curActiveAyah);
        return this.finishRender();
      }

      if (this.currentView === VIEWS.LIST) {
        this.renderListView(curActiveAyah);
        return this.finishRender();
      }

      this.renderMushafView(curScreen, curActiveAyah);
      this.finishRender();
    }

    finishRender() {
      if (this.dialogController) {
        this.dialogController.render();
      }
    }

    renderRangeView() {
      const pm = this.packManager;
      const startEntry = pm.getFlatAyah(this.rangeDraftStartFlat);
      const endEntry = pm.getFlatAyah(this.rangeDraftEndFlat);

      this.elHeaderPage.classList.remove("is-hidden");
      this.elHeaderPage.textContent = "Playback Range";
      this.elHeaderSurah.classList.remove("surah-calligraphy");
      this.elHeaderSurah.textContent = "";

      if (startEntry && this.elRangeStartValue && this.elRangeStartSurah) {
        const sInfo = pm.getSurahInfo(startEntry.ayah.surah);
        const sPage = pm.getPage(startEntry.pageIndex);
        const sName = sInfo ? formatShortSurahName(sInfo.surahNameEn) : "";
        this.elRangeStartValue.textContent = `${startEntry.ayah.surah}:${startEntry.ayah.ayah}`;
        this.elRangeStartSurah.textContent = sPage
          ? `${sName} \u2022 Page ${sPage.pageNumber}`
          : sName;
      }

      if (endEntry && this.elRangeEndValue && this.elRangeEndSurah) {
        const eInfo = pm.getSurahInfo(endEntry.ayah.surah);
        const ePage = pm.getPage(endEntry.pageIndex);
        const eName = eInfo ? formatShortSurahName(eInfo.surahNameEn) : "";
        this.elRangeEndValue.textContent = `${endEntry.ayah.surah}:${endEntry.ayah.ayah}`;
        this.elRangeEndSurah.textContent = ePage
          ? `${eName} \u2022 Page ${ePage.pageNumber}`
          : eName;
      }

      if (this.elRangeBtnStart) {
        this.elRangeBtnStart.classList.toggle("is-focused", this.rangeFocusIndex === 0);
      }
      if (this.elRangeBtnEnd) {
        this.elRangeBtnEnd.classList.toggle("is-focused", this.rangeFocusIndex === 1);
      }

      if (this.elRangeConfirmBackdrop) {
        this.elRangeConfirmBackdrop.hidden = !this.rangeSheetOpen;
      }

      if (this.rangeSheetOpen) {
        if (this.elRangeSheetTitle && startEntry && endEntry) {
          this.elRangeSheetTitle.textContent = `${startEntry.ayah.surah}:${startEntry.ayah.ayah} \u2192 ${endEntry.ayah.surah}:${endEntry.ayah.ayah}`;
        }
        if (this.elRangeSheetOptOnce) {
          this.elRangeSheetOptOnce.classList.toggle(
            "is-focused",
            this.rangeSheetIndex === 0
          );
        }
        if (this.elRangeSheetOptRepeat) {
          this.elRangeSheetOptRepeat.classList.toggle(
            "is-focused",
            this.rangeSheetIndex === 1
          );
        }

        this.elSoftLeft.textContent = "Close";
        this.elSoftCenter.textContent = "Play";
        this.elSoftRight.textContent = "";
      } else {
        this.elSoftLeft.textContent = "Cancel";
        this.elSoftCenter.textContent = "Change";
        this.elSoftRight.textContent = "Confirm";
      }
    }

    buildPlayerTitleText(curActiveAyah) {
      const surahInfo = this.packManager.getSurahInfo(curActiveAyah.surah);
      const shortSurah = formatShortSurahName(surahInfo ? surahInfo.surahNameEn : "");
      return `${shortSurah} \u2022 ${curActiveAyah.surah}:${curActiveAyah.ayah}`;
    }

    buildPlayerRangePillText() {
      const pm = this.packManager;
      const player = this.audioPlayer;
      if (!player || !player.hasRangeEndpoint()) return "";

      const startEntry = pm.getFlatAyah(player.rangeStartFlatIndex);
      const endEntry = pm.getFlatAyah(player.rangeEndFlatIndex);
      const prefix = player.rangeRepeat ? "Repeat" : "Range";

      if (startEntry && endEntry) {
        return `${prefix} ${startEntry.ayah.surah}:${startEntry.ayah.ayah} \u2192 ${endEntry.ayah.surah}:${endEntry.ayah.ayah}`;
      }
      return prefix;
    }

    renderPlayerView(curActiveAyah = this.getCurrentAyah()) {
      if (!curActiveAyah) return;

      this.elHeaderPage.classList.remove("is-hidden");
      this.elHeaderPage.textContent = "Player";
      this.elHeaderSurah.classList.remove("surah-calligraphy");
      this.elHeaderSurah.textContent = "";

      if (this.elPlayerView) {
        this.elPlayerView.classList.toggle(
          "is-unfocused",
          !this.playerFocused
        );
      }

      const player = this.audioPlayer;
      const isPlayMode = Boolean(player && player.isPlayMode);
      const isActive = player ? player.isPlaying || player.isBuffering : false;
      const isPaused = Boolean(player && player.isPausedState());
      const hasRange = Boolean(player && player.hasRangeEndpoint());

      if (this.elPlayerTitle) {
        this.elPlayerTitle.textContent = this.playerFocused
          ? this.buildPlayerTitleText(curActiveAyah)
          : "- \u2022 -:-";
      }

      this.elSoftLeft.textContent = "Mushaf";
      this.elSoftCenter.textContent = !this.playerFocused
        ? "Select"
        : isPlayMode && isActive
          ? "Pause"
          : "Play";
      this.elSoftRight.textContent = "Options";

      if (player && this.elPlayerReciterName) {
        this.elPlayerReciterName.textContent = this.playerFocused
          ? player.getActiveReciter().name
          : "-";
      }

      if (this.elPlayerDisc) {
        this.elPlayerDisc.classList.toggle(
          "is-playing",
          Boolean(player && player.isPlaying)
        );
      }

      if (this.elPlayerDiscSurah) {
        this.elPlayerDiscSurah.textContent = this.playerFocused
          ? formatSurahCalligraphyCode(curActiveAyah.surah)
          : "";
      }

      if (this.elPlayerRangePill) {
        this.elPlayerRangePill.hidden = !this.playerFocused || !hasRange;
        this.elPlayerRangePill.textContent =
          this.playerFocused && hasRange ? this.buildPlayerRangePillText() : "";
      }

      if (this.elPlayerRangeHint) {
        this.elPlayerRangeHint.classList.toggle(
          "is-disabled",
          !player || !this.playerFocused
        );
        this.elPlayerRangeHint.classList.toggle(
          "is-range-active",
          Boolean(this.playerFocused && hasRange)
        );
      }

      if (this.elPlayerBtnPlay) {
        this.elPlayerBtnPlay.classList.toggle("is-active", isPlayMode && isActive);
      }

      if (this.elPlayerBtnPause) {
        this.elPlayerBtnPause.classList.toggle("is-active", isPlayMode && isPaused);
      }

      if (this.elPlayerClearHint) {
        this.elPlayerClearHint.classList.toggle("is-disabled", !isPlayMode);
      }

      this.updatePlaybackProgressOnly();
    }

    updatePlaybackProgressOnly() {
      const player = this.audioPlayer;
      if (!player) return;
      this.updatePlaybackProgressVisibility();

      const isPlayMode = Boolean(player.isPlayMode);
      const isBuffering = Boolean(isPlayMode && player.isBuffering);
      const hasDuration = Boolean(isPlayMode && player.duration > 0);
      const ayahPct = hasDuration
        ? Math.max(0, Math.min(100, (player.currentTime / player.duration) * 100))
        : 0;

      if (this.elPlayerTimeElapsed) {
        this.elPlayerTimeElapsed.textContent = !this.playerFocused
          ? "-:-"
          : isPlayMode
            ? formatPlaybackTime(player.currentTime)
            : "00:00";
      }

      if (this.elPlayerTimeDuration) {
        this.elPlayerTimeDuration.textContent = !this.playerFocused
          ? "-:-"
          : hasDuration
            ? formatPlaybackTime(player.duration)
            : "00:00";
      }

      if (this.elPlaybackNavbarProgressFill && isPlayMode) {
        const percent =
          player.hasRangeEndpoint() && typeof player.getRangeProgressPercent === "function"
            ? player.getRangeProgressPercent()
            : ayahPct;
        if (isBuffering) {
          this.elPlaybackNavbarProgressFill.classList.add("is-buffering");
          this.elPlaybackNavbarProgressFill.style.width = "100%";
        } else {
          this.elPlaybackNavbarProgressFill.classList.remove("is-buffering");
          this.elPlaybackNavbarProgressFill.style.width = `${percent}%`;
        }
      }
    }

    renderMushafView(curScreen, curActiveAyah) {
      const picking = this.isRangePicking();
      const isPlayMode = Boolean(this.audioPlayer && this.audioPlayer.isPlayMode);
      const isAudioActive = Boolean(
        this.audioPlayer &&
          (this.audioPlayer.isPlaying || this.audioPlayer.isBuffering)
      );

      this.renderMushafHeader(curScreen, curActiveAyah, isPlayMode);

      if (picking) {
        this.elSoftLeft.textContent = "List";
        this.elSoftCenter.textContent = "Select";
        this.elSoftRight.textContent = "Cancel";
      } else {
        this.elSoftLeft.textContent = "List";
        this.elSoftCenter.textContent = !isPlayMode
          ? "Play"
          : isAudioActive
            ? "Pause"
            : "Play";
        this.elSoftRight.textContent = "Options";
      }
      this.updatePlaybackProgressOnly();

      if (!curScreen || !this.elMushafPageContent) return;

      const scriptId = getActiveScriptId();
      const screenKey = `${this.ownerPageIndex}:${this.screenIndex}:${scriptId}`;

      if (this.renderedScreenKey !== screenKey) {
        this.renderedScreenKey = screenKey;
        this.elMushafPageContent.style.fontSize = `${curScreen.fontSizePx}px`;
        this.elMushafPageContent.innerHTML = "";
        let fragment = this.layoutEngine.getCachedScreenFragment(screenKey);
        if (!fragment) {
          fragment = this.layoutEngine.buildSegmentsFragment(
            curScreen.segments,
            -1,
            -1,
            false,
            scriptId
          );
          this.layoutEngine.cacheScreenFragment(screenKey, fragment);
        }
        this.elMushafPageContent.appendChild(fragment);
      }

      const spans = this.elMushafPageContent.querySelectorAll(".ayah-span");
      for (let i = 0; i < spans.length; i++) {
        const el = spans[i];
        const pIdx = Number(el.getAttribute("data-page-idx"));
        const aIdx = Number(el.getAttribute("data-ayah-idx"));
        el.classList.toggle(
          "highlighted",
          pIdx === this.pageIndex && aIdx === this.ayahIndex
        );
      }
    }

    async renderListView(curActiveAyah) {
      const picking = this.isRangePicking();
      const surahNumber = curActiveAyah.surah;
      const surahInfo = this.packManager.getSurahInfo(surahNumber);
      const activeEdition = this.translationStore.getActiveEdition();
      const editionId = String(activeEdition.id);
      const scriptId = getActiveScriptId();
      const displayMode = this.settingsController.getListDisplayMode();

      const isPlayMode = Boolean(this.audioPlayer && this.audioPlayer.isPlayMode);
      const isAudioActive = Boolean(
        this.audioPlayer &&
          (this.audioPlayer.isPlaying || this.audioPlayer.isBuffering)
      );

      if (picking) {
        this.elHeaderPage.classList.remove("is-hidden");
        this.elHeaderPage.textContent = this.rangePickTarget === "end" ? "Select End Ayah" : "Select Start Ayah";
        this.elHeaderSurah.classList.remove("surah-calligraphy");
        this.elHeaderSurah.textContent = "";

        this.elSoftLeft.textContent = "Mushaf";
        this.elSoftCenter.textContent = "Select";
        this.elSoftRight.textContent = "Cancel";
      } else {
        this.elHeaderPage.classList.remove("is-hidden");
        this.elHeaderPage.textContent = surahInfo
          ? formatShortSurahName(surahInfo.surahNameEn)
          : "List";
        this.elHeaderSurah.classList.remove("surah-calligraphy");
        this.elHeaderSurah.textContent = "";

        this.elSoftLeft.textContent = "Player";
        this.elSoftCenter.textContent = !isPlayMode
          ? "Play"
          : isAudioActive
            ? "Pause"
            : "Play";
        this.elSoftRight.textContent = "Options";
      }
      this.updatePlaybackProgressOnly();

      const showTranslation = displayMode !== "arabic";
      const cachedSurahTrans = showTranslation
        ? this.translationManager.getCachedSurahTranslations(
            surahNumber,
            editionId
          )
        : null;
      const downloadedState = showTranslation
        ? this.translationManager.isEditionDownloadedSync(editionId)
        : true;
      const translationState = !showTranslation
        ? "none"
        : cachedSurahTrans
          ? "ready"
          : downloadedState === false
            ? "missing"
            : "loading";

      const needsRebuild =
        this.renderedListSurah !== surahNumber ||
        this.renderedListEditionId !== editionId ||
        this.renderedListScriptId !== scriptId ||
        this.renderedListDisplayMode !== displayMode ||
        this.renderedListTranslationState !== translationState;

      if (needsRebuild) {
        this.renderedListSurah = surahNumber;
        this.renderedListEditionId = editionId;
        this.renderedListScriptId = scriptId;
        this.renderedListDisplayMode = displayMode;
        this.renderedListTranslationState = translationState;
        this.buildListSurahDom(
          surahInfo,
          activeEdition,
          scriptId,
          displayMode,
          cachedSurahTrans,
          translationState
        );
      }

      if (showTranslation && !cachedSurahTrans) {
        if (downloadedState === false) {
          this.maybePromptTranslationDownload(activeEdition);
        } else {
          this.ensureListTranslationLoaded(surahNumber, activeEdition);
        }
      }

      this.updateListHighlight(curActiveAyah.ayah);
    }

    buildListSurahDom(
      surahInfo,
      activeEdition,
      scriptId,
      displayMode = "both",
      cachedSurahTrans = null,
      translationState = "none"
    ) {
      if (!this.elListView || !surahInfo) return;
      this.elListView.innerHTML = "";

      const showArabic = displayMode !== "translation";
      const showTranslation = displayMode !== "arabic";

      const banner = document.createElement("div");
      banner.className = "list-surah-banner";
      let hasBannerContent = false;

      if (showArabic && surahInfo.surah !== 1 && surahInfo.surah !== 9) {
        const bismillah = document.createElement("div");
        bismillah.className = "list-bismillah-text";
        bismillah.setAttribute("dir", "rtl");
        bismillah.innerHTML = renderScriptHtml(BISMILLAH_TEXT, scriptId);
        banner.appendChild(bismillah);
        hasBannerContent = true;
      }

      if (showTranslation && translationState === "missing") {
        const missing = document.createElement("div");
        missing.className = "list-translation-missing";
        missing.textContent = "Translation not downloaded";
        banner.appendChild(missing);
        hasBannerContent = true;
      }

      if (hasBannerContent) {
        this.elListView.appendChild(banner);
      }

      surahInfo.ayahs.forEach((entry) => {
        const ayahObj = entry.ayah;
        const row = document.createElement("div");
        row.className = "list-ayah-item";
        if (!showArabic) {
          row.classList.add("is-translation-only");
        }
        row.setAttribute("data-ayah", String(ayahObj.ayah));

        const meta = document.createElement("div");
        meta.className = "list-ayah-meta";
        meta.textContent = `${ayahObj.surah}:${ayahObj.ayah}`;
        row.appendChild(meta);

        if (showArabic) {
          const arabicEl = document.createElement("div");
          arabicEl.className = "list-ayah-arabic";
          arabicEl.setAttribute("dir", "rtl");
          arabicEl.innerHTML = renderScriptHtml(ayahObj, scriptId);
          row.appendChild(arabicEl);
        }

        if (showTranslation) {
          const transEl = document.createElement("div");
          transEl.className = "list-ayah-translation";
          if (activeEdition.direction === "rtl") {
            transEl.setAttribute("dir", "rtl");
          }

          const transText =
            cachedSurahTrans && cachedSurahTrans[String(ayahObj.ayah)];
          if (transText) {
            transEl.textContent = transText;
          } else {
            transEl.classList.add("is-muted");
            transEl.textContent =
              translationState === "missing"
                ? "Translation unavailable offline"
                : translationState === "loading"
                  ? "Loading translation..."
                  : "Translation unavailable";
          }
          row.appendChild(transEl);
        }

        this.elListView.appendChild(row);
      });

      const footer = document.createElement("div");
      footer.className = "list-surah-footer";
      footer.textContent = `End of ${surahInfo.surahNameEn}`;
      this.elListView.appendChild(footer);
    }

    async ensureListTranslationLoaded(surahNumber, activeEdition) {
      const editionId = String(activeEdition.id);
      const displayMode = this.settingsController.getListDisplayMode();
      if (displayMode === "arabic") return;

      const requestKey = `${surahNumber}:${editionId}:${displayMode}`;
      if (
        this.listTranslationRequestKey === requestKey &&
        this.listTranslationInFlight
      ) {
        return;
      }
      this.listTranslationRequestKey = requestKey;
      this.listTranslationInFlight = true;

      try {
        const downloaded = await this.translationManager.isEditionDownloaded(
          editionId
        );
        if (
          this.currentView !== VIEWS.LIST ||
          this.listTranslationRequestKey !== requestKey
        ) {
          return;
        }

        if (!downloaded) {
          this.renderedListEditionId = null;
          this.render();
          this.maybePromptTranslationDownload(activeEdition);
          return;
        }

        await this.translationManager.ensureSurahLoaded(surahNumber, editionId);
        if (
          this.currentView !== VIEWS.LIST ||
          this.listTranslationRequestKey !== requestKey
        ) {
          return;
        }
        this.renderedListEditionId = null;
        this.render();
      } finally {
        if (this.listTranslationRequestKey === requestKey) {
          this.listTranslationInFlight = false;
        }
      }
    }

    translationPromptStorageKey(editionId) {
      return `kaimushaf_translation_prompt_dismissed_${String(editionId)}`;
    }

    isTranslationPromptDismissed(editionId) {
      try {
        return (
          global.localStorage.getItem(this.translationPromptStorageKey(editionId)) ===
          "1"
        );
      } catch (_err) {
        return false;
      }
    }

    dismissTranslationPrompt(editionId) {
      try {
        global.localStorage.setItem(
          this.translationPromptStorageKey(editionId),
          "1"
        );
      } catch (_err) {
        // Ignore quota errors
      }
    }

    clearTranslationPromptDismissal(editionId) {
      try {
        global.localStorage.removeItem(
          this.translationPromptStorageKey(editionId)
        );
      } catch (_err) {
        // Ignore storage errors
      }
    }

    maybePromptTranslationDownload(activeEdition) {
      if (!activeEdition || this.currentView !== VIEWS.LIST) return;
      if (this.dialogController && this.dialogController.isOpen()) return;

      const editionId = String(activeEdition.id);
      if (
        this.isTranslationPromptDismissed(editionId) ||
        this.translationPromptRequested.has(editionId)
      ) {
        return;
      }

      this.translationPromptRequested.add(editionId);
      this.dialogController.open({
        title: "Download Translation?",
        primary: activeEdition.name || activeEdition.language || "Translation",
        secondary: `${activeEdition.language || "Translation"} \u2022 ~1 MB`,
        confirmLabel: "OK",
        onConfirm: () => this.startTranslationDownload(activeEdition),
        onCancel: () => {
          this.dismissTranslationPrompt(editionId);
          this.renderedListEditionId = null;
          this.render();
        }
      });
    }

    async startTranslationDownload(activeEdition) {
      const edition = activeEdition || this.translationStore.getActiveEdition();
      this.dismissTranslationPrompt(edition.id);
      const { ok } = await this.runDownloadTask({
        title: edition.name || "Downloading Translation",
        subtitle: edition.language || "",
        onSuccessView: this.currentView,
        onCancelView: this.currentView,
        task: (onProgress, signal) =>
          this.translationManager.downloadFullEdition(
            edition.id,
            onProgress,
            signal
          )
      });

      if (ok) {
        this.clearTranslationPromptDismissal(edition.id);
        this.renderedListEditionId = null;
        if (this.currentView === VIEWS.LIST) {
          this.render();
        }
      }
    }

    updateListHighlight(activeAyahNumber) {
      if (!this.elListView) return;
      const items = this.elListView.querySelectorAll(".list-ayah-item");
      let activeEl = null;

      for (let i = 0; i < items.length; i++) {
        const el = items[i];
        const aNum = Number(el.getAttribute("data-ayah"));
        const isMatch = aNum === activeAyahNumber;
        el.classList.toggle("highlighted", isMatch);
        if (isMatch) {
          activeEl = el;
        }
      }

      if (activeEl) {
        this.scrollListToAyah(activeEl, activeAyahNumber);
      }
      this.listSmoothScroll = false;
    }

    scrollWithinActiveListAyah(delta) {
      const list = this.elListView;
      if (!list) return false;

      const activeEl = list.querySelector(".list-ayah-item.highlighted");
      if (!activeEl) return false;

      const viewport = list.clientHeight;
      if (viewport <= 0 || activeEl.offsetHeight <= viewport) {
        return false;
      }

      const listRect = list.getBoundingClientRect();
      const rowRect = activeEl.getBoundingClientRect();
      const rowTop = rowRect.top - listRect.top;
      const rowBottom = rowRect.bottom - listRect.top;
      const maxScroll = Math.max(0, list.scrollHeight - viewport);
      const step = Math.max(40, viewport - 40);

      if (delta > 0) {
        if (rowBottom <= viewport + 1) return false;
        const target = Math.min(maxScroll, list.scrollTop + step);
        if (target <= list.scrollTop + 1) return false;
        list.scrollTo({ top: target, behavior: "smooth" });
        return true;
      }

      if (delta < 0) {
        if (rowTop >= -1) return false;
        const target = Math.max(0, list.scrollTop - step);
        if (target >= list.scrollTop - 1) return false;
        list.scrollTo({ top: target, behavior: "smooth" });
        return true;
      }

      return false;
    }

    scrollListToAyah(activeEl, activeAyahNumber) {
      const list = this.elListView;
      if (!list || !activeEl) return;

      const viewport = list.clientHeight;
      if (viewport <= 0) return;

      const banner = list.querySelector(".list-surah-banner");
      const isFirstAyah = Number(activeAyahNumber) === 1;
      const rowTop = activeEl.offsetTop;
      const rowHeight = activeEl.offsetHeight;

      let target;
      if (isFirstAyah && banner) {
        target = 0;
      } else if (rowHeight <= viewport) {
        target = rowTop + rowHeight / 2 - viewport / 2;
      } else {
        const prev = activeEl.previousElementSibling;
        const prevHeight =
          prev && prev.classList.contains("list-ayah-item")
            ? prev.offsetHeight
            : 0;
        const context = Math.min(prevHeight, 40);
        target = rowTop - context;
      }

      const maxScroll = Math.max(0, list.scrollHeight - viewport);
      target = Math.max(0, Math.min(maxScroll, target));

      const behavior = this.listSmoothScroll ? "smooth" : "auto";
      if (typeof list.scrollTo === "function") {
        list.scrollTo({ top: target, behavior });
      } else {
        list.scrollTop = target;
      }
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    try {
      const app = new KaiMushafApp();
      global.kaiMushafApp = app;
      app.init().catch((err) => {
        console.error("[KaiMushaf] init() error:", err);
      });
    } catch (err) {
      console.error("[KaiMushaf] Launch failed:", err);
    }
  });
})(window);
