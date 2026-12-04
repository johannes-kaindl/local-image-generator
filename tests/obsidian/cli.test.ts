// The plugin's commands at the Obsidian CLI, wired through the real `onload` against the kit mock (`runCli` stands in for the
// CLI). Vault, prompts and server answers are invented; the cache and the network are stubbed. What only the real CLI can
// show is not claimed here.
// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

const net = vi.hoisted(() => ({ calls: [] as string[], answer: null as null | { status: number; json: unknown } }));

vi.mock("obsidian", async () => {
  const mock = await import("../vendor/kit/obsidian-mock");
  return {
    ...mock,
    requestUrl: async ({ url }: { url: string }) => {
      net.calls.push(url);
      if (net.answer === null) throw new Error("connection refused");
      return { status: net.answer.status, json: net.answer.json };
    },
  };
});

import { TFile, TFolder, makeFakeApp, runCli } from "../vendor/kit/obsidian-mock";
import LocalImageGeneratorPlugin from "../../src/main";
import { DEFAULT_SETTINGS, type HistoryEntry, type LigSettings } from "../../src/core/settings";
import { validateCliEnvelope, validateCliStatus } from "../../src/vendor/kit/cli-contract";

const ID = "local-image-generator";
const COMMANDS = ["status", "history", "workflows", "check-server"].map((a) => `${ID}:${a}`);
const UPSCALE = JSON.stringify({
  "1": { class_type: "LoadImage", inputs: { image: "in.png" } },
  "2": { class_type: "UpscaleModelLoader", inputs: { model_name: "x.pth" } },
  "3": { class_type: "ImageUpscaleWithModel", inputs: { upscale_model: ["2", 0], image: ["1", 0] } },
  "4": { class_type: "SaveImage", inputs: { images: ["3", 0], filename_prefix: "p" } },
});

function entry(n: number, extra: Partial<HistoryEntry> = {}): HistoryEntry {
  return {
    prompt: `invented prompt ${n}\nsecond line`, negativePrompt: "", seed: n, steps: 4, cfg: null, model: "sd-turbo", width: 512, height: 512,
    created: `2026-01-0${n}T10:00:00`, denoising: null, initImage: null, initCrop: null, ...extra,
  };
}

/** An invented vault with one workflow folder; every way of writing is recorded in `writes`. */
function vault() {
  const app = makeFakeApp();
  const writes: string[] = [];
  const folder = new TFolder("flows");
  const contents: Record<string, string> = { "flows/big.api.json": UPSCALE, "flows/broken.json": "{" };
  folder.children = Object.keys(contents).map((p) => new TFile(p));
  app.vault.getAbstractFileByPath = (p: string) => (p === "flows" ? folder : null);
  app.vault.cachedRead = async (f: TFile) => contents[f.path] ?? "";
  for (const name of ["create", "createBinary", "createFolder", "modify", "delete", "trash", "rename", "process", "append"]) {
    app.vault[name] = async () => { writes.push(name); };
  }
  return { app, writes };
}

async function load(settings: Partial<LigSettings> = {}, manager?: unknown) {
  const { app, writes } = vault();
  if (manager !== undefined) app.plugins = { plugins: { "llm-endpoint-manager": { api: manager } }, enabledPlugins: new Set(["llm-endpoint-manager"]) };
  const Ctor = LocalImageGeneratorPlugin as unknown as new (app: unknown, manifest: unknown) => LocalImageGeneratorPlugin;
  const plugin = new Ctor(app, { id: ID, name: "Local Image Generator", version: "9.9.9" });
  const saved: unknown[] = [];
  const stored = { ...DEFAULT_SETTINGS, engine: "server", endpoint: "http://127.0.0.1:9", ...settings };
  plugin.loadData = async () => stored;
  plugin.saveData = async (d: unknown) => { saved.push(d); };
  await plugin.onload();
  net.calls.length = 0;
  return { plugin, writes, saved };
}

async function json(plugin: unknown, action: string, params: Record<string, string> = {}) {
  const env = JSON.parse(await runCli(plugin, `${ID}:${action}`, { format: "json", ...params })) as Record<string, any>;
  expect(validateCliEnvelope(env)).toEqual([]);
  return env;
}

beforeEach(() => {
  net.calls.length = 0;
  net.answer = { status: 200, json: { sd_model_checkpoint: "invented-checkpoint" } };
  // The Cache API does not exist in the test environment: an empty one, so that onload's migration and legacy check run.
  vi.stubGlobal("caches", {
    open: async () => ({ match: async () => undefined, put: async () => {}, delete: async () => false, keys: async () => [] }),
    has: async () => false, delete: async () => false, keys: async () => [],
  });
});

