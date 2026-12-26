// Verdrahtung des Plugins: `main.ts` hängt die Kit-App mit dem erzeugten Asset-Manifest ein, die Naht für Nachbar-Plugins und
// Treiber steht am Plugin-Objekt, `styles.css` ist die erzeugte Fassung. Die Fachtests liegen in obsidian-kit
// (`tests/apps/local-image-generator/`); hier steht nur, was erst das Plugin zusammensetzt.
// @vitest-environment happy-dom
import { readdirSync, readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("obsidian", async () => await import("./vendor/kit/obsidian-mock"));

import { buildStyles } from "../scripts/build-styles.mjs";
import { GENERATED_ASSETS, ORT_VERSION } from "../src/core/engine-manifest.generated";
import LocalImageGeneratorPlugin from "../src/main";
import { classifyWorkflow } from "../src/vendor/kit/comfy-workflow";
import { BUILTIN_MODELS, filesFor, ORT_VERSION as APP_ORT_VERSION } from "../src/vendor/kit-app/local-image-generator/core/model-manifest";
import { makeFakeApp } from "./vendor/kit/obsidian-mock";

const ID = "local-image-generator";
/** Was Nachbar-Plugins (`api`, `settings`), GUI-Smoke und README-Aufnahme am Plugin-Objekt benutzen. */
const NAHT = [
  "api", "settings", "saveSettings", "state", "downloadedModels", "getEngineState", "setEngine", "setBuiltinModel", "refreshEngineState",
  "startDownload", "removeModel", "checkServer", "loadComfyLibrary", "refreshViews", "activateView", "setInitImage", "saveImage",
];

beforeEach(() => {
  vi.stubGlobal("caches", {
    open: async () => ({ match: async () => undefined, put: async () => {}, delete: async () => false, keys: async () => [] }),
    has: async () => false, delete: async () => false, keys: async () => [],
  });
});

async function load() {
  const Ctor = LocalImageGeneratorPlugin as unknown as new (app: unknown, manifest: unknown) => LocalImageGeneratorPlugin;
  const plugin = new Ctor(makeFakeApp(), { id: ID, name: "Local Image Generator", version: "9.9.9" });
  const raw = plugin as unknown as Record<string, any>;
  raw.loadData = async () => ({ engine: "playground" });
  await plugin.onload();
  return raw;
}

describe("main.ts", () => {
  it("hängt View, Befehl, Einstellungs-Tab, CLI-Befehle und die Anbieter-API ein", async () => {
    const plugin = await load();
    expect(Object.keys(plugin.views)).toEqual([ID]);
    expect(plugin.commands.map((c: { id: string }) => c.id)).toEqual(["open"]);
    expect(plugin.settingTabs).toHaveLength(1);
    expect(Object.keys(plugin.cliHandlers)).toEqual(["status", "history", "workflows", "check-server", "history-clear"].map((a) => `${ID}:${a}`));
    expect(plugin.api.apiVersion).toBe(1);
    expect(plugin.api.status().engine).toBe("playground");
  });

  it("trägt jede Naht am Plugin-Objekt", async () => {
    const plugin = await load();
    expect(NAHT.filter((name) => plugin[name] === undefined)).toEqual([]);
    plugin.settings = { ...plugin.settings, defaultSteps: 7 };
    expect(plugin.settings.defaultSteps).toBe(7);
  });

  it("meldet das Entladen an", async () => {
    const plugin = await load();
    expect(plugin.registered.length).toBeGreaterThan(0);
  });
});

describe("Asset-Manifest", () => {
  it("das erzeugte Manifest kommt in der App an", async () => {
    await load();
    expect(APP_ORT_VERSION).toBe(ORT_VERSION);
    for (const id of ["sd-turbo", "sdxl-turbo"] as const) {
      const files = filesFor(id);
      expect(BUILTIN_MODELS[id].id).toBe(id);
      expect(files.at(-1)?.sha256).toBe(GENERATED_ASSETS.runtime.ort_wasm.sha256);
      expect(files.filter((f) => !/^[0-9a-f]{64}$/.test(f.sha256) || f.bytes <= 0)).toEqual([]);
    }
  });
});

describe("Referenz-Workflows in comfy/", () => {
  const ROLLEN: Record<string, string> = {
    "flux3-klein-edit.api.json": "edit",
    "flux3-klein.api.json": "txt2img",
    "sdxl-base.api.json": "txt2img",
    "sdxl-pixel-art.api.json": "txt2img",
    "sdxl-skizze-canny.api.json": "controlnet-canny",
    "upscale-4x-ultrasharp.api.json": "upscale",
  };

  it("jede Datei hat die erwartete Rolle", () => {
    const dateien = readdirSync("comfy/workflows").filter((f) => f.endsWith(".json")).sort();
    const gemessen = Object.fromEntries(dateien.map((f) => [f, classifyWorkflow(JSON.parse(readFileSync(`comfy/workflows/${f}`, "utf8"))).role]));
    expect(gemessen).toEqual(ROLLEN);
  });
});

describe("styles.css", () => {
  it("ist die erzeugte Fassung (`npm run styles`)", () => {
    expect(readFileSync("styles.css", "utf8")).toBe(buildStyles());
  });
});
