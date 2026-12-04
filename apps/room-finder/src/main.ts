// Entry point. With frame-loop.ts, the only file that reads the real clock
// and the browser globals; everything else gets them injected.
import clinicText from "../maps/clinic.map.json?raw";
import floorPlanUrl from "../assets/clinic-floor-plan.svg?url";
import type { ChooserDocument, ChooserNode } from "./chooser/chooser-view.js";
import { wireChoosing } from "./choosing-page.js";
import { renderExampleRoutes } from "./example-routes.js";
import { createFrameLoop } from "./frame-loop.js";
import { mountFloorView } from "./floor-view.js";
import type { ControlDocument, ControlNode } from "./control-dom.js";
import { Game } from "./game.js";
import { wireGuidance } from "./guidance-page.js";
import { createAddressFollower } from "./link/address-follower.js";
import { wireLinkControls } from "./link-page.js";
import type { LinkPage } from "./link-page.js";
import { wireMoving } from "./moving-page.js";
import { createRouteWalker } from "./route-walker.js";
import { wireWalk } from "./walk-page.js";
import { wireViewControls } from "./view-controls.js";
import type { FloorView } from "./floor-view.js";
import { PICTURE_HEIGHT_PX, PICTURE_WIDTH_PX } from "./map/clinic-layout.js";
import { renderKindLegend } from "./kind-legend.js";
import type { LegendDocument, LegendNode } from "./kind-legend.js";
import { decodePicture } from "./picture.js";
import { wirePlanHover } from "./plan-hover.js";
import type { HoverCanvas } from "./plan-hover.js";
import { clearPageError, describeMapCanvas, fillShell, showPageError } from "./page-shell.js";
import "./styles.css";
import { installTestProbe } from "./test-probe.js";
import { applyKindFills, applyTheme } from "./theme.js";

