// Page wiring: builds the HUD, controls, views, overlay and result panel,
// and connects them to the Game and the frame loop. Every browser object is
// injected (see page-types.ts), so this file runs in Node with stubs and
// reads no clock itself.
import { createFrameLoop } from "./frame-loop.js";
import { Game } from "./game.js";
import { bindKeyboard, type KeyEventLike } from "./input/bind-keyboard.js";
import { mergeControls, NO_CONTROLS } from "./input/controls.js";
import type { Controls } from "./input/controls.js";
import { isDrivingCode, KeyboardState } from "./input/keyboard.js";
import { TouchState } from "./input/touch.js";
import {
  bindTouchControls,
  buildTouchControls,
  type ElementLike as TouchElement,
  type TouchRootLike,
} from "./input/touch-controls.js";
import { loadCity } from "./load-city.js";
import { classifyNoWayCause, roadSegments } from "./no-way-cause.js";
import type { ControlsOverride, Page, PageDeps, PageDoc } from "./page-types.js";
import { Hud, hudElementsFrom } from "./ui/hud.js";
import type { ElementLike as HudElement } from "./ui/hud.js";
import { ELEMENT_IDS } from "./ui/ids.js";
import { MapOverlay, mapOverlayElementsFrom } from "./ui/map-overlay.js";
import { ResultPanel, resultPanelElementsFrom } from "./ui/result-panel.js";
import { Views } from "./views.js";
import { bindMapCamera, type MapCameraTarget } from "./ui/map-camera.js";
import { arrived, nextRunFailed, pickFailed, runStart, startFailed } from "./voice.js";

export type { ControlsOverride, Page, PageDeps, PageDoc, PageWindow } from "./page-types.js";

type KeyEvent = KeyEventLike & { shiftKey?: boolean };

/** Keys the page handles itself, besides Enter. */
const OVERLAY_KEYS: ReadonlySet<string> = new Set(["KeyM", "KeyF", "Escape", "Tab"]);

function element<T>(doc: PageDoc, id: string): T {
  const found = doc.getElementById(id);
  if (!found) throw new Error(`The page is missing the element "${id}".`);
  return found as T;
}

/** Touch buttons into their slot, bound to `touch`. Returns the unbind function. */
function buildTouch(doc: PageDoc, touch: TouchState): () => void {
  const root = buildTouchControls({ createElement: (tag) => doc.createElement(tag) as TouchElement });
  element<{ appendChild(child: unknown): unknown }>(doc, ELEMENT_IDS.touchControlsSlot).appendChild(root);
  return bindTouchControls(root as unknown as TouchRootLike, touch);
}

/** Everything that exists only when the map loaded and the game began. */
interface Running {
  game: Game;
  overlay: MapOverlay;
  views: Views;
  panel: ResultPanel;
  /** False when `game.start()` failed: the loop then does nothing. */
  started: boolean;
  dispose(): void;
}

interface Shared {
  deps: PageDeps;
  hud: Hud;
  keyboard: KeyboardState;
  touch: TouchState;
  unbinders: Array<() => void>;
}

function buildPanel(shared: Shared, game: Game, openMap: () => void): ResultPanel {
  const { deps, hud } = shared;
  const panelEls = resultPanelElementsFrom(deps.doc);
  const panel = new ResultPanel(panelEls, () => {
    const answer = game.nextRun();
    if (answer.ok) {
      panel.hide();
      hud.clearMessage();
      hud.showNotice(runStart(answer.destination.name));
    } else {
      hud.showError(nextRunFailed(answer.message));
      panel.rearm();
    }
  }, openMap);
  return panel;
}

function wireGame(shared: Shared): Running {
  const { deps, hud, keyboard, touch, unbinders } = shared;
  const { doc, win } = deps;
  const queueTask = deps.queueTask ?? ((task: () => void) => queueMicrotask(task));
  const game = new Game({
    engine: deps.engine,
    seed: deps.seed,
    ...(deps.land === undefined ? {} : { land: deps.land }),
    ...(deps.otherLands === undefined ? {} : { otherLands: deps.otherLands }),
  });
  let overlay: MapOverlay | undefined;
  const panel = buildPanel(shared, game, () => void overlay?.open());

  const views = new Views({
    ...deps.mounts,
    engine: deps.engine,
    ...(deps.images === undefined ? {} : { images: deps.images }),
    ...(deps.blockDetail === undefined ? {} : { blockDetail: deps.blockDetail }),
    hud,
    canvases: {
      main: element<HTMLCanvasElement>(doc, ELEMENT_IDS.mainView),
      mini: element<HTMLCanvasElement>(doc, ELEMENT_IDS.minimap),
    },
    liveRegion: element<HTMLElement>(doc, ELEMENT_IDS.mapLive),
    onSelect: (selection) => {
      const answer = game.chooseDestination(selection);
      if (!answer.ok) {
        hud.showNotice(pickFailed(answer.message));
        return;
      }
      panel.hide();
      hud.clearMessage();
      if (answer.destination) hud.showNotice(runStart(answer.destination.name));
      // Close after the view's own handler has returned.
      queueTask(() => overlay?.close());
    },
  });

  const fullMapCanvas = element<HTMLCanvasElement>(doc, ELEMENT_IDS.fullMap);
  const mapOverlay = new MapOverlay(
    mapOverlayElementsFrom(doc, {
      onOpen: () => {
        game.setOverlayOpen(true);
        const opened = views.openFullMap(fullMapCanvas);
        if (!opened) game.setOverlayOpen(false);
        return opened;
      },
      onClose: () => {
        views.closeFullMap();
        game.setOverlayOpen(false);
      },
      onMode: (mode) => {
        if (mode === "whole") views.showWholeCity();
        else views.followPlayer();
      },
    }),
  );
  overlay = mapOverlay;

  unbinders.push(bindKeyboard(win, keyboard, () => !mapOverlay.isOpen()));
  unbinders.push(bindPageKeys(shared, mapOverlay, panel));
  unbinders.push(
    bindMapCamera({
      find: (id) => (doc.getElementById(id) ?? undefined) as MapCameraTarget | undefined,
      win: win as unknown as MapCameraTarget,
      canvas: fullMapCanvas as unknown as Partial<MapCameraTarget>,
      isOpen: () => mapOverlay.isOpen(),
      turn: (degrees) => views.turnFullMap(degrees),
      tilt: (degrees) => views.tiltFullMap(degrees),
      flat: () => {
        const flat = views.toggleFullMapFlat();
        (doc.getElementById("map-flat") as { setAttribute?(name: string, value: string): void } | null)?.setAttribute?.("aria-pressed", String(flat));
      },
    }),
  );
  unbinders.push(bindResize(shared, views));

  const started = game.start();
  if (started.ok) hud.showNotice(runStart(started.destination.name));
  else hud.showError(startFailed(started.message));
  views.mountStatic();

  return {
    game,
    overlay: mapOverlay,
    views,
    panel,
    started: started.ok,
    dispose: () => {
      mapOverlay.dispose();
      panel.dispose();
      views.destroyAll();
    },
  };
}

