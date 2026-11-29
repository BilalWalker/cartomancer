/** Run state and timer. Pure: time arrives only through `tick`. */

import { score } from "./score.js";

export type RunPhase = "ready" | "driving" | "paused" | "arrived";

export interface RunResult {
  elapsedMs: number;
  distanceUnits: number;
  parMs: number;
  /** Whole number from 0 to 1000, see `score`. */
  score: number;
}

function valid(n: number): boolean {
  return Number.isFinite(n) && n >= 0;
}

export class RunState {
  private _phase: RunPhase = "ready";
  private _elapsedMs = 0;
  private _distanceUnits = 0;
  private _parMs = 0;

  get phase(): RunPhase {
    return this._phase;
  }
  get elapsedMs(): number {
    return this._elapsedMs;
  }
  get distanceUnits(): number {
    return this._distanceUnits;
  }
  get parMs(): number {
    return this._parMs;
  }

  start(parMs: number): void {
    this._phase = "driving";
    this._elapsedMs = 0;
    this._distanceUnits = 0;
    this._parMs = parMs;
  }

  tick(dtMs: number, distanceDelta: number): void {
    if (this._phase !== "driving") return;
    if (valid(dtMs)) this._elapsedMs += dtMs;
    if (valid(distanceDelta)) this._distanceUnits += distanceDelta;
  }

  pause(): void {
    if (this._phase === "driving") this._phase = "paused";
  }

  resume(): void {
    if (this._phase === "paused") this._phase = "driving";
  }

  arrive(): RunResult {
    if (this._phase === "driving" || this._phase === "paused") {
      this._phase = "arrived";
    }
    return {
      elapsedMs: this._elapsedMs,
      distanceUnits: this._distanceUnits,
      parMs: this._parMs,
      score: score(this._elapsedMs, this._parMs),
    };
  }

  reset(): void {
    this._phase = "ready";
    this._elapsedMs = 0;
    this._distanceUnits = 0;
    this._parMs = 0;
  }
}
