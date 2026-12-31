// vendored from obsidian-kit@0.174.0, src/apps/local-image-generator/obsidian/cli.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// The plugin's actions at the Obsidian CLI (`local-image-generator:<name>`), under the contract of the kit (`cli-actions`).
// Nothing here generates an image, loads a model or writes to the vault. All of them but `history-clear` only read;
// `history-clear` empties the history the plugin keeps in its own data. Each action asks the same function the surface asks
// (`api.status()`, `loadComfyLibrary()`, `checkServer()`, `clearHistory()`, the history behind the History tab) and turns
// the result into an answer. The answers are English and do not go through the plugin's i18n.
import type { App } from "obsidian";
import type { LibraryState } from "../../../kit/comfy-library";
import { extendedClassified, type ExtendedWorkflow } from "../../../kit/comfy-extra";
import { HISTORY_LIMIT } from "../core/history";
import type { BuiltinModelId } from "../core/model-manifest";
import type { ImageGenerationApi } from "../core/plugin-api";
import type { HistoryEntry, LigSettings } from "../core/settings";
import type { EngineState, ServerState } from "../core/viewmodel";
import type { CliAction } from "../../../kit-obsidian/cli-actions";
import { findEndpointManager } from "../../../kit-obsidian/endpoint-source";
import { pluginWaits } from "../../../kit-obsidian/plugin-api";
import { LLM_ENDPOINT_MANAGER_PLUGIN_ID, endpointErrorSentence, type EndpointSourceResult } from "../../../kit/endpoint-source";
import type { EndpointRole } from "../core/resolve-endpoint";
import { CliActionError, cliCount, cliNumberParam, cliStateText, type CliOutcome } from "../../../kit/cli-contract";
import { withTimeout } from "../../../kit/timeout";
import type { ComfyTask } from "../core/generation";

/** What the actions need from the plugin. The plugin itself is the host, so every call reads the current state. */
export interface CliHost {
  readonly settings: LigSettings;
  readonly api: Pick<ImageGenerationApi, "status">;
  readonly downloadedModels: BuiltinModelId[];
  isBusy(): boolean;
  getEngineState(): EngineState;
  serverState(): ServerState;
  endpointResolution(role: EndpointRole): EndpointSourceResult | null;
  comfyLibrary(): LibraryState;
  comfyWorkflow(role: ComfyTask): ExtendedWorkflow | null;
  loadComfyLibrary(): Promise<LibraryState>;
  checkServer(): Promise<ServerState>;
  clearHistory(): Promise<void>;
}

const HISTORY_DEFAULT = 10;
/** The longest `check-server` waits, from the first probe of an LLM Endpoint Manager to the answer of the server. */
const CHECK_SERVER_DEADLINE_MS = 240_000;
const ROLES: readonly ComfyTask[] = ["txt2img", "edit", "img2img", "controlnet-canny", "inpaint", "references", "upscale"];


const usesServer = (s: LigSettings): boolean => s.engine === "server" || s.engine === "comfy";

function builtinState(host: CliHost): Record<string, unknown> {
  const engine = host.getEngineState();
  const state: Record<string, unknown> = {
    builtin_model: host.settings.builtinModel,
    builtin_state: engine.kind,
    builtin_downloaded: host.downloadedModels.join(", ") || "none",
  };
  if (engine.kind === "downloading") {
    state.download_file = cliStateText(engine.file);
    state.download_received_bytes = engine.received;
    state.download_total_bytes = engine.total;
    state.download_file_number = engine.fileIndex;
    state.download_file_count = engine.fileCount;
  }
  return state;
}

function comfyState(host: CliHost): Record<string, unknown> {
  const library = host.comfyLibrary();
  const state: Record<string, unknown> = {
    workflow_folder: cliStateText(host.settings.comfyWorkflowFolder),
    workflow_library: library.kind,
    free_after_run: host.settings.comfyFreeAfterRun,
  };
  if (library.kind !== "ok") return state;
  for (const role of ROLES) {
    state[`workflow_${role}`] = cliStateText(host.comfyWorkflow(role)?.file ?? "none");
  }
  state.workflow_files = library.entries.length;
  state.workflow_files_unusable = library.entries.filter((e) => extendedClassified(e).role === null).length;
  return state;
}

/** What `local-image-generator:status` shows: a positive list of settings and switches. No server address, no prompt, no
 *  name of a shortcut, nothing from a note. */
