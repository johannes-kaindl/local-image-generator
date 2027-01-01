// vendored from obsidian-kit@0.178.0, src/apps/local-image-generator/obsidian/generate-panel.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Das Generate-Panel des Hubs (UI-STANDARD §1/§4, Mount-once: Prompt/Preview überleben
// Refreshes). Kennt weder Plugin noch Engine — nur den schmalen ViewHost.
import { setIcon, setTooltip } from "obsidian";
import { presetActive, togglePresetInPrompt } from "../core/presets";
import { t } from "../../../kit/i18n";
import { buildViewModel, comfyActive, workflowStepsFor, type RenderedWorkflow } from "../core/viewmodel";
import { CFG, DEFAULT_SIZE, DENOISING, SIZES, STEPS, workflowSize, type SizeOption } from "../core/generation";
import type { BuiltinModelId } from "../core/model-manifest";
import type { ComfyTask } from "../core/generation";
import { buildSegmentedControl, type SegmentedControl } from "../../../kit-obsidian/segmented-control";
import type { HistoryEntry } from "../core/settings";
import type { HubPanel, TabId } from "./hub";
import type { PanelRecipe, ViewHost } from "./view";

function randomSeed(): number {
  return Math.floor(Math.random() * 2_147_483_647);
}

export class GeneratePanel implements HubPanel<TabId> {
  readonly id: TabId = "generate";
  readonly label = t("view.tabGenerate");
  readonly icon = "image-plus";

  private modelInfoEl!: HTMLElement;
  private sizeRowEl!: HTMLElement; // Container in der controls-Zeile
  private sizeEl: HTMLSelectElement | null = null;
  /** Optionssignatur des zuletzt gezeichneten Groessen-Dropdowns — Rebuild nur bei
   *  tatsaechlicher Aenderung (Modellwechsel builtin↔builtin, Modus-Wechsel). */
  private renderedSizeIds = "";
  /** Ob die Groesse gewaehlt wurde (Auswahl oder Verlauf). Sonst folgt sie dem Workflow. */
  private sizeChosen = false;
  private modelPickEl!: HTMLSelectElement;
  private modelPickLabelEl!: HTMLElement;
  /** Optionssignatur des zuletzt gezeichneten Modell-Dropdowns — ein select verliert bei
   *  jedem Neuzeichnen seine Auswahl, deshalb nur bei tatsaechlicher Aenderung neu bauen. */
  private renderedModelIds = "";
  private promptEl!: HTMLTextAreaElement;
  private promptRowEl!: HTMLElement;
  /** ComfyUI: Aufgaben-Schalter und Workflow-Wahl (nur im comfy-Modus sichtbar). */
  private comfyRowEl!: HTMLElement;
  private comfyTaskSlotEl!: HTMLElement;
  private comfyTaskCtrl: SegmentedControl<ComfyTask> | null = null;
  /** Signatur der Tooltips des Schalters — neu gebaut nur, wenn sich ein Grund aendert. */
  private renderedTaskSig = "";
  private comfyWorkflowEl!: HTMLSelectElement;
  private comfyWorkflowLabelEl!: HTMLElement;
  private renderedWorkflowIds = "";
  /** Zuletzt aktiver Workflow — ein Wechsel innerhalb derselben Aufgabe setzt den Steps-Regler auf den Wert des
   *  Workflows (`workflowStepsFor`). */
  private renderedActive: RenderedWorkflow | null = null;
  private negativePromptEl!: HTMLTextAreaElement;
  private stepsLabelEl!: HTMLElement;
  private stepsEl!: HTMLInputElement;
  private stepsValueEl!: HTMLElement;
  private cfgEl!: HTMLInputElement;
  private cfgValueEl!: HTMLElement;
  private cfgLabelEl!: HTMLElement;
  private negativePromptRowEl!: HTMLElement;
  private negativeHintEl!: HTMLElement;
  private initRowEl!: HTMLElement;
  /** Inpainting: Maske; Referenzen: je eine Zeile pro Bild; Server-Modus: Hinweis. */
  private maskRowEl!: HTMLElement;
  private maskThumbEl!: HTMLImageElement;
  private maskStateEl!: HTMLElement;
  private maskPaintBtn!: HTMLButtonElement;
  private maskClearBtn!: HTMLButtonElement;
  private referencesEl!: HTMLElement;
  private renderedReferenceSig: string | null = null;
  private comfyOnlyEl!: HTMLElement;
  private comfyMemoryEl!: HTMLElement;
  /** Der img2img-Workflow, dessen Denoise-Startwert der Regler zuletzt bekommen hat. */
  private denoiseFile: string | null = null;
  private initThumbEl!: HTMLImageElement;
  private initPathEl!: HTMLElement;
  private initClearBtn!: HTMLButtonElement;
  private initCropBtn!: HTMLButtonElement;
  private denoiseLabelEl!: HTMLElement;
  private denoiseEl!: HTMLInputElement;
  private denoiseValueEl!: HTMLElement;
  private initFromResultBtn!: HTMLButtonElement;
  /** Zuletzt angewandter Steps-Bereich — Rebuild der Slider-Grenzen nur bei Moduswechsel. */
  private stepsRange: { min: number; max: number } | null = null;
  private seedLabelEl!: HTMLElement;
  private seedEl!: HTMLInputElement;
  private seedDiceEl!: HTMLButtonElement;
  private generateBtn!: HTMLButtonElement;
  private emptyEl!: HTMLElement;
  private emptyTextEl!: HTMLElement;
  private emptyCtaEl!: HTMLButtonElement;
  private emptyCtaAction: "settings" | "recheck" | "download" | "cancel-download" | undefined;
  private imageCard!: HTMLElement;
  private imgEl!: HTMLImageElement;
  private regenBtn!: HTMLButtonElement;
  private createBtn!: HTMLButtonElement;
  private insertBtn!: HTMLButtonElement;
  private statusIconEl!: HTMLElement;
  private statusTextEl!: HTMLElement;
  private chipsEl!: HTMLElement;
  private chipEls: { suffix: string; el: HTMLElement }[] = [];
  private presetSig = "";