if (typeof document !== "undefined") {
  applyTheme(document.documentElement);
  applyKindFills(document.documentElement);
  fillShell(document);
  // The page icon is a file in public/, linked here because the shell page holds no <link>.
  const icon = document.createElement("link");
  icon.rel = "icon";
  icon.type = "image/svg+xml";
  icon.href = "./favicon.svg";
  document.head.append(icon);
  const legend = document.getElementById("kind-legend");
  if (legend) renderKindLegend(document as unknown as LegendDocument, legend as unknown as LegendNode);
  const game = new Game({ mapText: clinicText });
  const started = game.start(performance.now());
  if (!started.ok) {
    showPageError(document, started.message);
  } else {
    const canvas = document.getElementById("map-canvas") as HTMLCanvasElement;
    const container = document.getElementById("map-container") as HTMLElement;
    const liveRegion = document.getElementById("live-region") as HTMLElement;
    const engine = game.getEngine();
    const pageAddress = (): string => window.location.origin + window.location.pathname + window.location.search;
    // The link follows every change of start or destination, and replaces
    // the address (never adds to the history).
    const syncLink = (): void => {
      const link = linkPage?.refresh();
      follower.noteWritten(link);
      window.history.replaceState(null, "", link ?? pageAddress());
    };
    let linkPage: LinkPage | undefined;
    // The guidance block holds two spans: the next instruction, shown large,
    // and the distance left, shown small on a line of its own.
    const guidanceBlock = document.getElementById("guidance") as HTMLElement;
    const routeHead = document.getElementById("route-head") as HTMLElement;
    const guidanceNow = document.createElement("span");
    guidanceNow.id = "guidance-now";
    const guidanceLeft = document.createElement("span");
    guidanceLeft.id = "guidance-left";
    guidanceBlock.append(guidanceNow, guidanceLeft);
    const guidance = wireGuidance({
      game,
      container: guidanceBlock,
      parts: { now: guidanceNow, left: guidanceLeft },
      stepList: document.getElementById("step-list") as HTMLElement,
      onArrival: (arrived) => {
        choosing.setArrived(arrived);
        // The style sheet marks the route card as done.
        routeHead.toggleAttribute("data-arrived", arrived);
      },
    });
    const follower = createAddressFollower({
      game,
      nowMs: () => performance.now(),
      show: (outcome) => choosing.show(outcome),
    });
    const choosing = wireChoosing({
      guidance,
      onChange: syncLink,
      // Real elements fit the small Chooser node shape; the cast says so.
      doc: document as unknown as ChooserDocument,
      game,
      choosers: document.getElementById("choosers") as unknown as ChooserNode,
      stepList: document.getElementById("step-list") as unknown as ChooserNode,
      arrivalActions: document.getElementById("arrival-actions") as unknown as ChooserNode,
      liveRegion,
      nowMs: () => performance.now(),
    });
    // The walker stops by itself when the visitor chooses something else: a
    // new destination, a cleared route, or a new place to stand.
    const walker = createRouteWalker(game);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const walkPage = wireWalk({
      doc: document as unknown as ControlDocument,
      // Right under the guidance line, where the walk can be watched.
      container: document.getElementById("arrival-actions") as unknown as ControlNode,
      walker,
      liveRegion,
      destinationName: () => game.getDestinationName(),
      reducedMotion: () => reducedMotion.matches,
      nowMs: () => performance.now(),
      show: choosing.show,
      arrived: () => game.getArrivalName() !== undefined,
    });
    wireMoving({
      doc: document as unknown as ControlDocument,
      game,
      container: document.getElementById("position-controls") as unknown as ControlNode,
      nowMs: () => performance.now(),
      show: choosing.show,
    });
    // The view of the plan is mounted further down; until then the buttons do nothing.
    let floorView: FloorView | undefined;
    wireViewControls({
      doc: document as unknown as ControlDocument,
      container: document.getElementById("position-controls") as unknown as ControlNode,
      handle: () => floorView?.handle,
      canvasSize: () => ({ width: canvas.clientWidth, height: canvas.clientHeight }),
      liveRegion,
    });
    linkPage = wireLinkControls({
      doc: document as unknown as ControlDocument,
      game,
      container: document.getElementById("link-controls") as unknown as ControlNode,
      liveRegion,
      origin: pageAddress,
      clipboard: navigator.clipboard,
    });
    linkPage.refresh();
    const examples = document.getElementById("example-routes");
    if (examples) {
      renderExampleRoutes(document as unknown as ControlDocument, examples as unknown as ControlNode, game.getRooms());
    }
    follower.applyOnLoad(window.location.hash);
    window.addEventListener("hashchange", () => follower.onHashChange(window.location.hash));
    if (engine !== undefined) {
      void mountFloorView({
        onSelect: choosing.onSelect,
        engine,
        canvas,
        // The kit writes its own guidance sentence here, so it never replaces
        // the page's own lines in the Live_Region above.
        liveRegion: document.getElementById("view-live-region") as HTMLElement,
        loadPicture: () => decodePicture(floorPlanUrl, PICTURE_WIDTH_PX, PICTURE_HEIGHT_PX),
        show: (text) => showPageError(document, text),
        // A note of the view is not an error: it goes to the status line,
        // where the next line of the page replaces it.
        note: (text) => void (liveRegion.textContent = text),
        hasSize: () => canvas.clientWidth > 0 && canvas.clientHeight > 0,
        clear: () => clearPageError(document),
        watchResize: (callback) => new ResizeObserver(() => callback()).observe(container),
        nextFrame: (callback) => void window.requestAnimationFrame(() => callback()),
      }).then((mounted) => {
        floorView = mounted;
        describeMapCanvas(document);
        const hover = document.getElementById("plan-hover");
        if (hover) {
          wirePlanHover({
            canvas: canvas as unknown as HoverCanvas,
            line: hover,
            rooms: game.getRooms(),
            placeAt: mounted.placeAt,
          });
        }
      });
    }
    installTestProbe(
      window as unknown as { __roomFinder?: unknown },
      {
        game,
        nowMs: () => performance.now(),
        onMoved: (outcome) => {
          if (outcome.changed) choosing.show(outcome);
        },
      },
      window.location.search,
    );
    createFrameLoop({
      requestFrame: (callback) => window.requestAnimationFrame(() => callback()),
      cancelFrame: (handle) => window.cancelAnimationFrame(handle),
      now: () => performance.now(),
      onFrame: (dtMs, nowMs) => {
        const walked = walker.tick(dtMs, nowMs);
        if (walked !== undefined) choosing.show(walked);
        walkPage.refresh();
        const outcome = game.frame(nowMs);
        if (outcome.changed) choosing.show(outcome);
        guidance.refresh();
      },
    }).start();
  }
}
