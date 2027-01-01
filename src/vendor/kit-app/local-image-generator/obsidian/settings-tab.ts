// vendored from obsidian-kit@0.178.0, src/apps/local-image-generator/obsidian/settings-tab.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Settings (UI-STANDARD §5): Server, Ausgabe, Presets, plus ein einmaliger Legacy-Cache-
// Aufräumer für Bestandsinstallationen.
//
// Deklarativ (PROF-OBS-06): `getSettingDefinitions()` ist die einzige Definition; der Host zeichnet daraus und führt die
// Einstellungs-SUCHE. Floor 1.15.1, ein `display()` gibt es nicht mehr; Neuzeichnen ist `this.update()`.
//
// Drei Zeilen sind `render`-Hatches (SettingDefinitionRender), weil sie sich nicht als
// einzelnes Control ausdrücken lassen: der Server-Endpunkt (Textfeld UND Test-Knopf in
// derselben Zeile), der Preset-Editor (zeichnet je Preset eine eigene Zeile) und der
// Legacy-Cache-Aufräumer (erscheint erst nach einem asynchronen Check). Die Modell-Zeile der
// eingebauten Engine ist der Kit-Baustein `model-row`. Alles andere sind reine Controls.
import { extendedClassified } from "../../../kit/comfy-extra";
import { App, Notice, PluginSettingTab, Setting, type Plugin, type SettingDefinitionItem } from "obsidian";
import { sumBytes } from "../../../kit/asset-bytes";
import { STEPS } from "../core/generation";
import { BUILTIN_MODELS, DEFAULT_ASSET_BASE_URL, filesFor, isBuiltinModelId, modelById,  type AssetFile, type BuiltinModel, type BuiltinModelId } from "../core/model-manifest";
import { DEFAULT_SETTINGS, SETTINGS_SCHEMA, type EngineChoice, type LigSettings, type StylePreset } from "../core/settings";
import { formatBytes, workflowProblemText, type EngineState } from "../core/viewmodel";
import { FolderSuggest } from "../../../kit-obsidian/folder-suggest";
import { localImageEndpoints, type EndpointRole } from "../core/resolve-endpoint";
import { getLang, t } from "../../../kit/i18n";
import { validateSettings } from "../../../kit/settings_schema";
import { applyDestructive } from "../../../kit-obsidian/confirm";
import { settingBodyHost } from "../../../kit-obsidian/setting-body-host";
import { buildModelRow, type ModelRowHandle, type ModelRowState } from "../../../kit-obsidian/model-row";
import { connectionGap } from "../../../kit-obsidian/connection-gap";
import { buildEndpointSourceSection, findEndpointManager, type EndpointSourceBaseStrings } from "../../../kit-obsidian/endpoint-source";
import { resolveLlmConnectionStrings } from "../../../kit-obsidian/llm-connection-strings";
import { deleteLegacyCache, hasLegacyCache } from "./legacy-cache";
import { namedListSettingDefinition } from "../../../kit-obsidian/named-list-settings";
import { installSettingsOverviewRefresh, settingsOverviewDefinitions, type SettingsArea } from "../../../kit-obsidian/settings-overview";
import { refreshSettingsTab } from "../../../kit-obsidian/settings_walker";
import { shortcutNameDefinition } from "../../../kit-obsidian/shortcut-settings";
import type { LocalImageGeneratorApp } from "./app";

export class LigSettingTab extends PluginSettingTab {
  /** Ergebnis des asynchronen hasLegacyCache()-Checks: `null` = noch nicht geprüft.
   *  Steuert das `visible`-Prädikat der Aufräum-Zeile. */
  private legacyCache: boolean | null = null;
  /** Die Modell-Zeile (Kit `model-row`) — Fortschritts-Ticks derselben Zustandsart aktualisieren sie in place; ein Wechsel
   *  der Zustandsart (downloading → verifying → ready) zeichnet den Tab neu, damit Statuswort und Knöpfe neu stehen. */
  private modelRow: ModelRowHandle | null = null;
  private renderedEngineKind: EngineState["kind"] | null = null;
  private renderedMode: LigSettings["engine"] | null = null;

  constructor(
    app: App,
    owner: Plugin,
    private readonly host: LocalImageGeneratorApp,
  ) {
    super(app, owner);
    installSettingsOverviewRefresh(this, () => this.areas());
    host.onEngineStateChanged = () => {
      if (this.renderedMode === null) return; // Tab nicht offen
      const st = host.getEngineState();
      const sameShape = st.kind === this.renderedEngineKind && host.settings.engine === this.renderedMode;
      if (sameShape && this.modelRow) this.modelRow.update();
      else this.update();
    };
  }