  constructor(private readonly host: ViewHost) {}

  mount(container: HTMLElement): void {
    const root = container.createDiv({ cls: "lig-panel" });

    const modelRow = root.createDiv({ cls: "lig-row lig-model-row" });
    this.modelInfoEl = modelRow.createSpan({ cls: "lig-model-info" });

    // ComfyUI: welche Aufgabe, mit welchem Workflow. Ueber dem Prompt, weil die Aufgabe bestimmt, was darunter steht.
    this.comfyRowEl = root.createDiv({ cls: "lig-row lig-comfy-row" });
    this.comfyTaskSlotEl = this.comfyRowEl.createSpan({ cls: "lig-comfy-task" });
    const choice = this.comfyRowEl.createSpan({ cls: "lig-comfy-choice" });
    this.comfyWorkflowLabelEl = choice.createSpan({ text: t("comfy.workflow"), cls: "lig-label lig-comfy-workflow-label" });
    this.comfyWorkflowEl = choice.createEl("select", { cls: "dropdown lig-comfy-workflow" });
    this.comfyWorkflowEl.setAttribute("aria-label", t("comfy.workflow"));
    this.comfyWorkflowEl.addEventListener("change", () => {
      this.host.selectComfyWorkflow(this.host.getPanelState().comfyTask, this.comfyWorkflowEl.value);
    });

    this.comfyMemoryEl = root.createDiv({ cls: "lig-label lig-comfy-memory is-hidden" });

    const promptRow = root.createDiv({ cls: "lig-prompt-row" });
    this.promptRowEl = promptRow;
    this.promptEl = promptRow.createEl("textarea", {
      cls: "lig-prompt",
      attr: { placeholder: t("generate.promptPlaceholder"), rows: "3" },
    });
    this.promptEl.addEventListener("input", () => {
      this.host.setPrompt(this.promptEl.value);
      this.refresh();
    });

    const negativePromptRow = root.createDiv({ cls: "lig-prompt-row lig-negative-row" });
    this.negativePromptRowEl = negativePromptRow;
    negativePromptRow.createSpan({ text: t("generate.negativePrompt"), cls: "lig-label" });
    this.negativePromptEl = negativePromptRow.createEl("textarea", {
      cls: "lig-prompt lig-negative",
      attr: { placeholder: t("generate.negativePromptPlaceholder"), rows: "2" },
    });
    this.negativePromptEl.addEventListener("input", () => {
      this.host.setNegativePrompt(this.negativePromptEl.value);
      this.refresh();
    });
    this.negativeHintEl = negativePromptRow.createDiv({ cls: "lig-label lig-negative-hint is-hidden", text: t("generate.negativeNoSlot") });

    // Vorlagen-Zeile (img2img). Ganz versteckt, wenn das Backend kein Ausgangsbild kann.
    this.initRowEl = root.createDiv({ cls: "lig-row lig-init-row" });
    this.initRowEl.createSpan({ text: t("generate.initImage"), cls: "lig-label" });
    this.initThumbEl = this.initRowEl.createEl("img", { cls: "lig-init-thumb" });
    this.initPathEl = this.initRowEl.createSpan({ cls: "lig-init-path" });
    const initPickBtn = this.initRowEl.createEl("button", { text: t("generate.initImagePick") });
    initPickBtn.addEventListener("click", () => this.host.pickInitImage());
    const initSketchBtn = this.initRowEl.createEl("button", { text: t("generate.initSketch"), cls: "lig-init-sketch" });
    initSketchBtn.addEventListener("click", () => this.host.sketchInitImage());
    // Ausschnitt-Wahl (Teil C). Eigene Klasse: der GUI-Smoke oeffnet das Modal darueber.
    this.initCropBtn = this.initRowEl.createEl("button", { text: t("generate.initCrop"), cls: "lig-init-crop" });
    this.initCropBtn.addEventListener("click", () => this.host.pickInitCrop());
    // Eigene Klasse wie bei .lig-init-from-result: der GUI-Smoke muss die Vorlage nach einem
    // img2img-Punkt wieder WEGRAEUMEN koennen (state.initImage ueberlebt Moduswechsel per
    // Design), sonst laufen alle spaeteren Panel-Erzeugungen still als img2img weiter.
    this.initClearBtn = this.initRowEl.createEl("button", { text: t("generate.initImageClear"), cls: "lig-init-clear" });
    this.initClearBtn.addEventListener("click", () => this.host.clearInitImage());

    this.maskRowEl = root.createDiv({ cls: "lig-row lig-init-row lig-mask-row" });
    this.maskRowEl.createSpan({ text: t("generate.mask"), cls: "lig-label" });
    this.maskThumbEl = this.maskRowEl.createEl("img", { cls: "lig-init-thumb lig-mask-thumb" });
    this.maskStateEl = this.maskRowEl.createSpan({ cls: "lig-init-path" });
    this.maskPaintBtn = this.maskRowEl.createEl("button", { text: t("generate.maskPaint"), cls: "lig-mask-paint" });
    this.maskPaintBtn.addEventListener("click", () => this.host.paintMask());
    this.maskClearBtn = this.maskRowEl.createEl("button", { text: t("generate.maskClear"), cls: "lig-mask-clear" });
    this.maskClearBtn.addEventListener("click", () => this.host.clearMask());
    this.referencesEl = root.createDiv({ cls: "lig-references" });
    this.comfyOnlyEl = root.createDiv({ cls: "lig-label lig-comfy-only is-hidden", text: t("generate.comfyOnly") });

    this.chipsEl = root.createDiv({ cls: "lig-row lig-chips" });

    // `lig-controls`: Raster statt Flex-Umbruch (styles.css) — Beschriftung, Regler und Wert einer Gruppe bleiben auf einer Zeile.
    const controls = root.createDiv({ cls: "lig-row lig-controls" });
    this.sizeRowEl = controls.createSpan({ cls: "lig-size-slot" });
    // Modell-Dropdown: NUR geladene Modelle als Optionen — ein
    // Panel-Klick darf nie einen Download ausloesen (vm.modelOptions filtert das bereits vor).
    // Sichtbare Beschriftung wie beim Groessen-Dropdown daneben (UI-STANDARD: ein
    // Bedienelement ohne zugaengliches Label ist derselbe Fall wie ein Icon-only-Button).
    // Eigene Klasse, weil es MIT dem Dropdown verschwinden muss — ein blosses `.lig-label`
    // waere von den anderen nicht zu unterscheiden, dieselbe Loesung wie bei `.lig-cfg-label`.
    this.modelPickLabelEl = controls.createSpan({ text: t("generate.model"), cls: "lig-label lig-model-pick-label" });
    this.modelPickEl = controls.createEl("select", { cls: "dropdown lig-model-pick" });
    this.modelPickEl.addEventListener("change", () => {
      // KEIN this.refresh() direkt danach (anders als bei den uebrigen Controls hier):
      // host.setBuiltinModel() ist asynchron unter der Haube (main.ts) und ruft selbst
      // refreshViews() nach Abschluss. Ein sofortiges refresh() wuerde die Anzeige VOR dem
      // Abschluss auf state.builtinModel (noch der alte Wert) zuruecksetzen — sichtbares
      // Zurueckspringen bei jedem normalen Wechsel. Einzige Kehrseite: lehnt der Wechsel ab
      // (isBusy(), selten — waehrend eines laufenden Bildes), bleibt die Anzeige bis zum
      // naechsten ANDEREN Refresh optimistisch auf der geklickten Option stehen.
      this.host.setBuiltinModel(this.modelPickEl.value as BuiltinModelId);
    });
    // Eigene Klasse wie bei lig-cfg-label: der GUI-Smoke muss genau dieses Element messen
    // koennen, ein blosses .lig-label ist von den Nachbarn nicht zu unterscheiden.
    this.stepsLabelEl = controls.createSpan({ text: t("generate.steps"), cls: "lig-label lig-steps-label" });
    // Im comfy-Modus hat der Nutzer seinen Workflow schon auf einen Wert gebracht
    // — der ist der bessere Startwert als der generische Default. Nur beim Mount gelesen
    // (Mount-once, s. Modulkopf): ein spaeterer Workflow-Wechsel wirkt erst beim naechsten
    // Oeffnen des Panels, nicht live auf einen schon gezeichneten Regler.
    const state0 = this.host.getPanelState();
    const active0 = state0.mode === "comfy" ? comfyActive(state0) : null;
    const workflowSteps = active0 !== null && active0.role !== "upscale" ? active0.slots.workflowSteps : null;
    const startSteps = String(workflowSteps ?? this.host.getSettings().defaultSteps);
    this.stepsEl = controls.createEl("input", {
      cls: "lig-steps",
      attr: {
        type: "range",
        min: String(STEPS.min),
        max: String(STEPS.max),
        step: "1",
        value: startSteps,
      },
    });
    this.stepsValueEl = controls.createSpan({ text: startSteps, cls: "lig-steps-value" });
    this.stepsEl.addEventListener("input", () => {
      this.stepsValueEl.setText(this.stepsEl.value);
      this.refresh();
    });
    // Eigener Klassenname, damit der GUI-Smoke genau dieses Element messen kann: es wird
    // zusammen mit Regler und Zahl versteckt, war aber als blosses `.lig-label` nicht von den
    // Nachbar-Beschriftungen zu unterscheiden — ein Pruefpunkt haette es auslassen muessen.
    this.cfgLabelEl = controls.createSpan({ text: t("generate.cfg"), cls: "lig-label lig-cfg-label" });
    const startCfg = String(CFG.default);
    this.cfgEl = controls.createEl("input", {
      cls: "lig-cfg",
      attr: {
        type: "range",
        min: String(CFG.min),
        max: String(CFG.max),
        step: String(CFG.step),
        value: startCfg,
      },
    });
    this.cfgValueEl = controls.createSpan({ text: startCfg, cls: "lig-cfg-value" });
    this.cfgEl.addEventListener("input", () => {
      this.cfgValueEl.setText(this.cfgEl.value);
      this.refresh();
    });
    // Eigene Klasse wie bei lig-cfg-label: der GUI-Smoke muss genau dieses Element messen
    // koennen, ein blosses .lig-label ist von den Nachbarn nicht zu unterscheiden.
    this.denoiseLabelEl = controls.createSpan({ text: t("generate.denoising"), cls: "lig-label lig-denoise-label" });
    const startDenoise = String(DENOISING.default);
    this.denoiseEl = controls.createEl("input", {
      cls: "lig-denoise",
      attr: {
        type: "range",
        min: String(DENOISING.min),
        max: String(DENOISING.max),
        step: String(DENOISING.step),
        value: startDenoise,
      },
    });
    this.denoiseValueEl = controls.createSpan({ text: startDenoise, cls: "lig-denoise-value" });
    this.denoiseEl.addEventListener("input", () => {
      this.denoiseValueEl.setText(Number(this.denoiseEl.value).toFixed(2));
      this.refresh();
    });
    this.seedLabelEl = controls.createSpan({ text: t("generate.seed"), cls: "lig-label lig-seed-label" });
    this.seedEl = controls.createEl("input", {
      cls: "lig-seed",
      attr: { type: "number", value: String(randomSeed()) },
    });
    this.seedEl.addEventListener("input", () => {
      this.refresh();
    });
    this.seedDiceEl = controls.createEl("button", { cls: "clickable-icon lig-seed-dice" });
    setIcon(this.seedDiceEl, "dices");
    setTooltip(this.seedDiceEl, t("generate.randomSeed"));
    this.seedDiceEl.setAttribute("aria-label", t("generate.randomSeed"));
    this.seedDiceEl.addEventListener("click", () => {
      this.seedEl.value = String(randomSeed());
      this.refresh();
    });

    this.generateBtn = controls.createEl("button", { text: t("generate.button.generate"), cls: "mod-cta lig-generate" });
    this.generateBtn.addEventListener("click", () => {
      this.host.generate(this.currentRecipe());
    });

    this.emptyEl = root.createDiv({ cls: "lig-empty" });
    this.emptyTextEl = this.emptyEl.createDiv();
    this.emptyCtaEl = this.emptyEl.createEl("button", { cls: "mod-cta" });
    this.emptyCtaEl.addEventListener("click", () => {
      if (this.emptyCtaAction === "download") this.host.downloadModel();
      else if (this.emptyCtaAction === "cancel-download") this.host.cancelDownload();
      else if (this.emptyCtaAction === "recheck") this.host.recheckServer();
      else this.host.openSettings();
    });

    this.imageCard = root.createDiv({ cls: "lig-card" });
    this.imgEl = this.imageCard.createEl("img", { cls: "lig-image" });
    const actions = this.imageCard.createDiv({ cls: "lig-row lig-actions" });
    this.regenBtn = actions.createEl("button", { text: t("generate.button.reroll"), cls: "lig-reroll" });
    this.regenBtn.addEventListener("click", () => {
      // Reroll = neuer Zufalls-Seed + generieren. Der obere "Generate"-Knopf nimmt den
      // Seed aus dem Feld und würfelt nie — so sagt jeder Knopf, was er tut.
      this.seedEl.value = String(randomSeed());
      this.host.generate(this.currentRecipe());
    });
    this.createBtn = actions.createEl("button", { text: t("generate.button.create"), cls: "mod-cta" });
    this.createBtn.addEventListener("click", () => this.host.saveImage("create"));
    this.insertBtn = actions.createEl("button", { text: t("generate.button.insert"), cls: "mod-cta" });
    this.insertBtn.addEventListener("click", () => this.host.saveImage("insert"));
    this.initFromResultBtn = actions.createEl("button", { text: t("generate.initImageFromResult"), cls: "lig-init-from-result" });
    this.initFromResultBtn.addEventListener("click", () => this.host.useResultAsInitImage());

    const status = root.createDiv({ cls: "lig-row lig-status" });
    this.statusIconEl = status.createSpan({ cls: "lig-status-icon" });
    this.statusTextEl = status.createSpan({ cls: "lig-status-text" });

    this.buildSizeDropdown(SIZES);
    this.refresh();
  }

