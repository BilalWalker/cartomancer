import { describe, expect, it } from "vitest";
import { ResultPanel, resultPanelElementsFrom } from "../src/ui/result-panel.js";
import { ELEMENT_IDS } from "../src/ui/ids.js";
import { TOP_SCORE } from "../src/run/score.js";
import {
  resultArrived,
  resultDistance,
  resultKicker,
  resultLine,
  resultScore,
  resultScoreScale,
  resultTime,
  resultTitle,
} from "../src/voice.js";

const result = { elapsedMs: 83_400, distanceUnits: 1234.4, parMs: 90_000, score: 777 };

function setup() {
  const listeners = new Set<() => void>();
  let focused = 0;
  const els = {
    root: { hidden: true },
    title: { textContent: "" as string | null },
    time: { textContent: "" as string | null },
    distance: { textContent: "" as string | null },
    score: { textContent: "" as string | null },
    nextButton: {
      focus: () => void focused++,
      addEventListener: (_t: "click", l: () => void) => void listeners.add(l),
      removeEventListener: (_t: "click", l: () => void) => void listeners.delete(l),
    },
  };
  let next = 0;
  const panel = new ResultPanel(els, () => void next++);
  const click = () => [...listeners].forEach((l) => l());
  return { els, panel, click, listeners, nexts: () => next, focused: () => focused };
}

describe("ResultPanel", () => {
  it("show fills texts, un-hides and focuses the button", () => {
    const s = setup();
    s.panel.show(result, "Bank");
    expect(s.els.title.textContent).toBe(resultTitle("Bank"));
    expect(s.els.time.textContent).toBe(resultTime("1:23.4"));
    expect(s.els.distance.textContent).toBe(resultDistance("1234 m"));
    expect(s.els.score.textContent).toBe(resultScore(777));
    expect(s.els.root.hidden).toBe(false);
    expect(s.panel.isVisible()).toBe(true);
    expect(s.focused()).toBe(1);
  });

  it("uses a plain title without a name", () => {
    const s = setup();
    s.panel.show(result);
    expect(s.els.title.textContent).toBe(resultTitle());
  });

  it("hide re-hides", () => {
    const s = setup();
    s.panel.show(result);
    s.panel.hide();
    expect(s.els.root.hidden).toBe(true);
    expect(s.panel.isVisible()).toBe(false);
  });

  it("click calls onNext once", () => {
    const s = setup();
    s.panel.show(result);
    s.click();
    expect(s.nexts()).toBe(1);
  });

  it("Enter calls onNext when visible and is consumed", () => {
    const s = setup();
    s.panel.show(result);
    expect(s.panel.handleKey("Enter")).toBe(true);
    expect(s.nexts()).toBe(1);
  });

  it("Enter when hidden does nothing and is not consumed", () => {
    const s = setup();
    expect(s.panel.handleKey("Enter")).toBe(false);
    s.click();
    expect(s.nexts()).toBe(0);
  });

  it("other keys are not consumed", () => {
    const s = setup();
    s.panel.show(result);
    expect(s.panel.handleKey("Space")).toBe(false);
    expect(s.nexts()).toBe(0);
  });

  it("a double trigger calls onNext once per show, and show re-arms", () => {
    const s = setup();
    s.panel.show(result);
    s.click();
    s.panel.handleKey("Enter");
    expect(s.nexts()).toBe(1);
    s.panel.show(result);
    s.panel.handleKey("Enter");
    expect(s.nexts()).toBe(2);
  });

  it("rearm after a failed attempt lets a second click trigger onNext again", () => {
    const s = setup();
    s.panel.show(result, "Bank");
    s.click();
    s.click();
    expect(s.nexts()).toBe(1);
    s.panel.rearm();
    expect(s.panel.isVisible()).toBe(true);
    expect(s.els.title.textContent).toBe(resultTitle("Bank"));
    s.click();
    expect(s.nexts()).toBe(2);
  });

  it("rearm focuses the button again and Enter works afterwards", () => {
    const s = setup();
    s.panel.show(result);
    s.click();
    const before = s.focused();
    s.panel.rearm();
    expect(s.focused()).toBe(before + 1);
    expect(s.panel.handleKey("Enter")).toBe(true);
    expect(s.nexts()).toBe(2);
  });

  it("rearm on a hidden panel does nothing", () => {
    const s = setup();
    s.panel.show(result);
    s.panel.hide();
    const before = s.focused();
    s.panel.rearm();
    expect(s.focused()).toBe(before);
    expect(s.els.root.hidden).toBe(true);
    s.click();
    expect(s.nexts()).toBe(0);
  });

  it("after a success (hide) a click then Enter still fires once", () => {
    const s = setup();
    s.panel.show(result);
    s.click();
    s.panel.hide();
    s.click();
    s.panel.handleKey("Enter");
    expect(s.nexts()).toBe(1);
  });

  it("dispose removes the click listener", () => {
    const s = setup();
    s.panel.dispose();
    expect(s.listeners.size).toBe(0);
  });
});