  // ── Die eine Wahrheit ────────────────────────────────────────────────────
  // `areas()` ist die einzige Definition der Zeilen; die Kit-Übersicht baut daraus die Seite. Die Schlüssel sind
  // nicht mehr an `keyof LigSettings` gebunden (die Übersicht nimmt `SettingDefinitionItem` ohne Typparameter): der Host liest
  // jeden Wert über `getControlValue`, ein Tippfehler zeigt sich dort als leeres Feld, und `tests/apps/local-image-generator/settings-areas.test.ts` prüft die Schlüssel.
  getSettingDefinitions(): SettingDefinitionItem[] {
    // Hilfe-Zeile (UI-STANDARD §8) und die Seite aus den Bereichen: Kit-Übersicht (Einstellungs-Angleichung Runde 2).
    // Repo-Name = Plugin-ID.
    this.renderedMode = this.host.settings.engine;
    return settingsOverviewDefinitions({ help: { repo: "local-image-generator" }, areas: this.areas(), lang: getLang() });
  }

  /** Die Bereiche zum aktuellen Stand; dieselbe Funktion speist `getSettingDefinitions()` und die Auffrischung nach `setControlValue`. */
  private areas(): SettingsArea[] {
    const mode = this.host.settings.engine;
    const builtin = mode === "builtin";
    // Bedingte Zeilen WEGLASSEN statt `visible: false`: Obsidian 1.13 cacht die Definitionen und
    // wertet Prädikate nicht neu aus — nach einem Moduswechsel zeichnet update()
    // den Tab mit den dann passenden Zeilen neu.
    // Der Katalog füllt sich beim Laden des Plugins (`setEngineAssets`); ein Leser, der die Seite davor aufbaut (Inventur, Test ohne Katalog), bekommt den Schlüssel statt eines Abbruchs.
    const activeModel: BuiltinModel | undefined = modelById(this.host.settings.builtinModel);
    const activeId = this.host.settings.builtinModel;
    const modelRow: SettingDefinitionItem<keyof LigSettings> = {
      // Modell-Zeile der eingebauten Engine: Status + Herunterladen/Abbrechen/
      // Entfernen je nach Zustand — mehrere Controls, deshalb ein render-Hatch. Bezieht sich
      // immer auf das GEWAEHLTE Modell (settings.builtinModel), nicht auf den Default.
      name: t("settings.model.name", activeModel?.label ?? activeId, activeModel ? formatBytes(sumBytes(this.modelFiles(activeModel.id))) : ""),
      desc: t("settings.model.desc", activeModel?.attribution ?? "", activeModel?.license.name ?? ""),
      render: (setting) => this.renderModel(setting),
    };
    // Modell-Dropdown steht VOR modelRow (Brief Step 3): der Wechsel darunter zeigt sofort
    // die Download-/Loeschen-Zeile des NEU gewaehlten Modells.
    const builtinModelRow: SettingDefinitionItem<keyof LigSettings> = {
      name: t("settings.builtinModel.name"),
      desc: t("settings.builtinModel.desc"),
      control: {
        type: "dropdown",
        key: "builtinModel",
        options: Object.fromEntries(
          (Object.keys(BUILTIN_MODELS) as BuiltinModelId[]).map((id) => [id, BUILTIN_MODELS[id].label]),
        ),
      },
    };
    const showModelPickerRow: SettingDefinitionItem<keyof LigSettings> = {
      name: t("settings.showModelPicker.name"),
      desc: t("settings.showModelPicker.desc"),
      control: { type: "toggle", key: "showModelPicker" },
    };
    // Name und Beschreibung nach Modus: es ist DASSELBE Feld (`settings.endpoint`), aber im
    // comfy-Modus eine andere Software mit einem anderen Standard-Port. Die A1111-Fassung
    // dort stehen zu lassen, schickte den ComfyUI-Nutzer zu Draw Things — und verschwieg,
    // dass ein aus dem Server-Modus uebernommener Endpunkt hier stehenbleibt und antwortet,
    // ohne ComfyUIs API zu bedienen.
    const serverRow: SettingDefinitionItem<keyof LigSettings> = {
      name: mode === "comfy" ? t("settings.comfyServer.name") : t("settings.server.name"),
      desc: mode === "comfy" ? t("settings.comfyServer.desc") : t("settings.server.desc"),
      render: (setting) => this.renderServer(setting),
    };
    // Picker-Knopf + Textfeld teilen sich eine Zeile — als Control nicht abbildbar, deshalb
    // ein render-Hatch wie serverRow.
    const workflowRow: SettingDefinitionItem<keyof LigSettings> = {
      name: t("settings.workflow.name"),
      desc: t("settings.workflow.desc"),
      render: (setting) => this.renderWorkflow(setting),
    };
    const freeRow: SettingDefinitionItem<keyof LigSettings> = {
      name: t("settings.comfyFree.name"),
      desc: t("settings.comfyFree.desc"),
      control: { type: "toggle", key: "comfyFreeAfterRun" },
    };
    // Image Playground (seit Welle 13): kein Endpunkt, kein Server — nur ein
    // Kurzbefehl-Name. Die Beschreibung nennt die Ehrlichkeits-Grenzen ausdruecklich
    // (Auftrag C): stilisierte Ausgaben, keine Fotorealistik, keine Negativ-Prompts/Maße,
    // kein img2img — die Settings-Zeile ist der Ort, an dem ein Nutzer das VOR dem ersten
    // Lauf erfaehrt, nicht erst am Fehlschlag.
    // Name des Kurzbefehls: Kit-Zeile (K2, Name ohne Zeitlimit); die Beschreibung bleibt die eigene mit den Grenzen.
    const playgroundRow: SettingDefinitionItem = shortcutNameDefinition({
      key: "playgroundShortcutName",
      defaultName: DEFAULT_SETTINGS.playgroundShortcutName,
      desc: t("settings.playground.desc"),
      lang: getLang(),
    });
    return [
      {
        kind: "fach",
        name: t("settings.engine.heading"),
        desc: t("settings.areaEngineDesc"),
        // Spec E4: Warnzeichen nur, wo Endpunkt oder Modell fehlt. Bei der eingebauten Engine ist das Modell, was fehlen kann.
        status: () => (this.modelMissing() ? "warning" : null),
        displayValue: () => (this.modelMissing() ? t("settings.gap.model") : ""),
        items: [
          {
            name: t("settings.engine.name"),
            // Modellneutral: diese Zeile beschreibt den ENGINE-Modus
            // (eingebaut vs. Server), nicht ein bestimmtes Modell — Groesse/Name des
            // aktiven Modells stehen bereits in modelRow direkt darunter. Vorher hardcodiert
            // auf SD-Turbo/dessen Groesse: mit SDXL-Turbo gewaehlt widersprach diese Zeile
            // der Zeile direkt darunter.
            desc: t("settings.engine.desc"),
            control: {
              type: "dropdown",
              key: "engine",
              options: {
                builtin: t("settings.engine.builtin"),
                server: t("settings.engine.server"),
                comfy: t("settings.engine.comfy"),
                playground: t("settings.engine.playground"),
              },
            },
          },
          ...(builtin ? [builtinModelRow, showModelPickerRow, modelRow] : []),
        ],
      },
      {
        // Endpunkt der Server-Modi und Name des Kurzbefehls im Playground-Modus; die eingebaute Engine hat keine Verbindung.
        kind: "connection",
        status: () => (this.endpointMissing() ? "warning" : null),
        displayValue: () => (this.endpointMissing() ? t("settings.gap.endpoint") : ""),
        items: mode === "comfy" || mode === "server" ? [serverRow] : mode === "playground" ? [playgroundRow] : [],
      },
      {
        kind: "storage",
        items: [
          {
            name: t("settings.output.folder"),
            desc: t("settings.output.folderDesc"),
            control: { type: "folder", key: "outputFolder" },
          },
          {
            name: t("settings.noteFolder"),
            desc: t("settings.noteFolderDesc"),
            control: { type: "folder", key: "noteFolder" },
          },
          ...(mode === "comfy" ? [workflowRow, freeRow] : []),
        ],
      },
      {
        kind: "fach",
        name: t("settings.output.heading"),
        desc: t("settings.areaOutputDesc"),
        items: [
          {
            name: t("settings.createMode"),
            desc: t("settings.createModeDesc"),
            control: {
              type: "dropdown",
              key: "createMode",
              options: { image: t("settings.createModeImage"), note: t("settings.createModeNote") },
            },
          },
          {
            name: t("settings.defaultSteps"),
            desc: t("settings.defaultStepsDesc"),
            // Zahlenfeld statt Schieber (UI-STANDARD §8: über etwa 20 Stufen).
            control: { type: "number", key: "defaultSteps", min: STEPS.min, max: STEPS.max, step: 1, defaultValue: STEPS.default },
          },
        ],
      },
      {
        kind: "fach",
        name: t("settings.presets.heading"),
        desc: t("settings.areaPresetsDesc"),
        items: [explainRow(t("settings.presets.desc")), this.presetList()],
      },
      {
        kind: "advanced",
        items: [
          {
            name: t("settings.assetBaseUrl.name"),
            desc: t("settings.assetBaseUrl.desc"),
            control: { type: "text", key: "assetBaseUrl", placeholder: DEFAULT_ASSET_BASE_URL },
          },
          {
            // Legacy-Cache-Hinweis: Bestandsinstallationen können noch ~2,5 GB alte
            // SD-Turbo-Gewichte (0.x, In-Process-Engine) im Cache-API-Speicher haben. Der Check
            // ist asynchron, deshalb entscheidet ein Prädikat über die Sichtbarkeit statt eines
            // nachträglichen Anhängens ans DOM — ausgewertet in beiden Renderpfaden.
            name: t("settings.legacy.delete"),
            visible: () => this.legacyCache === true,
            render: (setting) => this.renderLegacyCache(setting),
          },
        ],
      },
    ];
  }

