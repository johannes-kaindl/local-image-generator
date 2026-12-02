// Modell-Zeile der eingebauten Engine (Kit `model-row`): der Engine-Zustand wird zum Zeilenzustand, die Knöpfe rufen das Plugin,
// ein Fortschritts-Tick derselben Art aktualisiert in place, ein Wechsel der Art zeichnet den Tab neu.
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("obsidian", async () => await import("./vendor/kit/obsidian-mock"));

import { makeFakeEl } from "./vendor/kit/obsidian-mock";
import { renderSettingDefinitions } from "../src/vendor/kit-obsidian/settings_walker";
import { LigSettingTab } from "../src/obsidian/settings-tab";
import { registerI18n } from "../src/i18n/strings";
import { DEFAULT_SETTINGS } from "../src/core/settings";
import { setLang } from "../src/vendor/kit/i18n";
import type { EngineState } from "../src/core/viewmodel";

function texts(el: any): string[] {
  const own = typeof el.textContent === "string" && el.textContent !== "" && (el.children?.length ?? 0) === 0 ? [el.textContent] : [];
  return [...own, ...(el.children ?? []).flatMap(texts)];
}

function build(state: EngineState, busy = false) {
  const plugin: any = {
    settings: { ...DEFAULT_SETTINGS, engine: "builtin" },
    state,
    getEngineState: () => plugin.state,
    isBusy: () => busy,
    startDownload: vi.fn(async () => {}),
    cancelDownload: vi.fn(),
    removeModel: vi.fn(async () => true),
    comfyLibrary: () => ({ kind: "unconfigured" }),
    onEngineStateChanged: null,
  };
  const tab = new LigSettingTab({} as never, plugin);
  const root: any = makeFakeEl();
  renderSettingDefinitions(root, tab.getSettingDefinitions() as never, tab as never, {} as never);
  return { plugin, tab, root };
}

function buttons(root: any): any[] {
  const found: any[] = [];
  const walk = (el: any): void => {
    const s = el.__setting;
    if (s && el.classList?.contains("okit-model-row")) found.push(...s.components);
    for (const c of el.children ?? []) walk(c);
  };
  walk(root);
  return found;
}

describe("Modell-Zeile der eingebauten Engine", () => {
  beforeAll(() => { registerI18n(); setLang("en"); });

  it("nicht geladen: ein Knopf, der den Download startet", () => {
    const { plugin, root } = build({ kind: "not-downloaded" });
    const b = buttons(root);
    expect(b.map((x) => x.textValue)).toEqual(["Download"]);
    b[0].clickCB();
    return vi.waitFor(() => expect(plugin.startDownload).toHaveBeenCalledTimes(1));
  });

  it("während des Ladens nur Abbrechen, die Prüfung der Grafikkarte ganz ohne Knopf", () => {
    expect(buttons(build({ kind: "downloading", file: "x", received: 1, total: 2, fileIndex: 1, fileCount: 1 }).root).map((x) => x.textValue)).toEqual(["Cancel"]);
    expect(buttons(build({ kind: "gpu-checking" }).root)).toEqual([]);
    expect(buttons(build({ kind: "gpu-missing", reason: "no-webgpu" }).root)).toEqual([]);
  });

  it("bereit: nur Entfernen, während einer Generierung gesperrt mit Grund", () => {
    const free = buttons(build({ kind: "ready" }).root);
    expect(free.map((x) => x.textValue)).toEqual(["Remove"]);
    expect(free[0].disabled).toBeFalsy();
    const busy = buttons(build({ kind: "ready" }, true).root);
    expect(busy[0].disabled).toBe(true);
    expect(busy[0].tooltip).not.toBe("");
  });

  it("Fehler: Meldung in der Zeile, Erneut versuchen und Entfernen", () => {
    const { root } = build({ kind: "error", message: "kaputt" });
    expect(buttons(root).map((x) => x.textValue)).toEqual(["Retry", "Remove"]);
    expect(texts(root).join(" ")).toContain("kaputt");
  });

  it("ein Tick derselben Art zeichnet nicht neu, ein Wechsel der Art schon", () => {
    const { plugin, tab } = build({ kind: "downloading", file: "x", received: 1, total: 2, fileIndex: 1, fileCount: 1 });
    const redraw = vi.spyOn(tab as unknown as { update: () => void }, "update");
    plugin.state = { ...plugin.state, received: 2 };
    plugin.onEngineStateChanged();
    expect(redraw).not.toHaveBeenCalled();
    plugin.state = { kind: "ready" };
    plugin.onEngineStateChanged();
    expect(redraw).toHaveBeenCalledTimes(1);
  });
});
