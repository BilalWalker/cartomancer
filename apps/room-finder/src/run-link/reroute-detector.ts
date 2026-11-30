// Watches the engine's reroute count so the page can say the route was
// replaced after the visitor left it. Pure: no clock, no DOM.

export interface RerouteCounter {
  getRerouteCount(): number;
}

export class RerouteDetector {
  private readonly engine: RerouteCounter;
  private last: number;

  constructor(engine: RerouteCounter) {
    this.engine = engine;
    this.last = engine.getRerouteCount();
  }

  /**
   * True when the engine's count is higher than the last value seen. A lower
   * count (the engine resets it on a new or cleared destination) becomes the
   * new baseline and is not a reroute.
   */
  observe(): boolean {
    const count = this.engine.getRerouteCount();
    const rerouted = count > this.last;
    this.last = count;
    return rerouted;
  }

  /** Take the engine's current count as the baseline. */
  reset(): void {
    this.last = this.engine.getRerouteCount();
  }
}
