// vendored from obsidian-kit@0.178.0, src/apps/local-image-generator/obsidian/app.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Die Verdrahtung des Local Image Generators: EIN registerView, Command + Ribbon, Host-Implementierung fuer die
// View. Aus local-image-generator@0.25.0 `src/main.ts` gehoben (Welle 42); die Plugin-Klasse ist hier ein Ablauf-Objekt, das
// das Plugin bekommt. Thin Client — keine In-Process-Engine mehr: generate() spricht je Modus mit einem Backend.
import { arrayBufferToBase64, normalizePath, Notice, parseYaml, TFile, type App, type Menu, type Plugin, type PluginManifest } from "obsidian";
import { imageFilenameFor, noteFilenameFor } from "../core/filename";
import { deleteEntry, pushHistory } from "../core/history";
import { buildImageNote } from "../core/note";
import { isOutOfMemoryError } from "../../../kit/oom-error";
import {
  assetsFor,
  filesFor,
  BUILTIN_MODELS,
  DEFAULT_BUILTIN_MODEL_ID,
  modelById,
  missingBytes,
  
  type AssetFile,
  type BuiltinModel,
  type BuiltinModelId,
} from "../core/model-manifest";
import { DEFAULT_SETTINGS, migrateSettings, SETTINGS_SCHEMA, type EngineChoice, type LigSettings } from "../core/settings";
import { libraryFrom, type ActiveWorkflow, type LibraryState } from "../../../kit/comfy-library";
import { ComfyClient, MAX_TEMPLATE_EDGE, type ComfyProgress, type ComfySystemStats } from "../../../kit/comfy-client";
import type { ComfyTask } from "../core/generation";
import { extendedActive, runExtra, type ExtraWorkflow, type ExtendedWorkflow } from "../../../kit/comfy-extra";
import { paintMask } from "./mask-paint";
import { readPngSize } from "../../../kit/png-size";
import { hardenParams, type HardenContext } from "../core/params";
import {
  createImageGenerationApi,
  type ApiFailure,
  type ApiImage,
  type ApiParams,
  type ApiUpscaleImage,
  type ApiUpscaleParams,
  type ApiRequest,
  type ApiSaveResult,
  type ImageGenerationApi,
} from "../core/plugin-api";
import { isComfyStats, isSdapiOptions } from "../../../kit/image-server-reply";
import { parseOptionsModel, ProgressPoller, A1111Client, statusUrlFor, type ImageBackend } from "../core/txt2img";
import { resolveImageEndpoint, type EndpointRole } from "../core/resolve-endpoint";
import { findEndpointManager, onEndpointManagerChanged } from "../../../kit-obsidian/endpoint-source";
import { managerErrorText, resolveLlmConnectionStrings } from "../../../kit-obsidian/llm-connection-strings";
import { getLang } from "../../../kit/i18n";
import { formatBytes, partialDownloadLabel, serverStartable, type EngineState, type GenParams, type PanelState, type ServerState } from "../core/viewmodel";
import { confirmAction } from "../../../kit-obsidian/confirm";
import { cliState, imageCliActions } from "./cli";
import { registerCliActions } from "../../../kit-obsidian/cli-actions";
import { requestJsonOrThrow } from "../../../kit-obsidian/request";
import { obsidianComfyTransport } from "../../../kit-obsidian/comfy-transport";
import { hasLegacyCache } from "./legacy-cache";
import { LocalEngineBackend, SessionBuildTimeout } from "./local-engine";
import { PlaygroundBackend } from "./playground-backend";
import { createShortcutsBridge, type ShortcutsBridge } from "../../../kit-obsidian/shortcuts-bridge";
import { ModelStore } from "./model-store";
import { AssetIntegrityError } from "../../../kit/asset-store";
import { isAbortError } from "../../../kit/race-abort";
import { checkGpu, createOrtSession, initOrt } from "./ort-host";
import { base64OfDataUrl, decodeInitImage, rgbaToDataUrl } from "./png";
import { cropImageToBase64, fitImageToBase64 } from "../../../kit-obsidian/image-crop";
import { CropModal } from "../../../kit-obsidian/crop-modal";
import type { Crop } from "../../../kit/crop";
import { LLM_ENDPOINT_MANAGER_PLUGIN_ID, type EndpointSourceResult } from "../../../kit/endpoint-source";
import { pluginWaits } from "../../../kit-obsidian/plugin-api";
import { sketchToInitFile } from "./sketch-init";
import { base64ToBytes, binaryToDataUrl, dataUrlToBytes } from "../../../kit/data-url";
import { LigSettingTab } from "./settings-tab";
import { pickNote } from "../../../kit-obsidian/pick-note";
import { GeneratorView, VIEW_TYPE, type PanelRecipe, type ViewHost } from "./view";
import { mergeSettings } from "../../../kit/settings";
import { validateSettings } from "../../../kit/settings_schema";
import { t } from "../../../kit/i18n";
import { errorMessage } from "../../../kit/error-message";
import { sumBytes } from "../../../kit/asset-bytes";
import { withTimeout } from "../../../kit/timeout";
import { firstFreeName } from "../../../kit/filename-policy";
import { baseName, splitFileName } from "../../../kit/rel-path";
import { vaultDirname } from "../../../kit/vault-path";
import { createNote } from "../../../kit-obsidian/create-note";
import { pathReserved, reservePath } from "../../../kit-obsidian/path-reservation";
import { ensureVaultFolder } from "../../../kit-obsidian/vault-folder";
import { openNote } from "../../../kit-obsidian/open-note";
import { addOpenSidebarCommand, openSidebarView } from "../../../kit-obsidian/sidebar-view";
import { openPluginSettings } from "../../../kit-obsidian/plugin-settings";
import { watchFolder } from "../../../kit-obsidian/watch-folder";
import { mainMarkdownView } from "../../../kit-obsidian/main-markdown-view";
import { fenceRefusal, insertIntoNote, INSERT_STRINGS_DE, INSERT_STRINGS_EN } from "../../../kit-obsidian/insert-at-cursor";
import { obsidianWritePorts } from "../../../kit-obsidian/write-ports";
import { NoteBusyError } from "../../../kit/note-edit";

/** Fristen der Serveranfragen: große Bilder auf langsamen Servern dauern Minuten (die Frist ist nur die Notbremse), die Erreichbarkeitsprobe 3 s. */
const RENDER_TIMEOUT_MS = 30 * 60_000;
const PROBE_TIMEOUT_MS = 3_000;

/** Wie lange `onload` auf Server-Pruefung und Workflow-Lesen wartet, damit `api.status()` gleich nach dem Start den echten Stand kennt. */
const START_PRUEFUNG_MS = 1000;

/** API-Params → internes Rezept fuer Ablage und Notiz. Ein Hochskalieren hat kein Rezept: die leeren Felder sind
 *  intern, `task: "upscale"` laesst Notiz und Dateiname sie weg (note.ts, filename.ts). */
function genParamsOfApi(p: ApiParams | ApiUpscaleParams): GenParams {
  if (p.task === "upscale") {
    return {
      prompt: "", negativePrompt: "", seed: 0, steps: 0, cfg: null, model: "unknown", width: p.width, height: p.height,
      date: p.created, initImage: null, initCrop: null, denoising: null, task: "upscale", workflow: p.workflow,
    };
  }
  const { created, ...rest } = p;
  return { ...rest, date: created, initImage: null, initCrop: rest.initCrop };
}

/** Ein ComfyUI-Lauf, der kein Erzeugen ist: welche Aufgabe mit welchem Workflow. */
type ComfyJob =
  | { task: "edit" | "upscale" | "img2img" | "controlnet-canny"; workflow: ActiveWorkflow }
  /** `mask` und `refs` sind PNG bzw. Bilddaten in Base64 ohne `data:`-Praefix. */
  | { task: "inpaint" | "references"; workflow: ExtraWorkflow; mask: string | null; refs: string[] };

/** Was als Vorlage taugt (Dateiauswahl und Kontextmenue). Bewusst knapp: die Datei wird unveraendert weitergereicht — kein
 *  Skalieren, kein Zuschneiden. */
const IMAGE_SOURCE_EXTENSIONS = ["png", "jpg", "jpeg", "webp"];

const MENU_ICONS: Record<Exclude<ComfyTask, "txt2img">, string> = {
  edit: "image-plus", img2img: "shuffle", "controlnet-canny": "pen-tool", inpaint: "brush", references: "images", upscale: "maximize-2",
};

/** Die ganze Vorlage als Ausschnitt — damit `cropImageToBase64` sie ohne gewaehlten Ausschnitt nur nach PNG umkodiert. */
const FULL_CROP: Crop = { x: 0, y: 0, w: 1, h: 1 };

export class LocalImageGeneratorApp {
  private readonly resolutions: Partial<Record<EndpointRole, EndpointSourceResult>> = {};
  /** Fuer welche Adresse `state.server` „ok“ sagt; nur dorthin geht ein Lauf ohne neue Probe. */
  private verified: { role: EndpointRole; url: string } | null = null;
  /** Zaehlt Pruefungen und Zielsuchen, `latestSearch` ist die zuletzt begonnene (`searchServer`). */
  private serverSeq = 0;
  private latestSearch: Promise<void> = Promise.resolve();
  /** Der Fehlerzustand eines Laufs, der gar nicht erst startete. */
  private failedStart: PanelState["run"] | null = null;
  /** Der Manager hat waehrend eines Laufs eine Aenderung gemeldet. */
  private managerChanged = false;
  settings: LigSettings = DEFAULT_SETTINGS;
  private settingTab!: LigSettingTab;
  // Wird in onunload gesetzt. Die runGeneration()-Polling-Callbacks und der Post-await-Block
  // prüfen es, damit ein spät eintreffendes HTTP-Ergebnis nach dem Entladen des Plugins
  // nicht mehr this.state mutiert, refreshViews() ruft oder History schreibt. Der Remote-
  // Call selbst ist nicht abbrechbar (Obsidians requestUrl kennt kein Abort) — wir
  // verhindern nur die späte Nebenwirkung.
  private unloaded = false;
  /** Bricht den laufenden Lauf beim Entladen ab: nach dem Upload einer Vorlage geht sonst noch ein Auftrag an den Server. */
  private runStop: AbortController | null = null;
  /** Oeffentlicher Vertrag fuer andere Plugins:
   *  app.plugins.plugins["local-image-generator"].api */
  api!: ImageGenerationApi;
  /** Laeuft gerade ein Lauf ueber die Provider-API? Getrennt von state.run, weil isBusy()
   *  auch dann sperren muss, wenn der Fremdlauf noch in der Anlaufphase steht. */
  private apiRunning = false;
  // Eingebaute Engine: Store (Cache API), Backend (lazy, lebt bis dispose), laufender
  // Download. Der Settings-Tab beobachtet den Engine-Zustand über onEngineStateChanged.
  private readonly modelStore = new ModelStore();
  private localEngine: LocalEngineBackend | null = null;
  private shortcutsBridge!: ShortcutsBridge;
  private downloadAbort: AbortController | null = null;
  onEngineStateChanged: (() => void) | null = null;
  // `mode`, `builtinModel`, `showModelPicker` fehlen hier bewusst: sie SIND settings.engine /
  // settings.builtinModel / settings.showModelPicker und werden in getPanelState() abgeleitet
  // (Omit macht ein zweites Spiegeln typseitig unmoeglich). Zwei von Hand synchron gehaltene
  // Wahrheiten hatten schon eine: das ViewModel las state.mode, alles Neuere settings.engine.
  // `comfyLibrary` ist Teil von PanelState (der ganze Ordnerzustand, nicht nur der aktive Workflow); `comfySelection`
  // fehlt wie `mode`: es IST settings.comfyWorkflowSelection und wird in getPanelState() abgeleitet.
  state: Omit<PanelState, "mode" | "builtinModel" | "showModelPicker" | "playgroundShortcutName" | "comfySelection"> = {
    initImage: null,
    initCrop: null,
    mask: null,
    extraRefs: [],
    denoising: null,
    missingBytes: null,
    downloadedModels: [],
    engine: { kind: "not-downloaded" },
    server: { kind: "checking" }, // in onload nach settings-load auf "unconfigured"/"checking" gesetzt
    comfyLibrary: { kind: "unconfigured" },
    comfyTask: "txt2img",
    comfyMemory: null,
    run: { kind: "idle" },
    image: null,
    editorActive: false,
    prompt: "",
    negativePrompt: "",
    seed: 0,
    steps: 20,
    cfg: 7,
    width: 512,
    height: 512,
  };