  private modelMissing(): boolean {
    return this.host.settings.engine === "builtin" && this.host.getEngineState().kind === "not-downloaded";
  }

  /** Nur die Server-Modi haben einen Endpunkt. Ein Modell wählt das Plugin dort nie, deshalb zählt nur die Lücke „endpoint“. */
  private endpointMissing(): boolean {
    const mode = this.host.settings.engine;
    if (mode !== "server" && mode !== "comfy") return false;
    return connectionGap(this.app, localImageEndpoints(this.host.settings.endpoint), this.host.endpointResolution(mode)) === "endpoint";
  }

  /** Die Stil-Chips (K6): eine Zeile je Stil, Bearbeiten im Fenster (Beschriftung und Prompt-Text), Ordnen und Löschen mit Nachfrage. */
  private presetList(): SettingDefinitionItem {
    return namedListSettingDefinition<StylePreset>({
      app: this.app,
      items: () => this.host.settings.presets,
      // Immutabel ersetzen: mergeSettings klont Arrays nur flach, die Objekte können noch DEFAULT_PRESETS sein. Scheitert das Speichern, meldet der Baustein den Grund.
      onChange: async (next) => {
        this.host.settings.presets = next;
        await this.host.saveSettings();
        this.host.refreshViews();
      },
      update: () => refreshSettingsTab(this),
      name: (p) => p.label,
      summary: (p) => p.suffix,
      idOf: (p) => p.id,
      createItem: () => ({ id: crypto.randomUUID(), label: "", suffix: "" }),
      fields: [
        { type: "text", key: "label", label: t("settings.presets.label"), required: true },
        { type: "text", key: "suffix", label: t("settings.presets.suffix"), required: true, wide: true },
      ],
      lang: getLang(),
    });
  }