  private renderChips(): void {
    // Ein frisch angelegtes, noch nicht befülltes Preset ({label: "", suffix: ""},
    // früher vom Preset-Editor der Einstellungen) bleibt außen vor: ein leeres Label wäre ein unsichtbarer Chip,
    // ein leerer Suffix ein Chip, der togglePresetInPrompt zufolge nichts tut (Finding 5).
    const presets = this.host.getSettings().presets.filter((p) => p.label !== "" && p.suffix !== "");
    // Signatur deckt id, label und suffix ab: der Klick-Handler und die Aktiv-Prüfung
    // schließen jeweils über p.suffix, daher muss jede Änderung an Label ODER Suffix
    // (nicht nur an der Anzahl/Reihenfolge der Presets) einen Rebuild auslösen.
    const sig = presets.map((p) => `${p.id}:${p.label}:${p.suffix}`).join("|");
    if (sig !== this.presetSig) {
      // Nur neu bauen, wenn sich die Liste wirklich geändert hat — refresh() läuft
      // bei jedem Tastendruck, ein Rebuild pro Zeichen wäre unnötiger DOM-Churn.
      this.presetSig = sig;
      this.chipsEl.empty();
      this.chipEls = [];
      if (presets.length > 0) this.chipsEl.createSpan({ text: t("generate.presetsLabel"), cls: "lig-label" });
      for (const p of presets) {
        const el = this.chipsEl.createEl("button", { text: p.label, cls: "lig-chip" });
        el.setAttribute("type", "button");
        el.addEventListener("click", () => {
          const next = togglePresetInPrompt(this.promptEl.value, p.suffix);
          this.promptEl.value = next;
          this.host.setPrompt(next);
          this.refresh();
        });
        this.chipEls.push({ suffix: p.suffix, el });
      }
    }
    // Aktiv-Zustand IMMER aus dem Textfeld ableiten — es ist die einzige Wahrheit.
    for (const chip of this.chipEls) {
      const active = presetActive(this.promptEl.value, chip.suffix);
      chip.el.toggleClass("is-active", active);
      chip.el.setAttribute("aria-pressed", String(active));
    }
  }