  /** Entprellung des Ordner-Watchers (comfy-Modus). */
  private libraryLoadSeq = 0;
  /** Zählt jede Änderung der Referenzen, damit ein langsames Zurückladen keine spätere Wahl überschreibt. */
  private referenceSeq = 0;

  constructor(private readonly plugin: Plugin) {}

  private get app(): App {
    return this.plugin.app;
  }

  private get manifest(): PluginManifest {
    return this.plugin.manifest;
  }

  /** Der eine Prüfweg für das Gespeicherte: Start und externe Änderung. */
  private readSettings(raw: unknown): void {
    this.settings = validateSettings(
      DEFAULT_SETTINGS,
      mergeSettings(DEFAULT_SETTINGS, migrateSettings(raw)),
      SETTINGS_SCHEMA,
    );
  }

  /** data.json kam von außen (Sync): derselbe Prüfweg wie beim Start; abhängige Zustände und der Einstellungs-Tab ziehen nach. */
  async reloadSettings(data: Record<string, unknown>): Promise<void> {
    const { engine, builtinModel } = this.settings;
    const target = this.targetSettings();
    this.readSettings(data);
    // Ein laufender Lauf behält seine GPU-Sitzung; sonst wird sie wie beim Umschalten freigegeben.
    if ((engine !== this.settings.engine || builtinModel !== this.settings.builtinModel) && !this.isBusy()) {
      this.cancelDownload();
      const e = this.localEngine;
      this.localEngine = null;
      await e?.dispose();
      await this.refreshEngineState();
    }
    if (target !== this.targetSettings()) await this.checkServer();
    this.refreshViews();
    this.settingTab.update();
  }

  /** Alles in den Einstellungen, wovon abhaengt, wohin ein Lauf geht: Modus, Adresse und die gespeicherten Endpunkt-Wahlen. */
  private targetSettings(): string {
    const { engine, endpoint, serverEndpointChoice, comfyEndpointChoice } = this.settings;
    return JSON.stringify([engine, endpoint, serverEndpointChoice, comfyEndpointChoice]);
  }

