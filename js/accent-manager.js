(function (global) {
  "use strict";

  const ACCENT_STORAGE_KEY = "kaimushaf_accent_v1";
  const THEME_STORAGE_KEY = "kaimushaf.theme";

  const ACCENT_OPTIONS = Object.freeze([
    { id: "red", label: "Red", swatchLight: "#c62828", swatchDark: "#c62828", swatchPaper: "#c62828" },
    { id: "orange", label: "Orange", swatchLight: "#e65100", swatchDark: "#d84315", swatchPaper: "#e65100" },
    { id: "yellow", label: "Yellow", swatchLight: "#d97706", swatchDark: "#b45309", swatchPaper: "#d97706" },
    { id: "green", label: "Green", swatchLight: "#0b8043", swatchDark: "#15803d", swatchPaper: "#0b8043" },
    { id: "aqua", label: "Aqua", swatchLight: "#00796b", swatchDark: "#00796b", swatchPaper: "#00796b" },
    { id: "blue", label: "Blue", swatchLight: "#0066cc", swatchDark: "#005bb5", swatchPaper: "#0066cc" },
    { id: "purple", label: "Purple", swatchLight: "#6219d6", swatchDark: "#6d28d9", swatchPaper: "#6219d6" },
    { id: "pink", label: "Pink", swatchLight: "#ad1457", swatchDark: "#ad1457", swatchPaper: "#ad1457" },
    { id: "monochrome", label: "Black", swatchLight: "#323232", swatchDark: "#f2f2f4", swatchPaper: "#2c241b" }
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

    getSwatchColor(id, theme = this.getCurrentTheme()) {
      const resolvedTheme = theme || this.getCurrentTheme();
      const match = ACCENT_OPTIONS.find((opt) => opt.id === id);
      if (!match) {
        return resolvedTheme === "dark" ? "#b794f6" : "#6219d6";
      }
      if (resolvedTheme === "dark") return match.swatchDark;
      if (resolvedTheme === "paper") return match.swatchPaper;
      return match.swatchLight;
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
          opt.id === "monochrome" ? this.getMonochromeLabel(resolvedTheme) : opt.label,
        swatchColor: this.getSwatchColor(opt.id, resolvedTheme)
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