  getControlValue(key: string): unknown {
    return (this.host.settings as unknown as Record<string, unknown>)[key];
  }

  async setControlValue(key: string, value: unknown): Promise<void> {
    // Immer durch validateSettings: das ist die einzige Stelle, die Müllwerte abfängt. Der
    // deklarative Host validiert nur den Typ, nicht unsere Grenzen (Steps 1..50, createMode).
    // Der trim() davor war früher pro Feld in den onChange-Handlern verstreut — ohne ihn
    // landet ein versehentliches Leerzeichen im Endpunkt oder im Ordnerpfad.
    const clean = typeof value === "string" ? value.trim() : value;
    if (key === "engine") {
      // Moduswechsel hat Seiteneffekte (GPU-Sessions frei, Server prüfen) — über das Plugin.
      // Während einer Generierung lehnt es ab (Notice); update() stellt den Dropdown zurück.
      // VIER moegliche Werte seit dem Playground-Backend (`.claude/rules/modi-und-main.md` "Ein neuer Backend-Modus
      // faellt an rund einem Dutzend Stellen in den else-Zweig" — gilt fuer jeden weiteren
      // Wert genauso): eine Ternaerkette, die einen Wert nicht kennt, schaltet ihn hier
      // still auf "builtin" zurueck — kein Fehler, keine Notice, das Dropdown springt um.
      const next: EngineChoice =
        clean === "server" ? "server" : clean === "comfy" ? "comfy" : clean === "playground" ? "playground" : "builtin";
      await this.host.setEngine(next);
      this.update();
      return;
    }
    if (key === "builtinModel") {
      // Muss ueber onChange laufen (Brief-Warnung): Obsidian 1.13 cacht getSettingDefinitions()
      // und wertet Praedikate nicht neu aus — ohne den Wechsel HIER zu setzen bliebe die
      // Download-/Loeschen-Zeile darunter beim alten Modell stehen.
      // isBuiltinModelId statt `as BuiltinModelId` (statt Cast): der
      // "engine"-Zweig zwei Zeilen darueber engt echt ein (`=== "server" ? "server" : "builtin"`)
      // — dieser Zweig tat es nicht. Das Dropdown-Options-Objekt lieferte bisher immer einen
      // gueltigen Wert, aber `setControlValue` ist ueber `getControlValue`/den deklarativen Host
      // generisch erreichbar; ein ungeprueftes `as` haette einen Muellwert klaglos in
      // settings.builtinModel und damit in data.json geschrieben — `modelById()` liefert dafuer
      // beim naechsten Laden `undefined` statt eines Modells.
      if (!isBuiltinModelId(clean)) return;
      await this.host.setBuiltinModel(clean);
      this.update(); // Download-/Loeschen-Zeile zeigt jetzt ein anderes Modell
      return;
    }
    const before = this.host.settings;
    this.host.settings = validateSettings(DEFAULT_SETTINGS, { ...before, [key]: clean }, SETTINGS_SCHEMA);
    // Die Spiegel-URL ist eine Ziel-Erlaubnis (nur https oder lokales http): ein abgelehnter Wert fällt still auf den Default zurück,
    // das Feld würde den getippten Text weiter zeigen. Deshalb sagen und das Feld zurückstellen.
    const rejected = key === "assetBaseUrl" && clean !== "" && this.host.settings.assetBaseUrl !== clean;
    if (rejected) {
      this.host.settings = { ...this.host.settings, assetBaseUrl: before.assetBaseUrl };
      new Notice(t("settings.assetBaseUrl.rejected"));
    }
    // Ein Zahlenfeld liefert auch Ungültiges (2.5): der alte Stand bleibt, statt auf den Default zu fallen. Gemessen an Obsidian 1.15.1:
    // Werte außerhalb min/max reicht Obsidian nicht durch, ein geleertes Feld liefert den defaultValue.
    // Ohne Meldung und ohne Neuzeichnen, der Nutzer tippt gerade.
    if (key === "defaultSteps" && this.host.settings.defaultSteps !== clean) {
      this.host.settings = { ...this.host.settings, defaultSteps: before.defaultSteps };
    }
    await this.host.saveSettings();
    if (rejected) this.update();
  }