describe("resultPanelElementsFrom", () => {
  const all = Object.fromEntries(
    [
      ELEMENT_IDS.result,
      ELEMENT_IDS.resultTitle,
      ELEMENT_IDS.resultTime,
      ELEMENT_IDS.resultDistance,
      ELEMENT_IDS.resultScore,
      ELEMENT_IDS.nextRun,
    ].map((id) => [id, { id }]),
  );

  it("resolves by id", () => {
    const els = resultPanelElementsFrom({ getElementById: (id) => all[id] ?? null });
    expect(els.root).toBe(all[ELEMENT_IDS.result]);
    expect(els.nextButton).toBe(all[ELEMENT_IDS.nextRun]);
  });

  it("throws naming a missing id", () => {
    expect(() =>
      resultPanelElementsFrom({
        getElementById: (id) => (id === ELEMENT_IDS.resultScore ? null : (all[id] ?? null)),
      }),
    ).toThrow(/result-score/);
  });
});

describe("ResultPanel in parts", () => {
  function parts() {
    const s = setup();
    const widths: string[] = [];
    const mapListeners = new Set<() => void>();
    const els = {
      ...s.els,
      kicker: { textContent: "" as string | null },
      line: { textContent: "" as string | null },
      scale: { textContent: "" as string | null },
      barFill: { style: { setProperty: (_name: string, value: string) => void widths.push(value) } },
      mapButton: {
        addEventListener: (_t: "click", l: () => void) => void mapListeners.add(l),
        removeEventListener: (_t: "click", l: () => void) => void mapListeners.delete(l),
      },
    };
    let maps = 0;
    const panel = new ResultPanel(els, () => undefined, () => void maps++);
    const pressMap = () => [...mapListeners].forEach((l) => l());
    return { els, panel, widths, pressMap, maps: () => maps, mapListeners };
  }

  it("makes the place name the headline, with the words of the title round it", () => {
    const s = parts();
    s.panel.show(result, "Bank");
    expect(s.els.kicker.textContent).toBe(resultKicker());
    expect(s.els.title.textContent).toBe("Bank");
    expect(s.els.line.textContent).toBe(resultLine());
    expect(`${s.els.kicker.textContent} ${s.els.title.textContent}. ${s.els.line.textContent}`).toBe(resultTitle("Bank"));
  });

  it("without a name the headline is the plain word and there are no words above it", () => {
    const s = parts();
    s.panel.show(result);
    expect(s.els.kicker.textContent).toBe("");
    expect(s.els.title.textContent).toBe(resultArrived());
    expect(`${s.els.title.textContent}. ${s.els.line.textContent}`).toBe(resultTitle());
  });

  it("shows the scale of the score and fills the bar to the score's share of it", () => {
    const s = parts();
    s.panel.show(result, "Bank");
    expect(s.els.score.textContent).toBe(resultScore(777));
    expect(s.els.scale.textContent).toBe(resultScoreScale(TOP_SCORE));
    expect(s.els.scale.textContent).toBe("of 1000");
    expect(s.widths).toEqual(["78%"]);
    s.panel.show({ ...result, score: 0 });
    s.panel.show({ ...result, score: 1000 });
    expect(s.widths).toEqual(["78%", "0%", "100%"]);
  });

  it("the map button calls onMap only while the card shows, and dispose unbinds it", () => {
    const s = parts();
    s.pressMap();
    expect(s.maps()).toBe(0);
    s.panel.show(result);
    s.pressMap();
    s.pressMap();
    expect(s.maps()).toBe(2);
    s.panel.hide();
    s.pressMap();
    expect(s.maps()).toBe(2);
    s.panel.dispose();
    expect(s.mapListeners.size).toBe(0);
  });
});