  async load(): Promise<void> {
    // Obsidian traegt diese Instanz schon in app.plugins.plugins ein, bevor onload() zu Ende
    // ist — ein parallel ladendes Fremdplugin kann `.api` also in genau diesem Fenster lesen.
    // Deshalb VOR dem await auf loadData() konstruiert: jede Abhaengigkeit unten ist eine
    // Closure ueber `this`, keine braucht die geladenen Settings zum Bauzeitpunkt.
    this.api = createImageGenerationApi({
      getMode: () => this.settings.engine,
      presets: () => this.settings.presets,
      builtinModel: () => this.settings.builtinModel,
      comfyWorkflow: (role) => this.comfyWorkflow(role),
      readiness: (role) => this.apiReadiness(role),
      // Der EINE Netzaufruf hinter `api.recheck()`. `checkServer()` schreibt `state.server`
      // und wirft nicht — ein unerreichbarer Server ist dort ein Ergebnis; die Fassade liest
      // den neuen Stand danach ueber `readiness()`, nicht aus dem Rueckgabewert.
      recheckServer: async () => {
        await this.checkServer();
      },
      isBusy: () => this.isBusy(),
      harden: (input, task) => hardenParams(input, this.hardenContext(task ?? "txt2img")),
      run: async (params, onProgress, initImageData, signal, job) => {
        // Ein Konsument haelt seine api-Referenz ueber unser Entladen hinaus. Ohne diesen
        // Guard baut ensureLocalEngine() eine neue GPU-Session fuer eine Plugin-Instanz,
        // die es nicht mehr gibt — und niemand disposed sie je.
        if (this.unloaded) return { ok: false, message: "plugin unloaded" };
        this.apiRunning = true;
        try {
          const workflow = job !== undefined ? this.comfyWorkflow(job) : null;
          if (job !== undefined && workflow === null) return { ok: false, message: "no workflow for this task" };
          return await this.runGeneration(params, initImageData ?? null, onProgress, {
            external: true,
            signal,
            ...(job !== undefined && workflow !== null ? { comfyJob: { task: job, workflow: workflow as ActiveWorkflow } } : {}),
          });
        } finally {
          this.apiRunning = false;
        }
      },
      save: (image, createNote) => this.saveApiImage(image, createNote),
      defaultCreateNote: () => this.settings.createMode === "note",
      saveToFolder: (folder, params, base64) => this.saveToFolder(folder, params, base64),
    });

    // migrateSettings VOR mergeSettings: das neue Feld `engine` entscheidet sich am alten
    // Endpunkt (0.5-Nutzer bleiben im Server-Modus), nicht am Default.
    this.readSettings(await this.plugin.loadData());
    this.state.server = { kind: this.settings.endpoint.trim() === "" ? "unconfigured" : "checking" };
    this.state.engine = { kind: this.settings.engine === "builtin" ? "gpu-checking" : "not-downloaded" };
    // Einmal je Sitzung, unabhaengig vom aktuellen Modus (Kit-Vertrag: EIN Besitzer verbaut
    // die Bruecke einmal, nie je Aufruf) — registerObsidianProtocolHandler() ist ein
    // no-op-artiges Setup, solange niemand `run()` aufruft.
    this.shortcutsBridge = createShortcutsBridge(this.plugin, { protocolAction: "local-image-generator-shortcut" });

    this.settingTab = new LigSettingTab(this.app, this.plugin, this);
    this.plugin.addSettingTab(this.settingTab);

    const host: ViewHost = {
      getPanelState: () => {
        this.state.editorActive = mainMarkdownView(this.app)?.editor != null;
        // Die einzige Stelle, an der `mode`/`builtinModel`/`showModelPicker` entstehen —
        // abgeleitet, nicht gespiegelt.
        return {
          ...this.state,
          mode: this.settings.engine,
          builtinModel: this.settings.builtinModel,
          showModelPicker: this.settings.showModelPicker,
          playgroundShortcutName: this.settings.playgroundShortcutName,
          comfySelection: this.settings.comfyWorkflowSelection,
        };
      },
      setComfyTask: (task) => {
        this.state.comfyTask = task;
        this.refreshViews();
      },
      selectComfyWorkflow: (role, file) => void this.selectComfyWorkflow(role, file),
      getSettings: () => this.settings,
      setPrompt: (p) => {
        this.state.prompt = p;
      },
      setNegativePrompt: (p) => {
        this.state.negativePrompt = p;
      },
      setRecipe: (r) => {
        this.state.steps = r.steps;
        this.state.seed = r.seed;
        this.state.cfg = r.cfg;
        this.state.width = r.width;
        this.state.height = r.height;
        this.state.denoising = r.denoising;
      },
      generate: (r) => void this.generate(r),
      pickInitImage: () => {
        void pickNote(this.app, { extensions: IMAGE_SOURCE_EXTENSIONS, strings: { placeholder: t("picker.title") } }).then((f) => {
          if (f !== null) void this.setInitImage(f);
        });
      },
      sketchInitImage: () => void this.sketchInitImage(),
      clearInitImage: () => {
        this.state.initImage = null;
        this.state.initCrop = null;
        this.state.mask = null;
        this.refreshViews();
      },
      paintMask: () => void this.paintMask(),
      clearMask: () => {
        this.state.mask = null;
        this.refreshViews();
      },
      pickReference: (index) => {
        void pickNote(this.app, { extensions: IMAGE_SOURCE_EXTENSIONS, strings: { placeholder: t("picker.title") } }).then((f) => {
          if (f !== null) void this.setReference(index, f);
        });
      },
      removeReference: (index) => {
        this.referenceSeq++;
        this.state.extraRefs = this.state.extraRefs.filter((_, i) => i !== index);
        this.refreshViews();
      },
      pickInitCrop: () => {
        const init = this.state.initImage;
        if (init === null) return;
        new CropModal(this.app, {
          src: init.dataUrl,
          start: this.state.initCrop,
          strings: {
            title: t("crop.title"),
            frameLabel: t("crop.frameLabel"),
            handleLabel: t("crop.handleLabel"),
            whole: t("crop.whole"),
            cancel: t("crop.cancel"),
            ok: t("crop.ok"),
            info: (cropW, cropH, imageW, imageH) => t("crop.info", cropW, cropH, imageW, imageH),
          },
          onChoose: (crop) => {
            this.state.initCrop = crop;
            // Die Maske passt nur zu dem Ausschnitt, ueber dem sie gemalt wurde.
            this.state.mask = null;
            this.refreshViews();
          },
        }).open();
      },
      useResultAsInitImage: () => void this.useResultAsInitImage(),
      recheckServer: () => void this.checkServer(),
      downloadModel: () => void this.startDownload(),
      cancelDownload: () => this.cancelDownload(),
      setBuiltinModel: (id) => void this.setBuiltinModel(id),
      saveImage: (mode) => void this.saveImage(mode),
      // Kit-Baustein; ein `false` (kein Einstellungsfenster) bleibt still wie bisher und wie im Kit-eigenen Aufruf (`endpoint-source`).
      openSettings: () => void openPluginSettings(this.app, this.manifest.id),
      restoreRecipe: (entry) => {
        // Die Vorlage gehoert zum Rezept — aber nur, wenn die Datei noch da ist. Ein
        // stillschweigend als txt2img wieder aufgelegter img2img-Eintrag waere genau die
        // Sorte Luege, die die Keine-Attrappen-Linie verbietet: der Nutzer sieht
        // die leere Vorlagen-Zeile und weiss, dass er sie neu waehlen muss.
        // Ein Bearbeiten-Eintrag stellt Aufgabe und Workflow mit her; fehlt der Workflow, faellt die Auswahl auf den
        // ersten gueltigen der Rolle zurueck und die Statuszeile sagt, wenn es keinen gibt.
        if (this.settings.engine === "comfy") {
          const role: ComfyTask = entry.task ?? "txt2img";
          this.state.comfyTask = role;
          if (entry.workflow !== undefined) void this.selectComfyWorkflow(role, entry.workflow);
        }
        const quelle = entry.initImage !== null ? this.app.vault.getFileByPath(entry.initImage) : null;
        if (quelle) void this.setInitImage(quelle, entry.initCrop);
        else {
          this.state.initImage = null;
          this.state.initCrop = null;
          this.state.mask = null;
        }
        // Eine gemalte Maske wird nicht gespeichert: sie ist nach dem Zurueckladen neu zu malen.
        void this.restoreReferences(entry.references ?? []);
        // Rezept direkt in die DOM-Felder des Generate-Panels füllen und dorthin wechseln —
        // ohne neuen globalen Zustand (die Panels halten ihre eigenen Felder).
        for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
          const view = leaf.view;
          if (view instanceof GeneratorView) {
            view.applyRecipe(entry);
            view.showTab("generate");
          }
        }
      },
      deleteHistoryEntry: (entry) => {
        this.settings.history = deleteEntry(this.settings.history, entry);
        void this.saveSettings();
        this.refreshViews();
      },
      clearHistory: () => {
        void confirmAction(this.app, {
          message: t("history.clearConfirm"),
          confirmLabel: t("history.clear"),
          cancelLabel: t("modal.cancel"),
        }).then((ok) => {
          if (ok) void this.clearHistory();
        });
      },
      setHistoryView: (v) => {
        this.settings.historyView = v;
        void this.saveSettings();
        this.refreshViews();
      },
      showTab: (id) => {
        for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
          const view = leaf.view;
          if (view instanceof GeneratorView) view.showTab(id);
        }
      },
    };

    this.plugin.registerView(VIEW_TYPE, (leaf) => new GeneratorView(leaf, host));
    this.plugin.addRibbonIcon("image-plus", t("view.title"), () => void this.activateView());
    addOpenSidebarCommand(this.plugin, { id: "open", lang: getLang(), open: () => void this.activateView() });
    // Die Befehle am Obsidian-CLI (`local-image-generator:status` und die Aktionen aus `obsidian/cli.ts`; schreibend ist allein
    // `history-clear`, und das nur am eigenen Zustand);
    // ohne die API in der App geschieht nichts.
    registerCliActions(this.plugin, imageCliActions(this), { state: () => cliState(this) });
    // Rechtsklick auf eine Bilddatei (Dateiliste, Reiter, Bild-Einbettung): ComfyUI-Aufgaben mit dieser Datei als Vorlage.
    // „Einfügen“ hängt an der offenen Notiz: beim Wechsel neu zeichnen, sonst bleibt der Knopf im alten Zustand.
    this.plugin.registerEvent(this.app.workspace.on("active-leaf-change", () => this.refreshViews()));
    this.plugin.registerEvent(this.app.workspace.on("file-menu", (menu, file) => {
      if (file instanceof TFile) this.addImageMenuItems(menu, file);
    }));

    // Der Manager kann nach diesem Plugin laden, ausgehen oder einen Endpunkt umschalten: Panel und `api.status()` ziehen nach.
    // Waehrend eines Laufs erst an dessen Ende, die Anzeige gehoert so lange dem Lauf.
    this.plugin.register(onEndpointManagerChanged(this.app, () => {
      const { engine } = this.settings;
      if ((engine !== "server" && engine !== "comfy") || this.unloaded) return;
      if (this.isBusy()) this.managerChanged = true;
      else void this.checkServer();
    }));

    // Cache-Migration VOR dem ersten isComplete()-Blick:
    // Die Cache-Schluessel sind seit 2026-08-24 modell-spezifisch qualifiziert — eine Bestands-
    // installation traegt ihre ~2,5 GB SD-Turbo noch unter dem alten, flachen Schluessel.
    // Awaited, damit refreshEngineState() gleich danach den migrierten Stand sieht statt eine
    // Race gegen die eigene Migration zu laufen und einen 2,5-GB-Neudownload anzubieten.
    await this.modelStore.migrateLegacyKeys(assetsFor("sd-turbo"));
    // Server-Pruefung und Workflow-Lesen laufen parallel, `onload` wartet aber kurz darauf (gedeckelt): `api.status()` ist netzfrei und
    // liest nur den zuletzt ermittelten Zustand, und ein Konsument fragt es gleich nach dem Start. Ohne das Warten steht dort
    // `checking` (gemeldet als `unreachable`) oder `unconfigured`, obwohl alles eingerichtet ist (Welle 23, gemessen: erste Antwort
    // `unreachable`, nach 51 ms bereit). Ein toter Server haelt den Start hoechstens `START_PRUEFUNG_MS` auf.
    const startPruefungen: Promise<unknown>[] = [];
    if (this.settings.engine === "builtin") void this.refreshEngineState();
    // playground hat keinen Server-Begriff — nichts zu pruefen, der Kurzbefehl-Name allein
    // entscheidet ueber die Bereitschaft (apiReadiness()/getPanelState() lesen ihn direkt).
    else if (this.settings.engine !== "playground") startPruefungen.push(this.checkServer());
    if (this.settings.engine === "comfy") {
      startPruefungen.push(this.loadComfyLibrary());
      // Beim Start kann der Vault noch nicht indiziert sein (`getAbstractFileByPath` liefert dann `null`): nach Layout-Ready noch einmal.
      this.app.workspace.onLayoutReady(() => { if (this.state.comfyLibrary.kind !== "ok") void this.loadComfyLibrary(); });
    }
    // Der Ordner ist das Bedienelement: ein hineingelegter, geaenderter oder geloeschter Workflow erscheint ohne Neustart.
    // Kit-Baustein `watchFolder`: Ordner je Ereignis aus derselben Normalisierung wie beim Laden (`comfyFolderPath`),
    // Umbenennen zaehlt mit altem oder neuem Pfad, Entprellen 300 ms, Zeitgeber beim Entladen geraeumt. `root: true`,
    // weil „/“ die Vault-Wurzel ist; ohne Ordner oder ausserhalb des comfy-Modus faellt der Rueckruf leer aus.
    // `recursive: false`: `loadComfyLibrary` liest nur die direkten Kinder, eine Aenderung in einem Unterordner aendert nichts.
    watchFolder(this.app, this.plugin, { folder: () => this.comfyFolderPath() ?? "", root: true, recursive: false }, () => {
      if (this.settings.engine !== "comfy" || this.comfyFolderPath() === null) return;
      void this.loadComfyLibrary();
    });
    if (startPruefungen.length > 0) {
      await withTimeout(Promise.allSettled(startPruefungen), START_PRUEFUNG_MS, window);
    }
    // Einmalig pro Session (onload läuft genau einmal pro Plugin-Ladevorgang, nicht pro
    // Settings-Tab-Öffnung): Bestandsinstallationen können noch ~2,5 GB alte SD-Turbo-
    // Gewichte im Cache-API-Speicher haben (0.x, In-Process-Engine). Hinweis statt
    // automatischem Löschen — der Aufräumer selbst sitzt in den Settings.
    void hasLegacyCache().then((found) => {
      if (found) new Notice(t("notice.legacyHint"));
    });
  }

  unload(): void {
    // Eine laufende runGeneration() pollt per setInterval und wartet auf einen nicht abbrechbaren
    // HTTP-Call. Das Flag sorgt dafür, dass deren Callbacks nach dem Entladen zu No-ops werden
    // (kein State-Mutieren, kein refreshViews, kein History-Schreiben). Die eingebaute Engine
    // hält GPU-Sessions und evtl. einen Download — beides abräumen (0.1-Leak-Befund).
    this.unloaded = true;
    this.runStop?.abort();
    this.downloadAbort?.abort();
    void this.localEngine?.dispose();
    this.localEngine = null;
  }

  // ── Eingebaute Engine ─────────────────────────────────

  getEngineState(): EngineState {
    return this.state.engine;
  }

  /** Der zuletzt ermittelte Serverzustand (Server- und ComfyUI-Modus); netzfrei. */
  serverState(): ServerState {
    return this.state.server;
  }

  /** Läuft gerade eine Generierung (oder das Laden davor)? Modus-Wechsel und Entfernen warten
   *  darauf — die GPU-Sessions dürfen nicht unter einem aktiven UNet-Schritt weggezogen werden
   *  (Review 2026-08-19). `apiRunning` deckt die Anlaufphase eines Fremdlaufs ab, bevor
   *  runGeneration() state.run überhaupt auf "external" gesetzt hat. */
  isBusy(): boolean {
    const k = this.state.run.kind;
    return this.apiRunning || k === "contacting" || k === "loading-model"
      || k === "generating" || k === "external";
  }

  /** Netzfreie Bereitschaft fuer status(). Spiegelt den zuletzt ermittelten Zustand —
   *  ein Netzaufruf gehoert hier nicht hin (der Vertrag sagt das zu). */
  private apiReadiness(role: ComfyTask = "txt2img"): { ready: true } | { ready: false; reason: ApiFailure } {
    if (this.settings.engine === "builtin") {
      const e = this.state.engine;
      if (e.kind === "ready") return { ready: true };
      if (e.kind === "gpu-missing") return { ready: false, reason: "no-gpu" };
      return { ready: false, reason: "model-not-downloaded" };
    }
    if (this.settings.engine === "comfy") {
      if (this.comfyWorkflow(role) === null) return { ready: false, reason: "not-configured" };
      // Danach gilt dieselbe Server-Bedingung wie fuer A1111 — Fall-through nach unten.
    }
    if (this.settings.engine === "playground") {
      // Kein Server-Begriff — der Kurzbefehl-Name ist die ganze Konfiguration.
      return this.settings.playgroundShortcutName.trim() === ""
        ? { ready: false, reason: "not-configured" }
        : { ready: true };
    }
    const s = this.state.server;
    if (s.kind === "ok") return { ready: true };
    // Mit `why` ist ein Endpunkt vorgesehen und faellt gerade aus. Kommt er wieder, meldet der Manager das nicht: nur bei
    // `unreachable` fragt ein Konsument neu (`recheck`), `not-configured` sperrte ihn, bis jemand im Panel klickt.
    if (s.kind === "unconfigured" && s.why === undefined) return { ready: false, reason: "not-configured" };
    return { ready: false, reason: "unreachable" };
  }

  private currentModelName(): string {
    if (this.settings.engine === "builtin") return this.settings.builtinModel;
    // Stabile Kennung wie ein builtin-Modell-Id (kein UI-Label) — "Image Playground" traegt
    // hier keine Uebersetzung, aus demselben Grund wie "sd-turbo": das Feld landet in
    // GenParams.model/der Ergebnis-Notiz, nicht in einem sichtbaren Widget.
    if (this.settings.engine === "playground") return "image-playground";
    return (this.state.server.kind === "ok" ? this.state.server.modelName : null) ?? "unknown";
  }

  /** Das gewaehlte eingebaute Modell (settings.builtinModel) — abgeleitet, keine zweite
   *  Kopie. Oeffentlich: der Settings-Tab zeigt Name/Groesse/Lizenz darueber an. */
  activeModel(): BuiltinModel {
    return modelById(this.settings.builtinModel);
  }

  /** Alle Dateien des gewaehlten Modells inkl. Runtime-WASM — der Cache-/Download-Umfang fuer
   *  refreshEngineState()/startDownload(). removeModel() nutzt bewusst NUR assetsFor(id): die
   *  Runtime gehoert keinem Modell allein und darf beim Loeschen eines Modells nicht mit weg. */
  private activeFiles(): AssetFile[] {
    return filesFor(this.settings.builtinModel);
  }

  /** Welche eingebauten Modelle vollstaendig im Cache liegen — fuer den Settings-Tab,
   *  der pro Modell Download/Loeschen anbietet. */
  get downloadedModels(): BuiltinModelId[] {
    return this.state.downloadedModels;
  }

  /** Der EINE Kontext, unter dem gehaertet wird — Panel wie Provider-API. Zwei Kontexte
   *  waeren zwei Wahrheiten: die API meldete dann andere Parameter, als das Panel in seine
   *  Notiz schreibt. Genau dafuer liegt die Haertung in core/params.ts an einer Stelle. */
  private hardenContext(task: ComfyTask = this.state.comfyTask): HardenContext {
    return {
      mode: this.settings.engine,
      defaultSteps: this.settings.defaultSteps,
      model: this.currentModelName(),
      builtinModel: this.settings.builtinModel,
      comfy: { task, workflow: this.comfyWorkflow(task) },
      now: new Date(),
      randomSeed: () => Math.floor(Math.random() * 2 ** 31),
    };
  }

  /** Vault-Datei → Vorlage. Die Bytes werden EINMAL gelesen und als dataUrl gehalten: das
   *  Vorschaubild braucht sie, und der naechste Lauf schickt genau diese Bytes. Ein zweites
   *  Lesen zum Generier-Zeitpunkt koennte eine inzwischen geaenderte Datei erwischen — die
   *  Notiz naennte dann einen Pfad, dessen Inhalt nie ins Bild eingegangen ist. */
  async setInitImage(file: TFile, crop: Crop | null = null): Promise<void> {
    try {
      const bytes = await this.app.vault.readBinary(file);
      const ext = file.extension.toLowerCase();
      const mime = ext === "jpg" ? "image/jpeg" : `image/${ext}`;
      this.state.initImage = { path: file.path, dataUrl: `data:${mime};base64,${arrayBufferToBase64(bytes)}` };
      // Ein Ausschnitt gehoert zu GENAU dieser Vorlage: eine neue Wahl setzt ihn zurueck,
      // nur ein wiederhergestelltes Rezept bringt ihn mit.
      this.state.initCrop = crop;
      this.state.mask = null;
      this.refreshViews();
    } catch (e) {
      new Notice(t("notice.saveFailed", errorMessage(e)));
    }
  }

  private async readImage(file: TFile): Promise<{ path: string; dataUrl: string }> {
    const bytes = await this.app.vault.readBinary(file);
    const ext = file.extension.toLowerCase();
    const mime = ext === "jpg" ? "image/jpeg" : `image/${ext}`;
    return { path: file.path, dataUrl: `data:${mime};base64,${arrayBufferToBase64(bytes)}` };
  }

  /** Ein zusaetzliches Referenzbild an Platz `index` setzen (hinter dem letzten: anhaengen). */
  private async setReference(index: number, file: TFile): Promise<void> {
    try {
      this.referenceSeq++;
      const image = await this.readImage(file);
      const refs = [...this.state.extraRefs];
      refs[Math.min(index, refs.length)] = image;
      this.state.extraRefs = refs;
      this.refreshViews();
    } catch (e) {
      new Notice(t("notice.saveFailed", errorMessage(e)));
    }
  }

  /** Referenzen eines Verlauf-Eintrags wieder laden. Fehlt eine Datei, endet die Liste davor: die Plaetze danach bleiben
   *  leer, statt ein anderes Bild an die Stelle eines verschwundenen zu ruecken. */
  private async restoreReferences(paths: readonly string[]): Promise<void> {
    const seq = ++this.referenceSeq;
    const refs: { path: string; dataUrl: string }[] = [];
    for (const path of paths) {
      const file = this.app.vault.getFileByPath(path);
      if (file === null) break;
      try {
        refs.push(await this.readImage(file));
      } catch (e) {
        new Notice(t("notice.saveFailed", errorMessage(e)));
        break;
      }
    }
    if (this.unloaded || seq !== this.referenceSeq) return;
    this.state.extraRefs = refs;
    this.refreshViews();
  }

  /** „Maske malen…“: ueber der Vorlage, so wie sie an den Server geht (samt Ausschnitt). */
  private async paintMask(): Promise<void> {
    const init = this.state.initImage;
    const crop = this.state.initCrop;
    if (init === null || this.isBusy()) return;
    try {
      const template = base64ToBytes(await cropImageToBase64(base64OfDataUrl(init.dataUrl), crop ?? FULL_CROP));
      const size = readPngSize(template);
      if (size === null) return;
      if (Math.max(size.width, size.height) > MAX_TEMPLATE_EDGE) {
        new Notice(t("notice.maskTooLarge", size.width, size.height, MAX_TEMPLATE_EDGE));
        return;
      }
      const mask = await paintMask(this.app, { caller: this.manifest.id, template, ...size });
      // Vorlage oder Ausschnitt inzwischen gewechselt: die Maske gehoert nicht mehr dazu.
      if (mask === null || this.unloaded || this.state.initImage !== init || this.state.initCrop !== crop) return;
      this.state.mask = { dataUrl: binaryToDataUrl(mask, "png") };
      this.refreshViews();
    } catch (e) {
      new Notice(t("notice.maskFailed", errorMessage(e)));
    }
  }

  /** „Skizze…": zeichnen, als PNG ablegen, als Vorlage setzen. */
  private async sketchInitImage(): Promise<void> {
    const file = await sketchToInitFile(this.app, {
      caller: this.manifest.id,
      frame: { width: this.state.width, height: this.state.height },
      // Entladen bei offenem Zeichenfenster: dann wird nichts mehr geschrieben.
      write: (name, bytes) => (this.unloaded ? Promise.reject(new Error("plugin unloaded")) : this.writeImage(this.imageFolder(), name, bytes)),
    });
    if (file !== null && !this.unloaded) await this.setInitImage(file);
  }

  /** „Speichern & als Vorlage": legt das gerade erzeugte Bild im Vault ab und macht es zur
   *  Vorlage. Speichert BEWUSST zuerst — eine Vorlage ohne Vault-Pfad haette in der
   *  Ergebnis-Notiz keine benennbare Herkunft. Nur das Bild, nie eine Notiz:
   *  `createMode` gilt fuer Ergebnisse, nicht fuer Zwischenschritte. */
  private async useResultAsInitImage(): Promise<void> {
    const img = this.state.image;
    if (!img) return;
    let file: TFile;
    try {
      file = await this.writeImage(this.imageFolder(), imageFilenameFor(img.params), dataUrlToBytes(img.dataUrl).buffer as ArrayBuffer);
    } catch (e) {
      new Notice(t("notice.saveFailed", errorMessage(e)));
      return;
    }
    new Notice(t("notice.saved", file.path));
    await this.setInitImage(file);
  }

  /** Leert den Verlauf, ohne zu fragen: die Rückfrage stellt der Aufrufer (Knopf im Reiter
   *  Verlauf: Dialog; CLI `history-clear`: Schalter `delete`). Bilder im Vault bleiben. */
  async clearHistory(): Promise<void> {
    this.settings.history = [];
    this.refreshViews();
    await this.saveSettings();
  }

  /** `save` der Provider-API: nutzt dieselbe Ablage wie der Create-Knopf (Ausgabeziel, Dedup,
   *  optional Ergebnis-Notiz) — ein Fremdplugin soll nicht an der Einstellung des Nutzers vorbei
   *  schreiben. Der zweite Vault-Write der API ist `saveToFolder` (`generateImage` des
   *  Kit-Vertrags): dort nennt der Aufrufer den Zielordner. */
  private async saveApiImage(image: ApiImage | ApiUpscaleImage, createNote: boolean): Promise<ApiSaveResult> {
    // Derselbe Grund wie beim `run`-Guard oben: ein Konsument haelt seine api-Referenz ueber
    // unser Entladen hinaus. Der Vertrag ist generate() → Mensch schaut sich das Bild an →
    // save() — genau in dieser Pause kann der Nutzer das Plugin deaktivieren. this.app bleibt
    // nach onunload gueltig, also wuerde createBinary anstandslos in den Vault schreiben; ein
    // entladenes Plugin darf den Vault aber nicht mehr anfassen.
    if (this.unloaded) return { ok: false, reason: "write-failed", message: "plugin unloaded" };
    // `initImage` (der Vault-Pfad) bleibt null: ein API-Konsument schickt Bytes, keine
    // Vault-Datei. `denoising` kommt aus dem Vertrag — die Notiz nennt die Staerke.
    const params = genParamsOfApi(image.params);
    let file: TFile;
    try {
      file = await this.writeImage(this.imageFolder(), imageFilenameFor(params), dataUrlToBytes(`data:image/png;base64,${image.base64}`).buffer as ArrayBuffer);
    } catch (e) {
      return { ok: false, reason: "write-failed", message: errorMessage(e) };
    }
    if (!createNote) return { ok: true, imagePath: file.path, notePath: null };
    // Ab hier ist das Bild bereits geschrieben. Ein Fehler in der Notiz darf es NICHT
    // entwerten (dieselbe Lehre wie saveImage() unten) — deshalb eigener try, und der
    // Rueckgabewert bleibt ok mit notePath: null statt eines write-failed, das den Aufrufer
    // die bereits gespeicherte Datei nicht mehr finden liesse.
    try {
      const note = await this.createNote(params, file.path);
      return { ok: true, imagePath: file.path, notePath: note.path };
    } catch {
      return { ok: true, imagePath: file.path, notePath: null };
    }
  }

  /** Kit-Vertrag `image-gen-provider::generateImage` (Auftrag E, Welle 13): schreibt in
   *  einen vom AUFRUFER benannten Ordner — anders als `imageFolder()`, das immer
   *  `settings.outputFolder` verwendet. Ein Fremdplugin (Koda, yijing, epub-exporter, …)
   *  bekommt so seinen eigenen Zielordner, statt in den lig-eigenen Ordner DIESES Nutzers zu
   *  schreiben. Legt den Ordner an, dedupt Kollisionen — dieselbe Logik wie der
   *  outputFolder-Zweig in `writeImage()`, nur mit einem uebergebenen statt einem
   *  konfigurierten Ordner (leer = Vault-Wurzel, kein Attachment-Sonderfall: der ist eine
   *  Zusage an DIESEN Nutzer, kein genereller Vertrag). */
  private async saveToFolder(
    folder: string,
    params: GenParams,
    base64: string,
  ): Promise<string | { ok: false; message: string }> {
    if (this.unloaded) return { ok: false, message: "plugin unloaded" };
    try {
      const file = await this.writeImage(folder, imageFilenameFor(params), dataUrlToBytes(`data:image/png;base64,${base64}`).buffer as ArrayBuffer);
      return file.path;
    } catch (e) {
      return { ok: false, message: errorMessage(e) };
    }
  }

  private setEngineState(e: EngineState): void {
    this.state.engine = e;
    this.refreshViews();
    this.onEngineStateChanged?.();
  }

  /** Modus wechseln (Settings): das andere Backend wird verlassen — GPU-Sessions frei, Server
   *  neu geprüft bzw. Engine-Zustand neu ermittelt. */
  async setEngine(mode: EngineChoice): Promise<boolean> {
    if (mode === this.settings.engine) return true;
    if (this.isBusy()) {
      new Notice(t("notice.busy"));
      return false;
    }
    this.settings.engine = mode;
    await this.saveSettings();
    if (mode !== "builtin") {
      // Ein laufender Download gehört zum verlassenen Modus — abbrechen, nicht im Verborgenen
      // weiterlaufen lassen (fertige Dateien bleiben im Cache). Gilt fuer JEDEN Zielmodus
      // ausserhalb von builtin, nicht nur "server" — sonst laedt ein Wechsel builtin->comfy
      // mehrere GB fuer einen verlassenen Modus weiter, und die GPU-Sessions bleiben belegt.
      this.cancelDownload();
      const e = this.localEngine;
      this.localEngine = null;
      // AWAIT, nicht `void`: die GPU-Sessions sind erst danach wirklich frei. Das
      // strukturgleiche `setBuiltinModel()`/`removeModel()` wartet schon immer — die zwei
      // liefen auseinander (Nachlese 0.9.0), und die wartende Fassung ist die richtige:
      // wer direkt danach in den builtin-Modus zurueckwechselt, baut sonst eine zweite
      // Session neben einer noch nicht freigegebenen auf.
      await e?.dispose();
      // playground hat keinen Server zu pruefen — derselbe Ausschluss wie beim Start
      // (onload) und beim GUI-Guard (generate()).
      if (mode !== "playground") await this.checkServer();
      if (mode === "comfy") await this.loadComfyLibrary();
    } else {
      await this.refreshEngineState();
    }
    this.refreshViews();
    this.onEngineStateChanged?.();
    return true;
  }

  /** GPU prüfen, dann nachsehen, ob alle Assets im Cache liegen. Läuft beim Aktivieren des
   *  builtin-Modus und nach jedem Download/Entfernen. Ein laufender Download bleibt unberührt. */
  async refreshEngineState(): Promise<void> {
    if (this.downloadAbort) return;
    this.setEngineState({ kind: "gpu-checking" });
    const gpu = await checkGpu();
    if (this.unloaded) return;
    if (gpu !== "ok") {
      this.setEngineState({ kind: "gpu-missing", reason: gpu });
      return;
    }
    // EINE Cache-Abfrage fuer beide Aussagen: ob alles da ist UND was fehlt. `cachedKeys` ist
    // das, worauf `isComplete` ohnehin aufbaut — zwei Abfragen waeren zwei Messungen, die
    // auseinanderlaufen koennen. `null` heisst „nicht gemessen" und fuehrt in der Anzeige zur
    // Gesamtgroesse, nicht zu einer geratenen Teilzahl.
    const files = this.activeFiles();
    const cached = await this.modelStore.cachedKeys(files).catch(() => null);
    if (this.unloaded) return;
    const complete = cached !== null && cached.length === files.length;
    this.state.missingBytes = cached === null ? null : missingBytes(files, cached);
    // Welche Modelle ueberhaupt im Cache liegen — unabhaengig vom aktiven, fuer den
    // Settings-Tab. Ohne RUNTIME_WASM: die zaehlt nicht als Teil eines Modells.
    const geladen: BuiltinModelId[] = [];
    for (const id of Object.keys(BUILTIN_MODELS) as BuiltinModelId[]) {
      if (await this.modelStore.isComplete(assetsFor(id)).catch(() => false)) geladen.push(id);
    }
    if (this.unloaded) return;
    this.state.downloadedModels = geladen;
    this.setEngineState({ kind: complete ? "ready" : "not-downloaded" });
  }

  /** Opt-in-Download aller fehlenden Assets des GEWAEHLTEN Modells. Vor dem grossen SDXL-Turbo-Download fragt zusaetzlich ein
   *  Bestaetigungsdialog — SD-Turbo (Default) bleibt ohne Rueckfrage, wie bisher.
   *  Abbrechen (Knopf, Escape, Klick daneben) laedt kein Byte: confirmAction() loest bei
   *  jedem dieser drei Wege mit `false` auf. */
  async startDownload(): Promise<void> {
    if (this.downloadAbort) return;
    const m = this.activeModel();
    if (m.id !== DEFAULT_BUILTIN_MODEL_ID) {
      const gesamt = sumBytes(this.activeFiles());
      // Zahl UND Entscheidung kommen von dort, wo der Knopf sie herhat: aus dem State und aus
      // `partialDownloadLabel()`. Ein Dialog, der eine andere Zahl nennt als der Knopf, der ihn
      // geoeffnet hat, sieht wie ein Fehler aus — und eine zweite Kopie der Bedingung waere
      // genau der Weg dorthin.
      const fehlend = partialDownloadLabel(this.state.missingBytes, gesamt);
      const ok = await confirmAction(this.app, {
        title: t("confirm.bigModel.title", m.label),
        // Die Warnung vor dem doppelten Speicher bleibt in BEIDEN Faellen richtig: geladen wird
        // beim ersten Bild das ganze Modell, auch wenn der Download nur eine Datei nachholt.
        message:
          fehlend !== null
            ? t("confirm.bigModel.bodyPartial", fehlend, formatBytes(gesamt))
            : t("confirm.bigModel.body", formatBytes(gesamt)),
        confirmLabel: t("confirm.bigModel.cta"),
        cancelLabel: t("modal.cancel"),
        warning: false,
      });
      if (!ok) return; // kein Byte
    }
    const ac = new AbortController();
    this.downloadAbort = ac;
    const files = this.activeFiles();
    try {
      await this.modelStore.download(
        files,
        this.settings.assetBaseUrl,
        (p) => {
          if (this.unloaded) return;
          const file = baseName(p.fileName);
          this.setEngineState(
            p.phase === "verifying"
              ? { kind: "verifying", file }
              : { kind: "downloading", file, received: p.receivedBytes, total: files.find((f) => f.path === p.fileName)?.bytes ?? 0, fileIndex: p.fileIndex, fileCount: p.totalFiles },
          );
        },
        ac.signal,
      );
      if (this.unloaded) return;
      new Notice(t("notice.modelReady"));
    } catch (e) {
      if (this.unloaded) return;
      this.downloadAbort = null;
      if (isAbortError(e)) {
        await this.refreshEngineState();
      } else if (e instanceof AssetIntegrityError) {
        this.setEngineState({ kind: "error", message: t("engine.integrityError", e.fileName) });
      } else {
        this.setEngineState({ kind: "error", message: errorMessage(e) });
      }
      return;
    } finally {
      this.downloadAbort = null;
    }
    await this.refreshEngineState();
  }

  cancelDownload(): void {
    this.downloadAbort?.abort();
  }

  /** Assets EINES Modells aus dem Cache entfernen (Settings, nach Bestätigung); GPU-Sessions
   *  dazu frei. Default = das gewaehlte Modell (Ruf ohne Argument, wie der bestehende
   *  Settings-Knopf ihn nutzt). Loescht bewusst OHNE RUNTIME_WASM — die gehoert keinem Modell
   *  allein und darf dem jeweils anderen Modell nicht unter den Fuessen weggezogen werden. */
  async removeModel(id: BuiltinModelId = this.settings.builtinModel): Promise<boolean> {
    if (this.isBusy()) {
      new Notice(t("notice.busy"));
      return false;
    }
    this.cancelDownload();
    const e = this.localEngine;
    this.localEngine = null;
    await e?.dispose();
    await this.modelStore.deleteAll(assetsFor(id));
    await this.refreshEngineState();
    return true;
  }

  private ensureLocalEngine(): LocalEngineBackend {
    if (this.localEngine) return this.localEngine;
    const be = new LocalEngineBackend(
      {
        store: this.modelStore,
        createSession: createOrtSession,
        initRuntime: initOrt,
        checkGpu,
        encodePng: rgbaToDataUrl,
        decodeImage: decodeInitImage,
      },
      this.activeModel(),
    );
    this.localEngine = be;
    return be;
  }

  /** Ein Client pro Lauf, wie beim A1111Client. Der Workflow-Zustand ist zu diesem
   *  Zeitpunkt `ok` — das Gate darueber hat es geprueft; der Nicht-ok-Fall wirft hier
   *  bewusst, statt still einen leeren Graphen zu schicken.
   *
   *  `timeoutMs` ausdruecklich gesetzt: der Client-Default sind 10 min, waehrend der
   *  A1111-Weg (`RENDER_TIMEOUT_MS`) effektiv 30 min haelt (I1 des Branch-Abschlussreviews
   *  2026-09-06). Ein ComfyUI-Lauf mit Upscaler-Kette ueberschreitet 10 min mit Ansage, und
   *  der Nutzer haette die Grenze nirgends anheben koennen — sie steht in keinem Setting.
   *  Dieselbe Groessenordnung fuer beide Server-Wege, damit ein langer Lauf nicht davon
   *  abhaengt, welches Backend ihn faehrt.
   *
   *  `url` kommt vom Aufrufer (`runTarget`) statt hier erneut aufgeloest
   *  zu werden — ein Lauf braucht GENAU EINE Aufloesung, nicht eine je Backend-Baustein.
   *
   *  `onAccepted`: ComfyUI hat den Auftrag angenommen (`/prompt` mit Kennung) — erst dann sind die Modelle dieses Laufs im Spiel. */
  private makeComfyClient(url: string, onProgress: (p: ComfyProgress) => void, onAccepted: () => void, job: ComfyJob | null): ComfyClient {
    // Erzeugen braucht den txt2img-Workflow im Konstruktor; Bearbeiten und Hochskalieren bekommen ihren Workflow am
    // Aufruf (`runEdit`/`runUpscale`), der Konstruktor-Graph bleibt dann leer und wird nie gesendet.
    const w = job === null ? this.comfyWorkflow("txt2img") : null;
    if (job === null && w === null) throw new Error(t("comfy.task.none", t("workflow.role.txt2img")));
    const transport = obsidianComfyTransport();
    // clientId + onProgress schalten den Fortschritts-Socket ein (Welle 24); er ist optional,
    // ohne ihn zaehlt die Statuszeile Sekunden.
    return new ComfyClient(url, w?.json ?? "", {
      ...transport,
      postJson: async (to, body) => {
        const reply = await transport.postJson(to, body);
        if (to.endsWith("/prompt") && reply.status === 200 && typeof (reply.json as { prompt_id?: unknown } | null)?.prompt_id === "string") onAccepted();
        return reply;
      },
    }, {
      timeoutMs: 1_800_000,
      clientId: activeWindow.crypto.randomUUID(),
      uploadPrefix: "lig",
      onProgress,
    });
  }

  /** Ein Backend pro Lauf, wie bei den anderen drei. Timeout **120 s**: der Spike maß
   *  18,5 s fuer einen echten Image-Playground-Lauf — grosszuegig
   *  darueber, dieselbe Haltung wie `SESSION_BUILD_TIMEOUT_MS` ("generous beats clever"),
   *  weil ein Timeout hier die EINZIGE Verteidigung ist (Kit-Kommentar shortcuts-bridge.ts:
   *  Kurzbefehle kennen kein Try/Catch, ein gelöschter Kurzbefehl antwortet nie). Zielordner
   *  ist `settings.outputFolder` — dieselbe Ablage wie der Rest des Plugins, kein eigenes
   *  Zielordner-Setting (Auftrag Welle 13). */
  private makePlaygroundBackend(): ImageBackend {
    return new PlaygroundBackend(
      this.settings.playgroundShortcutName,
      this.settings.outputFolder.trim() || "/",
      120_000,
      {
        bridge: this.shortcutsBridge,
        readBinary: (p) => this.app.vault.adapter.readBinary(p),
        deleteFile: async (p) => {
          const f = this.app.vault.getFileByPath(p);
          if (f !== null) await this.app.fileManager.trashFile(f);
        },
        arrayBufferToBase64,
      },
    );
  }

  /** Aktuelle Rolle beim Endpoint Manager — Server- und Comfy-Modus fragen UNABHAENGIG
   *  voneinander (Entscheidung Johannes 2026-09-17: zwei Rollen statt zwei Settings-Felder).
   *  Nur fuer Nicht-builtin-Modi sinnvoll; der Aufrufer prueft das selbst. */
  private endpointRole(): EndpointRole {
    return this.settings.engine === "comfy" ? "comfy" : "server";
  }

  /** Endpunkt fuer die aktuelle Rolle aufloesen. OHNE Manager und ohne gespeicherte Wahl exakt das
   *  Bestandsverhalten: `settings.endpoint`, ungeprueft. Sonst entscheidet der Kit-Vertrag
   *  `resolveEndpointSource` allein, OHNE stillen Ruckfall auf das geteilte lokale Feld — dieselbe
   *  Regel wie bei yijing-oracle/lingotuner: eine Fehlermeldung soll auf die Manager-Einstellungen
   *  zeigen, nicht auf die dann irrelevante lokale Liste. Das gilt auch, wenn der Manager fehlt
   *  (`strictChoice`): eine Wahl geht nie an die lokale Adresse.
   *  `why` steht nur ohne `url` und nur auf dem Manager-Weg: der Grund, warum es kein Ziel gibt.
   *  Eine ueberholte Suche (`newest`) hinterlaesst keine Aufloesung. */
  private async resolveEndpointFor(role: EndpointRole, newest: () => boolean): Promise<{ url: string | null; why?: string }> {
    const manager = findEndpointManager(this.app);
    const choice = role === "comfy" ? this.settings.comfyEndpointChoice : this.settings.serverEndpointChoice;
    if (!manager && !choice.endpointId) {
      delete this.resolutions[role];
      return { url: this.settings.endpoint.trim() || null };
    }
    const ping = async (cfg: { url: string }): Promise<boolean> => (await this.probeServer(role, cfg.url)).kind === "ok";
    const r = await resolveImageEndpoint(role, choice, this.settings.endpoint, manager, ping);
    if (newest()) this.resolutions[role] = r;
    if (r.config !== null) return { url: r.config.url };
    const strings = resolveLlmConnectionStrings({ lang: getLang() });
    const why = manager === null ? strings.endpointSource.choiceNoManager : pluginWaits(this.app, LLM_ENDPOINT_MANAGER_PLUGIN_ID) ? strings.endpointSource.managerWaits : undefined;
    return { url: null, why: why ?? managerErrorText(strings, r.reason ?? "no-endpoint") };
  }

  /** Antwortet unter `url` ein Server der Art, die `role` braucht? Eine Statusanfrage, wirft nie. */
  private async probeServer(role: EndpointRole, url: string): Promise<ServerState> {
    try {
      const r = await requestJsonOrThrow({ url: statusUrlFor(role, url) }, { timeoutMs: PROBE_TIMEOUT_MS });
      if (r.status === 200 && (role === "server" ? isSdapiOptions(r.json) : isComfyStats(r.json))) {
        // ComfyUI liefert in /system_stats keinen Modellnamen — das Modell steht im
        // Workflow. `modelName: null` ist die richtige Aussage; die UI zeigt dann
        // "(im Server gewählt)", was hier woertlich stimmt.
        return { kind: "ok", modelName: role === "comfy" ? null : parseOptionsModel(r.json) };
      }
    } catch { /* keine Antwort: unerreichbar */ }
    return { kind: "unreachable" };
  }

  private setServer(server: ServerState, at: { role: EndpointRole; url: string } | null): void {
    this.state.server = server;
    this.verified = server.kind === "ok" ? at : null;
    if (server.kind !== "ok") this.state.comfyMemory = null;
  }

  /** Pruefung (`checkServer`) und Zielsuche (`runTarget`) schreiben denselben Zustand, und eine tote Adresse haelt sie
   *  Sekunden auf: die zuletzt begonnene gewinnt, wie bei `libraryLoadSeq`. `newest()` sagt, ob es noch diese ist. */
  private searchServer<T>(search: (newest: () => boolean) => Promise<T>): Promise<T> {
    const seq = ++this.serverSeq;
    // Erst nach `latestSearch` beginnen: Meldet der Manager schon waehrend der Frage nach dem Endpunkt „geaendert“, setzt die
    // innere Pruefung `latestSearch` zuletzt; andersherum wartete `newestServer` auf sich selbst.
    const running = Promise.resolve().then(() => search(() => seq === this.serverSeq));
    this.latestSearch = running.then(() => {}, () => {});
    return running;
  }

  /** Was eine ueberholte Pruefung zurueckgibt: das Ergebnis der neueren. Testknopf und CLI bekaemen sonst „checking“. */
  private async newestServer(): Promise<ServerState> {
    let awaited: Promise<void> | null = null;
    while (awaited !== this.latestSearch) {
      awaited = this.latestSearch;
      await awaited;
    }
    return this.state.server;
  }

  /** Wohin ein Server- oder ComfyUI-Lauf geht: GENAU EINE Aufloesung fuer den ganzen Lauf, Backend-Bau und
   *  Fortschritts-Poller teilen sich die Adresse. „Automatisch“ kann seit der letzten Pruefung woanders landen, auch bei
   *  einer anderen Server-Art; dann wird vor der ersten Anfrage nachgesehen, damit weder Vorlage noch Prompt dort ankommt.
   *  `model` ist das Modell, das der Server dabei nannte. Eine neuere Pruefung nimmt dem Lauf das Ziel nicht, nur die Anzeige. */
  private runTarget(role: EndpointRole): Promise<{ url: string; model: string | null } | { url: null; message: string }> {
    return this.searchServer(async (newest) => {
      const { url, why } = await this.resolveEndpointFor(role, newest);
      if (this.unloaded) return { url: null, message: "plugin unloaded" };
      if (url === null) {
        if (newest()) this.setServer({ kind: "unconfigured", ...(why !== undefined ? { why } : {}) }, null);
        return { url, message: why ?? t(role === "comfy" ? "status.noComfyEndpoint" : "status.noEndpoint") };
      }
      const known = this.state.server;
      if (known.kind === "ok" && this.verified?.role === role && this.verified.url === url) return { url, model: known.modelName };
      const probed = await this.probeServer(role, url);
      if (this.unloaded) return { url: null, message: "plugin unloaded" };
      if (newest()) this.setServer(probed, { role, url });
      return probed.kind === "ok" ? { url, model: probed.modelName } : { url: null, message: t(role === "comfy" ? "status.notComfy" : "notice.serverFail") };
    });
  }

  /** Die letzte Auflösung über den Manager je Rolle (`null` vor der ersten und ohne Manager und Wahl) — für das Warnzeichen der Einstellungsseite und den Grund am CLI. */
  endpointResolution(role: EndpointRole): EndpointSourceResult | null {
    return this.resolutions[role] ?? null;
  }

  /** Modell wechseln (Settings): dieselbe Sperre wie setEngine() — ein Wechsel darf
   *  die GPU-Sessions nicht unter einem laufenden Panel- ODER API-Lauf wegziehen (isBusy()
   *  deckt beide). Schaltet NICHT automatisch zurueck, wenn das neue Modell fehlt: das
   *  Panel zeigt dann seinen Download-Aufruf. */
  async setBuiltinModel(id: BuiltinModelId): Promise<void> {
    if (this.isBusy()) {
      new Notice(t("notice.busy"));
      return;
    }
    if (id === this.settings.builtinModel) return;
    this.cancelDownload();
    const e = this.localEngine;
    this.localEngine = null;
    await e?.dispose();
    this.settings.builtinModel = id;
    await this.saveSettings();
    await this.refreshEngineState();
    this.refreshViews();
  }

  async saveSettings(): Promise<void> {
    await this.plugin.saveData(this.settings);
  }

  /** Erreichbarkeit + aktives Modell in den State spiegeln.
   *  Gibt den resultierenden ServerState zurück, damit der Settings-Tab-Test-Button
   *  das Ergebnis direkt für seine Notice auswerten kann, ohne einen eigenen Zugriff auf
   *  den (privaten) Plugin-State zu brauchen. */
  checkServer(): Promise<ServerState> {
    this.managerChanged = false;
    return this.searchServer((newest) => this.probeAndShow(newest));
  }

  private async probeAndShow(newest: () => boolean): Promise<ServerState> {
    const role = this.endpointRole();
    const { url: ep, why } = await this.resolveEndpointFor(role, newest);
    if (this.unloaded) return this.state.server; // Plugin entladen → keine späten State-Mutationen mehr
    if (!newest()) return this.newestServer();
    // Ein Fehlstart sagt nur, warum der Server beim Klick nichts taugte: ab hier spricht der frische Serverzustand.
    // Der Fehler eines Laufs, der gerechnet hat, bleibt stehen.
    if (this.failedStart !== null && this.state.run === this.failedStart) this.state.run = { kind: "idle" };
    if (ep === null) {
      this.setServer({ kind: "unconfigured", ...(why !== undefined ? { why } : {}) }, null);
      this.refreshViews();
      return this.state.server;
    }
    this.state.server = { kind: "checking" };
    this.refreshViews();
    const probed = await this.probeServer(role, ep);
    if (this.unloaded) return this.state.server;
    if (!newest()) return this.newestServer();
    this.setServer(probed, { role, url: ep });
    // Nur anzeigen, nicht warten: die Antwort auf den Verbindungstest steht schon fest.
    if (role === "comfy" && probed.kind === "ok") void this.refreshComfyMemory(ep);
    else this.state.comfyMemory = null;
    this.refreshViews();
    return this.state.server;
  }

  /** Der zuletzt gelesene Workflow-Ordner (Einstellungen zeigen je Datei Rolle oder Grund). */
  comfyLibrary(): LibraryState {
    return this.state.comfyLibrary;
  }

  /** Der Workflow, mit dem eine Rolle rechnet: die gewaehlte Datei, sonst die erste gueltige, sonst null. */
  comfyWorkflow(role: ComfyTask): ExtendedWorkflow | null {
    return extendedActive(this.state.comfyLibrary, role, this.settings.comfyWorkflowSelection[role]);
  }

  /** Auswahl einer Rolle speichern (Panel-Dropdown, Zurueckladen eines Rezepts). */
  async selectComfyWorkflow(role: ComfyTask, file: string): Promise<void> {
    this.settings.comfyWorkflowSelection = { ...this.settings.comfyWorkflowSelection, [role]: file };
    this.refreshViews();
    await this.saveSettings();
  }

  /** Der Workflow-Ordner, wie Laden und Waechter ihn sehen: `null` = nicht gesetzt, sonst `normalizePath` (die
   *  Vault-Wurzel bleibt „/“). */
  private comfyFolderPath(): string | null {
    const raw = this.settings.comfyWorkflowFolder.trim();
    return raw === "" ? null : normalizePath(raw);
  }

  /** Workflow-Ordner lesen und jede Datei beurteilen. Laeuft beim Start (nur im comfy-Modus), nach dem Setzen des
   *  Ordners, beim Moduswechsel und entprellt bei jeder Vault-Aenderung im Ordner — nicht vor jedem Lauf. */
  async loadComfyLibrary(): Promise<LibraryState> {
    // Eine spaeter gestartete Ladung gewinnt: endet eine aeltere (langsames cachedRead) nach ihr, verwirft sie ihr
    // Ergebnis, statt die neuere Bibliothek zu ueberschreiben.
    const seq = ++this.libraryLoadSeq;
    const configuredPath = this.comfyFolderPath();
    const folder = configuredPath ?? "/";
    const configured = configuredPath !== null;
    let files: { path: string; raw: string }[] | null = null;
    const dir = configured ? this.app.vault.getFolderByPath(folder) : null;
    if (dir) {
      files = [];
      for (const child of dir.children) {
        if (!(child instanceof TFile) || child.extension !== "json") continue;
        try {
          files.push({ path: child.path, raw: await this.app.vault.cachedRead(child) });
        } catch {
          // Eine unlesbare Datei faellt weg wie eine fehlende; die anderen bleiben benutzbar.
        }
      }
    }
    if (this.unloaded) return this.state.comfyLibrary; // keine spaeten State-Mutationen
    if (seq !== this.libraryLoadSeq) return this.state.comfyLibrary; // ueberholt von einer neueren Ladung
    const library = libraryFrom(configured ? folder : "", files);
    this.state.comfyLibrary = library;
    this.refreshViews();
    return this.state.comfyLibrary;
  }

  refreshViews(): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
      const view = leaf.view;
      if (view instanceof GeneratorView) view.refresh();
    }
  }

  /** Menue-Eintraege nur, wo sie etwas tun (Keine-Attrappen-Linie): comfy-Modus, Bilddatei, und ein gueltiger Workflow der
   *  Rolle im Ordner. */
  private addImageMenuItems(menu: Menu, file: TFile): void {
    if (this.settings.engine !== "comfy" || !IMAGE_SOURCE_EXTENSIONS.includes(file.extension.toLowerCase())) return;
    for (const role of ["edit", "img2img", "controlnet-canny", "inpaint", "references", "upscale"] as const) {
      if (this.comfyWorkflow(role) === null) continue;
      menu.addItem((item) =>
        item
          .setSection("action") // bei der Einbettung sonst hinter „Delete image“ (gemessen 2026-12-02, Obsidian 1.15.1)
          .setTitle(t(`menu.${role}`))
          .setIcon(MENU_ICONS[role])
          .onClick(() => void this.openForImage(role, file)),
      );
    }
  }

  /** Panel oeffnen, auf „Erzeugen“ stellen, die Aufgabe waehlen und die Datei als Vorlage setzen. Gerechnet wird erst auf Klick. */
  private async openForImage(task: Exclude<ComfyTask, "txt2img">, file: TFile): Promise<void> {
    this.state.comfyTask = task;
    await this.activateView();
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
      const view = leaf.view;
      if (view instanceof GeneratorView) view.showTab("generate");
    }
    await this.setInitImage(file);
  }

  async activateView(): Promise<void> {
    await openSidebarView(this.app.workspace, VIEW_TYPE);
  }

  /** Rechnet ein Bild — bereits gehärtete Parameter, Backend-Wahl, Sekundentakt und
   *  ProgressPoller. Fasst NICHT an: state.image, settings.history, state.prompt — das ist
   *  Sache des Aufrufers (Panel: generate() unten; Provider-API: plugin.api.generate() ->
   *  ApiDeps.run() oben). Setzt aber state.run und ruft refreshViews(), weil die
   *  Fortschrittsanzeige zum Lauf gehört, nicht zum Aufrufer. Hat KEINE eigene Busy-Sperre —
   *  die sitzt beim jeweiligen Aufrufer (Panel: generate() unten; API: plugin-api.ts +
   *  apiRunning), der garantiert, dass hier nie zwei Läufe gleichzeitig starten.
   *  `opts.external`: der Lauf kommt über die Provider-API, nicht vom eigenen Klick — die
   *  Statuszeile zeigt dafür durchgehend "external" (mit dem zuletzt bekannten Prozentsatz)
   *  statt der Phasen-Zustände contacting/loading-model/generating. */
  private async runGeneration(
    params: GenParams,
    /** Die BYTES der Vorlage (Base64 ohne data:-Praefix) oder null. Bewusst ein eigener
     *  Parameter statt eines Feldes in `params`: das Rezept traegt nur die Herkunft, nie
     *  das Bild — sonst laege ein Megabyte pro Eintrag in data.json. */
    initImageData: string | null,
    onProgress?: ApiRequest["onProgress"],
    opts?: { external?: boolean; signal?: AbortSignal; comfyJob?: ComfyJob },
  ): Promise<{ ok: true; base64: string; width?: number; height?: number } | { ok: false; message: string }> {
    // Der Modus wird EINMAL gelesen: zwischen hier und dem Backend-Bau liegt ein `await` (Endpunkt-Aufloesung), ein
    // Moduswechsel in diesem Fenster darf einen Bearbeiten- oder Hochskalieren-Auftrag nicht an ein anderes Backend geben.
    const engine = this.settings.engine;
    const builtin = engine === "builtin";
    const playground = engine === "playground";
    const external = opts?.external === true;
    // `phase` ist die WAHRE Phase und steuert den Kontrollfluss unten (Poller/Timer); im
    // Fremdlauf faellt state.run (die ANGEZEIGTE Phase) fuer die gesamte Laufzeit auf
    // "external" — ohne die Trennung wuerden die r.kind-Checks unten staendig an "external"
    // vorbeilaufen, weil sie dort contacting/loading-model/generating erwarten. "done" markiert
    // den Abschluss (Erfolg oder Fehler), damit ein spät eintreffender Poll keinen bereits
    // beendeten Lauf mehr ueberschreibt.
    let phase: "contacting" | "loading-model" | "generating" | "done" = "contacting";
    let genPct: number | null = null;
    const setRun = (
      r: { kind: "contacting" } | { kind: "loading-model"; elapsedSec: number } | { kind: "generating"; pct: number | null; elapsedSec: number },
    ): void => {
      phase = r.kind;
      if (r.kind === "generating") genPct = r.pct;
      this.state.run = external ? { kind: "external", pct: r.kind === "generating" ? r.pct : null } : r;
    };
    // VOR der ersten Wartezeit: das Aufloesen kann Sekunden dauern, und ein zweiter Klick in dieser Zeit startete sonst einen zweiten Lauf.
    setRun({ kind: "contacting" });
    this.refreshViews();
    const stop = new AbortController();
    this.runStop = stop;
    if (opts?.signal?.aborted === true) stop.abort();
    else opts?.signal?.addEventListener("abort", () => stop.abort(), { once: true });
    let endpointUrl: string | null = null;
    if (!builtin && !playground) {
      // Auch ein Wurf endet als Fehler: `contacting` steht schon, und bliebe es stehen, waere Erzeugen bis zum Neuladen gesperrt.
      const target = await this.runTarget(engine === "comfy" ? "comfy" : "server").catch((e: unknown) => ({ url: null, message: errorMessage(e) }));
      if (target.url === null) {
        // Nichts gesendet. Der eigene Klick bekommt den Grund zu sehen, ein Fremdlauf meldet ihn selbst (siehe `catch` unten).
        if (!this.unloaded) {
          this.failedStart = external ? null : { kind: "error", message: target.message };
          this.state.run = this.failedStart ?? { kind: "idle" };
          this.refreshViews();
          if (this.managerChanged) void this.checkServer();
        }
        return { ok: false, message: target.message };
      }
      endpointUrl = target.url;
      // Der Server kann seit der Haertung ein anderer sein, das Rezept nennt das Modell, das wirklich rechnet.
      if (engine === "server") params.model = target.model ?? "unknown";
    }
    let comfyProgress: (p: ComfyProgress) => void = () => {};
    let accepted = false;
    // ComfyUI-Balken: der Fortschritts-Socket (ComfyClient) meldet value/max; ohne Socket
    // bleibt pct null und die Zeile zaehlt Sekunden. Nach dem Ende des Laufs (`phase` done)
    // und nach dem Entladen des Plugins schreibt er nichts mehr.
    comfyProgress = (p) => {
      if (this.unloaded || (phase !== "generating" && phase !== "contacting")) return;
      const pct = Math.round((p.value / p.max) * 100);
      setRun({ kind: "generating", pct, elapsedSec: elapsed });
      onProgress?.(pct, "generating");
      this.refreshViews();
    };
    // Fortschritt. Server: 1-s-Polling auf /sdapi/v1/progress; liefert der Server keins (404,
    // Timeout, fremde Form), bleibt pct null und die Statuszeile zählt Sekunden. Nach dem ersten
    // 404 fragt der Poller nicht mehr (Draw Things) — der Zähler läuft trotzdem.
    // Eingebaut: die Engine meldet Phasen selbst (loading-model einmal je Sitzung, dann Schritte);
    // der Timer trägt nur den Sekundenzähler der Ladephase.
    let elapsed = 0;
    // Kein Poller im comfy-Modus: ComfyUIs Fortschritt kommt ueber den Socket (`comfyProgress`
    // oben), nicht ueber einen HTTP-Endpunkt.
    const poller = engine === "server"
      ? new ProgressPoller(endpointUrl!, (u) => requestJsonOrThrow({ url: u }, { timeoutMs: 1000 }))
      : null;
    if (builtin) {
      this.ensureLocalEngine().onPhase = (ph, step, total) => {
        if (this.unloaded) return;
        if (ph === "loading-model") {
          setRun({ kind: "loading-model", elapsedSec: elapsed });
          onProgress?.(null, "loading-model");
        } else if (step !== undefined && total !== undefined && total > 0) {
          const pct = Math.round((step / total) * 100);
          setRun({ kind: "generating", pct, elapsedSec: elapsed });
          onProgress?.(pct, "generating");
        }
        this.refreshViews();
      };
    }
    const tick = window.setInterval(() => {
      if (this.unloaded) return; // Plugin entladen → keine späten State-Mutationen mehr
      elapsed += 1;
      if (phase === "loading-model") {
        setRun({ kind: "loading-model", elapsedSec: elapsed });
        onProgress?.(null, "loading-model");
        this.refreshViews();
        return;
      }
      if (phase !== "generating" && phase !== "contacting") return;
      if (!poller) {
        if (phase === "generating") {
          setRun({ kind: "generating", pct: genPct, elapsedSec: elapsed });
          onProgress?.(genPct, "generating");
          this.refreshViews();
        }
        return;
      }
      void poller.poll().then((pct) => {
        if (this.unloaded) return;
        if (phase === "generating" || phase === "contacting") {
          setRun({ kind: "generating", pct, elapsedSec: elapsed });
          onProgress?.(pct, "generating");
        }
        this.refreshViews();
      });
    }, 1000);
    try {
      const backend: ImageBackend = builtin
        ? this.ensureLocalEngine()
        : playground
          ? this.makePlaygroundBackend()
          // Non-null bewiesen durch die Rueckkehr oben; TypeScript verfolgt die Korrelation zwischen `engine` und `endpointUrl` nicht.
          : engine === "comfy"
            ? this.makeComfyClient(endpointUrl!, (p) => comfyProgress(p), () => { accepted = true; }, opts?.comfyJob ?? null)
            : new A1111Client(endpointUrl!, (url, body) => requestJsonOrThrow({ url, method: "POST", body }, { timeoutMs: RENDER_TIMEOUT_MS }));
      // Server: das Plugin bringt die Vorlage VOR dem Absenden auf genau width×height (Ausschnitt oder ganzes Bild,
      // Cover) — Draw Things lehnt abweichende Maße mit 422 ab, und sonst entschiede der Server selbst, welchen Teil
      // des Bildes er rechnet. ComfyUI/Playground (falls sie je img2img koennen): nur der Ausschnitt. builtin schneidet beim Dekodieren.
      const sentInit = builtin || initImageData === null
        ? initImageData
        : engine === "server"
          ? await fitImageToBase64(initImageData, params.initCrop, params.width, params.height)
          : params.initCrop !== null
            ? await cropImageToBase64(initImageData, params.initCrop)
            : initImageData;
      if (this.unloaded) throw new Error("plugin unloaded");
      const job = opts?.comfyJob;
      let out: { base64: string; width?: number; height?: number };
      // Ein Auftrag ohne ComfyUI-Backend ist ein Fehler, kein Erzeugen: sonst liefe die Anweisung still als Prompt.
      if (job !== undefined && !(backend instanceof ComfyClient)) throw new Error(`comfy: ${job.task} needs ComfyUI mode`);
      if (job !== undefined && backend instanceof ComfyClient) {
        // Bearbeiten und Hochskalieren: die Vorlage geht als PNG hoch (Ausschnitt oder ganzes Bild — `cropImageToBase64`
        // kodiert ueber Canvas immer PNG, auch aus einer JPEG- oder WebP-Vorlage), die Groesse kommt aus dem Ergebnis.
        if (initImageData === null) throw new Error("comfy: no init image");
        // Die Skizze fuer ControlNet geht in der Groesse des Ergebnisses hoch: sonst streckte der Server sie auf das Latent.
        const pngB64 = job.task === "controlnet-canny"
          ? await fitImageToBase64(initImageData, params.initCrop, params.width, params.height)
          : await cropImageToBase64(initImageData, params.initCrop ?? FULL_CROP);
        const imagePng = base64ToBytes(pngB64);
        const run = { prompt: params.prompt, seed: params.seed, steps: params.steps, signal: stop.signal };
        if (job.task === "inpaint" || job.task === "references") {
          const refs: Uint8Array[] = [];
          for (const b64 of job.refs) refs.push(base64ToBytes(await cropImageToBase64(b64, FULL_CROP)));
          out = await runExtra(backend, job.workflow, {
            ...run, images: [imagePng, ...refs], mask: job.mask === null ? null : base64ToBytes(job.mask), negativePrompt: params.negativePrompt,
          });
        } else if (job.task === "edit") out = await backend.runEdit(job.workflow, { imagePng, ...run });
        else if (job.task === "img2img") {
          out = await backend.runImg2img(job.workflow, { imagePng, ...run, negativePrompt: params.negativePrompt, denoise: params.denoising ?? undefined });
        } else if (job.task === "controlnet-canny") {
          out = await backend.runControlNet(job.workflow, { imagePng, ...run, negativePrompt: params.negativePrompt, width: params.width, height: params.height });
        }
        else out = await backend.runUpscale(job.workflow as ActiveWorkflow, { imagePng, signal: stop.signal });
      } else {
        out = { base64: await backend.generate({ ...params, initImageData: sentInit, signal: stop.signal }) };
      }
      phase = "done";
      // Ergebnis kann nach onunload eintreffen (Remote-Call ist nicht abbrechbar). Dann
      // keine State-Mutation, kein refreshViews — nur das finally räumt den Timer ab.
      if (this.unloaded) return { ok: true, ...out };
      this.state.run = { kind: "idle" };
      return { ok: true, ...out };
    } catch (e) {
      phase = "done";
      const msg = errorMessage(e);
      if (this.unloaded) return { ok: false, message: msg };
      // Ein Fremdlauf hinterlaesst im Panel KEINE Spur — weder bei Erfolg (idle, oben) noch
      // bei Fehler. Ohne diese Unterscheidung zeigte die Statuszeile die rohe Backend-Meldung
      // eines fremden Laufs, als waere der EIGENE gescheitert. Der Aufrufer bekommt den
      // Fehler ohnehin als Rueckgabewert und meldet ihn seinem Nutzer selbst; unsere
      // Statuszeile gehoert dem eigenen Klick. (Entschieden 2026-08-23; die Alternative war ein dritter i18n-Key.)
      // Erstens: ein Session-Aufbau, der an knappem Speicher scheitert, bekommt einen
      // lesbaren Satz statt der rohen ORT-Fehlermeldung — nur im eingebauten Modus, nur bei
      // erkanntem Signal (`isOutOfMemoryError`, code-kit `pure/oom-error`). Erkennt sie nichts,
      // bleibt die rohe Meldung stehen — lesbar, nur nicht freundlich; nie ein Ewig-Spinner,
      // weil dieser catch-Zweig ohnehin greift, sobald `createOrtSession` wirft/verwirft.
      // Zweitens: haengt `createSession` laenger als `SESSION_BUILD_TIMEOUT_MS`, wirft
      // `local-engine.ts`s Wachhund `SessionBuildTimeout` — eigener Satz statt „nicht genug
      // Speicher", weil ein Timeout ein anderer Befund ist (koennte auch ein haengender
      // Treiber sein, nicht nur GPU-Speicher).
      const displayMsg =
        builtin && e instanceof SessionBuildTimeout ? t("status.sessionTimeout")
        : builtin && isOutOfMemoryError(e) ? t("status.outOfMemory")
        : msg;
      this.state.run = external ? { kind: "idle" } : { kind: "error", message: displayMsg };
      // Fehlschlag kann Erreichbarkeits-Ursache haben → Serverstatus neu prüfen (fire-and-forget).
      if (!builtin) void this.checkServer();
      return { ok: false, message: msg };
    } finally {
      // Timer immer abräumen (auch wenn onunload zwischen zwei Polls fiel) — verhindert
      // weiteres Feuern; refreshViews aber nur, solange das Plugin noch aktiv ist.
      window.clearInterval(tick);
      // `onPhase` wird nur fuer diesen einen Lauf gesetzt (Zeile oben), aber nie zurueckgesetzt —
      // ohne das haelt this.localEngine nach dem Aufloesen des Laufs weiter eine Closure ueber
      // ein fremdes onProgress fest (bei einem API-Lauf), die niemand mehr braucht. Der naechste
      // Lauf ueberschreibt onPhase ohnehin selbst; das hier schliesst nur die Luecke dazwischen.
      if (builtin && this.localEngine) this.localEngine.onPhase = undefined;
      // Auch nach einem Fehlschlag auf dem Server: die Modelle liegen dann trotzdem im Speicher. Hat ComfyUI den Auftrag nie
      // angenommen, gehoeren die geladenen Modelle jemand anderem. Wartet nicht auf das Ergebnis.
      if (accepted && !this.unloaded && endpointUrl !== null) void this.afterComfyRun(endpointUrl);
      if (!this.unloaded) this.refreshViews();
      // Nachholen, was der Manager waehrend des Laufs gemeldet hat; nach einem Fehler hat der Zweig oben das schon getan.
      if (this.managerChanged && !this.unloaded) void this.checkServer();
    }
  }

  /** Nach einem ComfyUI-Lauf: auf Wunsch entladen, dann den Speicher neu lesen. Scheitert still — das Bild ist da. */
  private async afterComfyRun(url: string): Promise<void> {
    if (this.settings.comfyFreeAfterRun) {
      try {
        await new ComfyClient(url, "", obsidianComfyTransport(), { timeoutMs: PROBE_TIMEOUT_MS }).free();
        // `/free` setzt nur eine Marke, die ComfyUIs Warteschlange gleich danach abarbeitet.
        await new Promise<void>((resolve) => { window.setTimeout(resolve, 1000); });
      } catch (e) {
        console.warn("local-image-generator: ComfyUI /free failed", e);
      }
    }
    if (!this.unloaded) await this.refreshComfyMemory(url);
  }

  private async refreshComfyMemory(url: string): Promise<void> {
    let memory: ComfySystemStats | null = null;
    try {
      memory = await new ComfyClient(url, "", obsidianComfyTransport(), { timeoutMs: PROBE_TIMEOUT_MS }).systemStats();
    } catch {
      memory = null;
    }
    // Ist inzwischen eine andere Adresse geprueft oder keine mehr da, gehoert der Wert nicht in die Anzeige.
    if (this.unloaded || this.verified?.url !== url) return;
    this.state.comfyMemory = memory;
    this.refreshViews();
  }

  private async generate(r: PanelRecipe): Promise<void> {
    // ViewModel deaktiviert den Generate-Knopf schon bei jedem busy-Zustand (inkl. "external") —
    // dieser Check ist die Defensive dahinter und muss deshalb dieselbe Menge sperren wie
    // isBusy(), sonst koennte ein Klick waehrend eines Fremdlaufs zwei runGeneration()-Aufrufe
    // gleichzeitig lostreten.
    if (this.isBusy()) return;
    const builtin = this.settings.engine === "builtin";
    // ViewModel gated das bereits — Defensive: Server startbar bzw. Engine bereit. Im comfy-Modus
    // reicht ein erreichbarer Server nicht: ohne brauchbaren Workflow gibt es nichts zu senden.
    // playground braucht weder Server noch Engine — nur einen gesetzten Kurzbefehl-Namen.
    const bereit = builtin
      ? this.state.engine.kind === "ready"
      : this.settings.engine === "playground"
        ? this.settings.playgroundShortcutName.trim() !== ""
        : serverStartable(this.state.server) && (this.settings.engine !== "comfy" || this.comfyWorkflow(this.state.comfyTask) !== null);
    if (!bereit) return;
    const comfy = this.settings.engine === "comfy";
    const task: ComfyTask = comfy ? this.state.comfyTask : "txt2img";
    const workflow = comfy ? this.comfyWorkflow(task) : null;
    // Bearbeiten und Hochskalieren verlangen eine Vorlage; das ViewModel sperrt den Knopf, das hier ist die Defensive.
    if (task !== "txt2img" && this.state.initImage === null) return;
    const mask = this.state.mask;
    if (task === "inpaint" && mask === null) return;
    const need = workflow !== null && workflow.role === "references" ? workflow.slots.images.length - 1 : 0;
    const refs = this.state.extraRefs.slice(0, need);
    if (refs.length < need) return;
    // Rezept-Ehrlichkeit: die eingebaute Engine kennt weder Negativ-Prompt noch CFG
    // noch andere Größen — die Notiz trägt genau das, was gerechnet wurde. hardenParams
    // neutralisiert das still statt es abzulehnen (Keine-Attrappen-Linie).
    const init = this.state.initImage;
    const params = hardenParams(
      {
        prompt: this.state.prompt,
        negativePrompt: this.state.negativePrompt,
        width: r.width,
        height: r.height,
        steps: r.steps,
        seed: r.seed,
        cfg: r.cfg,
        // REZEPT: nur die Herkunft. Die Anwesenheit des Objekts ist das img2img-Signal.
        initImage: init !== null ? { ref: init.path } : undefined,
        initCrop: this.state.initCrop,
        denoising: r.denoising ?? undefined,
      },
      this.hardenContext(task),
    );
    // Workflow und Aufgabe gehoeren zum Rezept (Notiz, Verlauf, Rezept-Vergleich).
    if (workflow !== null) params.workflow = workflow.file;
    if (task !== "txt2img") params.task = task;
    if (task === "references") params.references = refs.map((r) => r.path);
    // AUFTRAG: die Bytes, getrennt vom Rezept. Die Bedingung haengt an
    // `denoising`, NICHT an `params.initImage`: Letzteres ist der Pfad und darf null sein,
    // waehrend sehr wohl ein Bild mitlaeuft (API-Fall). `denoising !== null` ist per
    // Haertung genau dann wahr, wenn es ein Ausgangsbild gibt.
    const initData = (params.denoising !== null || task !== "txt2img") && init !== null ? base64OfDataUrl(init.dataUrl) : null;
    const job: ComfyJob | null = task === "txt2img" || workflow === null ? null
      : task === "edit" || task === "upscale" || task === "img2img" || task === "controlnet-canny" ? { task, workflow: workflow as ActiveWorkflow }
      : {
          task, workflow: workflow as ExtraWorkflow, refs: refs.map((r) => base64OfDataUrl(r.dataUrl)),
          mask: task === "inpaint" && mask !== null ? base64OfDataUrl(mask.dataUrl) : null,
        };
    const result = await this.runGeneration(params, initData, undefined, job !== null ? { comfyJob: job } : undefined);
    // Ergebnis kann nach onunload eintreffen — runGeneration hat dann selbst schon keine
    // späte State-Mutation vorgenommen; hier zusätzlich kein Bild, keine Historie schreiben.
    if (this.unloaded) return;
    if (result.ok) {
      // Die Groesse eines Bearbeiten- oder Hochskalieren-Laufs ist gemessen (PNG-Kopf), nicht gewuenscht.
      if (result.width !== undefined && result.height !== undefined) {
        params.width = result.width;
        params.height = result.height;
      }
      this.state.image = { dataUrl: `data:image/png;base64,${result.base64}`, params };
      // Hochskalieren kommt nicht in den Verlauf: es hat kein Rezept ausser Quelle und Workflow.
      if (params.task !== "upscale") {
        this.settings.history = pushHistory(this.settings.history, {
          prompt: params.prompt, negativePrompt: params.negativePrompt, seed: params.seed, steps: params.steps,
          cfg: params.cfg, model: params.model, width: params.width, height: params.height, created: params.date,
          denoising: params.denoising, initImage: params.initImage, initCrop: params.initCrop,
          ...(params.task !== undefined ? { task: params.task } : {}),
          ...(params.references !== undefined ? { references: params.references } : {}),
          ...(params.workflow !== undefined ? { workflow: params.workflow } : {}),
        });
      }
      this.refreshViews();
      void this.saveSettings();
    }
  }

  /** Zielordner der eigenen Bilder: `null` heisst Obsidians Anhang-Ort (Einstellung leer), sonst `outputFolder`. */
  private imageFolder(): string | null {
    return this.settings.outputFolder === "" ? null : this.settings.outputFolder;
  }

  /** Ein Bild anlegen, ohne etwas zu ueberschreiben. Ordner samt Eltern ueber `ensureVaultFolder` (Kit; der Pfad kommt in
   *  der Schreibung zurueck, die der Vault schon kennt), freier Name `-2`, `-3` … (`firstFreeName`, Stil `dash`: die
   *  Bildnamen tragen keine Leerzeichen), `null` = Obsidians Anhang-Ort samt dessen Nummerierung. Der Pfad ist zwischen
   *  Pruefung und `createBinary` reserviert (`path-reservation`, Kit): zwei gleichzeitige Aufrufe mit demselben Namen
   *  ueberschreiben sonst still (gemessen am Kit, Obsidian 1.15). Wirft mit Meldung, wie `createBinary` es tat. */
  private async writeImage(folder: string | null, filename: string, bytes: ArrayBuffer): Promise<TFile> {
    const { app } = this;
    for (let i = 0; i < 8; i++) {
      let path: string;
      if (folder === null) {
        const fm = app.fileManager as unknown as { getAvailablePathForAttachment(name: string): Promise<string> };
        path = await fm.getAvailablePathForAttachment(filename);
      } else {
        const made = await ensureVaultFolder(app, folder);
        if (!made.ok) throw new Error(made.message);
        const want = made.path === "" ? filename : `${made.path}/${filename}`;
        // `getAbstractFileByPath`: Belegungsprobe, auch ein Ordner belegt den Namen (`getFileByPath` sähe ihn nicht).
        path = firstFreeName(want, "file", (p) => app.vault.getAbstractFileByPath(p) !== null || pathReserved(app, p) !== null, { style: "dash" });
      }
      const release = reservePath(app, path);
      if (release === null) {
        await pathReserved(app, path);
        continue;
      }
      try {
        if (await app.vault.adapter.exists(path)) continue;
        return await app.vault.createBinary(path, bytes);
      } finally {
        release();
      }
    }
    throw new Error(`no free file name for ${filename}`);
  }

  /** Ergebnis-Notiz neben (oder statt im Notiz-Ordner) dem Bild: Kit-Baustein `createNote` (Ordner samt Eltern, Name durch
   *  `safeFileName`, freier Name ` 2`, ` 3` …, Reservierung gegen gleichzeitiges Anlegen). Wirft mit der Meldung des
   *  Bausteins, damit die Aufrufer wie bisher `notice.noteFailed` bzw. `notePath: null` melden. */
  private async createNote(params: GenParams, imagePath: string): Promise<TFile> {
    const configured = this.settings.noteFolder.trim();
    const made = await createNote(this.app, {
      folder: configured === "" ? vaultDirname(imagePath) : configured,
      name: splitFileName(noteFilenameFor(params)).stem,
      content: buildImageNote(params, imagePath, parseYaml),
      caller: this.manifest.id,
      origin: "foreign",
    });
    if (!made.ok) throw new Error(made.message);
    return made.file;
  }

  // Das Öffnen ist Komfort, kein Ergebnis: schlägt es fehl, liegt die Datei trotzdem im
  // Vault. `openNote` (Kit) wirft nie, das Ergebnis wird deshalb nicht gelesen — die "Saved: <Pfad>"-Meldung des Aufrufers
  // sagt, wo sie ist. Ein Öffnen-Fehler darf weder das Ergebnis entwerten (Nur-Bild-Pfad:
  // gar keine Meldung) noch es falsch benennen (Notiz-Pfad: "note failed", obwohl die
  // Notiz existiert).
  private async revealFile(file: TFile): Promise<void> {
    await openNote(this.app, file, { where: "tab" });
  }

  async saveImage(mode: "create" | "insert"): Promise<void> {
    const img = this.state.image;
    if (!img) return;
    // Ziel VOR dem Schreiben der Bilddatei festhalten: wechselt die Notiz dazwischen, landete der Embed sonst in einer anderen.
    const target = mode === "insert" ? mainMarkdownView(this.app) : null;
    let file: TFile;
    try {
      // Aus dem beim Generieren eingefrorenen Zeitstempel ableiten, nicht aus "jetzt":
      // sonst laufen Dateiname und Notiz-`created` (params.date) auseinander, wenn
      // zwischen Generieren und Create Zeit vergeht. isoStamp
      // liefert lokale Zeit ohne Offset — new Date() parst das als lokale Zeit zurück,
      // der Round-Trip ist verlustfrei.
      file = await this.writeImage(this.imageFolder(), imageFilenameFor(img.params), dataUrlToBytes(img.dataUrl).buffer as ArrayBuffer);
    } catch (e) {
      new Notice(t("notice.saveFailed", errorMessage(e)));
      return;
    }

    if (mode === "insert") {
      // Über den Kit-Baustein: eine Markierung bleibt stehen (eingefügt wird dahinter), Frontmatter und Codeblöcke werden nicht zerschnitten. Er wartet, bis Obsidian die Notiz geladen und gesichert hat,
      // und schreibt nur, wenn sie dann noch in diesem Reiter zum Bearbeiten offen ist. Verglichen wird die Datei, nicht ihr Pfad: umbenannt ist es dieselbe Notiz.
      const withoutLink = (why: "noNote" | "noteChanged" | "reading"): void => { new Notice(t(`insert.${why}`, file.path)); };
      if (target === null) return withoutLink("noNote");
      const { view, file: note } = target;
      try {
        const r = await insertIntoNote(obsidianWritePorts(this.app), view, note, `![[${file.path}]]`, { inline: true });
        if (r.kind === "switched") return withoutLink(view.file === note ? "reading" : "noteChanged");
        const unsaved = r.kind === "inserted" ? !r.persisted : r.reason === "write-failed";
        if (unsaved) { new Notice(t("insert.unsaved", file.path, note.basename)); return; }
        if (r.kind === "error") { new Notice(r.error instanceof NoteBusyError ? t("insert.busy", file.path, note.basename) : t("insert.refused", file.path, errorMessage(r.error))); return; }
      } catch (e) {
        new Notice(fenceRefusal(e, getLang() === "de" ? INSERT_STRINGS_DE : INSERT_STRINGS_EN) ?? errorMessage(e));
      }
      new Notice(t("notice.saved", file.path));
      return;
    }

    if (this.settings.createMode !== "note") {
      await this.revealFile(file);
      new Notice(t("notice.saved", file.path));
      return;
    }

    // Ab hier ist das Bild bereits geschrieben. Ein Fehler in der Notiz darf es NICHT
    // entwerten — deshalb eigener try und eine Meldung, die beides benennt.
    let note: TFile;
    try {
      note = await this.createNote(img.params, file.path);
    } catch (e) {
      new Notice(t("notice.noteFailed", file.path, errorMessage(e)));
      return;
    }
    // Öffnen erst NACH dem try: scheitert nur das Öffnen, ist die Notiz trotzdem da —
    // sie hier mit "note failed" zu melden wäre schlicht gelogen.
    await this.revealFile(note);
    new Notice(t("notice.saved", note.path));
  }
}
