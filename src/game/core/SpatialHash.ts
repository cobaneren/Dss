export interface SpatialEntry {
  x: number;
  y: number;
  active: boolean;
}

/**
 * Uniform cell spatial hash grid with recycled bucket arrays for O(1) 3x3 queries.
 */
export class SpatialHash<T extends SpatialEntry> {
  private readonly cellSize: number;
  private readonly invCellSize: number;
  private readonly buckets: Map<number, T[]> = new Map();
  private readonly activeKeys: number[] = [];

  constructor(cellSize = 96) {
    this.cellSize = cellSize;
    this.invCellSize = 1 / cellSize;
  }

  private hash(cx: number, cy: number): number {
    // Packed integer hash safe for arena coordinates within ±32,000 cells
    return (cx + 16384) * 32768 + (cy + 16384);
  }

  public clear(): void {
    for (let i = 0; i < this.activeKeys.length; i++) {
      const bucket = this.buckets.get(this.activeKeys[i]);
      if (bucket) bucket.length = 0;
    }
    this.activeKeys.length = 0;
  }

  public insert(item: T): void {
    const cx = Math.floor(item.x * this.invCellSize);
    const cy = Math.floor(item.y * this.invCellSize);
    const key = this.hash(cx, cy);
    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = [];
      this.buckets.set(key, bucket);
    }
    if (bucket.length === 0) {
      this.activeKeys.push(key);
    }
    bucket.push(item);
  }

  public queryRadius(x: number, y: number, radius: number, out: T[]): T[] {
    out.length = 0;
    const minCx = Math.floor((x - radius) * this.invCellSize);
    const maxCx = Math.floor((x + radius) * this.invCellSize);
    const minCy = Math.floor((y - radius) * this.invCellSize);
    const maxCy = Math.floor((y + radius) * this.invCellSize);
    const rSq = radius * radius;

    for (let cy = minCy; cy <= maxCy; cy++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const bucket = this.buckets.get(this.hash(cx, cy));
        if (!bucket || bucket.length === 0) continue;
        for (let i = 0; i < bucket.length; i++) {
          const item = bucket[i];
          if (!item.active) continue;
          const dx = item.x - x;
          const dy = item.y - y;
          if (dx * dx + dy * dy <= rSq) {
            out.push(item);
          }
        }
      }
    }
    return out;
  }

  /**
   * Finds the nearest active item inside maxRange without allocating.
   */
  public findNearest(x: number, y: number, maxRange: number): T | null {
    const minCx = Math.floor((x - maxRange) * this.invCellSize);
    const maxCx = Math.floor((x + maxRange) * this.invCellSize);
    const minCy = Math.floor((y - maxRange) * this.invCellSize);
    const maxCy = Math.floor((y + maxRange) * this.invCellSize);

    let best: T | null = null;
    let bestDistSq = maxRange * maxRange;

    for (let cy = minCy; cy <= maxCy; cy++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const bucket = this.buckets.get(this.hash(cx, cy));
        if (!bucket || bucket.length === 0) continue;
        for (let i = 0; i < bucket.length; i++) {
          const item = bucket[i];
          if (!item.active) continue;
          const dx = item.x - x;
          const dy = item.y - y;
          const dSq = dx * dx + dy * dy;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            best = item;
          }
        }
      }
    }
    return best;
  }

  /**
   * Finds the densest cluster centroid inside maxRange (for AoE spells like Water).
   */
  public findDensestCluster(
    x: number,
    y: number,
    maxRange: number,
    clusterRadius: number,
    scratch: T[]
  ): T | null {
    const candidates = this.queryRadius(x, y, maxRange, scratch);
    if (candidates.length === 0) return null;
    if (candidates.length === 1) return candidates[0];

    const cRadSq = clusterRadius * clusterRadius;
    // Cap evaluation sample for large swarms to keep O(1) bounded
    const step = candidates.length > 24 ? Math.ceil(candidates.length / 24) : 1;
    let best: T = candidates[0];
    let bestScore = -1;

    for (let i = 0; i < candidates.length; i += step) {
      const a = candidates[i];
      let score = 0;
      for (let j = 0; j < candidates.length; j++) {
        const b = candidates[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        if (dx * dx + dy * dy <= cRadSq) score++;
      }
      // Gentle preference for closer cluster on ties
      const distPenalty = Math.hypot(a.x - x, a.y - y) * 0.002;
      const net = score - distPenalty;
      if (net > bestScore) {
        bestScore = net;
        best = a;
      }
    }
    return best;
  }
}