  // ── render-Hatches ───────────────────────────────────────────────────────

  /** Modell-Zeile (Kit `model-row`, §8 „Modellzeile“): Name mit Größe, Lizenz-Link in der Beschreibung, Status mit Symbol und
   *  Wort, Fortschritt und die Knöpfe des Zustands. Die Zeile liest den Zustand über den Port bei jedem `update()` frisch. */
  private renderModel(setting: Setting): void {
    this.ensureLegacyChecked();
    const id = this.host.settings.builtinModel;
    const model = modelById(id);
    const kind = this.host.getEngineState().kind;
    this.renderedEngineKind = kind;
    const size = formatBytes(sumBytes(this.modelFiles(id)));
    // Die Zeile baut ihr eigenes `Setting`; die Hatch-Zeile des Hosts wird deshalb zum leeren Block.
    this.modelRow = buildModelRow(settingBodyHost(setting), {
      app: this.app,
      name: t("settings.model.name", model.label, size),
      desc: (el) => {
        el.createSpan({ text: t("settings.model.desc", model.attribution, model.license.name) });
        el.createEl("br");
        el.createEl("a", { text: model.license.name, href: model.license.url });
      },
      confirmMessage: t("settings.model.removeConfirm", size),
      strings: {
        lang: getLang(),
        download: () => t("settings.model.download"),
        abort: t("settings.model.cancel"),
        remove: t("settings.model.remove"),
        cancel: t("modal.cancel"),
        // Beim Laden, Prüfen der Grafikkarte und Prüfen der Dateien steht ein eigenes Wort neben dem Fortschrittstext.
        ...(kind === "gpu-checking" || kind === "verifying" ? { statusLoading: t("settings.model.checking") } : {}),
      },
      port: {
        state: () => engineRowState(this.host.getEngineState(), this.host.isBusy()),
        download: () => void this.host.startDownload(),
        abort: () => this.host.cancelDownload(),
        remove: async () => {
          if (await this.host.removeModel(this.host.settings.builtinModel)) new Notice(t("settings.model.removed"));
        },
      },
    });
  }

