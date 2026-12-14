/** Bounded LRU of reusable rasters. Release native backing stores on every eviction. */
export class CanvasCache extends Map {
  constructor(maxEntries = 128, maxBytes = 8 * 1024 * 1024) {
    super();
    this.maxEntries = maxEntries;
    this.maxBytes = maxBytes;
  }

  get(key) {
    const value = super.get(key);
    if (super.has(key)) { super.delete(key); super.set(key, value); }
    return value;
  }

  get bytes() {
    let bytes = 0;
    for (const value of this.values()) {
      const canvas = value?.canvas || value;
      bytes += (canvas?.width || 0) * (canvas?.height || 0) * 4;
    }
    return bytes;
  }

  set(key, value) {
    if (super.has(key) && super.get(key) !== value) this.delete(key);
    super.delete(key);
    super.set(key, value);
    // Keep a single active raster even if it exceeds the budget; callers use it immediately.
    while (this.size > this.maxEntries || (this.size > 1 && this.bytes > this.maxBytes)) {
      this.delete(this.keys().next().value);
    }
    return this;
  }

  delete(key) {
    const value = super.get(key);
    const canvas = value?.canvas || value;
    if (canvas) canvas.width = canvas.height = 0;
    return super.delete(key);
  }

  clear() { for (const key of this.keys()) this.delete(key); }
}