  /** Größen-Dropdown aus den gegebenen Optionen aufbauen — builtin: `vm.controls.sizes`
   *  (Modellkatalog, z. B. nur 512² bei SD-Turbo, 512²/1024² bei SDXL-Turbo); server: die
   *  generische SIZES-Konstante (der Server-App-seitige Modellwechsel kennt keine
   *  Katalog-Größen). Erhaelt die bisherige Auswahl, wenn sie in den neuen Optionen noch
   *  vorkommt — sonst faellt sie auf die erste Option zurueck (wie applyRecipe()). */
  private buildSizeDropdown(sizes: readonly SizeOption[]): void {
    const vorher = this.sizeEl?.value ?? null;
    this.sizeRowEl.empty();
    this.sizeRowEl.createSpan({ text: t("generate.size"), cls: "lig-label" });
    this.sizeEl = this.sizeRowEl.createEl("select", { cls: "dropdown lig-size" });
    for (const s of sizes)
      this.sizeEl.createEl("option", { text: `${s.width} × ${s.height}`, attr: { value: `${s.width}x${s.height}` } });
    this.sizeEl.addEventListener("change", () => { this.sizeChosen = true; this.refresh(); });
    const first = sizes[0]!;
    const stillValid = vorher !== null && sizes.some((s) => `${s.width}x${s.height}` === vorher);
    this.sizeEl.value = stillValid && vorher !== null ? vorher : `${first.width}x${first.height}`;
  }

