/** Optional fullscreen landscape mode. Physical rotation remains available on every browser. */
export class ScreenMode {
  constructor(doc = document, win = window) {
    this.doc = doc;
    this.win = win;
    this.buttons = [...doc.querySelectorAll('[data-screen-mode]')];
    this.hints = [...doc.querySelectorAll('[data-screen-mode-hint]')];
    this.pending = false;
    this.onClick = () => { void this.toggle(); };
    this.onChange = () => {
      if (this.isLandscape()) this.setHint('');
      this.sync();
    };
    for (const button of this.buttons) button.addEventListener('click', this.onClick);
    doc.addEventListener('fullscreenchange', this.onChange);
    doc.addEventListener('webkitfullscreenchange', this.onChange);
    win.addEventListener('resize', this.onChange);
    this.sync();
  }

  isLandscape() { return this.win.innerWidth > this.win.innerHeight; }
  isFullscreen() {
    return (this.doc.fullscreenElement || this.doc.webkitFullscreenElement) === this.doc.documentElement;
  }

  setHint(text) {
    for (const hint of this.hints) hint.textContent = text;
  }

  sync() {
    const label = this.isFullscreen() ? '⛶ Thoát toàn màn hình'
      : this.isLandscape() ? '⛶ Toàn màn hình' : '↻ Chơi ngang';
    for (const button of this.buttons) {
      button.textContent = label;
      button.disabled = this.pending;
    }
  }

  async toggle() {
    if (this.pending) return;
    this.pending = true;
    this.setHint('');
    this.sync();
    const orientation = this.win.screen?.orientation;
    try {
      if (this.isFullscreen()) {
        orientation?.unlock?.();
        const exit = this.doc.exitFullscreen || this.doc.webkitExitFullscreen;
        await exit?.call(this.doc);
      } else {
        const root = this.doc.documentElement;
        const enter = root.requestFullscreen || root.webkitRequestFullscreen;
        // Fullscreen requires the button's user gesture; never request it automatically at startup.
        try { await enter?.call(root); } catch { /* manual rotation still works */ }
        let locked = false;
        try {
          if (orientation?.lock) {
            await orientation.lock('landscape');
            locked = true;
          }
        } catch { /* iOS and some browsers require the player to rotate the device */ }
        if (!locked && !this.isLandscape()) {
          this.setHint('Hãy bật tự động xoay màn hình và xoay ngang điện thoại để chơi.');
        }
      }
    } catch {
      this.setHint('Bạn có thể dùng nút thoát toàn màn hình của trình duyệt.');
    } finally {
      this.pending = false;
      this.sync();
    }
  }

  destroy() {
    for (const button of this.buttons) button.removeEventListener('click', this.onClick);
    this.doc.removeEventListener('fullscreenchange', this.onChange);
    this.doc.removeEventListener('webkitfullscreenchange', this.onChange);
    this.win.removeEventListener('resize', this.onChange);
  }
}
