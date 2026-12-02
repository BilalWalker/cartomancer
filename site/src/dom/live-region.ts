/** Creates an empty polite live region, visually hidden but read by screen readers. */
export function createLiveRegion(doc: Document, id?: string): HTMLElement {
  const el = doc.createElement("div");
  if (id) el.id = id;
  el.setAttribute("aria-live", "polite");
  el.setAttribute("aria-atomic", "true");
  el.setAttribute("role", "status");
  el.style.cssText =
    "position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0";
  return el;
}
