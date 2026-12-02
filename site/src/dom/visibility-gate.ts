/** Combines an IntersectionObserver entry and document.visibilityState into one boolean. */

export interface VisibilityGate {
  isVisible(): boolean;
  /** Calls `cb` once per change of `isVisible()`. Returns an unsubscribe function. */
  onChange(cb: (visible: boolean) => void): () => void;
  destroy(): void;
}

type DocLike = Pick<Document, "visibilityState" | "addEventListener" | "removeEventListener">;

export interface VisibilityGateServices {
  observeIntersection?: typeof IntersectionObserver;
  doc?: DocLike;
}

export function createVisibilityGate(
  element: Element,
  services: VisibilityGateServices = {},
): VisibilityGate {
  const doc: DocLike = services.doc ?? document;
  const Observer = services.observeIntersection ?? IntersectionObserver;

  let intersecting = false;
  let last = false;
  let destroyed = false;
  const listeners = new Set<(visible: boolean) => void>();

  const current = (): boolean => intersecting && doc.visibilityState === "visible";

  const update = (): void => {
    if (destroyed) return;
    const now = current();
    if (now === last) return;
    last = now;
    for (const cb of [...listeners]) cb(now);
  };

  const observer = new Observer((entries) => {
    // The last entry is the newest state of this element.
    const entry = entries[entries.length - 1];
    if (entry === undefined) return;
    intersecting = entry.intersectionRatio > 0;
    update();
  });
  observer.observe(element);

  const onDocChange = (): void => update();
  doc.addEventListener("visibilitychange", onDocChange);

  return {
    isVisible: () => !destroyed && current(),
    onChange(cb) {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      observer.disconnect();
      doc.removeEventListener("visibilitychange", onDocChange);
      listeners.clear();
    },
  };
}