/** Keys that are not driving keys: map open/close/Tab and Enter for the next run. */
function bindPageKeys(shared: Shared, overlay: MapOverlay, panel: ResultPanel): () => void {
  const { doc, win } = shared.deps;
  const nextButton = element<unknown>(doc, ELEMENT_IDS.nextRun);
  const onKeyDown = (event: KeyEvent): void => {
    if (isDrivingCode(event.code)) return;
    if (event.code === "Enter") {
      const free = !overlay.isOpen() && doc.activeElement !== nextButton;
      if (free && panel.handleKey("Enter")) event.preventDefault();
      return;
    }
    if (OVERLAY_KEYS.has(event.code)) overlay.handleKey(event.code, event);
  };
  win.addEventListener("keydown", onKeyDown);
  return () => win.removeEventListener("keydown", onKeyDown);
}

function bindResize(shared: Shared, views: Views): () => void {
  const { win } = shared.deps;
  const onResize = (): void => views.resizeAll();
  win.addEventListener("resize", onResize);
  return () => win.removeEventListener("resize", onResize);
}

/** Show the result panel once per arrival. */
function arrivalWatcher(
  panel: ResultPanel,
  hud: Hud,
): (summary: ReturnType<Game["frame"]>) => void {
  let shown = false;
  return (summary) => {
    if (summary.phase !== "arrived") {
      shown = false;
      return;
    }
    if (shown || !summary.result) return;
    shown = true;
    if (summary.destinationName) hud.showNotice(arrived(summary.destinationName));
    panel.show(summary.result, summary.destinationName);
  };
}

export function createPage(deps: PageDeps): Page {
  const hud = new Hud(
    hudElementsFrom({ getElementById: (id) => deps.doc.getElementById(id) as HudElement | null }),
    (reason) => {
      const map = deps.engine.getMap();
      if (!map) return "other";
      return classifyNoWayCause(
        reason,
        deps.engine.getBlockedRoads(),
        map.blockedAreas,
        roadSegments(map.nodes, map.roads),
      );
    },
  );
  const keyboard = new KeyboardState();
  const touch = new TouchState();
  const unbinders: Array<() => void> = [];
  const shared: Shared = { deps, hud, keyboard, touch, unbinders };

  unbinders.push(buildTouch(deps.doc, touch));
  const onBlur = (): void => touch.releaseAll();
  deps.win.addEventListener("blur", onBlur);
  unbinders.push(() => deps.win.removeEventListener("blur", onBlur));

  const loaded = loadCity(deps.engine, deps.cityText);
  let running: Running | undefined;
  if (loaded.ok) running = wireGame(shared);
  else hud.showError(loaded.message);

  let override: ControlsOverride | undefined;
  const watch = running ? arrivalWatcher(running.panel, hud) : undefined;

  const readControls = (): Controls => {
    if (!running || running.overlay.isOpen()) return NO_CONTROLS;
    if (override) return override(running.game.getCar());
    return mergeControls(keyboard.read(), touch.read());
  };

  const loop = createFrameLoop({
    requestFrame: deps.requestFrame,
    cancelFrame: deps.cancelFrame,
    now: deps.now,
    onFrame: (dtMs, nowMs) => {
      if (!running?.started) return;
      const summary = running.game.frame(dtMs, nowMs, readControls());
      hud.update(summary, dtMs);
      watch?.(summary);
    },
  });

  let disposed = false;
  return {
    start: () => loop.start(),
    stop: () => loop.stop(),
    isRunning: () => loop.isRunning(),
    dispose: () => {
      if (disposed) return;
      disposed = true;
      loop.stop();
      for (const unbind of unbinders.splice(0)) unbind();
      running?.dispose();
    },
    getGame: () => running?.game,
    getHud: () => hud,
    getEngine: () => deps.engine,
    isOverlayOpen: () => running?.overlay.isOpen() ?? false,
    getKeyboardState: () => keyboard,
    getTouchState: () => touch,
    setControlsOverride: (next) => {
      override = next;
    },
  };
}