  /** Endpunkt-Zeile: mit installiertem LLM Endpoint Manager der Kit-Baustein
   *  (buildEndpointSourceSection, Capability "image", eigene ROLLE je Modus — Entscheidung
   *  Johannes 2026-09-17: zwei Rollen am selben Manager statt zwei Settings-Felder); ohne
   *  Manager und ohne gespeicherte Wahl exakt das bisherige Textfeld + Test-Knopf
   *  (renderServerFallback). Mit gespeicherter Wahl und ohne Manager zeigt der Baustein, warum
   *  nichts gesendet wird, samt Knopf zum Verwerfen; das Textfeld steht dann als eigene Zeile
   *  darunter (`renderLocalList`), weil `settingBodyHost` die aeussere Zeile leert. */
  private renderServer(setting: Setting): void {
    const role: EndpointRole = this.host.settings.engine === "comfy" ? "comfy" : "server";
    const choice = (): LigSettings["serverEndpointChoice"] => (role === "comfy" ? this.host.settings.comfyEndpointChoice : this.host.settings.serverEndpointChoice);
    if (!findEndpointManager(this.app) && !choice().endpointId) {
      this.renderServerFallback(setting);
      return;
    }
    const { choiceNoManager, discardChoice, managerWaits } = resolveLlmConnectionStrings({ lang: getLang() }).endpointSource;
    const strings: EndpointSourceBaseStrings = {
      managed: t("settings.endpointSource.managed"),
      managedDesc: role === "comfy" ? t("settings.endpointSource.managedDescComfy") : t("settings.endpointSource.managedDescServer"),
      openManager: t("settings.endpointSource.openManager"),
      pickEndpoint: t("settings.endpointSource.pickEndpoint"),
      automatic: t("settings.endpointSource.automatic"),
      choiceGone: t("settings.endpointSource.choiceGone"),
      importLocal: t("settings.endpointSource.importLocal"),
      imported: (r) => t("settings.endpointSource.imported", r.added.length, r.merged.length),
      importFailed: t("settings.endpointSource.importFailed"),
      saveFailed: t("settings.endpointSource.saveFailed"),
      choiceNoManager,
      discardChoice,
      managerWaits,
    };
    // settingBodyHost, NICHT setting.settingEl: die Kit-Sektion haengt mehrere eigene
    // `.setting-item`-Zeilen ein — in setting.settingEl (selbst ein `.setting-item`, per
    // CSS ein Flex-Container fuer Name/Control) liefen sie nebeneinander statt
    // untereinander (Regel 12: am Screenshot gefunden, nicht am DOM-Smoke).
    const host = settingBodyHost(setting);
    buildEndpointSourceSection({
      app: this.app,
      containerEl: host,
      capability: "image",
      modelRow: false,
      caller: `local-image-generator/${role}`,
      strictChoice: true,
      choice,
      setChoice: async (c) => {
        if (role === "comfy") this.host.settings.comfyEndpointChoice = c;
        else this.host.settings.serverEndpointChoice = c;
        await this.host.saveSettings();
        // Erst die neue Auflösung sagt, ob der gewählte Endpunkt etwas liefert — danach die Warnzeile nachziehen.
        void this.host.checkServer().then(() => refreshSettingsTab(this));
      },
      local: () => localImageEndpoints(this.host.settings.endpoint),
      strings,
      renderLocalList: () => this.renderServerFallback(
        new Setting(host)
          .setName(t(role === "comfy" ? "settings.comfyServer.name" : "settings.server.name"))
          .setDesc(t(role === "comfy" ? "settings.comfyServer.desc" : "settings.server.desc")),
      ),
      rerender: () => this.update(),
    });
    // Keine Modell-Zeile (`modelRow: false` oben): "Der Server bestimmt das Modell ... es waehlt
    // nie ein Modell aus" (AGENTS.md, Keine-Attrappen-Linie) — resolveEndpointFor() in main.ts
    // verwirft EndpointSourceResult.model vollstaendig, eine gewaehlte Zeile haette also KEINE
    // Wirkung. Vor kit 0.59.0 hat ein DOM-Workaround die Zeile nachtraeglich entfernt.
  }