describe("registration", () => {
  it("registers the status command and the actions without a defect", async () => {
    const { plugin } = await load();
    const registered = (plugin as unknown as { cliHandlers: Record<string, unknown> }).cliHandlers;
    expect(Object.keys(registered)).toEqual(COMMANDS);
    const status = await json(plugin, "status");
    expect(status.ok).toBe(true);
    expect(validateCliStatus(status)).toEqual([]);
    expect(status.data.actions.map((a: { name: string }) => a.name)).toEqual(COMMANDS);
  });

  it("refuses an unknown parameter at every action", async () => {
    const { plugin, writes, saved } = await load();
    for (const command of COMMANDS) {
      const env = JSON.parse(await runCli(plugin, command, { format: "json", bogus: "1" }));
      expect(validateCliEnvelope(env)).toEqual([]);
      expect(env.error.code).toBe("usage");
    }
    expect(net.calls).toEqual([]);
    expect(writes).toEqual([]);
    expect(saved).toEqual([]);
  });
});

describe("status", () => {
  it("shows the server state and no server address, prompt or shortcut name", async () => {
    const { plugin } = await load({ history: [entry(1)] });
    const text = await runCli(plugin, `${ID}:status`, { format: "json" });
    const state = JSON.parse(text).data.state;
    expect(state).toMatchObject({ engine: "server", ready: true, reason: "none", server: "ok", history_entries: 1 });
    expect(text).not.toContain("127.0.0.1");
    expect(text).not.toContain("invented prompt");
    expect(net.calls).toEqual([]);
  });

  it("names the built-in engine's model state and downloads nothing", async () => {
    const { plugin } = await load({ engine: "builtin" });
    const state = (await json(plugin, "status")).data.state;
    expect(state).toMatchObject({ engine: "builtin", server: "not-used", builtin_model: DEFAULT_SETTINGS.builtinModel });
    expect(state.builtin_state).toBeTypeOf("string");
    expect(net.calls).toEqual([]);
  });

  it("shows the workflow folder and counts in the ComfyUI engine, only whether a shortcut is set in Image Playground", async () => {
    const comfy = (await json((await load({ engine: "comfy", comfyWorkflowFolder: "flows" })).plugin, "status")).data.state;
    expect(comfy).toMatchObject({ workflow_folder: "flows", workflow_library: "ok", workflow_upscale: "big.api.json", workflow_files: 2, workflow_files_unusable: 1 });
    const text = await runCli((await load({ engine: "playground", playgroundShortcutName: "Invented Shortcut" })).plugin, `${ID}:status`, { format: "json" });
    expect(JSON.parse(text).data.state.playground_shortcut_set).toBe(true);
    expect(text).not.toContain("Invented Shortcut");
  });
});

describe("history", () => {
  it("lists the recipes with a limit and writes nothing", async () => {
    const { plugin, writes, saved } = await load({ history: [entry(3, { task: "edit", initImage: "pics/in.png" }), entry(2), entry(1)] });
    const env = await json(plugin, "history", { limit: "2" });
    expect(env).toMatchObject({ ok: true, effect: "none", data: { total: 3, limit: 2 } });
    expect(env.data.entries.map((e: { seed: number }) => e.seed)).toEqual([3, 2]);
    expect(env.data.entries[0]).toMatchObject({ task: "edit", source_image: "pics/in.png", prompt: "invented prompt 3\nsecond line" });
    const text = await runCli(plugin, `${ID}:history`, {});
    expect(text.split("\n")[0]).toBe("3 of 3 history entries, newest first.");
    expect(text).toContain("invented prompt 3 second line");
    expect(writes).toEqual([]);
    expect(saved).toEqual([]);
  });

  it("says that the history is empty", async () => {
    const { plugin } = await load();
    expect(await runCli(plugin, `${ID}:history`, {})).toContain("The history is empty.");
  });

  it("refuses a limit outside the range", async () => {
    const { plugin } = await load();
    for (const limit of ["0", "21", "1.5", "many"]) expect((await json(plugin, "history", { limit })).error.code).toBe("usage");
  });
});

describe("workflows", () => {
  it("names the role of each file or why it cannot be used", async () => {
    const { plugin, writes, saved } = await load({ comfyWorkflowFolder: "flows" });
    const env = await json(plugin, "workflows");
    expect(env).toMatchObject({ ok: true, effect: "none", data: { folder: "flows", usable: 1 } });
    expect(env.data.files).toMatchObject([
      { file: "big.api.json", role: "upscale", selected: true, problem: null },
      { file: "broken.json", role: null, selected: false, problem: { kind: "json" } },
    ]);
    expect(await runCli(plugin, `${ID}:workflows`, {})).toContain("broken.json: not usable (json)");
    expect(net.calls).toEqual([]);
    expect(writes).toEqual([]);
    expect(saved).toEqual([]);
  });

  it("is refused without a folder and not-found for a missing one", async () => {
    expect((await json((await load()).plugin, "workflows")).error.code).toBe("refused");
    expect((await json((await load({ comfyWorkflowFolder: "nowhere" })).plugin, "workflows")).error.code).toBe("not-found");
  });
});