  private showSize({ width, height }: SizeOption): void {
    const value = `${width}x${height}`;
    if (!Array.from(this.sizeEl!.options ?? []).some((o) => o.value === value)) this.sizeEl!.createEl("option", { text: `${width} × ${height}`, attr: { value } });
    this.sizeEl!.value = value;
  }

  /** Aktive Größe: Dropdown-Wert (der Dropdown existiert nach mount() immer). */
  private currentSize(): SizeOption {
    const [w, h] = this.sizeEl!.value.split("x").map(Number);
    return { width: w!, height: h! };
  }

  /** Die EINE Lesestelle der DOM-Felder. `denoising` gilt genau dann, wenn der Regler auch
   *  SICHTBAR ist — dieselbe Ableitung, nicht eine zweite: `controls.denoising` faellt das
   *  Urteil (Backend kann es UND eine Vorlage ist gesetzt). Ein eigener Check hier waere im
   *  builtin-Modus mit haengengebliebener Vorlage bereits auseinandergelaufen. */
  private currentRecipe(): PanelRecipe {
    const { width, height } = this.currentSize();
    const sichtbar = buildViewModel(this.host.getPanelState()).controls.denoising;
    return {
      steps: Number(this.stepsEl.value),
      seed: Number(this.seedEl.value),
      cfg: Number(this.cfgEl.value),
      width,
      height,
      denoising: sichtbar ? Number(this.denoiseEl.value) : null,
    };
  }

  /** Ein Rezept aus der Historie in die DOM-Felder schreiben. Der Host wechselt danach
   *  auf den Generate-Tab; refresh() zieht Chips/Aktiv-Zustand nach. */
  applyRecipe(entry: HistoryEntry): void {
    this.promptEl.value = entry.prompt;
    this.host.setPrompt(entry.prompt);
    this.negativePromptEl.value = entry.negativePrompt;
    this.host.setNegativePrompt(entry.negativePrompt);
    this.seedEl.value = String(entry.seed);
    const range = this.stepsRange ?? { min: STEPS.min, max: STEPS.max };
    const steps = Math.min(range.max, Math.max(range.min, entry.steps));
    this.stepsEl.value = String(steps);
    this.stepsValueEl.setText(String(steps));
    // `cfg: null` heisst „der Eintrag sagt nichts ueber CFG" (comfy-Lauf) — dann bleibt der
    // Regler stehen, wo er steht. Ihn zu setzen ginge nur mit einer erfundenen Zahl, und ohne
    // diesen Zweig faellt `null` durch die Klemme auf CFG.min (Math.max(1, null) === 1) und
    // riesse den Regler bei jedem zurueckgeladenen comfy-Rezept auf 1.
    if (entry.cfg !== null) {
      const cfg = Math.min(CFG.max, Math.max(CFG.min, entry.cfg));
      this.cfgEl.value = String(cfg);
      this.cfgValueEl.setText(String(cfg));
    }
    // Die Vorlage selbst setzt der HOST (nur er kann den Vault lesen) — hier nur der Regler.
    // Der Wert des Eintrags gewinnt gegen den Startwert seines Workflows.
    if (entry.task === "img2img") this.denoiseFile = entry.workflow ?? null;
    const denoise = entry.denoising ?? DENOISING.default;
    this.denoiseEl.value = String(denoise);
    this.denoiseValueEl.setText(Number(this.denoiseEl.value).toFixed(2));
    // Im comfy-Modus rechnet der Workflow auch Groessen ausserhalb der Liste.
    const fits = entry.task !== undefined || SIZES.some((s) => s.width === entry.width && s.height === entry.height);
    this.sizeChosen = true;
    this.showSize(fits ? { width: entry.width, height: entry.height } : SIZES[0]!);
    this.refresh();
  }

