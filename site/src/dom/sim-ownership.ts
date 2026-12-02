import type { FrameLoop } from "./frame-loop.js";

/**
 * Who may run the shared vehicle simulation.
 *
 * The Hero simulates the one Sim_Vehicle that the Hero, Block the road and One map three views
 * all read. The Hero stops when it is off screen, but the three views, further down the page,
 * must still see the vehicle move while they are visible. So there is ONE real frame loop and
 * two claims on it:
 *
 * - the loop runs while EITHER the Hero or the three views Section is visible;
 * - while both are hidden the loop is stopped: 0 frames, 0 simulation steps;
 * - `heroActive()` tells main.ts which call to make each frame: `hero.frame` while the Hero is
 *   visible (view mounted, camera framing), `hero.simulate` otherwise (simulation only, the
 *   Hero's own kit view stays destroyed).
 *
 * Each claim looks like a FrameLoop to its gate (`gateHero`, the three views gate), so those
 * modules need no knowledge of the other claim.
 */
export interface SimOwnership {
  /** Hand to `gateHero` as its loop. */
  hero: FrameLoop;
  /** Hand to the three views Section as its loop. */
  views: FrameLoop;
  heroActive(): boolean;
}

export function createSimOwnership(loop: FrameLoop): SimOwnership {
  let heroOn = false;
  let viewsOn = false;

  const apply = (): void => {
    if (heroOn || viewsOn) loop.start();
    else loop.stop();
  };

  const claim = (set: (on: boolean) => void, get: () => boolean): FrameLoop => ({
    start() {
      set(true);
      apply();
    },
    stop() {
      set(false);
      apply();
    },
    isRunning: get,
  });

  return {
    hero: claim(
      (on) => {
        heroOn = on;
      },
      () => heroOn,
    ),
    views: claim(
      (on) => {
        viewsOn = on;
      },
      () => viewsOn,
    ),
    heroActive: () => heroOn,
  };
}
