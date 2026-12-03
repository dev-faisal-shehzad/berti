const MIN_MS = 1000;
const MAX_MS = 60_000;

/** Waits 1 s after the first failure, doubling to 60 s, each wait ±20 %. */
export class Backoff {
  private nextMs = MIN_MS;

  next(): number {
    const base = this.nextMs;
    this.nextMs = Math.min(this.nextMs * 2, MAX_MS);
    return Math.round(base * (0.8 + Math.random() * 0.4));
  }

  reset(): void {
    this.nextMs = MIN_MS;
  }
}