  refresh(): void {
    // setRecipe ZUERST, dann lesen: das ViewModel vergleicht das Ergebnis-Rezept gegen den
    // Panel-Zustand (recipeUnchanged → generateEnabled). Andersherum misst es den vorigen
    // Reglerstand, und der Generate-Knopf haengt eine Aenderung hinterher.
    this.host.setRecipe(this.currentRecipe());
    const state = this.host.getPanelState();
    this.renderChips();
    const vm = buildViewModel(state);
    this.renderComfy(vm, state);
    this.promptRowEl.toggleClass("is-hidden", !vm.controls.prompt);
    this.chipsEl.toggleClass("is-hidden", !vm.controls.chips);
    this.promptEl.setAttribute("placeholder", vm.generateLabel === "edit" ? t("generate.instructionPlaceholder") : t("generate.promptPlaceholder"));
    this.generateBtn.setText(t(`generate.button.${vm.generateLabel}`));

    this.modelInfoEl.setText(vm.modelLabel);
    // Regler pro Modus (Keine-Attrappen-Linie): die eingebaute Engine kennt weder Negativ-Prompt
    // noch CFG noch andere Größen; der Steps-Slider bekommt den Bereich des Modells. Grenzen nur
    // beim Wechsel setzen — der Wert wird dabei in den neuen Bereich geklemmt.
    this.negativePromptRowEl.toggleClass("is-hidden", !vm.controls.negative);
    this.negativePromptEl.disabled = vm.controls.negativeLocked;
    this.negativeHintEl.toggleClass("is-hidden", !vm.controls.negativeLocked);
    this.cfgLabelEl.toggleClass("is-hidden", !vm.controls.cfg);
    this.cfgEl.toggleClass("is-hidden", !vm.controls.cfg);
    this.cfgValueEl.toggleClass("is-hidden", !vm.controls.cfg);
    // Abnahme-Befund Welle 13: Steps/Seed waren die einzigen Regler ohne eigenes
    // Sichtbarkeits-Signal — ein Kurzbefehl-Backend, das beide ignoriert, zeigte sie trotzdem
    // bedienbar an (Keine-Attrappen-Linie). "Reroll" haengt am Seed: ohne Seed-Wirkung ist ein
    // Knopf, der einen neuen Seed wuerfelt und generiert, dieselbe Attrappe.
    this.stepsLabelEl.toggleClass("is-hidden", !vm.controls.steps);
    this.stepsEl.toggleClass("is-hidden", !vm.controls.steps);
    this.stepsValueEl.toggleClass("is-hidden", !vm.controls.steps);
    this.seedLabelEl.toggleClass("is-hidden", !vm.controls.seed);
    this.seedEl.toggleClass("is-hidden", !vm.controls.seed);
    this.seedDiceEl.toggleClass("is-hidden", !vm.controls.seed);
    this.regenBtn.toggleClass("is-hidden", !vm.controls.seed);
    this.sizeRowEl.toggleClass("is-hidden", !vm.controls.size);
    // Optionen NUR aus dem Modellkatalog (builtin) oder der generischen Konstante (server) —
    // nicht aus dem Modellnamen ableiten (Kommentar an buildSizeDropdown()).
    const sizeOptions = vm.controls.sizes ?? SIZES;
    const sizeIds = sizeOptions.map((s) => `${s.width}x${s.height}`).join(",");
    if (sizeIds !== this.renderedSizeIds) {
      this.renderedSizeIds = sizeIds;
      const vorherSize = this.sizeEl?.value ?? null;
      this.buildSizeDropdown(sizeOptions);
      if (this.sizeEl!.value !== vorherSize) this.host.setRecipe(this.currentRecipe());
    }
    if (!this.sizeChosen) {
      const start = (state.mode === "comfy" ? workflowSize(comfyActive(state)) : null) ?? DEFAULT_SIZE;
      const shown = this.currentSize();
      // Die eingebauten Modelle haben ihre eigenen Groessen; dort bestimmt die Liste.
      if (vm.controls.sizes === null && (shown.width !== start.width || shown.height !== start.height)) {
        this.showSize(start);
        this.host.setRecipe(this.currentRecipe());
      }
    }
    // Modell-Dropdown: NUR bei sichtbarem Picker sind die Optionen ueberhaupt
    // relevant, aber toggleClass laeuft immer — dieselbe Regel wie bei den anderen Zeilen.
    this.modelPickEl.toggleClass("is-hidden", !vm.controls.modelPicker);
    this.modelPickLabelEl.toggleClass("is-hidden", !vm.controls.modelPicker);
    const modelIds = vm.modelOptions.map((o) => o.id).join(",");
    if (modelIds !== this.renderedModelIds) {
      this.renderedModelIds = modelIds;
      this.modelPickEl.empty();
      for (const o of vm.modelOptions) this.modelPickEl.createEl("option", { text: o.label, attr: { value: o.id } });
    }
    // vm hat kein eigenes builtinModel-Feld (nur modelLabel/modelOptions) — die Auswahl kommt
    // aus dem State, nicht dem ViewModel (Divergenz vom Brief-Snippet, siehe Taskbericht).
    // NUR setzen, wenn es die Option gibt: ein `select.value` ohne passende `<option>` setzt
    // die Auswahl auf LEER, und das Feld zeigte dann nichts an, statt beim bisherigen Wert zu
    // bleiben. Heute unsichtbar (in genau dem Fall ist der Picker verborgen) — aber die
    // Bedingung dafuer ist `downloadedModels`, nicht dieser Code hier, und die kann sich
    // aendern (Nachlese 0.9.0).
    if (vm.modelOptions.some((o) => o.id === state.builtinModel)) this.modelPickEl.value = state.builtinModel;
    // Zwei getrennte Fragen: kann das BACKEND ein Ausgangsbild (ganze Zeile), und
    // gibt es ueberhaupt eine Vorlage zu aendern (nur der Regler)?
    this.initRowEl.toggleClass("is-hidden", !vm.controls.initImage);
    this.denoiseLabelEl.toggleClass("is-hidden", !vm.controls.denoising);
    this.denoiseEl.toggleClass("is-hidden", !vm.controls.denoising);
    this.denoiseValueEl.toggleClass("is-hidden", !vm.controls.denoising);
    this.initFromResultBtn.toggleClass("is-hidden", !vm.controls.initImage);
    const init = state.initImage;
    this.initThumbEl.toggleClass("is-hidden", init === null);
    this.initClearBtn.toggleClass("is-hidden", init === null);
    this.initCropBtn.toggleClass("is-hidden", init === null);
    if (init !== null) this.initThumbEl.src = init.dataUrl;
    this.renderMask(vm, state);
    this.renderReferences(vm, state);
    this.comfyOnlyEl.toggleClass("is-hidden", !vm.comfyOnlyHint);
    this.comfyMemoryEl.toggleClass("is-hidden", vm.comfyMemory === null);
    this.comfyMemoryEl.setText(vm.comfyMemory ?? "");
    this.initPathEl.setText(init === null ? t("generate.initImageNone") : state.initCrop !== null ? t("generate.initPathCrop", init.path) : init.path);
    if (this.stepsRange?.min !== vm.controls.stepsMin || this.stepsRange.max !== vm.controls.stepsMax) {
      this.stepsRange = { min: vm.controls.stepsMin, max: vm.controls.stepsMax };
      // Vor dem Setzen der Grenzen lesen — danach hat der Browser bereits geklemmt.
      const vorher = Number(this.stepsEl.value);
      this.stepsEl.min = String(vm.controls.stepsMin);
      this.stepsEl.max = String(vm.controls.stepsMax);
      // NICHT gegen `stepsEl.value` vergleichen, um das Nachziehen zu sparen: der Browser
      // klemmt den Wert eines range-Inputs SELBST, sobald `max` kleiner wird. `value` steht
      // danach also schon auf 4, `clamped` ist gleich — und die Zahl daneben (ein eigenes
      // Span) bliebe fuer immer auf ihrem Startwert stehen. Gemessen 2026-08-21 an einem
      // README-Screenshot: Regler am rechten Anschlag, Beschriftung „20", gerechnet wurde
      // mit 4. Der Zustand war korrekt, nur die Anzeige log.
      const clamped = Math.min(vm.controls.stepsMax, Math.max(vm.controls.stepsMin, vorher));
      this.stepsEl.value = String(clamped);
      this.stepsValueEl.setText(String(clamped));
      if (clamped !== vorher) {
        // Rezept im Host nachziehen, sonst rechnet generate() mit dem alten Wert.
        this.host.setRecipe(this.currentRecipe());
      }
    }

    // Hier stand frueher ein Denoise-Gegenstueck zum Steps-Block oben. Seit 0.12
    // setzt niemand mehr `min`/`step` des Denoise-Reglers nach — sie kommen bei der Erzeugung
    // aus denselben Konstanten, gegen die der Block verglich, die Bedingung konnte also nicht
    // mehr wahr werden. Ein Kommentar, der eine Absicherung BEHAUPTET, die es nicht gibt, ist
    // teurer als gar keine: er laedt dazu ein, sich auf einen nie ausgefuehrten Pfad zu
    // verlassen. Die Klemm-Falle vom 2026-08-21 bewacht weiterhin der Steps-Block oben — dort
    // ist sie echt (`stepsMin`/`stepsMax` haengen am Backend). Wer den Denoise-Regler wieder
    // dynamisch bemasst, holt sich das Muster von dort zurueck, samt Test.

    this.generateBtn.disabled = !vm.generateEnabled;
    this.emptyEl.toggleClass("is-hidden", vm.empty === null);
    if (vm.empty) {
      this.emptyTextEl.setText(vm.empty.text);
      this.emptyCtaEl.toggleClass("is-hidden", vm.empty.ctaLabel === undefined);
      if (vm.empty.ctaLabel) this.emptyCtaEl.setText(vm.empty.ctaLabel);
      this.emptyCtaAction = vm.empty.ctaAction;
    }
    this.imageCard.toggleClass("is-hidden", !vm.showImage);
    if (state.image) this.imgEl.src = state.image.dataUrl;
    this.insertBtn.disabled = !vm.insertEnabled;
    setTooltip(this.insertBtn, vm.insertEnabled ? "" : t("generate.insertNeedsEditor"));

    this.statusIconEl.className = `lig-status-icon ${vm.status.cls}`;
    setIcon(this.statusIconEl, vm.status.icon);
    this.statusIconEl.setAttribute("aria-label", vm.status.text);
    this.statusTextEl.setText(vm.status.text);
  }

