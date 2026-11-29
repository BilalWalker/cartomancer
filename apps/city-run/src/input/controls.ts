/** The four driving inputs. A field is true while that input is held. */
export interface Controls {
  readonly throttle: boolean;
  readonly brake: boolean;
  readonly left: boolean;
  readonly right: boolean;
}

/** All inputs off. */
export const NO_CONTROLS: Controls = Object.freeze({
  throttle: false,
  brake: false,
  left: false,
  right: false,
});

/** Combine input sources: a field is on when it is on in at least one source. */
export function mergeControls(...sources: Controls[]): Controls {
  let throttle = false;
  let brake = false;
  let left = false;
  let right = false;
  for (const s of sources) {
    throttle = throttle || s.throttle;
    brake = brake || s.brake;
    left = left || s.left;
    right = right || s.right;
  }
  return { throttle, brake, left, right };
}
