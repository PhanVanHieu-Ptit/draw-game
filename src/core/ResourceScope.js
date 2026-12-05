/** Browser resources owned by one game/UI instance. Completed timers release their closures. */
export class ResourceScope {
  constructor() {
    this.disposed = false;
    this.cleanups = new Set();
    this.timeouts = new Map();
    this.intervals = new Set();
  }

  add(cleanup) {
    if (typeof cleanup !== 'function') return;
    if (this.disposed) cleanup();
    else this.cleanups.add(cleanup);
  }

  listen(target, type, handler, options) {
    if (this.disposed || !target?.addEventListener) return;
    target.addEventListener(type, handler, options);
    this.add(() => target.removeEventListener?.(type, handler, options));
  }

  timeout(callback, ms) {
    if (this.disposed) return null;
    const id = setTimeout(() => {
      this.timeouts.delete(id);
      if (!this.disposed) callback();
    }, ms);
    this.timeouts.set(id, callback);
    return id;
  }

  clearTimeout(id) {
    clearTimeout(id);
    this.timeouts.delete(id);
  }

  interval(callback, ms) {
    if (this.disposed) return null;
    const id = setInterval(() => { if (!this.disposed) callback(); }, ms);
    this.intervals.add(id);
    return id;
  }

  clearInterval(id) {
    clearInterval(id);
    this.intervals.delete(id);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const id of this.timeouts.keys()) clearTimeout(id);
    this.timeouts.clear();
    for (const id of this.intervals) clearInterval(id);
    this.intervals.clear();
    for (const cleanup of this.cleanups) {
      try { cleanup(); } catch { /* still release the remaining resources */ }
    }
    this.cleanups.clear();
  }
}
