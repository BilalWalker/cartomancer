/** The part of the kit's FullMapHandle that the camera return uses. */
export interface CameraHandle {
  pan(dx: number, dy: number): unknown;
}

export interface CameraReturnOptions {
  /** Moves the camera by a screen distance. The Hero passes its clamped pan, never the kit's `follow()`. */
  handle: CameraHandle;
  /** Called when the glide ends: the camera is at the framed position and framing resumes. */
  onArrived(): void;
  /**
   * Screen offset of the vehicle from its framed position, in CSS pixels (x to the right, y down),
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
/** The glide ends once the vehicle is closer to its framed position than this. */
export const ARRIVED_PX = 1;

/**
 * Decision D4: after 2 s without camera input the camera glides to the framed position (the
 * Vehicle low in the picture) over 1 s by repeated `pan` calls, then `onArrived` is called and
 * the Hero's per-frame framing takes over. The kit's `follow()` is not used: it would centre
 * the Vehicle. Time comes in as numbers; this module never reads a clock.
 */
export function createCameraReturn(options: CameraReturnOptions): CameraReturn {
  const { handle, vehicleOffset, onArrived } = options;
  let lastInputMs: number | undefined;
  let glideStartMs: number | undefined;
  let glideLastMs = 0;

  const finish = (): void => {
    lastInputMs = undefined;
    glideStartMs = undefined;
    onArrived();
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
