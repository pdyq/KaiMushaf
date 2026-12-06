(function (global) {
  "use strict";

  const formatShortSurahName = global.MushafUtils.formatShortSurahName;

  class BookmarkController {
    constructor(app, VIEWS) {
      this.app = app;
      this.VIEWS = VIEWS;

      this.mode = "recall"; // "recall" (#) | "save" (*)
      this.originView = VIEWS.MUSHAF;
      this.focusedSlot = 1; // 1..9
      this.overwriteSlot = null; // 1..9 when overwrite sheet is open
      this.pendingAyah = null; // { surah, ayah, pageNumber }
      this.bookmarks = global.BookmarkStorage
        ? global.BookmarkStorage.loadAll()
        : {};

      this.elView = document.getElementById("bookmarks-view");
      this.elGrid = document.getElementById("bookmarks-grid");
    }

    reloadBookmarks() {
      if (global.BookmarkStorage) {
        this.bookmarks = global.BookmarkStorage.loadAll();
      }
    }

    openRecall(originView) {
      this.reloadBookmarks();
      this.mode = "recall";
      this.originView = originView || this.VIEWS.MUSHAF;
      this.overwriteSlot = null;
      this.pendingAyah = null;
      this.focusedSlot = 1;

      this.app.currentView = this.VIEWS.BOOKMARKS;
      this.app.render();
    }

    openSave(originView) {
      this.reloadBookmarks();
      this.mode = "save";
      this.originView = originView || this.VIEWS.MUSHAF;
      this.overwriteSlot = null;
      this.focusedSlot = 1;

      const curAyah = this.app.getCurrentAyah();
      const curPage = this.app.getCurrentPageObj();
      this.pendingAyah = curAyah
        ? {
            surah: curAyah.surah,
            ayah: curAyah.ayah,
            pageNumber: curPage ? curPage.pageNumber : 1
          }
        : null;

      this.app.currentView = this.VIEWS.BOOKMARKS;
      this.app.render();
    }

    closeToOrigin() {
      this.overwriteSlot = null;
      this.pendingAyah = null;
      this.app.currentView = this.originView || this.VIEWS.MUSHAF;
      this.app.render();
    }

    commitSaveToSlot(slot) {
      if (!this.pendingAyah || slot < 1 || slot > 9) return;
      const savedRef = `${this.pendingAyah.surah}:${this.pendingAyah.ayah}`;
      if (global.BookmarkStorage) {
        this.bookmarks = global.BookmarkStorage.saveSlot(slot, this.pendingAyah);
      } else {
        this.bookmarks[slot] = { ...this.pendingAyah };
      }
      this.closeToOrigin();
      if (this.app && typeof this.app.showToast === "function") {
        this.app.showToast(`Saved ${savedRef} (#${slot})`);
      }
    }

    recallSlot(slot) {
      const entry = this.bookmarks[slot];
      if (!entry) return false;
      this.focusedSlot = slot;
      this.app.jumpToBookmark(entry, this.originView);
      if (this.app && typeof this.app.showToast === "function") {
        const sName = this.getSurahShortName(entry.surah);
        this.app.showToast(`${sName} \u2022 ${entry.surah}:${entry.ayah}`);
      }
      return true;
    }

    handleSaveSlotChosen(slot) {
      if (slot < 1 || slot > 9 || !this.pendingAyah) return;
      this.focusedSlot = slot;

      const existing = this.bookmarks[slot];
      if (existing) {
        this.overwriteSlot = slot;
        const existingName = this.getSurahShortName(existing.surah);
        const incomingName = this.getSurahShortName(this.pendingAyah.surah);
        this.app.dialogController.open({
          title: `Replace Bookmark #${slot}?`,
          primary: `${existingName} \u2022 ${existing.surah}:${existing.ayah}`,
          secondary: `New: ${incomingName} \u2022 ${this.pendingAyah.surah}:${this.pendingAyah.ayah}`,
          confirmLabel: "OK",
          onConfirm: () => this.commitSaveToSlot(slot),
          onCancel: () => {
            this.overwriteSlot = null;
            this.app.render();
          }
        });
      } else {
        this.commitSaveToSlot(slot);
      }
    }

    moveGridFocus(delta) {
      const next = this.focusedSlot + delta;
      this.focusedSlot =
        next > 9 ? next - 9 : next < 1 ? next + 9 : next;
      this.app.render();
    }

    handleKeyDown(e) {
      const key = e.key;

      // Direct 1..9 digit shortcut
      if (key >= "1" && key <= "9") {
        e.preventDefault();
        if (e.repeat) return;
        const slot = Number(key);

        if (this.mode === "recall") {
          this.recallSlot(slot);
        } else {
          this.handleSaveSlotChosen(slot);
        }
        return;
      }

      // Native Z-grid traversal
      if (key === "ArrowLeft") {
        e.preventDefault();
        this.moveGridFocus(-1);
        return;
      }
      if (key === "ArrowRight") {
        e.preventDefault();
        this.moveGridFocus(1);
        return;
      }
      if (key === "ArrowUp") {
        e.preventDefault();
        this.moveGridFocus(-3);
        return;
      }
      if (key === "ArrowDown") {
        e.preventDefault();
        this.moveGridFocus(3);
        return;
      }

      // Center key (OK)
      if (key === "Enter" || key === "SoftCenter") {
        e.preventDefault();
        if (e.repeat) return;

        if (this.mode === "recall") {
          this.recallSlot(this.focusedSlot);
        } else {
          this.handleSaveSlotChosen(this.focusedSlot);
        }
        return;
      }

      // Left Softkey / Backspace: always Cancel
      if (
        key === "SoftLeft" ||
        key === "F1" ||
        key === "Backspace" ||
        key === "Escape"
      ) {
        e.preventDefault();
        if (e.repeat) return;
        this.closeToOrigin();
        return;
      }

      // Right Softkey: Clear in recall mode when slot is occupied
      if (key === "SoftRight" || key === "F2") {
        e.preventDefault();
        if (e.repeat) return;

        if (this.mode === "recall" && this.bookmarks[this.focusedSlot]) {
          const clearedSlot = this.focusedSlot;
          if (global.BookmarkStorage) {
            this.bookmarks = global.BookmarkStorage.clearSlot(clearedSlot);
          } else {
            this.bookmarks[clearedSlot] = null;
          }
          this.app.render();
          if (this.app && typeof this.app.showToast === "function") {
            this.app.showToast(`Cleared #${clearedSlot}`);
          }
        }
      }
    }

    getSurahShortName(surahNumber) {
      const info = this.app.packManager.getSurahInfo(surahNumber);
      return info ? formatShortSurahName(info.surahNameEn) : `Surah ${surahNumber}`;
    }

    render() {
      const app = this.app;

      app.elHeaderPage.classList.remove("is-hidden");
      app.elHeaderPage.textContent = "Bookmarks";
      app.elHeaderSurah.classList.remove("surah-calligraphy");
      app.elHeaderSurah.textContent = "";

      if (this.elGrid) {
        this.elGrid.innerHTML = "";
        for (let slot = 1; slot <= 9; slot++) {
          const entry = this.bookmarks[slot];
          const cell = document.createElement("div");
          cell.className = "bookmark-cell";
          if (!entry) {
            cell.classList.add("is-empty");
          }
          if (slot === this.focusedSlot) {
            cell.classList.add("is-focused");
          }

          if (entry) {
            const surahEl = document.createElement("div");
            surahEl.className = "bookmark-cell-surah";
            surahEl.textContent = this.getSurahShortName(entry.surah);

            const refEl = document.createElement("div");
            refEl.className = "bookmark-cell-ref";
            refEl.textContent = `${entry.surah}:${entry.ayah}`;

            cell.appendChild(surahEl);
            cell.appendChild(refEl);
          } else {
            const slotEl = document.createElement("div");
            slotEl.className = "bookmark-cell-slot";
            slotEl.textContent = String(slot);
            cell.appendChild(slotEl);
          }

          this.elGrid.appendChild(cell);
        }
      }

      if (this.mode === "recall") {
        const hasFocusedBookmark = Boolean(this.bookmarks[this.focusedSlot]);
        app.elSoftLeft.textContent = "Cancel";
        app.elSoftCenter.textContent = "Select";
        app.elSoftRight.textContent = hasFocusedBookmark ? "Clear" : "";
      } else {
        app.elSoftLeft.textContent = "Cancel";
        app.elSoftCenter.textContent = "Save";
        app.elSoftRight.textContent = "";
      }
    }
  }

  global.BookmarkController = BookmarkController;
})(window);
