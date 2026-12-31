// vendored from obsidian-kit@0.174.0, src/apps/local-image-generator/index.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** Local Image Generator als App im Kit (Welle 42): Bilder aus einem Prompt über vier austauschbare Backends (eingebaute Engine mit onnxruntime-web/webgpu, A1111-kompatibler Server, ComfyUI-Workflows, Image Playground), Sidebar-Hub mit Generate und Verlauf,
 *  Einstellungs-Tab, Obsidian-CLI und die Anbieter-API (`apiVersion` 1, Kit-Vertrag `image-gen-provider`). Das Plugin trägt nur noch Manifest, `main.ts` (`extends Plugin`, ruft `mountLocalImageGenerator` mit dem Manifest, das sein Build erzeugt),
 *  den Asset-Build samt Manifest (`scripts/build-assets.mjs`, Größe + SHA-256 der Modell-Konversionen und der ORT-WASM), die Referenz-Workflows (`comfy/`), `styles.css` (aus den Konstanten in `./styles`, nicht aus diesem Index) und Doku.
 *  Vendort wird `src/apps/local-image-generator/` über `tools/kit-sync` nach `src/vendor/kit-app/local-image-generator/`. Kein Export über das Haupt-Barrel.
 *
 *  Die Naht für Nachbar-Plugins und Treiber bleibt, wie sie am Plugin war: `plugin.api`, `plugin.settings`, `plugin.state`, `plugin.saveSettings()`, `plugin.setEngine()` und die Prüfnähte des GUI-Smoke. */
import type { Plugin } from "obsidian";
import { initPluginLanguage } from "../../kit-obsidian/plugin-language";
import { setEngineAssets, type EngineAssets } from "./core/model-manifest";
import { LocalImageGeneratorApp } from "./obsidian/app";
import { LOCAL_IMAGE_GENERATOR_STRINGS, START_OVER } from "./strings";
import { watchExternalSettings } from "../../kit-obsidian/external-settings";

export { LOCAL_IMAGE_GENERATOR_STRINGS, LOCAL_IMAGE_GENERATOR_STRINGS_EN, LOCAL_IMAGE_GENERATOR_STRINGS_DE, registerI18n } from "./strings";
export { LocalImageGeneratorApp } from "./obsidian/app";
export type { EngineAssets, GeneratedFile, GeneratedEntry } from "./core/model-manifest";
export type { ImageGenerationApi } from "./core/plugin-api";

/** Registriert Texte, Modellkatalog, Einstellungen, Einstellungs-Tab, View, Ribbon, Befehl, CLI, Dateimenü und Workflow-Wächter; die Abmeldung hängt an `plugin.register`.
 *  `assets` ist das Manifest, das der Build des Plugins erzeugt. Rückgabe ist der Ablauf (Zustand) für Verdrahtungstest und GUI-Smoke. Aufrufort: `onload`. */
export async function mountLocalImageGenerator(plugin: Plugin, assets: EngineAssets): Promise<LocalImageGeneratorApp> {
  // Die Sprache vor jedem sichtbaren Text: Obsidian liest Befehlsnamen nur beim Registrieren.
  initPluginLanguage({ strings: LOCAL_IMAGE_GENERATOR_STRINGS });
  setEngineAssets(assets);
  const app = new LocalImageGeneratorApp(plugin);
  // Die Naht steht VOR dem ersten `await`: ein parallel ladendes Fremdplugin kann `plugin.api` schon während `onload` lesen
  // (`load` baut sie vor seinem ersten `await`).
  Object.defineProperties(plugin, {
    api: { get: () => app.api, configurable: true },
    settings: { get: () => app.settings, set: (v: LocalImageGeneratorApp["settings"]) => { app.settings = v; }, configurable: true },
    saveSettings: { value: () => app.saveSettings(), configurable: true },
    // Prüfnaht des GUI-Smoke und der README-Aufnahme: dieselben Namen wie an der früheren Plugin-Klasse.
    state: { get: () => app.state, configurable: true },
    downloadedModels: { get: () => app.downloadedModels, configurable: true },
    getEngineState: { value: () => app.getEngineState(), configurable: true },
    setEngine: { value: (mode: Parameters<LocalImageGeneratorApp["setEngine"]>[0]) => app.setEngine(mode), configurable: true },
    setBuiltinModel: { value: (id: Parameters<LocalImageGeneratorApp["setBuiltinModel"]>[0]) => app.setBuiltinModel(id), configurable: true },
    refreshEngineState: { value: () => app.refreshEngineState(), configurable: true },
    startDownload: { value: () => app.startDownload(), configurable: true },
    removeModel: { value: (id?: Parameters<LocalImageGeneratorApp["removeModel"]>[0]) => app.removeModel(id), configurable: true },
    checkServer: { value: () => app.checkServer(), configurable: true },
    loadComfyLibrary: { value: () => app.loadComfyLibrary(), configurable: true },
    refreshViews: { value: () => app.refreshViews(), configurable: true },
    activateView: { value: () => app.activateView(), configurable: true },
    setInitImage: { value: (...a: Parameters<LocalImageGeneratorApp["setInitImage"]>) => app.setInitImage(...a), configurable: true },
    saveImage: { value: (mode: Parameters<LocalImageGeneratorApp["saveImage"]>[0]) => app.saveImage(mode), configurable: true },
  });
  // Vor dem ersten loadData: Sync vom anderen Gerät neu einlesen (Kit `external-settings`).
  const external = watchExternalSettings(plugin, () => app.settings, (data) => app.reloadSettings(data), { startOver: START_OVER });
  external.onUnload(() => { app.unload(); });
  await external.start(() => app.load());
  return app;
}