export function cliState(host: CliHost): Record<string, unknown> {
  const s = host.settings;
  const status = host.api.status();
  return {
    engine: status.engine,
    ready: status.ready,
    reason: status.reason ?? "none",
    busy: host.isBusy(),
    server: usesServer(s) ? host.serverState().kind : "not-used",
    ...(s.engine === "builtin" ? builtinState(host) : {}),
    ...(s.engine === "comfy" ? comfyState(host) : {}),
    ...(s.engine === "playground" ? { playground_shortcut_set: s.playgroundShortcutName.trim() !== "" } : {}),
    can_use_template: status.capabilities.initImage,
    can_edit: status.capabilities.edit === true,
    can_upscale: status.capabilities.upscale === true,
    max_steps: status.capabilities.maxSteps,
    default_steps: s.defaultSteps,
    output_folder: cliStateText(s.outputFolder),
    note_folder: cliStateText(s.noteFolder),
    create_mode: s.createMode,
    history_entries: s.history.length,
  };
}

function historyData(e: HistoryEntry): Record<string, unknown> {
  return {
    created: e.created,
    task: e.task ?? "generate",
    prompt: e.prompt,
    negative_prompt: e.negativePrompt,
    seed: e.seed,
    steps: e.steps,
    cfg: e.cfg,
    model: e.model,
    width: e.width,
    height: e.height,
    workflow: e.workflow ?? null,
    source_image: e.initImage,
    crop: e.initCrop,
    denoising: e.denoising,
  };
}

function listHistory(host: CliHost, values: Readonly<Record<string, string>>): CliOutcome {
  const limit = cliNumberParam(values, "limit", { fallback: HISTORY_DEFAULT, min: 1, max: HISTORY_LIMIT, whole: true });
  const all = host.settings.history;
  const shown = all.slice(0, limit);
  return {
    summary: all.length === 0
      ? "The history is empty."
      : `${shown.length} of ${cliCount(all.length, "history entry", "history entries")}, newest first.`,
    details: shown.map((e, i) => `${i + 1}. ${e.created} seed ${e.seed}, ${e.width}x${e.height}, ${cliStateText(e.model)}: ${cliStateText(e.prompt)}`),
    effect: "none",
    data: { total: all.length, limit, entries: shown.map(historyData) },
  };
}

async function clearHistory(host: CliHost, preview: boolean): Promise<CliOutcome> {
  const entries = host.settings.history.length;
  const data = { entries };
  if (entries === 0) return { summary: "The history is already empty.", effect: "unchanged", data };
  if (!preview) await host.clearHistory();
  return { summary: `${preview ? "Would clear" : "Cleared"} ${cliCount(entries, "history entry", "history entries")}.`, effect: "deleted", data };
}

async function listWorkflows(host: CliHost): Promise<CliOutcome> {
  const library = await host.loadComfyLibrary();
  if (library.kind === "unconfigured") {
    throw new CliActionError("refused", "no workflow folder is set", 'Set "Workflow folder" in the settings of the plugin (ComfyUI engine).');
  }
  if (library.kind === "missing") {
    throw new CliActionError("not-found", `the workflow folder ${cliStateText(library.folder)} is not in the vault`, "Create the folder or choose another one in the settings of the plugin.");
  }
  const files = library.entries.map((e) => {
    const c = extendedClassified(e);
    return {
      file: e.file,
      path: e.path,
      role: c.role,
      selected: c.role !== null && host.comfyWorkflow(c.role)?.file === e.file,
      problem: c.role === null ? c.error : null,
    };
  });
  const usable = files.filter((f) => f.role !== null).length;
  return {
    summary: `${cliCount(files.length, "workflow file")} in ${cliStateText(library.folder)}, ${usable} usable.`,
    details: files.map((f) => (f.problem === null ? `${f.file}: ${f.role}${f.selected ? " (in use)" : ""}` : `${f.file}: not usable (${f.problem.kind})`)),
    effect: "none",
    data: { folder: library.folder, usable, files },
  };
}

/** `checkServer()` came back without an address. An endpoint chosen in the plugin gives nothing: no other one steps in, not even
 *  the address of the setting. Otherwise, without the LLM Endpoint Manager the setting is empty; with it the
 *  manager may well hold addresses and have found none it could use, and the answer has to say which of the two it was. */
