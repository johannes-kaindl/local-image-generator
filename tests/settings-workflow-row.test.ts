// Workflow-Ordner im ComfyUI-Modus: Die Zeile trägt Name, Textfeld UND die Dateiliste darunter. Der Renderer macht die
// Zeile zum Block-Container (`settingBodyHost` leert sie) — ein Feld, das davor angehängt wird, ist danach weg (0.23.0 bis 0.24.0).
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("obsidian", async () => await import("./vendor/kit/obsidian-mock"));

import { makeFakeEl } from "./vendor/kit/obsidian-mock";
import { renderSettingDefinitions } from "../src/vendor/kit-obsidian/settings_walker";
import { LigSettingTab } from "../src/obsidian/settings-tab";
import { registerI18n } from "../src/i18n/strings";
import { DEFAULT_SETTINGS } from "../src/core/settings";
import { setLang, t } from "../src/vendor/kit/i18n";

function walk(el: any, visit: (e: any) => void): void {
  visit(el);
  for (const c of el.children ?? []) walk(c, visit);
}

function build(library: unknown) {
  const plugin: any = {
    settings: { ...DEFAULT_SETTINGS, engine: "comfy", comfyWorkflowFolder: "flows" },
    getEngineState: () => ({ kind: "not-downloaded" }),
    isBusy: () => false,
    comfyLibrary: () => library,
    loadComfyLibrary: vi.fn(async () => {}),
    saveSettings: vi.fn(async () => {}),
    refreshViews: vi.fn(),
    onEngineStateChanged: null,
  };
  const tab = new LigSettingTab({} as never, plugin);
  const root: any = makeFakeEl();
  renderSettingDefinitions(root, tab.getSettingDefinitions() as never, tab as never, {} as never);
  const inputs: any[] = [];
  const rows: any[] = [];
  walk(root, (e) => {
    if (e.__component?.placeholder === t("settings.workflow.placeholder")) inputs.push(e);
    if (e.__setting) rows.push(e.__setting);
  });
  // Die Zeile, die das Feld trägt: nur deren Name zählt. Der Name der geleerten Außenzeile steht nicht mehr im Bild.
  const row = rows.find((r) => r.components.some((c: any) => c.placeholder === t("settings.workflow.placeholder")));
  return { plugin, tab, root, inputs, row };
}

describe("Zeile Workflow-Ordner", () => {
  beforeAll(() => { registerI18n(); setLang("en"); });

  it.each([
    ["ohne Ordner", { kind: "unconfigured" }],
    ["fehlender Ordner", { kind: "missing", folder: "flows" }],
    ["leerer Ordner", { kind: "ok", folder: "flows", entries: [] }],
  ])("%s: Name und Textfeld mit dem gespeicherten Wert stehen im Tab", (_label, library) => {
    const { inputs, row } = build(library);
    expect(inputs).toHaveLength(1);
    expect(inputs[0].__component.getValue()).toBe("flows");
    expect(row?.nameValue).toBe(t("settings.workflow.name"));
  });
});
