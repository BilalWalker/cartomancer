import { describe, expect, it } from "vitest";
import { CHECK_DELAY_MS, Debouncer } from "../src/model/debounce.js";
import type { Scheduler } from "../src/model/debounce.js";

/** A scheduler with its own clock that moves only when the test says so. */
class FakeScheduler implements Scheduler {
  now = 0;
  private jobs = new Map<number, { at: number; fn: () => void }>();
  private next = 1;

  after(ms: number, fn: () => void): () => void {
    const id = this.next++;
    this.jobs.set(id, { at: this.now + ms, fn });
    return () => {
      this.jobs.delete(id);
    };
  }

  advance(ms: number): void {
    this.now += ms;
    for (const [id, job] of [...this.jobs]) {
      if (job.at <= this.now) {
        this.jobs.delete(id);
        job.fn();
      }
    }
  }

  get waiting(): number {
    return this.jobs.size;
  }
}

describe("Debouncer", () => {
  it("waits 250 ms by default", () => {
    expect(CHECK_DELAY_MS).toBe(250);
  });

  it("runs once, with the value, after 250 ms of quiet", () => {
    const clock = new FakeScheduler();
    const seen: string[] = [];
    const d = new Debouncer<string>(clock, (v) => seen.push(v));
    d.schedule("a");
    expect(d.pending).toBe(true);
    clock.advance(249);
    expect(seen).toEqual([]);
    clock.advance(1);
    expect(seen).toEqual(["a"]);
    expect(d.pending).toBe(false);
    clock.advance(1000);
    expect(seen).toEqual(["a"]);
  });

  it("restarts the wait on each change and runs with the latest value", () => {
    const clock = new FakeScheduler();
    const seen: number[] = [];
    const d = new Debouncer<number>(clock, (v) => seen.push(v));
    d.schedule(1);
    clock.advance(200);
    d.schedule(2);
    clock.advance(200);
    expect(seen).toEqual([]);
    d.schedule(3);
    clock.advance(249);
    expect(seen).toEqual([]);
    clock.advance(1);
    expect(seen).toEqual([3]);
    expect(clock.waiting).toBe(0);
  });

  it("cancel drops the waiting run, and it can be scheduled again", () => {
    const clock = new FakeScheduler();
    const seen: number[] = [];
    const d = new Debouncer<number>(clock, (v) => seen.push(v));
    d.schedule(1);
    d.cancel();
    expect(d.pending).toBe(false);
    clock.advance(500);
    expect(seen).toEqual([]);
    d.schedule(2);
    clock.advance(250);
    expect(seen).toEqual([2]);
  });

  it("uses a given delay", () => {
    const clock = new FakeScheduler();
    const seen: number[] = [];
    const d = new Debouncer<number>(clock, (v) => seen.push(v), 1000);
    d.schedule(1);
    clock.advance(999);
    expect(seen).toEqual([]);
    clock.advance(1);
    expect(seen).toEqual([1]);
  });
});