function withoutAddress(app: App, host: CliHost): CliOutcome {
  const { engine } = host.settings;
  const manager = findEndpointManager(app);
  const role: EndpointRole = engine === "comfy" ? "comfy" : "server";
  const choice = role === "comfy" ? host.settings.comfyEndpointChoice : host.settings.serverEndpointChoice;
  if (choice.endpointId) {
    const reason = host.endpointResolution(role)?.reason ?? null;
    const why = manager === null
      ? "the chosen endpoint belongs to the LLM Endpoint Manager, which is not active"
      : (endpointErrorSentence(reason ?? undefined, "image") ?? "the chosen endpoint cannot be used");
    return { summary: `Nothing would be sent: ${why}.`, effect: "none", data: { engine, reachable: false, model: null, reason } };
  }
  if (manager === null) {
    throw new CliActionError("refused", "no server address is set", "Set the endpoint in the settings of the plugin.");
  }
  if (pluginWaits(app, LLM_ENDPOINT_MANAGER_PLUGIN_ID)) {
    throw new CliActionError("refused", "the LLM Endpoint Manager is turned on, but its settings file cannot be read", "Obsidian shows a notice about it. The command “Check settings file” of that plugin shows it again.");
  }
  const listed = manager.list({ capability: "image" });
  const enabled = listed.filter((e) => e.enabled).length;
  if (listed.length === 0) {
    throw new CliActionError("refused", "the LLM Endpoint Manager has no endpoint for images", "Add one there, or give an existing one the capability for images.");
  }
  if (enabled === 0) {
    throw new CliActionError("refused", `every image endpoint of the LLM Endpoint Manager is switched off (${listed.length})`, "Switch one on there.");
  }
  return {
    summary: `No image server could be used: of ${cliCount(enabled, "enabled image endpoint")} of the LLM Endpoint Manager none answered, or its key is missing.`,
    effect: "none",
    data: { engine, reachable: false, model: null, enabled_endpoints: enabled },
  };
}

async function testServer(app: App, host: CliHost): Promise<CliOutcome> {
  const engine = host.settings.engine;
  if (!usesServer(host.settings)) {
    throw new CliActionError("refused", `the engine "${engine}" has no server to test`, 'Choose the engine "Server" or "ComfyUI" in the settings of the plugin.');
  }
  // The request itself gives up after a few seconds, but an LLM Endpoint Manager probes its endpoints one after another first.
  const raced = await withTimeout(host.checkServer(), CHECK_SERVER_DEADLINE_MS, window);
  if (raced.timedOut) {
    throw new CliActionError("failed", `the test did not come to an end within ${CHECK_SERVER_DEADLINE_MS / 1000} seconds`, "Look at the image endpoints in the LLM Endpoint Manager.");
  }
  const server = raced.value;
  if (server.kind === "unconfigured") return withoutAddress(app, host);
  if (server.kind === "checking") throw new CliActionError("failed", "the test did not come to an end");
  const reachable = server.kind === "ok";
  const model = server.kind === "ok" ? server.modelName : null;
  const name = engine === "comfy" ? "ComfyUI server" : "image server";
  return {
    summary: reachable
      ? `The ${name} answered${model === null ? "" : `; model: ${cliStateText(model)}`}.`
      : `The ${name} did not answer.`,
    effect: "none",
    data: { engine, reachable, model },
  };
}

/** The actions of this plugin, besides `status`. */
export function imageCliActions(host: CliHost): CliAction[] {
  return [
    {
      name: "history",
      description: "List the recipes of the generation history (prompt, seed, size, model), newest first.",
      writes: false,
      params: [{ name: "limit", value: "<n>", description: `How many entries, 1 to ${HISTORY_LIMIT} (default ${HISTORY_DEFAULT}).` }],
      run: (call) => listHistory(host, call.values),
    },
    {
      name: "workflows",
      description: "Read the ComfyUI workflow folder of the settings and name each file's role (generate, edit, variation, sketch, inpaint, references, upscale) or why it cannot be used.",
      writes: false,
      run: () => listWorkflows(host),
    },
    {
      name: "check-server",
      description: 'Ask the configured image server or ComfyUI server whether it answers, as "Test connection" does. Generates nothing.',
      writes: false,
      run: (call) => testServer(call.app, host),
    },
    {
      name: "history-clear",
      description: 'Delete every entry of the generation history, like "Clear all" on the History tab. Images and notes in the vault stay. It cannot be undone. Needs the switch delete.',
      writes: true,
      dryRun: true,
      stateOnly: true,
      confirm: "delete",
      preview: () => clearHistory(host, true),
      run: () => clearHistory(host, false),
    },
  ];
}
