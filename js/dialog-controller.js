(function (global) {
  "use strict";

  class DialogController {
    constructor(app) {
      this.app = app;
      this.openState = false;
      this.options = null;
      this.elBackdrop = document.getElementById("kai-dialog-backdrop");
      this.elTitle = document.getElementById("kai-dialog-title");
      this.elPrimary = document.getElementById("kai-dialog-primary");
      this.elSecondary = document.getElementById("kai-dialog-secondary");
    }

    isOpen() {
      return this.openState;
    }

    open(options) {
      this.options = {
        title: options.title || "",
        primary: options.primary || "",
        secondary: options.secondary || "",
        confirmLabel: options.confirmLabel || "OK",
        cancelLabel: options.cancelLabel || "Cancel",
        onConfirm: options.onConfirm || null,
        onCancel: options.onCancel || null
      };
      this.openState = true;
      this.render();
      this.app.render();
    }

    render() {
      if (!this.elBackdrop) return;
      this.elBackdrop.hidden = !this.openState;
      if (!this.openState || !this.options) return;

      if (this.elTitle) this.elTitle.textContent = this.options.title;
      if (this.elPrimary) {
        this.elPrimary.textContent = this.options.primary;
        this.elPrimary.hidden = !this.options.primary;
      }
      if (this.elSecondary) {
        this.elSecondary.textContent = this.options.secondary;
        this.elSecondary.hidden = !this.options.secondary;
      }

      this.app.elSoftLeft.textContent = this.options.cancelLabel;
      this.app.elSoftCenter.textContent = this.options.confirmLabel;
      this.app.elSoftRight.textContent = "";
    }

    finish(options) {
      this.openState = false;
      this.options = null;
      if (this.elBackdrop) this.elBackdrop.hidden = true;
      return options;
    }

    cancel() {
      if (!this.openState) return;
      const options = this.finish(this.options);
      if (options && typeof options.onCancel === "function") {
        options.onCancel();
      } else {
        this.app.render();
      }
    }

    confirm() {
      if (!this.openState) return;
      const options = this.finish(this.options);
      if (options && typeof options.onConfirm === "function") {
        options.onConfirm();
      } else {
        this.app.render();
      }
    }

    handleKeyDown(e) {
      if (!this.openState) return;
      e.preventDefault();
      if (e.repeat) return;

      const key = e.key;
      if (
        key === "SoftLeft" ||
        key === "F1" ||
        key === "Backspace" ||
        key === "Escape"
      ) {
        this.cancel();
        return;
      }
      if (key === "Enter" || key === "SoftCenter") {
        this.confirm();
      }
    }
  }

  global.DialogController = DialogController;
})(window);
