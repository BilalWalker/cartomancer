import type { FrameLoop } from "./frame-loop.js";
import type { HeroHandle } from "./hero.js";
import type { VisibilityGate } from "./visibility-gate.js";

/**
 * Pauses the Hero while it is not Visible. On a loss the frame loop stops (0 frames, 0 steps)
 * and the view is destroyed. On a return the view is mounted again on the same canvas, the
 * camera follows the vehicle, and the frame loop starts again. A started loop gives its first
 * frame a dt of 0, so no hidden time enters the simulation and no reroute follows the pause.
 *
 * `initiallyVisible` is false when the page loads in a hidden tab: the view is destroyed at once
 * and nothing is drawn until the gate reports a return.
 */
export function gateHero(
  hero: HeroHandle,
  loop: FrameLoop,
  gate: VisibilityGate,
  initiallyVisible: boolean,
): () => void {
  const pause = (): void => {
    loop.stop();
    hero.destroy();
  };
  const resume = (): void => {
    hero.remount();
    loop.start();
  };
  if (initiallyVisible) loop.start();
  else pause();
  return gate.onChange((visible) => {
    if (visible) resume();
    else pause();
  });
}

/** The part of a ResizeObserver the Hero needs. */
export interface ResizeObserverLike {
  observe(element: Element): void;
  disconnect(): void;
}

export type ResizeObserverFactory = (callback: () => void) => ResizeObserverLike;

/** Resizes the Hero view when the canvas changes size. The simulation is not reset. */
export function watchHeroResize(
  canvas: Element,
  hero: Pick<HeroHandle, "resize">,
  create: ResizeObserverFactory,
): () => void {
  const observer = create(() => hero.resize());
  observer.observe(canvas);
  return () => observer.disconnect();
}