  /** Bestandsverhalten ohne Manager: Endpunkt-Textfeld und Test-Knopf teilen sich eine Zeile
   *  — als Control nicht abbildbar. */
  private renderServerFallback(setting: Setting): void {
    // Echtes Render-Signal: den Legacy-Check hier anstoßen und nicht in
    // getSettingDefinitions(), das ab 1.13 auch für den bloßen Suchindex aufgerufen wird.
    this.ensureLegacyChecked();

    setting
      .addText((tf) => {
        // Der Platzhalter nennt den Port des GEWAEHLTEN Modus — ComfyUI hoert standardmaessig
        // auf 8188 (die Desktop-App auf 8000), A1111/Draw Things auf 7860. Dasselbe Feld, zwei Erwartungen: ein
        // 7860-Platzhalter im comfy-Modus ist die erste falsche Fährte.
        tf.setPlaceholder(this.host.settings.engine === "comfy" ? "http://127.0.0.1:8188" : "http://127.0.0.1:7860");
        tf.setValue(this.host.settings.endpoint).onChange(async (v) => {
          await this.setControlValue("endpoint", v);
          void this.host.checkServer();
        });
      })
      .addButton((b) =>
        b.setButtonText(t("settings.server.test")).onClick(async () => {
          const result = await this.host.checkServer();
          if (result.kind === "ok") new Notice(t("notice.serverOk", result.modelName ?? "–"));
          else new Notice((result.kind === "unconfigured" ? result.why : undefined) ?? t("notice.serverFail"));
        }),
      );
  }

  /** Workflow-Ordner (Textfeld mit Ordner-Vorschlaegen) und darunter je Datei ihre Rolle oder der Grund, warum sie
   *  nicht benutzbar ist. Nach jedem Speichern liest `loadComfyLibrary()` den Ordner neu, danach zeichnet sich der Tab
   *  neu, damit die Liste den frischen Stand zeigt. */
  private renderWorkflow(setting: Setting): void {
    // Block-Container zuerst: `settingBodyHost` leert die Zeile samt Name, Beschreibung und Steuerelementen. Das Feld
    // bekommt deshalb eine eigene Zeile darin (bis 0.24.0 stand es davor und war nie zu sehen).
    const host = settingBodyHost(setting);
    new Setting(host)
      .setName(t("settings.workflow.name"))
      .setDesc(t("settings.workflow.desc"))
      .addText((tf) => {
        tf.setPlaceholder(t("settings.workflow.placeholder"));
        tf.setValue(this.host.settings.comfyWorkflowFolder);
        new FolderSuggest(this.app, tf.inputEl);
        // Beim Tippen nur speichern und neu lesen; neu gezeichnet wird erst beim Verlassen des Feldes. Ein Neuzeichnen je
        // Tastendruck baute das Eingabefeld neu, und der Fokus waere nach dem ersten Zeichen weg.
        const gezeichnet = this.host.settings.comfyWorkflowFolder;
        tf.onChange(async (v) => {
          await this.setControlValue("comfyWorkflowFolder", v.trim());
          await this.host.loadComfyLibrary();
        });
        tf.inputEl.addEventListener("blur", () => {
          if (this.host.settings.comfyWorkflowFolder !== gezeichnet) this.update();
        });
      });
    const lib = this.host.comfyLibrary();
    if (lib.kind === "missing") {
      host.createEl("p", { text: t("status.workflowFolderMissing", lib.folder), cls: "setting-item-description mod-warning" });
      return;
    }
    if (lib.kind !== "ok") return;
    if (lib.entries.length === 0) {
      host.createEl("p", { text: t("settings.workflow.empty"), cls: "setting-item-description" });
      return;
    }
    const list = host.createEl("ul", { cls: "lig-workflow-list" });
    for (const e of lib.entries) {
      const li = list.createEl("li");
      li.createSpan({ text: e.file, cls: "lig-workflow-file" });
      const c = extendedClassified(e);
      if (c.role === null) {
        li.createSpan({ text: ` — ${t("settings.workflow.rejected", workflowProblemText(c.error))}`, cls: "lig-workflow-problem mod-warning" });
      } else {
        li.createSpan({ text: ` — ${t(`workflow.role.${c.role}`)}`, cls: "lig-workflow-role" });
        if (c.role === "upscale" && c.slots.prescale === null) {
          li.createSpan({ text: ` (${t("workflow.noPrescale")})`, cls: "lig-workflow-problem mod-warning" });
        }
      }
    }
  }

