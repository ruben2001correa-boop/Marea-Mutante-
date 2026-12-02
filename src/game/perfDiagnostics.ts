export interface PerfSnapshot {
  fps: number;
  avgFrameMs: number;
  worstFrameMs: number;
  enemiesCount: number;
  projectilesCount: number;
  botShipsCount: number;
  islandsCount: number;
  tierLabel: 'Óptimo' | 'Estable' | 'Ajustado' | 'Pesado';
}

/**
 * Zero-allocation circular frame-time sampler designed for CPU-rendered PCs
 * without dedicated GPUs and low-RAM mobile browsers.
 */
export class LightweightPerfTracker {
  private samples = new Float64Array(48);
  private index = 0;
  private filled = 0;
  private lastSnapshotAt = 0;
  private cachedSnapshot: PerfSnapshot = {
    fps: 60,
    avgFrameMs: 16.7,
    worstFrameMs: 16.7,
    enemiesCount: 0,
    projectilesCount: 0,
    botShipsCount: 0,
    islandsCount: 0,
    tierLabel: 'Óptimo',
  };

  recordSample(frameMs: number): void {
    const clamped = Number.isFinite(frameMs) ? Math.max(1, Math.min(250, frameMs)) : 16.7;
    this.samples[this.index] = clamped;
    this.index = (this.index + 1) % this.samples.length;
    if (this.filled < this.samples.length) this.filled += 1;
  }

  sampleIfDue(counts: {
    enemiesCount: number;
    projectilesCount: number;
    botShipsCount: number;
    islandsCount: number;
  }): PerfSnapshot | null {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastSnapshotAt < 500) return null;
    this.lastSnapshotAt = now;

    if (this.filled === 0) return this.cachedSnapshot;
    let sum = 0;
    let worst = 0;
    for (let i = 0; i < this.filled; i++) {
      const v = this.samples[i];
      sum += v;
      if (v > worst) worst = v;
    }
    const avgMs = sum / this.filled;
    const fps = Math.max(1, Math.min(240, Math.round(1000 / Math.max(1, avgMs))));
    const tierLabel: PerfSnapshot['tierLabel'] =
      fps >= 50 ? 'Óptimo' : fps >= 34 ? 'Estable' : fps >= 22 ? 'Ajustado' : 'Pesado';

    this.cachedSnapshot = {
      fps,
      avgFrameMs: Number(avgMs.toFixed(1)),
      worstFrameMs: Number(worst.toFixed(1)),
      enemiesCount: counts.enemiesCount,
      projectilesCount: counts.projectilesCount,
      botShipsCount: counts.botShipsCount,
      islandsCount: counts.islandsCount,
      tierLabel,
    };
    return this.cachedSnapshot;
  }

  getLatest(): PerfSnapshot {
    return this.cachedSnapshot;
  }

  reset(): void {
    this.index = 0;
    this.filled = 0;
    this.lastSnapshotAt = 0;
  }
}