/** A stand-in for the API of the LLM Endpoint Manager: lists the given endpoints, resolves as told. */
function endpointManager(endpoints: { enabled: boolean }[], resolve: () => Promise<unknown> = async () => ({ error: "no-endpoint" })) {
  return {
    version: 1, resolve, materialize: async () => ({ error: "not-found" }),
    list: () => endpoints.map((e, i) => ({ id: `e${i}`, label: "invented", url: "http://127.0.0.1:9", provider: "custom", capabilities: ["image"], hasSecret: false, ...e })),
    get: () => null, models: async () => [], importEndpoints: async () => ({ added: [], merged: [], skipped: [] }), on: () => () => {},
  };
}

describe("check-server", () => {
  it("says that no endpoint of the manager could be used, not that no address is set", async () => {
    const { plugin } = await load({}, endpointManager([{ enabled: true }, { enabled: true }, { enabled: false }]));
    const env = await json(plugin, "check-server");
    expect(env).toMatchObject({ ok: true, effect: "none", data: { reachable: false, model: null, enabled_endpoints: 2 } });
    const text = await runCli(plugin, `${ID}:check-server`, {});
    expect(text).toContain("of 2 enabled image endpoints of the LLM Endpoint Manager none answered, or its key is missing");
    expect(text).not.toContain("no server address is set");
    expect(net.calls).toEqual([]);
  });

  it("names a manager without an image endpoint and one with all of them switched off", async () => {
    const none = (await json((await load({}, endpointManager([]))).plugin, "check-server")).error;
    expect(none).toMatchObject({ code: "refused", message: "the LLM Endpoint Manager has no endpoint for images" });
    const off = (await json((await load({}, endpointManager([{ enabled: false }]))).plugin, "check-server")).error;
    expect(off).toMatchObject({ code: "refused", message: "every image endpoint of the LLM Endpoint Manager is switched off (1)" });
  });

  it("fails after 240 seconds when the manager does not come to an end", async () => {
    const { plugin, writes, saved } = await load({ engine: "comfy" }, endpointManager([{ enabled: true }], async () => ({ error: "no-endpoint" })));
    const manager = (plugin.app as unknown as { plugins: { plugins: Record<string, { api: { resolve: () => Promise<unknown> } }> } }).plugins.plugins["llm-endpoint-manager"]!.api;
    manager.resolve = () => new Promise(() => {});
    vi.useFakeTimers();
    try {
      let answer: string | null = null;
      void runCli(plugin, `${ID}:check-server`, { format: "json" }).then((a) => { answer = a; });
      await vi.advanceTimersByTimeAsync(239_000);
      expect(answer).toBeNull();
      await vi.advanceTimersByTimeAsync(1_000);
      const env = JSON.parse(answer!);
      expect(validateCliEnvelope(env)).toEqual([]);
      expect(env).toMatchObject({ ok: false, error: { code: "failed", message: "the test did not come to an end within 240 seconds" } });
    } finally {
      vi.useRealTimers();
    }
    expect(writes).toEqual([]);
    expect(saved).toEqual([]);
  });

  it("asks the server once and names its model", async () => {
    const { plugin, writes, saved } = await load();
    const env = await json(plugin, "check-server");
    expect(env).toMatchObject({ ok: true, effect: "none", data: { engine: "server", reachable: true, model: "invented-checkpoint" } });
    expect(net.calls).toEqual(["http://127.0.0.1:9/sdapi/v1/options"]);
    expect(writes).toEqual([]);
    expect(saved).toEqual([]);
  });

  it("answers that a server did not answer, for an error status and for no connection", async () => {
    const { plugin } = await load({ engine: "comfy" });
    for (const answer of [{ status: 500, json: {} }, null]) {
      net.answer = answer;
      expect((await json(plugin, "check-server")).data).toMatchObject({ engine: "comfy", reachable: false, model: null });
    }
    expect(net.calls[0]).toBe("http://127.0.0.1:9/system_stats");
  });

  it("is refused without an address and in an engine without a server, without a request", async () => {
    for (const settings of [{ endpoint: "" }, { engine: "builtin" as const }, { engine: "playground" as const }]) {
      const { plugin } = await load(settings);
      expect((await json(plugin, "check-server")).error.code).toBe("refused");
      expect(net.calls).toEqual([]);
    }
  });
});