  /** Aufgaben-Schalter und Workflow-Dropdown. Der Schalter haelt alle drei Stellungen waehlbar: der Kit-Baustein kennt
   *  kein Sperren einzelner Stellungen (die Pfeiltasten wuerden ein von aussen gesperrtes Feld trotzdem waehlen). Der
   *  Tooltip nennt den Grund, Statuszeile und Knopf sagen, warum in dieser Stellung nichts geht. */
  private renderMask(vm: ReturnType<typeof buildViewModel>, state: ReturnType<ViewHost["getPanelState"]>): void {
    this.maskRowEl.toggleClass("is-hidden", vm.mask === null);
    if (vm.mask === null) return;
    this.maskThumbEl.toggleClass("is-hidden", state.mask === null);
    if (state.mask !== null) this.maskThumbEl.src = state.mask.dataUrl;
    this.maskStateEl.setText(vm.mask.painted ? t("generate.maskSet") : t("generate.maskNone"));
    this.maskPaintBtn.disabled = !vm.mask.enabled;
    this.maskClearBtn.toggleClass("is-hidden", !vm.mask.painted);
  }

  /** Je verlangtem Bild eine Zeile; die erste Referenz ist die Vorlagen-Zeile darueber. */
  private renderReferences(vm: ReturnType<typeof buildViewModel>, state: ReturnType<ViewHost["getPanelState"]>): void {
    const need = vm.references?.need ?? 0;
    this.referencesEl.toggleClass("is-hidden", need === 0);
    const sig = `${need}|${state.extraRefs.slice(0, need).map((r) => r.path).join("\n")}`;
    if (sig === this.renderedReferenceSig) return;
    this.renderedReferenceSig = sig;
    this.referencesEl.empty();
    for (let i = 0; i < need; i++) {
      const ref = state.extraRefs[i];
      const row = this.referencesEl.createDiv({ cls: "lig-row lig-init-row lig-reference-row" });
      row.createSpan({ text: t("generate.reference", i + 2), cls: "lig-label" });
      if (ref !== undefined) row.createEl("img", { cls: "lig-init-thumb" }).src = ref.dataUrl;
      row.createSpan({ cls: "lig-init-path", text: ref?.path ?? t("generate.referenceNone") });
      const pick = row.createEl("button", { text: t("generate.initImagePick"), cls: "lig-reference-pick" });
      // Ein Platz hinter einer Luecke wird erst waehlbar, wenn die davor belegt sind: die Reihenfolge ist die der Knoten.
      pick.disabled = i > state.extraRefs.length;
      pick.addEventListener("click", () => this.host.pickReference(i));
      if (ref !== undefined) {
        const remove = row.createEl("button", { text: t("generate.initImageClear"), cls: "lig-reference-remove" });
        remove.addEventListener("click", () => this.host.removeReference(i));
      }
    }
  }

