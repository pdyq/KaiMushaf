(function (global) {
  "use strict";

  const MUSHAF_SCRIPT_VIEW = "mushaf script settings";
  const TAJWEED_GUIDE_VIEW = "tajweed guide";
  const LIST_DISPLAY_MODE_VIEW = "list display mode settings";
  const RECITER_LIST_VIEW = "reciter list settings";
  const PLAYER_MODE_VIEW = "player mode settings";
  const SURAH_DOWNLOAD_VIEW = "surah download settings";
  const THEME_VIEW = "theme settings";
  const ACCENT_VIEW = "accent settings";

  const MUSHAF_SCRIPT_STORAGE_KEY = "kaimushaf.mushafScript";
  const LIST_DISPLAY_MODE_STORAGE_KEY = "kaimushaf.listDisplayMode";
  const THEME_STORAGE_KEY = "kaimushaf.theme";
  const WAKE_LOCK_STORAGE_KEY = "kaimushaf.wakeLock";

  const SETTINGS_TAB_ORDER = Object.freeze(["global", "list", "player"]);

  const MUSHAF_SCRIPTS = [
    {
      id: "uthmani",
      baseScript: "uthmani",
      tajweed: false,
      label: "Uthmani",
      description: "Most widely used"
    },
    {
      id: "uthmani-tajweed",
      baseScript: "uthmani",
      tajweed: true,
      label: "Uthmani w/ Tajweed",
      description: "Most widely used, with Tajweed coloring"
    },
    {
      id: "indopak",
      baseScript: "indopak",
      tajweed: false,
      label: "IndoPak",
      description: "Commonly used in South Asia"
    },
    {
      id: "indopak-tajweed",
      baseScript: "indopak",
      tajweed: true,
      label: "IndoPak w/ Tajweed",
      description: "Commonly used in South Asia, with Tajweed coloring"
    }
  ];

  const LIST_DISPLAY_MODES = [
    {
      id: "both",
      label: "Arabic + Translation",
      description: "Show Quranic text with translation"
    },
    {
      id: "arabic",
      label: "Arabic only",
      description: "Show Quranic text without translation"
    },
    {
      id: "translation",
      label: "Translation only",
      description: "Show translation without Arabic text"
    }
  ];

  const TAJWEED_GUIDE_RULES = [
    {
      ruleClass: "tj-madd-6",
      title: "Obligatory Madd",
      badge: "4–6 counts",
      exampleHtml: 'وَلَا <span class="tj-madd-6">ٱلضَّآلِّينَ</span>',
      description: "Stretch vowel for 4–5 counts (Muttasil/Munfasil) or 6 counts (Lazim) when marked with Maddah (~)."
    },
    {
      ruleClass: "tj-madd-2",
      title: "Permissible Madd",
      badge: "2 counts",
      exampleHtml: 'مَ<span class="tj-madd-2">ـٰ</span>لِكِ يَوْمِ ٱلدِّينِ',
      description: "Stretch naturally for 2 counts on dagger Alif (ـٰ), small Waw/Ya, or when stopping at a verse end."
    },
    {
      ruleClass: "tj-ghunnah",
      title: "Ghunnah",
      badge: "2 counts",
      exampleHtml: '<span class="tj-ghunnah">إِنَّ</span> ٱللَّهَ',
      description: "Hold a resonant nasal hum through the nose for 2 counts on Noon (نّ) or Meem (مّ) with Shaddah."
    },
    {
      ruleClass: "tj-ikhfa",
      title: "Ikhfa (Concealment)",
      badge: "2 counts",
      exampleHtml: '<span class="tj-ikhfa">مِن شَ</span>رِّ',
      description: "Lightly hide Noon Sakinah, Tanween, or Meem Sakinah (before ب) with a 2-count nasal sound."
    },
    {
      ruleClass: "tj-idgham",
      title: "Idgham w/ Ghunnah",
      badge: "2 counts",
      exampleHtml: '<span class="tj-idgham">مَن يَ</span>قُولُ',
      description: "Merge Noon Sakinah or Tanween into ي ن م و (or م into م) with a 2-count nasal hum."
    },
    {
      ruleClass: "tj-iqlab",
      title: "Iqlab (Conversion)",
      badge: "2 counts",
      exampleHtml: '<span class="tj-iqlab">مِنۢ بَ</span>عْدِ',
      description: "Convert Noon Sakinah or Tanween into a light closed Meem (م) with 2 counts of Ghunnah before ب."
    },
    {
      ruleClass: "tj-qalqalah",
      title: "Qalqalah (Echo)",
      badge: "Echo",
      exampleHtml: 'قُلْ هُوَ ٱللَّهُ أَحَ<span class="tj-qalqalah">دٌ</span>',
      description: "Produce a crisp echoing bounce when ق ط ب ج د carries Sukun or is stopped on at a pause."
    },
    {
      ruleClass: "tj-silent",
      title: "Silent Letter",
      badge: "Silent",
      exampleHtml: '<span class="tj-silent">ٱل</span>رَّحْمَـٰنِ',
      description: "Do not pronounce Hamzat al-Wasl (ٱ), Lam Shamsiyyah before sun letters, or Noon before ر / ل."
    }
  ];

  const THEMES = [
    {
      id: "light",
      label: "Light",
      description: "High-contrast white & cream"
    },
    {
      id: "dark",
      label: "Dark",
      description: "Low-glare dark charcoal"
    },
    {
      id: "paper",
      label: "Paper",
      description: "Warm yellow parchment"
    }
  ];

  const MAX_SEARCH_QUERY_LEN = 24;
  const BACK_TO_PREV_COOLDOWN_MS = 350;

  const formatShortSurahName = global.MushafUtils.formatShortSurahName;

  function normalizeScriptId(scriptId) {
    const valid = MUSHAF_SCRIPTS.some((s) => s.id === scriptId);
    return valid ? scriptId : "uthmani";
  }

  function getScriptObject(scriptId) {
    const resolved = normalizeScriptId(scriptId);
    return MUSHAF_SCRIPTS.find((s) => s.id === resolved) || MUSHAF_SCRIPTS[0];
  }

  function applyScriptToDocument(scriptId) {
    const scriptObj = getScriptObject(scriptId);
    const tajweedAttr = scriptObj.tajweed ? "on" : "off";
    if (document.documentElement) {
      document.documentElement.setAttribute("data-script", scriptObj.id);
      document.documentElement.setAttribute("data-tajweed", tajweedAttr);
    }
    if (document.body) {
      document.body.setAttribute("data-script", scriptObj.id);
      document.body.setAttribute("data-tajweed", tajweedAttr);
    }
    return scriptObj.id;
  }

  function readStoredScript() {
    try {
      const saved = global.localStorage
        ? global.localStorage.getItem(MUSHAF_SCRIPT_STORAGE_KEY)
        : null;
      return normalizeScriptId(saved);
    } catch (_err) {
      return "uthmani";
    }
  }

  function normalizeListDisplayMode(modeId) {
    const valid = LIST_DISPLAY_MODES.some((m) => m.id === modeId);
    return valid ? modeId : "both";
  }

  function readStoredListDisplayMode() {
    try {
      const saved = global.localStorage
        ? global.localStorage.getItem(LIST_DISPLAY_MODE_STORAGE_KEY)
        : null;
      return normalizeListDisplayMode(saved);
    } catch (_err) {
      return "both";
    }
  }

  function normalizeThemeId(themeId) {
    const valid = THEMES.some((t) => t.id === themeId);
    return valid ? themeId : "light";
  }

  function applyThemeToDocument(themeId) {
    const resolved = normalizeThemeId(themeId);
    if (document.documentElement) {
      document.documentElement.setAttribute("data-theme", resolved);
    }
    if (document.body) {
      document.body.setAttribute("data-theme", resolved);
    }
    return resolved;
  }

  function readStoredTheme() {
    try {
      const saved = global.localStorage
        ? global.localStorage.getItem(THEME_STORAGE_KEY)
        : null;
      return normalizeThemeId(saved);
    } catch (_err) {
      return "light";
    }
  }

  function readStoredWakeLock() {
    try {
      return global.localStorage
        ? global.localStorage.getItem(WAKE_LOCK_STORAGE_KEY) === "true"
        : false;
    } catch (_err) {
      return false;
    }
  }

  function createChevronElement() {
    const span = document.createElement("span");
    span.className = "kai-row-chevron";
    span.setAttribute("aria-hidden", "true");
    span.innerHTML =
      '<svg viewBox="0 0 12 16" width="12" height="14" fill="none">' +
        '<path d="M4 3L9 8L4 13" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />' +
      '</svg>';
    return span;
  }

  function createCheckboxElement(isChecked) {
    const box = document.createElement("span");
    box.className = "kai-checkbox-btn" + (isChecked ? " is-checked" : "");
    box.setAttribute("aria-hidden", "true");
    if (isChecked) {
      box.innerHTML =
        '<svg viewBox="0 0 14 14" width="12" height="12" fill="none">' +
          '<path d="M2.5 7.2L5.6 10.3L11.5 3.8" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" />' +
        '</svg>';
    }
    return box;
  }

  function createRadioElement(isChecked) {
    const ring = document.createElement("span");
    ring.className = "kai-radio-btn" + (isChecked ? " is-checked" : "");
    ring.setAttribute("aria-hidden", "true");
    const dot = document.createElement("span");
    dot.className = "kai-radio-dot";
    ring.appendChild(dot);
    return ring;
  }

  applyThemeToDocument(readStoredTheme());
  applyScriptToDocument(readStoredScript());

  class SettingsController {
    constructor(app, views) {
      this.app = app;
      this.VIEWS = views;

      this.downloadState = null;
      this.settingsOriginView = views.MUSHAF;

      this.activeTabId = "global";
      this.tabSelectedIndex = {
        global: 0,
        mushaf: 0,
        list: 0,
        player: 0
      };

      this.activeScriptId = applyScriptToDocument(readStoredScript());
      this.scriptSelectedIndex = Math.max(
        0,
        MUSHAF_SCRIPTS.findIndex((s) => s.id === this.activeScriptId)
      );
      this.tajweedGuideSelectedIndex = 0;

      this.listDisplayMode = readStoredListDisplayMode();
      this.listDisplayModeSelectedIndex = Math.max(
        0,
        LIST_DISPLAY_MODES.findIndex((m) => m.id === this.listDisplayMode)
      );

      this.activeThemeId = applyThemeToDocument(readStoredTheme());
      this.themeSelectedIndex = Math.max(
        0,
        THEMES.findIndex((t) => t.id === this.activeThemeId)
      );

      this.activeAccentId = global.AccentManager
        ? global.AccentManager.apply(global.AccentManager.load())
        : "purple";
      const accentOptions = this.getAccentOptions();
      this.accentSelectedIndex = Math.max(
        0,
        accentOptions.findIndex((a) => a.id === this.activeAccentId)
      );

      this.wakeLockSentinel = null;
      this.wakeLockEnabled = readStoredWakeLock();
      if (this.wakeLockEnabled) {
        this.requestScreenWakeLock();
      }

      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible" && this.wakeLockEnabled) {
          this.wakeLockSentinel = null;
          this.requestScreenWakeLock();
        }
      });

      this.translationLanguageIndex = 0;
      this.reciterSelectedIndex = 0;
      this.surahDownloadSelectedIndex = 0;
      this.surahConfirmSheet = null;
      this.searchQuery = "";
      this.isSearchComposing = false;
      this.lastSearchNonEmptyAt = 0;

      this.translationItemIndex = 0;
      this.selectedTranslationLanguage = "English";

      this.ensureDownloadViewElements();
      this.ensureSettingsViewElements();
    }

    ensureDownloadViewElements() {
      let viewEl = document.getElementById("download-view");
      if (!viewEl) {
        viewEl = document.createElement("section");
        viewEl.id = "download-view";
        viewEl.className = "view download-view";
        viewEl.setAttribute("dir", "ltr");
        viewEl.hidden = true;

        const appShell = document.getElementById("app") || document.body;
        const softkeyBar = appShell.querySelector(".softkey-bar");
        if (softkeyBar) {
          appShell.insertBefore(viewEl, softkeyBar);
        } else {
          appShell.appendChild(viewEl);
        }
      }

      if (!viewEl.querySelector("#download-title")) {
        viewEl.innerHTML =
          '<div class="download-dialog-card">' +
            '<div class="download-main">' +
              '<div id="download-title" class="download-title">Downloading...</div>' +
              '<div id="download-subtitle" class="download-subtitle"></div>' +
            '</div>' +
            '<div class="download-bottom-bar">' +
              '<div class="download-progress-meta">' +
                '<span id="download-status" class="download-status">Connecting...</span>' +
                '<span id="download-percent" class="download-percent">0%</span>' +
              '</div>' +
              '<div class="download-progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100">' +
                '<div id="download-progress-fill" class="download-progress-fill"></div>' +
              '</div>' +
            '</div>' +
          '</div>';
      }

      this.elDownloadView = viewEl;
      this.elDownloadTitle = viewEl.querySelector("#download-title");
      this.elDownloadSubtitle = viewEl.querySelector("#download-subtitle");
      this.elDownloadProgressFill = viewEl.querySelector("#download-progress-fill");
      this.elDownloadStatus = viewEl.querySelector("#download-status");
      this.elDownloadPercent = viewEl.querySelector("#download-percent");
    }

    ensureSettingsViewElements() {
      let viewEl = document.getElementById("settings-view");
      if (!viewEl) {
        viewEl = document.createElement("section");
        viewEl.id = "settings-view";
        viewEl.className = "view settings-view";
        viewEl.setAttribute("dir", "ltr");
        viewEl.hidden = true;

        const appShell = document.getElementById("app") || document.body;
        const softkeyBar = appShell.querySelector(".softkey-bar");
        if (softkeyBar) {
          appShell.insertBefore(viewEl, softkeyBar);
        } else {
          appShell.appendChild(viewEl);
        }
      }

      if (!viewEl.querySelector("#settings-body")) {
        viewEl.innerHTML =
          '<div id="settings-tabs-bar" class="kai-tab-bar" role="tablist" hidden></div>' +
          '<div id="settings-search-wrap" class="kai-search-field is-hidden" hidden>' +
              '<svg class="kai-search-field-icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">' +
                '<circle cx="7" cy="7" r="4.8" stroke="currentColor" stroke-width="2" />' +
                '<line x1="10.8" y1="10.8" x2="14.5" y2="14.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" />' +
              '</svg>' +
              '<input id="settings-search-input" class="kai-search-field-input" type="search" ' +
                'placeholder="Type to search..." maxlength="' + MAX_SEARCH_QUERY_LEN + '" ' +
                'autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" />' +
              '<span id="settings-search-count" class="kai-search-field-count"></span>' +
          '</div>' +
          '<div id="settings-body" class="settings-body"></div>';
      }

      this.elSettingsView = viewEl;
      this.elSettingsTabsBar = viewEl.querySelector("#settings-tabs-bar");
      this.elSettingsSearchWrap = viewEl.querySelector("#settings-search-wrap");
      this.elSettingsSearchPill = viewEl.querySelector("#settings-search-wrap");
      this.elSettingsSearchInput = viewEl.querySelector("#settings-search-input");
      this.elSettingsSearchCount = viewEl.querySelector("#settings-search-count");
      this.elSettingsBody = viewEl.querySelector("#settings-body");

      if (this.elSettingsSearchInput && !this.elSettingsSearchInput._kaiBound) {
        this.elSettingsSearchInput._kaiBound = true;

        this.elSettingsSearchInput.addEventListener("compositionstart", () => {
          this.isSearchComposing = true;
        });

        this.elSettingsSearchInput.addEventListener("compositionend", () => {
          this.isSearchComposing = false;
          this.updateSearchQuery(this.elSettingsSearchInput.value);
        });

        this.elSettingsSearchInput.addEventListener("input", () => {
          this.updateSearchQuery(this.elSettingsSearchInput.value);
        });
      }
    }

    isUnifiedRootView(view = this.app.currentView) {
      return (
        view === this.VIEWS.LIST_SETTINGS ||
        view === this.VIEWS.PLAYER_SETTINGS ||
        view === this.VIEWS.GLOBAL_SETTINGS
      );
    }

    isSettingsView(view = this.app.currentView) {
      return (
        this.isUnifiedRootView(view) ||
        view === MUSHAF_SCRIPT_VIEW ||
        view === TAJWEED_GUIDE_VIEW ||
        view === LIST_DISPLAY_MODE_VIEW ||
        view === RECITER_LIST_VIEW ||
        view === PLAYER_MODE_VIEW ||
        view === SURAH_DOWNLOAD_VIEW ||
        view === THEME_VIEW ||
        view === ACCENT_VIEW ||
        view === this.VIEWS.TRANSLATION_LANGUAGES ||
        view === this.VIEWS.TRANSLATION_LIST
      );
    }

    isSearchableListView(view = this.app.currentView) {
      return (
        view === this.VIEWS.TRANSLATION_LANGUAGES ||
        view === RECITER_LIST_VIEW ||
        view === SURAH_DOWNLOAD_VIEW
      );
    }

    // --- Script, Display Mode, Theme, Accent & Wake Lock Helpers ---

    getMushafScriptMetadata(scriptId = this.activeScriptId) {
      return getScriptObject(scriptId);
    }

    commitMushafScript(scriptId) {
      const prevScript = getScriptObject(this.activeScriptId);
      const resolved = applyScriptToDocument(scriptId);
      const nextScript = getScriptObject(resolved);
      this.activeScriptId = resolved;

      try {
        if (global.localStorage) {
          global.localStorage.setItem(MUSHAF_SCRIPT_STORAGE_KEY, resolved);
        }
      } catch (_err) {
        // Ignore storage quota errors
      }

      if (this.app) {
        this.app.renderedScreenKey = null;
        this.app.renderedListSurah = null;

        if (typeof this.app.onMushafScriptChange === "function") {
          this.app.onMushafScriptChange(nextScript, prevScript);
        } else if (
          prevScript.baseScript !== nextScript.baseScript &&
          this.app.layoutEngine &&
          typeof this.app.layoutEngine.clearMemoryCache === "function"
        ) {
          const currentSub =
            typeof this.app.getActiveSubPageNumber === "function"
              ? this.app.getActiveSubPageNumber()
              : 1;
          this.app.layoutEngine.clearMemoryCache(true);
          if (typeof this.app.syncScreenToActiveAyah === "function") {
            this.app.syncScreenToActiveAyah(currentSub);
          }
        }
      }
    }

    getListDisplayMode() {
      return normalizeListDisplayMode(this.listDisplayMode);
    }

    getListDisplayModeMetadata(modeId = this.listDisplayMode) {
      const resolved = normalizeListDisplayMode(modeId);
      return LIST_DISPLAY_MODES.find((m) => m.id === resolved) || LIST_DISPLAY_MODES[0];
    }

    commitListDisplayMode(modeId) {
      const resolved = normalizeListDisplayMode(modeId);
      this.listDisplayMode = resolved;
      try {
        if (global.localStorage) {
          global.localStorage.setItem(LIST_DISPLAY_MODE_STORAGE_KEY, resolved);
        }
      } catch (_err) {
        // Ignore storage quota errors
      }
      if (this.app) {
        this.app.renderedListSurah = null;
        this.app.renderedListDisplayMode = null;
      }
    }

    getCurrentThemeId() {
      const domTheme =
        (document.body && document.body.getAttribute("data-theme")) ||
        (document.documentElement &&
          document.documentElement.getAttribute("data-theme"));
      if (domTheme && THEMES.some((t) => t.id === domTheme)) {
        this.activeThemeId = domTheme;
        return domTheme;
      }
      return normalizeThemeId(this.activeThemeId || readStoredTheme());
    }

    getThemeMetadata(themeId = this.getCurrentThemeId()) {
      const resolved = normalizeThemeId(themeId);
      return THEMES.find((t) => t.id === resolved) || THEMES[0];
    }

    commitTheme(themeId) {
      const resolved = applyThemeToDocument(themeId);
      this.activeThemeId = resolved;
      this.applyAccentPreview(this.activeAccentId);
      try {
        if (global.localStorage) {
          global.localStorage.setItem(THEME_STORAGE_KEY, resolved);
        }
      } catch (_err) {
        // Ignore storage quota errors
      }
    }

    getAccentOptions() {
      const currentTheme = this.getCurrentThemeId();
      if (
        global.AccentManager &&
        typeof global.AccentManager.getOptions === "function"
      ) {
        return global.AccentManager.getOptions(currentTheme);
      }
      return [{ id: "purple", label: "Purple", swatchColor: "#6219d6" }];
    }

    getAccentLabel(accentId = this.activeAccentId) {
      const currentTheme = this.getCurrentThemeId();
      if (
        global.AccentManager &&
        typeof global.AccentManager.getAccentLabel === "function"
      ) {
        return global.AccentManager.getAccentLabel(accentId, currentTheme);
      }
      return "Purple";
    }

    applyAccentPreview(accentId) {
      const resolved = accentId || "purple";
      if (
        global.AccentManager &&
        typeof global.AccentManager.apply === "function"
      ) {
        global.AccentManager.apply(resolved);
      } else {
        if (document.documentElement) {
          document.documentElement.setAttribute("data-accent", resolved);
        }
        if (document.body) {
          document.body.setAttribute("data-accent", resolved);
        }
      }
    }

    commitAccent(accentId) {
      if (
        global.AccentManager &&
        typeof global.AccentManager.setAccent === "function"
      ) {
        this.activeAccentId = global.AccentManager.setAccent(accentId);
      } else {
        this.activeAccentId = accentId || "purple";
        this.applyAccentPreview(this.activeAccentId);
      }
    }

    toggleWakeLock() {
      this.wakeLockEnabled = !this.wakeLockEnabled;
      try {
        if (global.localStorage) {
          global.localStorage.setItem(
            WAKE_LOCK_STORAGE_KEY,
            this.wakeLockEnabled ? "true" : "false"
          );
        }
      } catch (_err) {
        // Ignore storage quota errors
      }
      if (this.wakeLockEnabled) {
        this.requestScreenWakeLock();
      } else {
        this.releaseScreenWakeLock();
      }
    }

    requestScreenWakeLock() {
      try {
        if (navigator && typeof navigator.requestWakeLock === "function") {
          if (!this.wakeLockSentinel) {
            this.wakeLockSentinel = navigator.requestWakeLock("screen");
          }
          return;
        }
        if (
          navigator &&
          navigator.wakeLock &&
          typeof navigator.wakeLock.request === "function"
        ) {
          navigator.wakeLock
            .request("screen")
            .then((sentinel) => {
              this.wakeLockSentinel = sentinel;
            })
            .catch(() => {});
        }
      } catch (_err) {
        // Ignore unsupported wake lock errors
      }
    }

    releaseScreenWakeLock() {
      try {
        if (this.wakeLockSentinel) {
          if (typeof this.wakeLockSentinel.unlock === "function") {
            this.wakeLockSentinel.unlock();
          } else if (typeof this.wakeLockSentinel.release === "function") {
            this.wakeLockSentinel.release();
          }
        }
      } catch (_err) {
        // Ignore release errors
      }
      this.wakeLockSentinel = null;
    }

    refreshCatalogAsync(forceRefresh = false) {
      this.app.translationStore
        .fetchCatalog(forceRefresh, () => {
          if (this.isSettingsView()) {
            this.app.render();
          }
        })
        .catch(() => {});
    }

    refreshReciterCatalogAsync(forceRefresh = false) {
      if (!this.app.audioPlayer) return;
      this.app.audioPlayer
        .fetchReciterCatalog(forceRefresh, () => {
          if (this.isSettingsView()) {
            this.app.render();
          }
        })
        .catch(() => {});
    }

    // --- 4-Tab KaiOS Settings Model (Global | Mushaf | List | Player) ---

    buildSettingsTabs() {
      const store = this.app.translationStore;
      const player = this.app.audioPlayer;

      const currentScript = this.getMushafScriptMetadata();
      const activeEdition = store.getActiveEdition();
      const listModeMeta = this.getListDisplayModeMetadata();
      const currentTheme = this.getThemeMetadata();
      const currentAccentLabel = this.getAccentLabel(this.activeAccentId);

      const editionName = activeEdition.name || "Dr. Mustafa Khattab";
      const editionLang = activeEdition.language || "English";
      const editionDownloaded =
        this.app.translationManager.isEditionDownloadedSync(activeEdition.id);

      const tabs = [
        {
          id: "global",
          title: "Global",
          viewName: this.VIEWS.GLOBAL_SETTINGS,
          items: [
            {
              id: "replay-tutorial",
              tabId: "global",
              kind: "drilldown",
              primary: "Quick Guide",
              secondary: "4-page visual guide",
              showChevron: false,
              softCenterLabel: "Select",
              onActivate: () => {
                if (this.app && this.app.tutorialController) {
                  this.app.tutorialController.open({ fromSettings: true });
                }
              }
            },
            {
              id: "global-script",
              tabId: "global",
              kind: "drilldown",
              primary: "Arabic Script",
              secondary: currentScript.label,
              softCenterLabel: "Select",
              onActivate: () => this.openMushafScriptMenu()
            },
            {
              id: "global-theme",
              tabId: "global",
              kind: "drilldown",
              primary: "Theme",
              secondary: currentTheme.label,
              softCenterLabel: "Select",
              onActivate: () => this.openThemeMenu()
            },
            {
              id: "global-accent",
              tabId: "global",
              kind: "drilldown",
              primary: "Accent Color",
              secondary: currentAccentLabel,
              swatchId: this.activeAccentId,
              softCenterLabel: "Select",
              onActivate: () => this.openAccentMenu()
            },
            {
              id: "global-wakelock",
              tabId: "global",
              kind: "toggle",
              checked: this.wakeLockEnabled,
              primary: "Keep Screen Awake",
              softCenterLabel: this.wakeLockEnabled ? "Off" : "On",
              onActivate: () => {
                this.toggleWakeLock();
                this.app.render();
              }
            }
          ]
        },
        {
          id: "list",
          title: "List",
          viewName: this.VIEWS.LIST_SETTINGS,
          items: [
            {
              id: "list-display-mode",
              tabId: "list",
              kind: "drilldown",
              primary: "Display Mode",
              secondary: listModeMeta.label,
              softCenterLabel: "Select",
              onActivate: () => this.openListDisplayModeMenu()
            },
            {
              id: "list-translation",
              tabId: "list",
              kind: "drilldown",
              primary: "Translation",
              secondary: `${editionLang} \u2022 ${editionName}`,
              softCenterLabel: "Select",
              onActivate: () => this.openTranslationLanguagesMenu()
            },
            {
              id: "list-translation-download",
              tabId: "list",
              kind: "action",
              primary: "Download Translation",
              secondary:
                editionDownloaded === true
                  ? "Saved offline"
                  : editionDownloaded === false
                    ? `${editionName} \u2022 Not downloaded`
                    : `${editionName} \u2022 Full edition`,
              softCenterLabel: "OK",
              onActivate: () => {
                if (
                  this.app.translationManager.isEditionDownloadedSync(
                    activeEdition.id
                  ) === true
                ) {
                  this.app.showToast("Translation already saved");
                  return;
                }
                this.app.startTranslationDownload(activeEdition);
              }
            }
          ]
        }
      ];

      if (player) {
        const reciter = player.getActiveReciter();
        const modeMeta = player.getPlayerModeMetadata();
        const autoCacheOn = player.isAutoCacheEnabled();

        tabs.push({
          id: "player",
          title: "Player",
          viewName: this.VIEWS.PLAYER_SETTINGS,
          items: [
            {
              id: "player-reciter",
              tabId: "player",
              kind: "drilldown",
              primary: "Reciter",
              secondary: reciter.name,
              softCenterLabel: "Select",
              onActivate: () => this.openReciterListMenu()
            },
            {
              id: "player-mode",
              tabId: "player",
              kind: "drilldown",
              primary: "Default Player Mode",
              secondary: modeMeta.label,
              softCenterLabel: "Select",
              onActivate: () => this.openPlayerModeMenu()
            },
            {
              id: "player-autocache",
              tabId: "player",
              kind: "toggle",
              checked: autoCacheOn,
              primary: "Auto-Cache Audio",
              secondary: "Save played verses for offline use",
              softCenterLabel: autoCacheOn ? "Off" : "On",
              onActivate: () => {
                player.toggleAutoCache();
                this.app.render();
              }
            },
            {
              id: "player-download-surah",
              tabId: "player",
              kind: "drilldown",
              primary: "Download Surah Audio",
              secondary: reciter.name,
              softCenterLabel: "Select",
              onActivate: () => this.openSurahDownloadMenu()
            },
            {
              id: "player-clear-cache",
              tabId: "player",
              kind: "action",
              primary: "Offline Audio Cache",
              secondary: player.getFormattedCacheSummary(),
              softCenterLabel: "Clear",
              onActivate: () => {
                this.app.dialogController.open({
                  title: "Clear Audio Cache?",
                  primary: player.getFormattedCacheSummary(),
                  secondary: "Downloaded audio will be removed",
                  confirmLabel: "OK",
                  onConfirm: () => {
                    this.app.render();
                    player.clearAudioCache().then(() => this.app.render());
                  }
                });
              }
            }
          ]
        });
      }

      return tabs;
    }

    resolveActiveTab(tabs) {
      const view = this.app.currentView;
      if (view === this.VIEWS.GLOBAL_SETTINGS) {
        this.activeTabId = "global";
      } else if (view === this.VIEWS.LIST_SETTINGS) {
        this.activeTabId = "list";
      } else if (view === this.VIEWS.PLAYER_SETTINGS) {
        this.activeTabId = "player";
      }

      let tab = tabs.find((t) => t.id === this.activeTabId);
      if (!tab) {
        this.activeTabId = "global";
        tab = tabs[0];
      }
      return tab;
    }

    switchToTab(tabId, tabs = this.buildSettingsTabs()) {
      const targetTab = tabs.find((t) => t.id === tabId) || tabs[0];
      if (!targetTab) return;
      this.activeTabId = targetTab.id;
      this.app.currentView = targetTab.viewName;
      this.app.render();
    }

    stepSettingsTab(delta) {
      const tabs = this.buildSettingsTabs();
      if (tabs.length === 0) return;
      const curTab = this.resolveActiveTab(tabs);
      const curIdx = Math.max(0, tabs.findIndex((t) => t.id === curTab.id));
      const nextIdx = (curIdx + delta + tabs.length) % tabs.length;
      this.switchToTab(tabs[nextIdx].id, tabs);
    }

    focusUnifiedItemById(itemId) {
      const tabs = this.buildSettingsTabs();
      for (let t = 0; t < tabs.length; t++) {
        const tab = tabs[t];
        const idx = tab.items.findIndex((item) => item.id === itemId);
        if (idx >= 0) {
          this.activeTabId = tab.id;
          this.tabSelectedIndex[tab.id] = idx;
          return;
        }
      }
    }

    openTabbedSettings(originView, targetTabId) {
      this.ensureSettingsViewElements();
      this.app.jumpController.resetBackKeyTracking();
      this.blurSearchInput();
      this.surahConfirmSheet = null;
      this.settingsOriginView = originView;

      const tabs = this.buildSettingsTabs();
      const targetTab = tabs.find((t) => t.id === targetTabId) || tabs[0];
      this.activeTabId = targetTab.id;

      if (typeof this.tabSelectedIndex[this.activeTabId] !== "number") {
        this.tabSelectedIndex[this.activeTabId] = 0;
      }

      if (this.app.audioPlayer) {
        this.app.audioPlayer.refreshCacheStats();
      }

      this.app.currentView = targetTab.viewName;
      this.app.render();
    }

    // --- Download Task Flow ---

    runDownloadTask(options) {
      this.ensureDownloadViewElements();
      const {
        title = "Downloading...",
        subtitle = "",
        onSuccessView =
          this.app.currentView === this.VIEWS.DOWNLOAD
            ? this.VIEWS.MUSHAF
            : this.app.currentView,
        onCancelView =
          this.app.currentView === this.VIEWS.DOWNLOAD
            ? this.VIEWS.MUSHAF
            : this.app.currentView,
        task
      } = options;

      return new Promise((resolve) => {
        const executeAttempt = () => {
          const controller =
            typeof AbortController === "function" ? new AbortController() : null;

          this.app.currentView = this.VIEWS.DOWNLOAD;
          this.downloadState = {
            title,
            subtitle,
            status: "Connecting...",
            percent: 0,
            hasError: false,
            controller,
            retry: executeAttempt,
            finish: (ok, result = null) => {
              this.downloadState = null;
              this.app.currentView = ok ? onSuccessView : onCancelView;
              this.app.renderedScreenKey = null;
              this.app.renderedListSurah = null;
              if (this.app.audioPlayer && typeof this.app.audioPlayer.refreshCacheStats === "function") {
                this.app.audioPlayer.refreshCacheStats();
              }
              this.app.render();
              resolve({ ok, result });
            }
          };

          this.app.render();

          Promise.resolve()
            .then(() =>
              task(
                (progress) => {
                  if (!this.downloadState || this.downloadState.controller !== controller) {
                    return;
                  }
                  if (typeof progress.percent === "number" || progress.percent === null) {
                    this.downloadState.percent = progress.percent;
                  }
                  if (progress.status) {
                    this.downloadState.status = progress.status;
                  }
                  this.updateDownloadViewProgress();
                },
                controller ? controller.signal : null
              )
            )
            .then((result) => {
              if (!this.downloadState || this.downloadState.controller !== controller) {
                return;
              }
              this.downloadState.finish(true, result);
            })
            .catch((err) => {
              if (!this.downloadState || this.downloadState.controller !== controller) {
                return;
              }
              if (err && err.name === "AbortError") {
                this.downloadState.finish(false);
                return;
              }
              this.downloadState.hasError = true;
              this.downloadState.status = "Download failed";
              this.app.render();
            });
        };

        executeAttempt();
      });
    }

    abortActiveDownload() {
      const st = this.downloadState;
      if (!st) return;
      if (st.controller) {
        try {
          st.controller.abort();
        } catch (_err) {
          // Ignore abort errors
        }
      }
      st.finish(false);
    }

    updateDownloadViewProgress() {
      this.ensureDownloadViewElements();
      const st = this.downloadState;
      if (!st || this.app.currentView !== this.VIEWS.DOWNLOAD || !this.elDownloadView) {
        return;
      }

      this.elDownloadStatus.textContent = st.status;
      this.elDownloadStatus.classList.toggle("is-error", Boolean(st.hasError));

      if (st.hasError) {
        this.elDownloadPercent.textContent = "!";
        this.elDownloadProgressFill.classList.remove("is-indeterminate");
        this.elDownloadProgressFill.classList.add("is-error");
        this.elDownloadProgressFill.style.width = "100%";
      } else if (typeof st.percent === "number") {
        const clamped = Math.max(0, Math.min(100, Math.round(st.percent)));
        this.elDownloadPercent.textContent = `${clamped}%`;
        this.elDownloadProgressFill.classList.remove("is-indeterminate", "is-error");
        this.elDownloadProgressFill.style.width = `${clamped}%`;
      } else {
        this.elDownloadPercent.textContent = "...";
        this.elDownloadProgressFill.classList.remove("is-error");
        this.elDownloadProgressFill.classList.add("is-indeterminate");
        this.elDownloadProgressFill.style.width = "100%";
      }
    }

    handleDownloadKeyDown(e) {
      const st = this.downloadState;
      if (!st) return;

      if (st.hasError && (e.key === "Enter" || e.key === "SoftCenter")) {
        e.preventDefault();
        st.retry();
        return;
      }

      if (
        e.key === "SoftLeft" ||
        e.key === "SoftRight" ||
        e.key === "Backspace" ||
        e.key === "Escape"
      ) {
        e.preventDefault();
        this.abortActiveDownload();
      }
    }

    renderDownloadView() {
      this.ensureDownloadViewElements();
      const st = this.downloadState;
      if (!st) return;

      this.elDownloadTitle.textContent = st.title;
      this.elDownloadSubtitle.textContent = st.subtitle;
      this.elDownloadSubtitle.hidden = !st.subtitle;
      this.updateDownloadViewProgress();

      this.app.elHeaderPage.classList.remove("is-hidden");
      this.app.elHeaderPage.textContent = "Download";
      this.app.elHeaderSurah.classList.remove("surah-calligraphy");
      this.app.elHeaderSurah.textContent = "";
      this.app.elSoftLeft.textContent = "Cancel";
      this.app.elSoftCenter.textContent = st.hasError ? "Retry" : "";
      this.app.elSoftRight.textContent = "";
    }

    // --- Search Helpers (Languages, Reciters & Surah Downloader) ---

    focusSearchInput() {
      if (!this.elSettingsSearchInput) return;
      if (this.surahConfirmSheet) return;
      if (document.activeElement !== this.elSettingsSearchInput) {
        this.elSettingsSearchInput.focus();
      }
    }

    blurSearchInput() {
      this.isSearchComposing = false;
      if (
        this.elSettingsSearchInput &&
        document.activeElement === this.elSettingsSearchInput
      ) {
        this.elSettingsSearchInput.blur();
      }
    }

    getFilteredTranslationLanguages() {
      const allLanguages = this.app.translationStore.getAvailableLanguages();
      const rawQuery = this.searchQuery.trim();
      if (!rawQuery) {
        return allLanguages;
      }

      const needle = rawQuery.toLowerCase();
      const prefixMatches = [];
      const substringMatches = [];

      for (let i = 0; i < allLanguages.length; i++) {
        const lang = allLanguages[i];
        const lowerLang = lang.toLowerCase();
        if (lowerLang.startsWith(needle)) {
          prefixMatches.push(lang);
        } else if (lowerLang.includes(needle)) {
          substringMatches.push(lang);
        }
      }

      return prefixMatches.concat(substringMatches);
    }

    getFilteredReciters() {
      if (!this.app.audioPlayer) return [];
      const allReciters = this.app.audioPlayer.getAvailableReciters();
      const rawQuery = this.searchQuery.trim();
      if (!rawQuery) {
        return allReciters;
      }

      const needle = rawQuery.toLowerCase();
      const prefixMatches = [];
      const substringMatches = [];

      for (let i = 0; i < allReciters.length; i++) {
        const reciter = allReciters[i];
        const lowerName = reciter.name.toLowerCase();
        const lowerId = String(reciter.id).toLowerCase();
        if (lowerName.startsWith(needle)) {
          prefixMatches.push(reciter);
        } else if (lowerName.includes(needle) || lowerId.includes(needle)) {
          substringMatches.push(reciter);
        }
      }

      return prefixMatches.concat(substringMatches);
    }

    getAllSurahDownloadItems() {
      const pm = this.app.packManager;
      const player = this.app.audioPlayer;
      const totalSurahs = pm.getSurahCount() || 114;
      const items = [];

      for (let sNum = 1; sNum <= totalSurahs; sNum++) {
        const sInfo = pm.getSurahInfo(sNum);
        const shortName = sInfo ? formatShortSurahName(sInfo.surahNameEn) : `Surah ${sNum}`;
        const totalCount = sInfo && Array.isArray(sInfo.ayahs) ? sInfo.ayahs.length : 0;

        let cachedCount = 0;
        if (player && typeof player.getSurahCacheStatus === "function") {
          const status = player.getSurahCacheStatus(sNum);
          if (status && typeof status.cached === "number") {
            cachedCount = Math.min(totalCount, Math.max(0, status.cached));
          }
        }

        items.push({
          surahNumber: sNum,
          name: shortName,
          totalCount,
          cachedCount,
          isComplete: totalCount > 0 && cachedCount >= totalCount
        });
      }

      return items;
    }

    getFilteredSurahDownloadItems() {
      const allSurahs = this.getAllSurahDownloadItems();
      const rawQuery = this.searchQuery.trim();
      if (!rawQuery) {
        return allSurahs;
      }

      const needle = rawQuery.toLowerCase();
      const exactNum = [];
      const prefixMatches = [];
      const substringMatches = [];

      for (let i = 0; i < allSurahs.length; i++) {
        const item = allSurahs[i];
        const numStr = String(item.surahNumber);
        const lowerName = item.name.toLowerCase();
        const normalizedName = lowerName.replace(/[^a-z0-9]/g, "");
        const normalizedNeedle = needle.replace(/[^a-z0-9]/g, "");

        if (numStr === needle) {
          exactNum.push(item);
        } else if (
          numStr.startsWith(needle) ||
          lowerName.startsWith(needle) ||
          (normalizedNeedle && normalizedName.startsWith(normalizedNeedle))
        ) {
          prefixMatches.push(item);
        } else if (
          lowerName.includes(needle) ||
          (normalizedNeedle && normalizedName.includes(normalizedNeedle))
        ) {
          substringMatches.push(item);
        }
      }

      return exactNum.concat(prefixMatches, substringMatches);
    }

    updateSearchQuery(nextQuery) {
      const view = this.app.currentView;

      if (this.searchQuery.length > 0 && nextQuery.length === 0) {
        this.lastSearchNonEmptyAt = Date.now();
      } else if (nextQuery.length > 0) {
        this.lastSearchNonEmptyAt = Date.now();
      }

      if (view === SURAH_DOWNLOAD_VIEW) {
        const prevFiltered = this.getFilteredSurahDownloadItems();
        const prevSurahNum = prevFiltered[this.surahDownloadSelectedIndex]
          ? prevFiltered[this.surahDownloadSelectedIndex].surahNumber
          : null;

        this.searchQuery = nextQuery.slice(0, MAX_SEARCH_QUERY_LEN);
        const nextFiltered = this.getFilteredSurahDownloadItems();

        if (nextFiltered.length === 0) {
          this.surahDownloadSelectedIndex = 0;
        } else if (prevSurahNum) {
          const preservedIdx = nextFiltered.findIndex((s) => s.surahNumber === prevSurahNum);
          this.surahDownloadSelectedIndex = preservedIdx >= 0 ? preservedIdx : 0;
        } else {
          this.surahDownloadSelectedIndex = 0;
        }
      } else if (view === RECITER_LIST_VIEW) {
        const prevFiltered = this.getFilteredReciters();
        const prevSelectedId = prevFiltered[this.reciterSelectedIndex]
          ? prevFiltered[this.reciterSelectedIndex].id
          : null;

        this.searchQuery = nextQuery.slice(0, MAX_SEARCH_QUERY_LEN);
        const nextFiltered = this.getFilteredReciters();

        if (nextFiltered.length === 0) {
          this.reciterSelectedIndex = 0;
        } else if (prevSelectedId) {
          const preservedIdx = nextFiltered.findIndex((r) => r.id === prevSelectedId);
          this.reciterSelectedIndex = preservedIdx >= 0 ? preservedIdx : 0;
        } else {
          this.reciterSelectedIndex = 0;
        }
      } else {
        const prevFiltered = this.getFilteredTranslationLanguages();
        const prevSelectedLang = prevFiltered[this.translationLanguageIndex] || null;

        this.searchQuery = nextQuery.slice(0, MAX_SEARCH_QUERY_LEN);
        const nextFiltered = this.getFilteredTranslationLanguages();

        if (nextFiltered.length === 0) {
          this.translationLanguageIndex = 0;
        } else if (prevSelectedLang) {
          const preservedIdx = nextFiltered.findIndex(
            (lang) => lang.toLowerCase() === prevSelectedLang.toLowerCase()
          );
          this.translationLanguageIndex = preservedIdx >= 0 ? preservedIdx : 0;
        } else {
          this.translationLanguageIndex = 0;
        }
      }

      this.app.render();
    }

    clearSearch() {
      this.isSearchComposing = false;
      this.searchQuery = "";
      this.lastSearchNonEmptyAt = Date.now();

      if (this.elSettingsSearchInput) {
        this.elSettingsSearchInput.value = "";
      }

      if (this.app.currentView === SURAH_DOWNLOAD_VIEW) {
        const curAyah = this.app.getCurrentAyah();
        const curSurah = curAyah ? curAyah.surah : 1;
        this.surahDownloadSelectedIndex = Math.max(0, curSurah - 1);
      } else if (this.app.currentView === RECITER_LIST_VIEW && this.app.audioPlayer) {
        const reciters = this.app.audioPlayer.getAvailableReciters();
        const activeId = this.app.audioPlayer.getActiveReciter().id;
        const foundIdx = reciters.findIndex((r) => r.id === activeId);
        this.reciterSelectedIndex = foundIdx >= 0 ? foundIdx : 0;
      } else {
        const languages = this.app.translationStore.getAvailableLanguages();
        const activeLang = (
          this.app.translationStore.getActiveEdition().language || "English"
        ).toLowerCase();
        const foundIdx = languages.findIndex((lang) => lang.toLowerCase() === activeLang);
        this.translationLanguageIndex = foundIdx >= 0 ? foundIdx : 0;
      }

      this.app.render();
      this.focusSearchInput();
    }

    // --- Settings Entry Points & Submenus ---

    openMushafSettings() {
      this.openTabbedSettings(this.VIEWS.MUSHAF, "global");
    }

    openListSettings() {
      this.openTabbedSettings(this.VIEWS.LIST, "list");
    }

    openPlayerSettings() {
      this.openTabbedSettings(this.VIEWS.PLAYER, "player");
    }

    openGlobalSettings() {
      this.openTabbedSettings(this.settingsOriginView || this.VIEWS.MUSHAF, "global");
    }

    openMushafScriptMenu() {
      this.app.jumpController.resetBackKeyTracking();
      this.blurSearchInput();
      const foundIdx = MUSHAF_SCRIPTS.findIndex((s) => s.id === this.activeScriptId);
      this.scriptSelectedIndex = foundIdx >= 0 ? foundIdx : 0;
      this.app.currentView = MUSHAF_SCRIPT_VIEW;
      this.app.render();
    }

    openTajweedGuide() {
      this.app.jumpController.resetBackKeyTracking();
      this.blurSearchInput();
      this.tajweedGuideSelectedIndex = 0;
      this.app.currentView = TAJWEED_GUIDE_VIEW;
      this.app.render();
    }

    selectMushafScriptOption(scriptObj) {
      if (!scriptObj) return;
      this.commitMushafScript(scriptObj.id);
      this.app.render();
    }

    openListDisplayModeMenu() {
      this.app.jumpController.resetBackKeyTracking();
      this.blurSearchInput();
      const foundIdx = LIST_DISPLAY_MODES.findIndex((m) => m.id === this.listDisplayMode);
      this.listDisplayModeSelectedIndex = foundIdx >= 0 ? foundIdx : 0;
      this.app.currentView = LIST_DISPLAY_MODE_VIEW;
      this.app.render();
    }

    selectListDisplayModeOption(modeObj) {
      if (!modeObj) return;
      this.commitListDisplayMode(modeObj.id);
      this.app.render();
    }

    openPlayerModeMenu() {
      if (!this.app.audioPlayer) return;
      this.app.jumpController.resetBackKeyTracking();
      this.blurSearchInput();
      const modes = this.app.audioPlayer.getPlayerModeOptions();
      const foundIdx = modes.findIndex((m) => m.id === this.app.audioPlayer.playerMode);
      this.playerModeSelectedIndex = foundIdx >= 0 ? foundIdx : 0;
      this.app.currentView = PLAYER_MODE_VIEW;
      this.app.render();
    }

    selectPlayerModeOption(modeObj) {
      if (!modeObj || !this.app.audioPlayer) return;
      this.app.audioPlayer.setPlayerMode(modeObj.id);
      this.app.render();
    }

    openSurahDownloadMenu() {
      if (!this.app.audioPlayer) return;
      this.app.jumpController.resetBackKeyTracking();
      this.searchQuery = "";
      this.isSearchComposing = false;
      this.lastSearchNonEmptyAt = 0;
      this.surahConfirmSheet = null;
      if (this.elSettingsSearchInput) {
        this.elSettingsSearchInput.value = "";
      }

      if (typeof this.app.audioPlayer.refreshCacheStats === "function") {
        this.app.audioPlayer.refreshCacheStats();
      }

      const curAyah = this.app.getCurrentAyah();
      const curSurah = curAyah ? curAyah.surah : 1;
      this.surahDownloadSelectedIndex = Math.max(0, curSurah - 1);
      this.app.currentView = SURAH_DOWNLOAD_VIEW;
      this.app.render();
      this.focusSearchInput();
    }

    openSurahActionSheet(surahItem) {
      if (!surahItem) return;
      this.blurSearchInput();
      this.surahConfirmSheet = {
        action: surahItem.isComplete ? "remove" : "download",
        surahNumber: surahItem.surahNumber,
        name: surahItem.name,
        cachedCount: surahItem.cachedCount,
        totalCount: surahItem.totalCount
      };
      const isRemove = surahItem.isComplete;
      const reciterName = this.app.audioPlayer
        ? this.app.audioPlayer.getActiveReciter().name
        : "";
      this.app.dialogController.open({
        title: isRemove ? "Remove Surah Audio?" : "Download Surah?",
        primary: `${surahItem.surahNumber}. ${surahItem.name}`,
        secondary: isRemove
          ? "Downloaded audio will be removed"
          : `${surahItem.totalCount} ayahs \u2022 ${reciterName}`,
        confirmLabel: "OK",
        onConfirm: () => this.executeSurahConfirmAction(),
        onCancel: () => {
          this.surahConfirmSheet = null;
          this.app.render();
          this.focusSearchInput();
        }
      });
    }

    executeSurahConfirmAction() {
      const sheet = this.surahConfirmSheet;
      const player = this.app.audioPlayer;
      if (!sheet || !player) return;

      this.surahConfirmSheet = null;
      this.app.render();

      if (sheet.action === "remove") {
        if (typeof player.removeSurahAudio === "function") {
          Promise.resolve(player.removeSurahAudio(sheet.surahNumber)).then(() => {
            if (typeof player.refreshCacheStats === "function") {
              player.refreshCacheStats();
            }
            this.app.render();
            this.focusSearchInput();
          });
        } else {
          this.app.render();
          this.focusSearchInput();
        }
        return;
      }

      const reciterName = player.getActiveReciter().name;
      this.runDownloadTask({
        title: `${sheet.surahNumber}. ${sheet.name}`,
        subtitle: reciterName,
        onSuccessView: SURAH_DOWNLOAD_VIEW,
        onCancelView: SURAH_DOWNLOAD_VIEW,
        task: (onProgress, signal) => {
          if (typeof player.downloadSurahAudio !== "function") {
            return Promise.reject(new Error("Surah downloader unavailable"));
          }
          return player.downloadSurahAudio(sheet.surahNumber, onProgress, signal);
        }
      });
    }

    openReciterListMenu() {
      this.app.jumpController.resetBackKeyTracking();
      this.searchQuery = "";
      this.isSearchComposing = false;
      this.lastSearchNonEmptyAt = 0;
      if (this.elSettingsSearchInput) {
        this.elSettingsSearchInput.value = "";
      }

      this.app.currentView = RECITER_LIST_VIEW;
      if (this.app.audioPlayer) {
        const reciters = this.app.audioPlayer.getAvailableReciters();
        const activeId = this.app.audioPlayer.getActiveReciter().id;
        const foundIdx = reciters.findIndex((r) => r.id === activeId);
        this.reciterSelectedIndex = foundIdx >= 0 ? foundIdx : 0;
        this.refreshReciterCatalogAsync(reciters.length <= 1);
      }

      this.app.render();
      this.focusSearchInput();
    }

    selectReciterOption(reciterObj) {
      if (!reciterObj || !this.app.audioPlayer) return;
      this.app.audioPlayer.setReciter(reciterObj);
      this.app.render();
    }

    openThemeMenu() {
      this.app.jumpController.resetBackKeyTracking();
      this.blurSearchInput();
      const currentTheme = this.getCurrentThemeId();
      const foundIdx = THEMES.findIndex((t) => t.id === currentTheme);
      this.themeSelectedIndex = foundIdx >= 0 ? foundIdx : 0;
      this.app.currentView = THEME_VIEW;
      this.app.render();
    }

    selectThemeOption(themeObj) {
      if (!themeObj) return;
      this.commitTheme(themeObj.id);
      this.app.render();
    }

    openAccentMenu() {
      this.app.jumpController.resetBackKeyTracking();
      this.blurSearchInput();
      const options = this.getAccentOptions();
      const foundIdx = options.findIndex((a) => a.id === this.activeAccentId);
      this.accentSelectedIndex = foundIdx >= 0 ? foundIdx : 0;
      this.app.currentView = ACCENT_VIEW;
      this.app.render();
    }

    selectAccentOption(accentObj) {
      if (!accentObj) return;
      this.commitAccent(accentObj.id);
      this.app.render();
    }

    openTranslationLanguagesMenu() {
      this.app.jumpController.resetBackKeyTracking();
      this.searchQuery = "";
      this.isSearchComposing = false;
      this.lastSearchNonEmptyAt = 0;
      if (this.elSettingsSearchInput) {
        this.elSettingsSearchInput.value = "";
      }

      this.app.currentView = this.VIEWS.TRANSLATION_LANGUAGES;

      const store = this.app.translationStore;
      const languages = store.getAvailableLanguages();
      const activeLang = store.getActiveEdition().language || "English";
      const foundIdx = languages.findIndex(
        (lang) => lang.toLowerCase() === activeLang.toLowerCase()
      );
      this.translationLanguageIndex = foundIdx >= 0 ? foundIdx : 0;

      this.refreshCatalogAsync(!store.hasCatalogItems());
      this.app.render();
      this.focusSearchInput();
    }

    openTranslationListForLanguage(languageName) {
      this.app.jumpController.resetBackKeyTracking();
      this.blurSearchInput();
      this.selectedTranslationLanguage = languageName || "English";
      this.app.currentView = this.VIEWS.TRANSLATION_LIST;

      const store = this.app.translationStore;
      const list = store.getTranslationsForLanguage(this.selectedTranslationLanguage);
      const activeId = String(store.getActiveEdition().id);
      const foundIdx = list.findIndex((item) => String(item.id) === activeId);
      this.translationItemIndex = foundIdx >= 0 ? foundIdx : 0;

      this.app.render();
    }

    selectTranslationEdition(edition) {
      if (!edition) return;
      this.app.translationStore.saveActiveTranslation(edition);
      this.app.renderedListEditionId = null;
      this.app.renderedListTranslationState = null;
      this.app.translationPromptRequested.delete(String(edition.id));
      this.app.render();
    }

    returnToFocusedItem(itemId) {
      this.focusUnifiedItemById(itemId);
      const tabs = this.buildSettingsTabs();
      const activeTab = this.resolveActiveTab(tabs);
      this.app.currentView = activeTab ? activeTab.viewName : this.VIEWS.GLOBAL_SETTINGS;
      this.app.render();
    }

    handleSoftLeftAction() {
      if (this.isSearchableListView() && this.searchQuery.length > 0) {
        this.clearSearch();
        return;
      }
      this.closeSettingsView();
    }

    closeSettingsView() {
      this.app.jumpController.resetBackKeyTracking();
      this.blurSearchInput();
      this.surahConfirmSheet = null;

      if (this.app.currentView === TAJWEED_GUIDE_VIEW) {
        this.app.currentView = MUSHAF_SCRIPT_VIEW;
        this.app.render();
        return;
      }

      if (this.app.currentView === MUSHAF_SCRIPT_VIEW) {
        this.returnToFocusedItem("global-script");
        return;
      }

      if (this.app.currentView === LIST_DISPLAY_MODE_VIEW) {
        this.returnToFocusedItem("list-display-mode");
        return;
      }

      if (this.app.currentView === PLAYER_MODE_VIEW) {
        this.returnToFocusedItem("player-mode");
        return;
      }

      if (this.app.currentView === SURAH_DOWNLOAD_VIEW) {
        this.searchQuery = "";
        if (this.elSettingsSearchInput) {
          this.elSettingsSearchInput.value = "";
        }
        this.returnToFocusedItem("player-download-surah");
        return;
      }

      if (this.app.currentView === RECITER_LIST_VIEW) {
        this.searchQuery = "";
        if (this.elSettingsSearchInput) {
          this.elSettingsSearchInput.value = "";
        }
        this.returnToFocusedItem("player-reciter");
        return;
      }

      if (this.app.currentView === THEME_VIEW) {
        applyThemeToDocument(this.activeThemeId);
        this.applyAccentPreview(this.activeAccentId);
        this.returnToFocusedItem("global-theme");
        return;
      }

      if (this.app.currentView === ACCENT_VIEW) {
        this.applyAccentPreview(this.activeAccentId);
        this.returnToFocusedItem("global-accent");
        return;
      }

      if (this.app.currentView === this.VIEWS.TRANSLATION_LIST) {
        this.app.currentView = this.VIEWS.TRANSLATION_LANGUAGES;
        this.app.render();
        this.focusSearchInput();
        return;
      }

      if (this.app.currentView === this.VIEWS.TRANSLATION_LANGUAGES) {
        this.searchQuery = "";
        if (this.elSettingsSearchInput) {
          this.elSettingsSearchInput.value = "";
        }
        this.returnToFocusedItem("list-translation");
        return;
      }

      if (this.settingsOriginView === this.VIEWS.LIST) {
        this.app.openListView();
        return;
      }

      if (this.settingsOriginView === this.VIEWS.PLAYER) {
        this.app.openPlayerView();
        return;
      }

      this.app.currentView = this.VIEWS.MUSHAF;
      this.app.renderedScreenKey = null;
      this.app.render();
      this.app.schedulePrewarm(450);
    }

    activateCurrentSelection() {
      const view = this.app.currentView;
      const store = this.app.translationStore;
      const player = this.app.audioPlayer;

      if (this.isUnifiedRootView(view)) {
        const tabs = this.buildSettingsTabs();
        const activeTab = this.resolveActiveTab(tabs);
        const selIdx = this.tabSelectedIndex[activeTab.id] || 0;
        const chosen = activeTab.items[selIdx];
        if (chosen && typeof chosen.onActivate === "function") {
          chosen.onActivate();
        }
        return;
      }

      if (view === MUSHAF_SCRIPT_VIEW) {
        const chosenScript = MUSHAF_SCRIPTS[this.scriptSelectedIndex];
        if (chosenScript) {
          this.selectMushafScriptOption(chosenScript);
        }
        return;
      }

      if (view === LIST_DISPLAY_MODE_VIEW) {
        const chosenMode = LIST_DISPLAY_MODES[this.listDisplayModeSelectedIndex];
        if (chosenMode) {
          this.selectListDisplayModeOption(chosenMode);
        }
        return;
      }

      if (view === PLAYER_MODE_VIEW && player) {
        const modes = player.getPlayerModeOptions();
        const chosenMode = modes[this.playerModeSelectedIndex];
        if (chosenMode) {
          this.selectPlayerModeOption(chosenMode);
        }
        return;
      }

      if (view === SURAH_DOWNLOAD_VIEW) {
        const filtered = this.getFilteredSurahDownloadItems();
        const chosen = filtered[this.surahDownloadSelectedIndex];
        if (chosen) {
          this.openSurahActionSheet(chosen);
        }
        return;
      }

      if (view === RECITER_LIST_VIEW && player) {
        if (player.hasCatalogError() && player.getAvailableReciters().length <= 1) {
          this.refreshReciterCatalogAsync(true);
          return;
        }
        const filtered = this.getFilteredReciters();
        const chosen = filtered[this.reciterSelectedIndex];
        if (chosen) {
          this.selectReciterOption(chosen);
        }
        return;
      }

      if (view === THEME_VIEW) {
        const chosenTheme = THEMES[this.themeSelectedIndex];
        if (chosenTheme) {
          this.selectThemeOption(chosenTheme);
        }
        return;
      }

      if (view === ACCENT_VIEW) {
        const options = this.getAccentOptions();
        const chosenAccent = options[this.accentSelectedIndex];
        if (chosenAccent) {
          this.selectAccentOption(chosenAccent);
        }
        return;
      }

      if (view === this.VIEWS.TRANSLATION_LANGUAGES) {
        if (store.hasCatalogError() && !store.hasCatalogItems()) {
          this.refreshCatalogAsync(true);
          return;
        }
        const filteredLanguages = this.getFilteredTranslationLanguages();
        const chosenLang = filteredLanguages[this.translationLanguageIndex];
        if (chosenLang) {
          this.openTranslationListForLanguage(chosenLang);
        }
        return;
      }

      if (view === this.VIEWS.TRANSLATION_LIST) {
        const items = store.getTranslationsForLanguage(this.selectedTranslationLanguage);
        const chosenItem = items[this.translationItemIndex];
        if (chosenItem) {
          this.selectTranslationEdition(chosenItem);
        }
      }
    }

    handleSettingsKeyDown(e) {
      const key = e.key;
      const view = this.app.currentView;

      if (view === MUSHAF_SCRIPT_VIEW && (key === "SoftRight" || key === "F2")) {
        e.preventDefault();
        if (!e.repeat) {
          this.openTajweedGuide();
        }
        return;
      }

      if (key === "SoftLeft" || key === "F1") {
        e.preventDefault();
        if (!e.repeat) {
          this.handleSoftLeftAction();
        }
        return;
      }

      if (this.isSearchableListView(view)) {
        if (key === "Backspace") {
          const inputVal = this.elSettingsSearchInput
            ? this.elSettingsSearchInput.value
            : this.searchQuery;

          if (this.isSearchComposing || inputVal.length > 0) {
            return;
          }

          e.preventDefault();
          if (e.repeat) return;
          if (Date.now() - this.lastSearchNonEmptyAt < BACK_TO_PREV_COOLDOWN_MS) {
            return;
          }
          this.closeSettingsView();
          return;
        }

        if (key === "Escape") {
          e.preventDefault();
          if (!e.repeat) {
            this.handleSoftLeftAction();
          }
          return;
        }
      } else if (key === "Backspace" || key === "Escape") {
        e.preventDefault();
        if (!e.repeat) {
          this.closeSettingsView();
        }
        return;
      }

      // Native KaiOS Tab Switching (Left / Right) on root Settings tabs
      if (this.isUnifiedRootView(view) && (key === "ArrowLeft" || key === "ArrowRight")) {
        e.preventDefault();
        if (!e.repeat) {
          this.stepSettingsTab(key === "ArrowRight" ? 1 : -1);
        }
        return;
      }

      if (key === "ArrowDown" || key === "ArrowUp") {
        e.preventDefault();
        const delta = key === "ArrowDown" ? 1 : -1;
        const store = this.app.translationStore;
        const player = this.app.audioPlayer;

        if (this.isUnifiedRootView(view)) {
          const tabs = this.buildSettingsTabs();
          const activeTab = this.resolveActiveTab(tabs);
          const count = activeTab.items.length;
          if (count > 0) {
            const curIdx = this.tabSelectedIndex[activeTab.id] || 0;
            this.tabSelectedIndex[activeTab.id] = (curIdx + delta + count) % count;
            this.app.render();
          }
        } else if (view === MUSHAF_SCRIPT_VIEW) {
          this.scriptSelectedIndex =
            (this.scriptSelectedIndex + delta + MUSHAF_SCRIPTS.length) % MUSHAF_SCRIPTS.length;
          this.app.render();
        } else if (view === LIST_DISPLAY_MODE_VIEW) {
          this.listDisplayModeSelectedIndex =
            (this.listDisplayModeSelectedIndex + delta + LIST_DISPLAY_MODES.length) %
            LIST_DISPLAY_MODES.length;
          this.app.render();
        } else if (view === TAJWEED_GUIDE_VIEW) {
          this.tajweedGuideSelectedIndex =
            (this.tajweedGuideSelectedIndex + delta + TAJWEED_GUIDE_RULES.length) %
            TAJWEED_GUIDE_RULES.length;
          this.app.render();
        } else if (view === PLAYER_MODE_VIEW && player) {
          const modes = player.getPlayerModeOptions();
          this.playerModeSelectedIndex =
            (this.playerModeSelectedIndex + delta + modes.length) % modes.length;
          this.app.render();
        } else if (view === SURAH_DOWNLOAD_VIEW) {
          const filtered = this.getFilteredSurahDownloadItems();
          if (filtered.length > 0) {
            this.surahDownloadSelectedIndex =
              (this.surahDownloadSelectedIndex + delta + filtered.length) % filtered.length;
            this.app.render();
          }
        } else if (view === RECITER_LIST_VIEW) {
          const filtered = this.getFilteredReciters();
          if (filtered.length > 0) {
            this.reciterSelectedIndex =
              (this.reciterSelectedIndex + delta + filtered.length) % filtered.length;
            this.app.render();
          }
        } else if (view === THEME_VIEW) {
          this.themeSelectedIndex =
            (this.themeSelectedIndex + delta + THEMES.length) % THEMES.length;
          applyThemeToDocument(THEMES[this.themeSelectedIndex].id);
          this.applyAccentPreview(this.activeAccentId);
          this.app.render();
        } else if (view === ACCENT_VIEW) {
          const options = this.getAccentOptions();
          if (options.length > 0) {
            this.accentSelectedIndex =
              (this.accentSelectedIndex + delta + options.length) % options.length;
            this.applyAccentPreview(options[this.accentSelectedIndex].id);
            this.app.render();
          }
        } else if (view === this.VIEWS.TRANSLATION_LANGUAGES) {
          const filteredLanguages = this.getFilteredTranslationLanguages();
          if (filteredLanguages.length > 0) {
            this.translationLanguageIndex =
              (this.translationLanguageIndex + delta + filteredLanguages.length) %
              filteredLanguages.length;
            this.app.render();
          }
        } else if (view === this.VIEWS.TRANSLATION_LIST) {
          const items = store.getTranslationsForLanguage(this.selectedTranslationLanguage);
          if (items.length > 0) {
            this.translationItemIndex =
              (this.translationItemIndex + delta + items.length) % items.length;
            this.app.render();
          }
        }
        return;
      }

      if (key === "Enter" || key === "SoftCenter") {
        e.preventDefault();
        this.activateCurrentSelection();
      }
    }

    // --- Rendering ---

    renderTabsBar(tabs, activeTabId) {
      if (!this.elSettingsTabsBar) return;
      const showTabs = Array.isArray(tabs) && tabs.length > 0;
      this.elSettingsTabsBar.hidden = !showTabs;
      if (!showTabs) {
        this.elSettingsTabsBar.innerHTML = "";
        return;
      }

      this.elSettingsTabsBar.innerHTML = "";
      tabs.forEach((tab) => {
        const isActive = tab.id === activeTabId;
        const tabEl = document.createElement("div");
        tabEl.className = "kai-tab" + (isActive ? " is-active" : "");
        tabEl.setAttribute("role", "tab");
        tabEl.setAttribute("aria-selected", isActive ? "true" : "false");
        tabEl.textContent = tab.title;
        this.elSettingsTabsBar.appendChild(tabEl);
      });
    }

    renderSearchBar(totalCount, filteredCount) {
      if (!this.elSettingsSearchWrap || !this.elSettingsSearchInput) return;

      const isSearchView = this.isSearchableListView();
      this.elSettingsSearchWrap.hidden = !isSearchView;
      this.elSettingsSearchWrap.classList.toggle("is-hidden", !isSearchView);
      if (!isSearchView) {
        this.blurSearchInput();
        return;
      }

      const hasQuery = this.searchQuery.length > 0;
      this.elSettingsSearchPill.classList.toggle("is-active", hasQuery);

      if (!this.isSearchComposing && this.elSettingsSearchInput.value !== this.searchQuery) {
        this.elSettingsSearchInput.value = this.searchQuery;
      }

      if (totalCount > 0) {
        this.elSettingsSearchCount.hidden = false;
        this.elSettingsSearchCount.textContent = hasQuery
          ? `${filteredCount}/${totalCount}`
          : String(totalCount);
      } else {
        this.elSettingsSearchCount.hidden = true;
      }

      this.focusSearchInput();
    }

    renderEmptyCard(text) {
      this.elSettingsBody.innerHTML = "";
      const card = document.createElement("div");
      card.className = "kai-empty-message";
      card.textContent = text;
      this.elSettingsBody.appendChild(card);
    }

    renderActiveTabItems(items, selectedIndex) {
      this.elSettingsBody.innerHTML = "";
      let focusedRowEl = null;

      items.forEach((item, idx) => {
        const isFocused = idx === selectedIndex;

        const row = document.createElement("div");
        row.className = "kai-list-row";
        if (isFocused) {
          row.classList.add("is-focused");
        }

        const textWrap = document.createElement("div");
        textWrap.className = "kai-list-row-text";

        const primaryEl = document.createElement("div");
        primaryEl.className = "kai-list-row-primary";
        primaryEl.textContent = item.primary;
        textWrap.appendChild(primaryEl);

        if (item.secondary) {
          const secondaryEl = document.createElement("div");
          secondaryEl.className = "kai-list-row-secondary";

          if (item.swatchId) {
            const swatchRow = document.createElement("span");
            swatchRow.className = "kai-inline-swatch-wrap";

            const miniSwatch = document.createElement("span");
            miniSwatch.className = "kai-accent-swatch is-inline-mini";
            miniSwatch.setAttribute("aria-hidden", "true");
            miniSwatch.setAttribute("data-swatch", item.swatchId);
            swatchRow.appendChild(miniSwatch);

            const labelSpan = document.createElement("span");
            labelSpan.textContent = item.secondary;
            swatchRow.appendChild(labelSpan);

            secondaryEl.appendChild(swatchRow);
          } else {
            secondaryEl.textContent = item.secondary;
          }

          textWrap.appendChild(secondaryEl);
        }

        row.appendChild(textWrap);

        if (item.kind === "toggle") {
          row.appendChild(createCheckboxElement(Boolean(item.checked)));
        } else if (item.kind === "drilldown" && item.showChevron !== false) {
          row.appendChild(createChevronElement());
        } else if (item.badge) {
          const badgeEl = document.createElement("span");
          badgeEl.className = "kai-row-badge";
          badgeEl.textContent = item.badge;
          row.appendChild(badgeEl);
        }

        if (isFocused) {
          focusedRowEl = row;
        }

        this.elSettingsBody.appendChild(row);
      });

      if (focusedRowEl && typeof focusedRowEl.scrollIntoView === "function") {
        focusedRowEl.scrollIntoView({ block: "nearest" });
      }
    }

    renderKaiListRows(rows, selectedIndex) {
      this.elSettingsBody.innerHTML = "";
      let focusedRowEl = null;

      rows.forEach((rowData, idx) => {
        const isFocused = idx === selectedIndex;

        const row = document.createElement("div");
        row.className = "kai-list-row";
        if (isFocused) {
          row.classList.add("is-focused");
        }

        if (rowData.swatchColor || rowData.swatchId) {
          const swatchEl = document.createElement("span");
          swatchEl.className = "kai-accent-swatch";
          swatchEl.setAttribute("aria-hidden", "true");
          if (rowData.swatchId) {
            swatchEl.setAttribute("data-swatch", rowData.swatchId);
          }
          if (rowData.swatchColor) {
            swatchEl.style.backgroundColor = rowData.swatchColor;
          }
          row.appendChild(swatchEl);
        }

        const textWrap = document.createElement("div");
        textWrap.className = "kai-list-row-text";

        const primaryEl = document.createElement("div");
        primaryEl.className = "kai-list-row-primary";
        primaryEl.textContent = rowData.primary;
        textWrap.appendChild(primaryEl);

        if (rowData.secondary) {
          const secondaryEl = document.createElement("div");
          secondaryEl.className = "kai-list-row-secondary";
          secondaryEl.textContent = rowData.secondary;
          textWrap.appendChild(secondaryEl);
        }

        row.appendChild(textWrap);

        if (typeof rowData.checked === "boolean") {
          row.appendChild(createRadioElement(rowData.checked));
        } else if (rowData.badge) {
          const badgeEl = document.createElement("span");
          badgeEl.className = "kai-row-badge";
          badgeEl.textContent = rowData.badge;
          row.appendChild(badgeEl);
        }

        if (isFocused) {
          focusedRowEl = row;
        }

        this.elSettingsBody.appendChild(row);
      });

      if (focusedRowEl && typeof focusedRowEl.scrollIntoView === "function") {
        focusedRowEl.scrollIntoView({ block: "nearest" });
      }
    }

    renderTajweedGuideCards() {
      this.elSettingsBody.innerHTML = "";
      let focusedRowEl = null;

      TAJWEED_GUIDE_RULES.forEach((rule, idx) => {
        const isFocused = idx === this.tajweedGuideSelectedIndex;
        const row = document.createElement("div");
        row.className = "tj-guide-item";
        if (isFocused) {
          row.classList.add("is-focused");
          focusedRowEl = row;
        }

        const top = document.createElement("div");
        top.className = "tj-guide-top";

        const titleWrap = document.createElement("div");
        titleWrap.className = "tj-guide-title-wrap";

        const swatch = document.createElement("span");
        swatch.className = `tj-guide-swatch ${rule.ruleClass}`;
        titleWrap.appendChild(swatch);

        const title = document.createElement("span");
        title.className = "tj-guide-title";
        title.textContent = rule.title;
        titleWrap.appendChild(title);

        top.appendChild(titleWrap);

        const badge = document.createElement("span");
        badge.className = "kai-row-badge";
        badge.textContent = rule.badge;
        top.appendChild(badge);

        row.appendChild(top);

        const example = document.createElement("div");
        example.className = "tj-guide-example mushaf-page-content";
        example.setAttribute("dir", "rtl");
        example.innerHTML = rule.exampleHtml;
        row.appendChild(example);

        const desc = document.createElement("div");
        desc.className = "tj-guide-desc";
        desc.textContent = rule.description;
        row.appendChild(desc);

        this.elSettingsBody.appendChild(row);
      });

      if (focusedRowEl && typeof focusedRowEl.scrollIntoView === "function") {
        focusedRowEl.scrollIntoView({ block: "nearest" });
      }
    }

    renderSettingsView() {
      this.ensureSettingsViewElements();

      const app = this.app;
      const view = app.currentView;
      const store = app.translationStore;
      const player = app.audioPlayer;

      app.elHeaderPage.classList.remove("is-hidden");
      app.elHeaderSurah.classList.remove("surah-calligraphy");
      app.elHeaderSurah.textContent = "";

      if (this.isUnifiedRootView(view)) {
        this.renderSearchBar(0, 0);
        const tabs = this.buildSettingsTabs();
        const activeTab = this.resolveActiveTab(tabs);

        let selIdx = this.tabSelectedIndex[activeTab.id] || 0;
        if (selIdx >= activeTab.items.length) {
          selIdx = 0;
          this.tabSelectedIndex[activeTab.id] = 0;
        }

        this.renderTabsBar(tabs, activeTab.id);
        this.renderActiveTabItems(activeTab.items, selIdx);

        const focusedItem = activeTab.items[selIdx];
        app.elHeaderPage.textContent = "Options";

        app.elSoftLeft.textContent = "Back";
        app.elSoftCenter.textContent = focusedItem
          ? focusedItem.softCenterLabel || "Select"
          : "Select";
        app.elSoftRight.textContent = "";
      } else {
        this.renderTabsBar(null, null);

        if (view === MUSHAF_SCRIPT_VIEW) {
          this.renderSearchBar(0, 0);
          app.elHeaderPage.textContent = "Arabic Script";
          const rows = MUSHAF_SCRIPTS.map((script) => ({
            primary: script.label,
            secondary: script.description,
            checked: script.id === this.activeScriptId
          }));
          this.renderKaiListRows(rows, this.scriptSelectedIndex);
          app.elSoftLeft.textContent = "Back";
          app.elSoftCenter.textContent = "Select";
          app.elSoftRight.textContent = "Guide";
        } else if (view === TAJWEED_GUIDE_VIEW) {
          this.renderSearchBar(0, 0);
          app.elHeaderPage.textContent = `Tajweed (${this.tajweedGuideSelectedIndex + 1}/${TAJWEED_GUIDE_RULES.length})`;
          this.renderTajweedGuideCards();
          app.elSoftLeft.textContent = "Back";
          app.elSoftCenter.textContent = "";
          app.elSoftRight.textContent = "";
        } else if (view === LIST_DISPLAY_MODE_VIEW) {
          this.renderSearchBar(0, 0);
          app.elHeaderPage.textContent = "Display Mode";
          const rows = LIST_DISPLAY_MODES.map((mode) => ({
            primary: mode.label,
            secondary: mode.description,
            checked: mode.id === this.listDisplayMode
          }));
          this.renderKaiListRows(rows, this.listDisplayModeSelectedIndex);
          app.elSoftLeft.textContent = "Back";
          app.elSoftCenter.textContent = "Select";
          app.elSoftRight.textContent = "";
        } else if (view === PLAYER_MODE_VIEW && player) {
          this.renderSearchBar(0, 0);
          app.elHeaderPage.textContent = "Default Player Mode";
          const modes = player.getPlayerModeOptions();
          const rows = modes.map((mode) => ({
            primary: mode.label,
            secondary: mode.description,
            checked: mode.id === player.playerMode
          }));
          this.renderKaiListRows(rows, this.playerModeSelectedIndex);
          app.elSoftLeft.textContent = "Back";
          app.elSoftCenter.textContent = "Select";
          app.elSoftRight.textContent = "";
        } else if (view === SURAH_DOWNLOAD_VIEW && player) {
          app.elHeaderPage.textContent = "Download Surah";
          app.elSoftRight.textContent = "";

          const allSurahs = this.getAllSurahDownloadItems();
          const filteredSurahs = this.getFilteredSurahDownloadItems();
          const hasQuery = this.searchQuery.length > 0;

          this.renderSearchBar(allSurahs.length, filteredSurahs.length);
          app.elSoftLeft.textContent = hasQuery ? "Clear" : "Back";

          if (filteredSurahs.length === 0) {
            this.renderEmptyCard(`No surahs match "${this.searchQuery.trim()}"`);
            app.elSoftCenter.textContent = "";
          } else {
            if (this.surahDownloadSelectedIndex >= filteredSurahs.length) {
              this.surahDownloadSelectedIndex = 0;
            }
            const rows = filteredSurahs.map((item) => {
              let badge = "";
              if (item.isComplete) {
                badge = "Saved";
              } else if (item.cachedCount > 0) {
                badge = `${item.cachedCount}/${item.totalCount}`;
              }
              return {
                primary: `${item.surahNumber}. ${item.name}`,
                secondary: `${item.totalCount} ayahs`,
                badge
              };
            });
            this.renderKaiListRows(rows, this.surahDownloadSelectedIndex);
            const selectedSurah = filteredSurahs[this.surahDownloadSelectedIndex];
            app.elSoftCenter.textContent =
              selectedSurah && selectedSurah.isComplete ? "Remove" : "Select";
          }
        } else if (view === RECITER_LIST_VIEW && player) {
          app.elHeaderPage.textContent = "Reciters";
          app.elSoftRight.textContent = "";

          const allReciters = player.getAvailableReciters();
          const filteredReciters = this.getFilteredReciters();
          const hasQuery = this.searchQuery.length > 0;

          this.renderSearchBar(allReciters.length, filteredReciters.length);
          app.elSoftLeft.textContent = hasQuery ? "Clear" : "Back";

          if (allReciters.length <= 1 && player.isCatalogLoading()) {
            this.renderEmptyCard("Loading reciters...");
            app.elSoftCenter.textContent = "";
          } else if (filteredReciters.length === 0) {
            this.renderEmptyCard(`No reciters match "${this.searchQuery.trim()}"`);
            app.elSoftCenter.textContent = "";
          } else {
            if (this.reciterSelectedIndex >= filteredReciters.length) {
              this.reciterSelectedIndex = 0;
            }
            const activeId = player.getActiveReciter().id;
            const rows = filteredReciters.map((reciter) => ({
              primary: reciter.name,
              checked: reciter.id === activeId
            }));
            this.renderKaiListRows(rows, this.reciterSelectedIndex);
            app.elSoftCenter.textContent = "Select";
          }
        } else if (view === THEME_VIEW) {
          this.renderSearchBar(0, 0);
          app.elHeaderPage.textContent = "Theme";
          const currentTheme = this.getCurrentThemeId();
          const rows = THEMES.map((theme) => ({
            primary: theme.label,
            secondary: theme.description,
            checked: theme.id === currentTheme
          }));
          this.renderKaiListRows(rows, this.themeSelectedIndex);
          app.elSoftLeft.textContent = "Back";
          app.elSoftCenter.textContent = "Select";
          app.elSoftRight.textContent = "";
        } else if (view === ACCENT_VIEW) {
          this.renderSearchBar(0, 0);
          app.elHeaderPage.textContent = "Accent Color";
          const options = this.getAccentOptions();
          const rows = options.map((opt) => ({
            primary: opt.label,
            swatchId: opt.id,
            swatchColor: opt.swatchColor,
            checked: opt.id === this.activeAccentId
          }));
          this.renderKaiListRows(rows, this.accentSelectedIndex);
          app.elSoftLeft.textContent = "Back";
          app.elSoftCenter.textContent = "Select";
          app.elSoftRight.textContent = "";
        } else if (view === this.VIEWS.TRANSLATION_LANGUAGES) {
          app.elHeaderPage.textContent = "Translation Language";
          app.elSoftRight.textContent = "";

          const allLanguages = store.getAvailableLanguages();
          const filteredLanguages = this.getFilteredTranslationLanguages();
          const hasQuery = this.searchQuery.length > 0;

          this.renderSearchBar(allLanguages.length, filteredLanguages.length);
          app.elSoftLeft.textContent = hasQuery ? "Clear" : "Back";

          if (allLanguages.length === 0 && store.isCatalogLoading()) {
            this.renderEmptyCard("Loading languages...");
            app.elSoftCenter.textContent = "";
          } else if (allLanguages.length === 0 && store.hasCatalogError()) {
            this.renderEmptyCard("Failed to load languages");
            app.elSoftCenter.textContent = "Retry";
          } else if (filteredLanguages.length === 0) {
            this.renderEmptyCard(`No languages match "${this.searchQuery.trim()}"`);
            app.elSoftCenter.textContent = "";
          } else {
            if (this.translationLanguageIndex >= filteredLanguages.length) {
              this.translationLanguageIndex = 0;
            }
            const activeLang = (store.getActiveEdition().language || "English").toLowerCase();
            const rows = filteredLanguages.map((lang) => {
              const count = store.getTranslationsForLanguage(lang).length;
              const isCurrent = lang.toLowerCase() === activeLang;
              return {
                primary: lang,
                secondary: count === 1 ? "1 edition available" : `${count} editions available`,
                checked: isCurrent
              };
            });
            this.renderKaiListRows(rows, this.translationLanguageIndex);
            app.elSoftCenter.textContent = "Select";
          }
        } else if (view === this.VIEWS.TRANSLATION_LIST) {
          this.renderSearchBar(0, 0);
          app.elHeaderPage.textContent = this.selectedTranslationLanguage;
          app.elSoftLeft.textContent = "Back";
          app.elSoftRight.textContent = "";

          const items = store.getTranslationsForLanguage(this.selectedTranslationLanguage);
          const activeId = String(store.getActiveEdition().id);
          if (items.length === 0) {
            this.renderEmptyCard("No translations available");
            app.elSoftCenter.textContent = "";
          } else {
            const rows = items.map((item) => {
              const isCurrent = String(item.id) === activeId;
              return {
                primary: item.name,
                checked: isCurrent
              };
            });
            this.renderKaiListRows(rows, this.translationItemIndex);
            app.elSoftCenter.textContent = "Select";
          }
        }
      }

    }
  }

  global.SettingsController = SettingsController;
})(window);