  private renderLegacyCache(setting: Setting): void {
    setting.addButton((b) => {
      b.setButtonText(t("settings.legacy.delete"));
      // Nicht setWarning(): ab Obsidian 1.13 deprecated und im Store-Review angemahnt.
      // setDestructive() gibt es erst ab 1.13 — applyDestructive prüft zur Laufzeit und
      // fällt darunter auf die native mod-warning-Klasse zurück.
      applyDestructive(b);
      b.onClick(async () => {
        b.setDisabled(true);
        await deleteLegacyCache();
        new Notice(t("settings.legacy.done"));
        // Nicht settingEl.remove(): der Zustand gehört ins Prädikat, sonst kommt die Zeile
        // beim nächsten Rebuild (Preset-Add, Settings-Suche) wieder.
        this.legacyCache = false;
        this.update();
      });
    });
  }

  /** Alle Dateien EINES Modells inkl. Runtime-WASM — dieselbe Zusammensetzung wie main.ts'
   *  private activeFiles(), hier fuer ein beliebiges (nicht nur das aktive) Modell, weil der
   *  Settings-Tab die Groesse in Name/Beschreibung UND im Loesch-Bestaetigungstext braucht. */
  private modelFiles(id: BuiltinModelId): AssetFile[] {
    return filesFor(id);
  }

  /** Einmal pro Tab-Öffnen prüfen, ob alte Gewichte im Cache-API-Speicher liegen. hide()
   *  setzt das Ergebnis zurück, damit ein späteres Öffnen erneut misst. */
  private ensureLegacyChecked(): void {
    if (this.legacyCache !== null) return;
    this.legacyCache = false;
    void hasLegacyCache().then((found) => {
      if (!found) return;
      this.legacyCache = true;
      this.update();
    });
  }

  hide(): void {
    this.legacyCache = null;
    this.modelRow = null;
    this.renderedEngineKind = null;
    this.renderedMode = null;
    super.hide();
  }
}

/** Eine Erklärzeile ohne Eingabefeld. `name` ist Pflicht, auch leer: Obsidians Suchindex ruft `name.toLowerCase()` auf jeder Zeile; ohne ihn
 *  warf JEDE Einstellungssuche, auch nach Kern-Einstellungen. Und ohne `render` zeichnet Obsidian die Zeile nicht (beides gemessen 1.15.1). */
function explainRow(desc: string): SettingDefinitionItem {
  return { name: "", desc, searchable: false, render: (setting) => { setting.setName("").setDesc(desc); } };
}

/** Zustand der eingebauten Engine als Zustand der Kit-Zeile; der Text daneben ist derselbe wie in der Panel-Statuszeile. */
function engineRowState(st: EngineState, busy: boolean): ModelRowState {
  switch (st.kind) {
    case "gpu-checking": return { phase: "loading", cancellable: false, detail: t("status.gpuChecking") };
    case "gpu-missing": return { phase: "unavailable", message: st.reason === "no-webgpu" ? t("status.gpuMissing.noWebgpu") : t("status.gpuMissing.noF16") };
    case "not-downloaded": return { phase: "missing" };
    case "downloading": return {
      phase: "loading", done: st.received, total: st.total,
      detail: t("settings.model.progress", st.file, formatBytes(st.received), formatBytes(st.total), String(st.fileIndex), String(st.fileCount)),
    };
    case "verifying": return { phase: "loading", detail: t("status.verifying", st.file) };
    // Während einer Generierung ist „Entfernen“ gesperrt: die GPU-Sessions sind in Gebrauch.
    case "ready": return { phase: "ready", removeBlocked: busy ? t("notice.busy") : undefined };
    case "error": return { phase: "error", message: t("status.error", st.message), hasFiles: true, removeBlocked: busy ? t("notice.busy") : undefined };
  }
}