  private renderComfy(vm: ReturnType<typeof buildViewModel>, state: ReturnType<ViewHost["getPanelState"]>): void {
    const c = vm.comfy;
    this.comfyRowEl.toggleClass("is-hidden", c === null);
    if (c === null) return;
    const sig = c.tasks.map((x) => `${x.task}:${x.reason ?? ""}`).join("|");
    if (sig !== this.renderedTaskSig || this.comfyTaskCtrl === null) {
      this.renderedTaskSig = sig;
      this.comfyTaskSlotEl.empty();
      this.comfyTaskCtrl = buildSegmentedControl<ComfyTask>(this.comfyTaskSlotEl, {
        options: c.tasks.map((x) => ({ value: x.task, label: t(`comfy.task.${x.task}`), ...(x.reason !== null ? { title: x.reason } : {}) })),
        value: c.task,
        ariaLabel: t("comfy.taskGroup"),
        onChange: (task) => this.host.setComfyTask(task),
        cls: "lig-comfy-task-ctrl",
      });
    }
    this.comfyTaskCtrl.setValue(c.task);
    const ids = `${c.task}|${c.options.map((o) => `${o.file}=${o.label}`).join(",")}`;
    if (ids !== this.renderedWorkflowIds) {
      this.renderedWorkflowIds = ids;
      this.comfyWorkflowEl.empty();
      for (const o of c.options) this.comfyWorkflowEl.createEl("option", { text: o.label, attr: { value: o.file } });
    }
    const none = c.options.length === 0;
    this.comfyWorkflowEl.toggleClass("is-hidden", none);
    this.comfyWorkflowLabelEl.toggleClass("is-hidden", none);
    if (c.selected !== null) this.comfyWorkflowEl.value = c.selected;
    const redraw = comfyActive(state);
    if (redraw !== null && redraw.role === "img2img" && redraw.file !== this.denoiseFile) {
      this.denoiseFile = redraw.file;
      this.denoiseEl.value = String(redraw.slots.workflowDenoise);
      this.denoiseValueEl.setText(Number(this.denoiseEl.value).toFixed(2));
      this.host.setRecipe(this.currentRecipe());
    }
    // Ein anderer aktiver Workflow derselben Aufgabe bringt seine eigene Schrittzahl mit: sie ist der bessere Startwert
    // als der alte. Ein Aufgabenwechsel laesst die Steps stehen.
    const active = comfyActive(state);
    const next: RenderedWorkflow | null = active === null
      ? null
      : { role: active.role, file: active.file, steps: active.role !== "upscale" ? active.slots.workflowSteps : null };
    if (next?.role !== this.renderedActive?.role || next?.file !== this.renderedActive?.file) {
      const steps = workflowStepsFor(this.renderedActive, next);
      this.renderedActive = next;
      if (steps !== null) {
        this.stepsEl.value = String(steps);
        this.stepsValueEl.setText(String(steps));
        this.host.setRecipe(this.currentRecipe());
      }
    }
  }

  destroy(): void {}
}
