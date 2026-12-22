/**
 * Zero-allocation recyclable object pool for bullets, enemies, particles, and gems.
 */
export class ObjectPool<T extends { active: boolean }> {
  public readonly items: T[] = [];
  private readonly factory: () => T;

  constructor(factory: () => T, prewarmCount: number) {
    this.factory = factory;
    for (let i = 0; i < prewarmCount; i++) {
      const item = this.factory();
      item.active = false;
      this.items.push(item);
    }
  }

  public acquire(): T {
    for (let i = 0; i < this.items.length; i++) {
      if (!this.items[i].active) {
        this.items[i].active = true;
        return this.items[i];
      }
    }
    const created = this.factory();
    created.active = true;
    this.items.push(created);
    return created;
  }

  public release(item: T): void {
    item.active = false;
  }

  public releaseAll(onRelease?: (item: T) => void): void {
    for (let i = 0; i < this.items.length; i++) {
      const item = this.items[i];
      if (item.active) {
        item.active = false;
        if (onRelease) onRelease(item);
      }
    }
  }

  public countActive(): number {
    let count = 0;
    for (let i = 0; i < this.items.length; i++) {
      if (this.items[i].active) count++;
    }
    return count;
  }
}
