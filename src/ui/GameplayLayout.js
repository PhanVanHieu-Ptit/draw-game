/** Allocate gameplay space from the safe container and the rendered docks, not device names. */
export function chooseGameplayLayout(width, height, headerWidth = 0, compact = false) {
  const fitsHeader = width >= Math.max(620, headerWidth);
  const layout = !compact && fitsHeader && height >= 700 && width >= 900
    ? 'roomy' : !compact && fitsHeader && height >= 560 ? 'comfortable' : 'compact';
  return { layout, sideRunes: width > height && height >= 260 && height < 560 && width >= 460 };
}

export class GameplayLayout {
  constructor(root, win = window) {
    this.root = root;
    this.win = win;
    this.hud = root.querySelector('#hud-playing');
    this.dock = root.querySelector('.hud-dock');
    this.readout = root.querySelector('#combat-readout');
    this.footer = root.querySelector('.hud-bottom-bar');
    this.pad = root.querySelector('#rune-pad');
    this.schedule = () => {
      if (this.destroyed || this.frame) return;
      this.frame = win.requestAnimationFrame(() => { this.frame = 0; this.update(); });
    };
    this.resize = new ResizeObserver(this.schedule);
    for (const node of [root, root.querySelector('#game-arena'), this.dock, this.readout, this.footer]) this.resize.observe(node);
    this.mutations = new MutationObserver(this.schedule);
    // Observe state and feature switches only; animated meters and ink never trigger layout reads.
    for (const node of [root, this.hud, root.querySelector('#pause-screen'),
      root.querySelector('#practice-screen'), this.pad, root.querySelector('#spell-cooldowns'), root.querySelector('#support-spells')]) {
      this.mutations.observe(node, { attributes: true, attributeFilter: ['class', 'data-visible', 'data-compact-hud'] });
    }
    this.update();
  }

  update() {
    if (this.destroyed) return;
    const { root, win } = this;
    const style = win.getComputedStyle(root);
    const inset = name => parseFloat(style.getPropertyValue(name)) || 0;
    const width = root.clientWidth - Math.max(4, inset('--sal')) - Math.max(4, inset('--sar'));
    const height = root.clientHeight - inset('--sat') - inset('--sab');
    const headerWidth = [...root.querySelectorAll('.health-group, #score-val, #combo-badge, .hud-right-panel')]
      .reduce((sum, node) => sum + node.scrollWidth, 24);
    // A compact header intentionally hides secondary data; use the expanded header's minimum budget
    // when promoting it again so the decision cannot oscillate between two modes.
    this.headerBudget = Math.max(this.headerBudget || 620, headerWidth + 160);
    const choice = chooseGameplayLayout(width, height, this.headerBudget, root.dataset.compactHud === 'true');
    if (root.dataset.playLayout !== choice.layout) root.dataset.playLayout = choice.layout;
    const sideRunes = String(choice.sideRunes && !this.pad.classList.contains('hidden'));
    if (root.dataset.sideRunes !== sideRunes) root.dataset.sideRunes = sideRunes;
    if (!this.hud.classList.contains('active') && !root.querySelector('#pause-screen.active')) return;
    const set = (name, value) => {
      const next = `${Math.ceil(value)}px`;
      if (root.style.getPropertyValue(name) !== next) root.style.setProperty(name, next);
    };
    // Read all geometry before changing CSS variables; each write used to precede another layout read.
    const dockHeight = this.dock.getBoundingClientRect().height;
    // Keep a stable cast slot, even between spells. Announcements use the same bounded rail.
    const readoutHeight = this.readout.getBoundingClientRect().height;
    const footerHeight = this.footer.getBoundingClientRect().height;
    if (readoutHeight) this.lastReadoutHeight = readoutHeight;
    set('--play-hud', dockHeight + 7);
    set('--play-notice', Math.max(28, this.lastReadoutHeight || 28) + 4);
    set('--play-feedback', Math.max(28, footerHeight) + 8);
  }

  destroy() {
    this.destroyed = true;
    this.resize.disconnect();
    this.mutations.disconnect();
    if (this.frame) this.win.cancelAnimationFrame(this.frame);
  }
}
