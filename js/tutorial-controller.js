(function (global) {
  "use strict";

  const STORAGE_KEY_COMPLETED = "kaimushaf.tutorial.completed.v1";
  const TOTAL_PAGES = 4;

  const GUIDE_PAGES = Object.freeze([
    {
      title: "Read & Switch Views",
      bodyHtml:
        'Press <span class="tut-key">◀ ▶</span> to turn Mushaf pages and <span class="tut-key">▲ ▼</span> to step ayahs. Press <strong>Left Softkey</strong> (<span class="tut-key">List</span> → <span class="tut-key">Player</span> → <span class="tut-key">Mushaf</span>) to switch views.',
      demoHtml:
        '<div class="tut-demo-stage tut-demo-read" aria-hidden="true">' +
          '<div class="tut-dpad">' +
            '<span class="tut-dpad-arm is-up">▲</span>' +
            '<span class="tut-dpad-arm is-left is-pulse-a">◀</span>' +
            '<span class="tut-dpad-center">OK</span>' +
            '<span class="tut-dpad-arm is-right is-pulse-b">▶</span>' +
            '<span class="tut-dpad-arm is-down is-pulse-b">▼</span>' +
          '</div>' +
          '<div class="tut-mini-screen">' +
            '<div class="tut-mini-bar">' +
              '<span class="tut-mini-page">1.1</span>' +
              '<span class="tut-mini-surah surah-calligraphy">surah001</span>' +
            '</div>' +
            '<div class="tut-mini-lines">' +
              '<span class="tut-mini-line is-w80"></span>' +
              '<span class="tut-mini-line is-active-ayah"></span>' +
              '<span class="tut-mini-line is-w65"></span>' +
            '</div>' +
            '<div class="tut-mini-softkeys">' +
              '<span class="tut-mini-lsk is-pulse-lsk">List</span>' +
              '<span>Play</span>' +
              '<span>Options</span>' +
            '</div>' +
          '</div>' +
        '</div>'
    },
    {
      title: "Quick Jump (0–9)",
      bodyHtml:
        'In Mushaf, List, or Player, press <span class="tut-key">0–9</span> to jump straight to any <strong>Surah</strong>, <strong>Ayah</strong>, <strong>Page</strong>, or <strong>Juz</strong>, then press <span class="tut-key tut-key-ok">OK</span>.',
      demoHtml:
        '<div class="tut-demo-stage tut-demo-jump" aria-hidden="true">' +
          '<div class="tut-numpad">' +
            '<span class="tut-pad-key">1</span>' +
            '<span class="tut-pad-key is-pulse-key">2</span>' +
            '<span class="tut-pad-key">3</span>' +
            '<span class="tut-pad-key">4</span>' +
            '<span class="tut-pad-key">5</span>' +
            '<span class="tut-pad-key">6</span>' +
            '<span class="tut-pad-key">7</span>' +
            '<span class="tut-pad-key">8</span>' +
            '<span class="tut-pad-key">9</span>' +
          '</div>' +
          '<div class="tut-mini-screen">' +
            '<div class="tut-mini-jump-input">2<span class="tut-mini-caret"></span></div>' +
            '<div class="tut-mini-jump-row is-selected"><span class="tut-mini-jump-primary">2. Al-Baqarah</span><span class="tut-mini-jump-sub">Surah</span></div>' +
            '<div class="tut-mini-jump-row"><span class="tut-mini-jump-primary">1:2</span><span class="tut-mini-jump-sub">Al-Fatihah</span></div>' +
            '<div class="tut-mini-jump-row"><span class="tut-mini-jump-primary">Page 2</span><span class="tut-mini-jump-sub">Juz 1</span></div>' +
          '</div>' +
        '</div>'
    },
    {
      title: "Instant Bookmarks (* / #)",
      bodyHtml:
        'In Mushaf or List, press <span class="tut-key">*</span> to pin your ayah to slots <span class="tut-key">1–9</span>. Press <span class="tut-key">#</span> anytime to open your 3×3 grid and jump back.',
      demoHtml:
        '<div class="tut-demo-stage tut-demo-bookmarks" aria-hidden="true">' +
          '<div class="tut-dual-keys">' +
            '<div class="tut-big-key is-pulse-star">' +
              '<span class="tut-big-key-glyph">*</span>' +
              '<span class="tut-big-key-sub">Pin</span>' +
            '</div>' +
            '<div class="tut-big-key is-pulse-hash">' +
              '<span class="tut-big-key-glyph">#</span>' +
              '<span class="tut-big-key-sub">Recall</span>' +
            '</div>' +
          '</div>' +
          '<div class="tut-mini-grid">' +
            '<span class="tut-grid-cell is-pinned">Al-Fatihah<br><em>1:1</em></span>' +
            '<span class="tut-grid-cell">2</span>' +
            '<span class="tut-grid-cell">3</span>' +
            '<span class="tut-grid-cell">4</span>' +
            '<span class="tut-grid-cell">5</span>' +
            '<span class="tut-grid-cell">6</span>' +
            '<span class="tut-grid-cell">7</span>' +
            '<span class="tut-grid-cell">8</span>' +
            '<span class="tut-grid-cell">9</span>' +
          '</div>' +
        '</div>'
    },
    {
      title: "Audio & Range",
      bodyHtml:
        'Press <span class="tut-key tut-key-ok">OK</span> to listen. In Player, press <span class="tut-key">*</span> for <strong>Ayah Range</strong> or <span class="tut-key">#</span> to clear audio. Press <strong>Right Softkey</strong> (<span class="tut-key">Options</span>) to customize.',
      demoHtml:
        '<div class="tut-demo-stage tut-demo-player" aria-hidden="true">' +
          '<div class="tut-mini-screen is-wide">' +
            '<div class="tut-mini-player-top">' +
              '<span class="tut-mini-disc is-spinning"></span>' +
              '<div class="tut-mini-player-meta">' +
                '<div class="tut-mini-player-title">Al-Fatihah • 1:1</div>' +
                '<div class="tut-mini-range-pill is-pulse-range">* Range 1:1 → 1:7</div>' +
              '</div>' +
            '</div>' +
            '<div class="tut-mini-progress"><span class="tut-mini-progress-fill"></span></div>' +
            '<div class="tut-mini-time"><span>0:03</span><span>0:07</span></div>' +
            '<div class="tut-mini-player-bar">' +
              '<span class="tut-mini-chip">* Range</span>' +
              '<span class="tut-mini-chip is-ok">OK Play</span>' +
              '<span class="tut-mini-chip"># Clear</span>' +
            '</div>' +
          '</div>' +
        '</div>'
    }
  ]);

  class TutorialController {
    constructor(app) {
      this.app = app;
      this.active = false;
      this.fromSettings = false;
      this.pageIndex = 0;

      this.ensureViewDom();
      this.hookAppRender();
    }

    ensureViewDom() {
      this.elView = document.getElementById("tutorial-view");
      if (!this.elView) {
        const appRoot = document.getElementById("app") || document.body;
        const softkeyBar = appRoot.querySelector(".softkey-bar");
        const section = document.createElement("section");
        section.id = "tutorial-view";
        section.className = "view tutorial-view";
        section.setAttribute("dir", "ltr");
        section.hidden = true;
        if (softkeyBar) {
          appRoot.insertBefore(section, softkeyBar);
        } else {
          appRoot.appendChild(section);
        }
        this.elView = section;
      }
    }

    hookAppRender() {
      if (!this.app || typeof this.app.render !== "function" || this.app._tutRenderHooked) {
        return;
      }
      this.app._tutRenderHooked = true;
      const origRender = this.app.render.bind(this.app);
      this.app.render = () => {
        origRender();
        if (this.active) {
          this.render();
        }
      };
    }

    isActive() {
      return this.active;
    }

    hasCompletedBefore() {
      try {
        return global.localStorage.getItem(STORAGE_KEY_COMPLETED) === "1";
      } catch (_err) {
        return false;
      }
    }

    markCompleted() {
      try {
        global.localStorage.setItem(STORAGE_KEY_COMPLETED, "1");
      } catch (_err) {
        // Ignore storage errors
      }
    }

    shouldAutoLaunch() {
      return !this.hasCompletedBefore();
    }

    open(options) {
      const opts = options || {};
      this.ensureViewDom();
      this.active = true;
      this.fromSettings = Boolean(opts.fromSettings);
      this.pageIndex = 0;
      this.app.render();
    }

    finish() {
      this.active = false;
      this.markCompleted();
      if (this.elView) {
        this.elView.hidden = true;
      }

      if (this.fromSettings && this.app.VIEWS && this.app.VIEWS.GLOBAL_SETTINGS) {
        if (
          this.app.settingsController &&
          typeof this.app.settingsController.focusUnifiedItemById === "function"
        ) {
          this.app.settingsController.focusUnifiedItemById("replay-tutorial");
        }
        this.app.currentView = this.app.VIEWS.GLOBAL_SETTINGS;
        this.app.render();
      } else {
        this.app.openMushafView(false);
      }
    }

    stepPage(delta) {
      const next = this.pageIndex + delta;
      if (next < 0) return;
      if (next >= TOTAL_PAGES) {
        this.finish();
        return;
      }
      this.pageIndex = next;
      this.render();
    }

    // Intercepts all keypad presses while the full-screen onboarding guide is open
    beforeAppKeyDown(e) {
      if (!this.active) return false;

      const key = e.key;
      e.preventDefault();
      if (e.repeat) return true;

      if (key === "SoftLeft" || key === "F1") {
        this.finish();
        return true;
      }

      if (key === "SoftRight" || key === "F2" || key === "Enter" || key === "SoftCenter") {
        this.stepPage(1);
        return true;
      }

      if (key === "ArrowRight") {
        if (this.pageIndex < TOTAL_PAGES - 1) {
          this.stepPage(1);
        }
        return true;
      }

      if (key === "ArrowLeft") {
        if (this.pageIndex > 0) {
          this.stepPage(-1);
        }
        return true;
      }

      if (key === "Backspace" || key === "Escape") {
        if (this.pageIndex > 0) {
          this.stepPage(-1);
        } else {
          this.finish();
        }
        return true;
      }

      return true;
    }

    afterAppKeyDown(_e) {
      // No-op: full-screen guide handles navigation cleanly in beforeAppKeyDown
    }

    render() {
      if (!this.active) return;
      this.ensureViewDom();
      if (!this.elView) return;

      const page = GUIDE_PAGES[this.pageIndex] || GUIDE_PAGES[0];
      const isLast = this.pageIndex === TOTAL_PAGES - 1;

      this.elView.hidden = false;

      if (this.app.elHeader) {
        this.app.elHeader.hidden = false;
      }
      if (this.app.elHeaderPage) {
        this.app.elHeaderPage.classList.remove("is-hidden");
        this.app.elHeaderPage.textContent = "Quick Guide";
      }
      if (this.app.elHeaderSurah) {
        this.app.elHeaderSurah.classList.remove("surah-calligraphy");
        this.app.elHeaderSurah.textContent = "";
      }

      let dotsHtml = "";
      for (let i = 0; i < TOTAL_PAGES; i++) {
        dotsHtml +=
          '<span class="tut-page-dot' + (i === this.pageIndex ? " is-active" : "") + '"></span>';
      }

      this.elView.innerHTML =
        '<div class="tut-card">' +
          page.demoHtml +
          '<div class="tut-copy-block">' +
            '<h2 class="tut-card-title">' + page.title + "</h2>" +
            '<p class="tut-card-body">' + page.bodyHtml + "</p>" +
          "</div>" +
          '<div class="tut-page-dots" aria-hidden="true">' + dotsHtml + "</div>" +
        "</div>";

      if (this.app.elSoftLeft) {
        this.app.elSoftLeft.textContent = "Skip";
      }
      if (this.app.elSoftCenter) {
        this.app.elSoftCenter.textContent = "";
      }
      if (this.app.elSoftRight) {
        this.app.elSoftRight.textContent = isLast ? "Done" : "Next";
      }
    }
  }

  global.TutorialController = TutorialController;
})(window);
