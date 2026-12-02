/** The part of the kit's FullMapHandle that the camera return uses. */
export interface CameraHandle {
  pan(dx: number, dy: number): unknown;
  follow(): unknown;
}

export interface CameraReturnOptions {
  handle: CameraHandle;
  /**
   * Screen offset of the vehicle from the canvas centre, in CSS pixels (x to the right, y down),
   * or undefined when it is not known. Read on every tick of a glide.
   */
  vehicleOffset(): { x: number; y: number } | undefined;
}

export interface CameraReturn {
  /** Call for every drag or zoom step of the visitor. Restarts the idle wait and stops a glide. */
  noteInput(nowMs: number): void;
  /** Call once per frame with the frame loop's time. */
  tick(nowMs: number): void;
  /** True while a glide is running. */
  isGliding(): boolean;
}

export const IDLE_MS = 2000;
export const GLIDE_MS = 1000;
/** The glide ends with `follow()` once the vehicle is closer to the centre than this. */
export const ARRIVED_PX = 1;

/**
 * Decision D4: after 2 s without camera input the camera glides to the vehicle over 1 s by
 * repeated `pan` calls, then `follow()` is called. `follow()` alone would recentre at once.
 * Time comes in as numbers; this module never reads a clock.
 */
export function createCameraReturn(options: CameraReturnOptions): CameraReturn {
  const { handle, vehicleOffset } = options;
  let lastInputMs: number | undefined;
  let glideStartMs: number | undefined;
  let glideLastMs = 0;

  const finish = (): void => {
    lastInputMs = undefined;
    glideStartMs = undefined;
    handle.follow();
  };

  return {
    noteInput(nowMs) {
      lastInputMs = nowMs;
      glideStartMs = undefined;
    },
    isGliding: () => glideStartMs !== undefined,
    tick(nowMs) {
      if (lastInputMs === undefined) return;
      if (glideStartMs === undefined) {
        if (nowMs - lastInputMs < IDLE_MS) return;
        glideStartMs = lastInputMs + IDLE_MS;
        glideLastMs = glideStartMs;
      }
      const endMs = glideStartMs + GLIDE_MS;
      const offset = vehicleOffset();
      if (offset === undefined) return finish();
      if (nowMs >= endMs || Math.hypot(offset.x, offset.y) < ARRIVED_PX) return finish();
      // Move the share of the remaining distance that this step covers of the remaining time,
      // so the distance reaches zero at the end of the glide even when the vehicle moves.
      const share = Math.min(1, Math.max(0, (nowMs - glideLastMs) / (endMs - glideLastMs)));
      glideLastMs = nowMs;
      // Panning by (dx, dy) moves the map under the pointer, so the vehicle moves by (dx, dy).
      handle.pan(-offset.x * share, -offset.y * share);
    },
  };
}
