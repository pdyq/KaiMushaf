(function (global) {
  "use strict";

  const ACCENT_STORAGE_KEY = "kaimushaf_accent_v1";
  const THEME_STORAGE_KEY = "kaimushaf.theme";

  const ACCENT_OPTIONS = Object.freeze([
    { id: "red", label: "Red" },
    { id: "orange", label: "Orange" },
    { id: "yellow", label: "Yellow" },
    { id: "green", label: "Green" },
    { id: "aqua", label: "Aqua" },
    { id: "blue", label: "Blue" },
    { id: "purple", label: "Purple" },
    { id: "pink", label: "Pink" },
    { id: "monochrome", label: "Black" }
  ]);

  const AccentManager = {
    getCurrentTheme() {
      const appEl = document.getElementById("app");
      const domTheme =
        (document.body && document.body.getAttribute("data-theme")) ||
        (document.documentElement &&
          document.documentElement.getAttribute("data-theme")) ||
        (appEl && appEl.getAttribute("data-theme"));
      if (domTheme === "dark" || domTheme === "paper" || domTheme === "light") {
        return domTheme;
      }
      try {
        const stored = global.localStorage && global.localStorage.getItem(THEME_STORAGE_KEY);
        if (stored === "dark" || stored === "paper" || stored === "light") {
          return stored;
        }
      } catch (_err) {
        // Ignore storage errors
      }
      return "light";
    },

    getMonochromeLabel(theme = this.getCurrentTheme()) {
      if (theme === "dark") return "White";
      if (theme === "paper") return "Blackish";
      return "Black";
    },

    getAccentLabel(id, theme = this.getCurrentTheme()) {
      const resolvedTheme = theme || this.getCurrentTheme();
      if (id === "monochrome") {
        return this.getMonochromeLabel(resolvedTheme);
      }
      const match = ACCENT_OPTIONS.find((opt) => opt.id === id);
      return match ? match.label : "Purple";
    },

    getOptions(theme = this.getCurrentTheme()) {
      const resolvedTheme = theme || this.getCurrentTheme();
      return ACCENT_OPTIONS.map((opt) => ({
        id: opt.id,
        label:
          opt.id === "monochrome" ? this.getMonochromeLabel(resolvedTheme) : opt.label
      }));
    },

    load() {
      try {
        const saved = global.localStorage.getItem(ACCENT_STORAGE_KEY);
        if (saved && ACCENT_OPTIONS.some((opt) => opt.id === saved)) {
          return saved;
        }
      } catch (_err) {
        // Ignore storage errors
      }
      return "purple";
    },

    apply(accentId) {
      const valid = ACCENT_OPTIONS.some((opt) => opt.id === accentId)
        ? accentId
        : "purple";
      if (document.documentElement) {
        document.documentElement.setAttribute("data-accent", valid);
      }
      if (document.body) {
        document.body.setAttribute("data-accent", valid);
      }
      return valid;
    },

    setAccent(accentId) {
      const valid = this.apply(accentId);
      try {
        global.localStorage.setItem(ACCENT_STORAGE_KEY, valid);
      } catch (_err) {
        // Ignore storage errors
      }
      return valid;
    }
  };

  const initialAccent = AccentManager.apply(AccentManager.load());
  if (!document.body) {
    document.addEventListener("DOMContentLoaded", () => {
      AccentManager.apply(AccentManager.load() || initialAccent);
    });
  }

  global.AccentManager = AccentManager;
})(window);
