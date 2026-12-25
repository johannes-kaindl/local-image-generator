// vendored from code-kit@0.145.0, src/ts/pure/comfy-client.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** ComfyUI client: submit a workflow, wait for the result, fetch the image; upload templates for edit, upscale, img2img and
 *  ControlNet; read the server's memory and unload its models.
 *
 *  The host injects the transport (HTTP, clock, sleep, optionally a WebSocket); nothing here does I/O. Every request
 *  is raced against the abort signal and `timeoutMs` (checked every `pollMs` through `sleep` and `now`); the request itself
 *  cannot be cancelled here. `transport.getJson` should still have its own, shorter timeout, so that one lost poll is
 *  retried instead of costing the run. Error messages carry what the server says (`/prompt` errors, node errors, execution
 *  errors), capped in length, never the endpoint and never `extra_info` of a node error (it quotes the inputs).
 *
 *  The progress socket only feeds the bar. Whether a run succeeded is read from `/history`, which also holds the failure
 *  (status_str and messages, measured against ComfyUI 0.30.0).
 *
 *  Origin: local-image-generator `core/comfy/{client,progress}.ts` (obsidian-kit), itself from yijing-oracle.
 */
import { patchControlNet, patchEdit, patchImg2img, patchUpscale, patchWorkflow, inspectWorkflow, type ComfyGraph } from "./comfy-workflow";
import type { ActiveWorkflow } from "./comfy-library";
import { base64ToBytes } from "./data-url";
import { normalizeEndpoint } from "./endpoint";
import { buildMultipartBody } from "./multipart-body";
import { readPngSize } from "./png-size";
import { abortError, raceAbort } from "./race-abort";
import { sha256Hex } from "./sha256";
import { clipWithin } from "./text-clip";

/** Caps for text the server sends (code points): one field, a whole message, the number of rejected nodes named. */
const MAX_FIELD = 200;
const MAX_MESSAGE = 1000;
const MAX_NODES = 5;

/** An element or field the code above has already established. A plain `!` is "unnecessary" for code-kit's lint and required
 *  under a consumer's `noUncheckedIndexedAccess`; a call satisfies both. */
function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error("comfy: a value the workflow check established is missing");
  return value;
}

export interface ComfyProgress {
  value: number;
  max: number;
}

export interface ComfyTransport {
  /** Must not throw on an empty body: `/free` answers 200 with none. */
  postJson: (url: string, body: unknown) => Promise<{ status: number; json: unknown }>;
  getJson: (url: string) => Promise<{ status: number; json: unknown }>;
  getBase64: (url: string) => Promise<{ status: number; base64: string }>;
  /** POST raw bytes (the multipart upload). Optional so that a txt2img-only transport can do without; editing and
   *  upscaling fail with a plain message then. */
  postBytes?: (url: string, body: Uint8Array, contentType: string) => Promise<{ status: number; json: unknown }>;
  /** Must end through a real timer: one that never settles leaves no deadline (only abort works), one that resolves at once
   *  starves the event loop until the deadline, so not even the answer arrives. */
  sleep: (ms: number) => Promise<void>;
  now: () => number;
  /** Optional: open the progress socket. If it throws or stays silent, the run goes on without a bar. */
  openProgress?: (url: string, onMessage: (data: string) => void) => { close(): void };
}

export interface ComfyOptions {
  /** Must be the id the progress socket is connected with. */
  clientId?: string;
  /** Total wait before giving up. Default 10 minutes (measured: 57 s for 6 steps at 512 px on MPS). */
  timeoutMs?: number;
  pollMs?: number;
  onProgress?: (p: ComfyProgress) => void;
  /** Start of the uploaded file name and of the multipart boundary. Default `comfy`; letters, digits and `-`. */
  uploadPrefix?: string;
}

/** What `generate` needs. A host's richer request type is assignable. */
export interface ComfyImageRequest {
  prompt: string;
  negativePrompt: string;
  width: number;
  height: number;
  steps: number;
  seed: number;
  signal?: AbortSignal;
}

/** A result with its measured size, read from the IHDR of the delivered PNG. */
export interface ComfyImageResult {
  base64: string;
  width: number;
  height: number;
}

/** Memory as `GET /system_stats` reports it, in bytes. On Apple GPUs the device shares the system's memory. */
export interface ComfySystemStats {
  ramTotal: number;
  ramFree: number;
  /** The primary device comes first. */
  devices: { name: string; type: string; vramTotal: number; vramFree: number }[];
}

interface ComfyImageRef {
  filename: string;
  subfolder: string;
  type: string;
}

function errorMessageFrom(json: unknown): string | null {
  const e = (json as { error?: { message?: string } })?.error;
  return typeof e?.message === "string" ? clipWithin(e.message, MAX_MESSAGE) : null;
}

/** `node_errors` as one capped line: per node id, class, and `message`/`details` of its errors. `null` when there is none. */
function nodeErrorSummary(json: unknown): string | null {
  const nodes = (json as { node_errors?: unknown })?.node_errors;
  if (typeof nodes !== "object" || nodes === null) return null;
  const all = Object.entries(nodes as Record<string, unknown>);
  if (all.length === 0) return null;
  const field = (v: unknown): string => (typeof v === "string" ? clipWithin(v, MAX_FIELD) : "");
  const lines = all.slice(0, MAX_NODES).map(([id, raw]) => {
    const node = raw as { class_type?: unknown; errors?: unknown } | null;
    const errors = Array.isArray(node?.errors) ? (node.errors as unknown[]) : [];
    const causes = errors.slice(0, 3).map((e) => {
      const error = e as { message?: unknown; details?: unknown } | null;
      return [field(error?.message), field(error?.details)].filter(Boolean).join(": ");
    }).filter(Boolean).join(", ");
    const name = `node ${field(id)} ${field(node?.class_type)}`.trimEnd();
    return causes ? `${name} (${causes})` : name;
  });
  if (all.length > MAX_NODES) lines.push(`${all.length - MAX_NODES} more`);
  return clipWithin(lines.join("; "), MAX_MESSAGE);
}

/** The cause of an execution error (out of memory, missing model, broken node) sits in `status.messages`. */
function executionError(status: unknown): string {
  const messages = (status as { messages?: unknown[] })?.messages;
  if (!Array.isArray(messages)) return "execution failed";
  for (const m of messages) {
    if (!Array.isArray(m) || m[0] !== "execution_error") continue;
    const data = m[1] as { exception_message?: string } | undefined;
    if (typeof data?.exception_message === "string") return clipWithin(data.exception_message, MAX_MESSAGE);
  }
  return "execution failed";
}

/** One client per workflow and server. All I/O goes through the injected {@link ComfyTransport}; `/history` is the result
 *  channel, the socket only feeds the progress bar. */
export class ComfyClient {
  private readonly base: string;
  private readonly timeoutMs: number;
  private readonly pollMs: number;

  constructor(
    endpoint: string,
    private readonly workflowJson: string,
    private readonly transport: ComfyTransport,
    private readonly opts: ComfyOptions = {},
  ) {
    this.base = normalizeEndpoint(endpoint);
    this.timeoutMs = opts.timeoutMs ?? 600000;
    this.pollMs = opts.pollMs ?? 1000;
  }

  async generate(req: ComfyImageRequest): Promise<string> {
    const graph = this.parseWorkflow();
    const inspected = inspectWorkflow(graph);
    if (!inspected.ok) {
      throw new Error(`comfy: workflow unusable (${inspected.error.kind})`);
    }

    const patched = patchWorkflow(graph, inspected.slots, {
      prompt: req.prompt,
      negativePrompt: req.negativePrompt,
      seed: req.seed,
      steps: req.steps,
      width: req.width,
      height: req.height,
    });

    // Before submitting: what is not in the queue yet need not get there.
    throwIfAborted(req.signal);
    return this.execute(patched, req.signal);
  }

  /** Upload a template and return the name `LoadImage` finds it by. The file name is the content hash: the same
   *  content gets the same name, other content never an occupied one. `overwrite=true` keeps ComfyUI from renaming. */
  async uploadImage(png: Uint8Array, signal?: AbortSignal): Promise<string> {
    const post = this.transport.postBytes?.bind(this.transport);
    if (!post) throw new Error("comfy: transport cannot upload");
    const hash = sha256Hex(png);
    const prefix = this.opts.uploadPrefix ?? "comfy";
    const { body, contentType } = buildMultipartBody(
      [
        { name: "image", filename: `${prefix}-${hash.slice(0, 16)}.png`, contentType: "image/png", data: png },
        { name: "type", value: "input" },
        { name: "overwrite", value: "true" },
      ],
      `${prefix}-boundary-${hash.slice(16, 48)}`,
    );
    const { status, json } = await this.bounded(() => post(`${this.base}/upload/image`, body, contentType), signal);
    if (status !== 200) throw new Error(errorMessageFrom(json) ?? `comfy: /upload/image HTTP ${status}`);
    const r = json as { name?: unknown; subfolder?: unknown };
    if (typeof r?.name !== "string" || r.name === "") throw new Error("comfy: no name in upload response");
    return typeof r.subfolder === "string" && r.subfolder !== "" ? `${r.subfolder}/${r.name}` : r.name;
  }

  /** Edit an image by instruction. `imagePng` is the template as PNG. */
  async runEdit(
    wf: ActiveWorkflow,
    req: { imagePng: Uint8Array; prompt: string; seed: number; steps: number; signal?: AbortSignal },
  ): Promise<ComfyImageResult> {
    if (wf.role !== "edit") throw new Error(`comfy: workflow role mismatch (${wf.role}, expected edit)`);
    pngSizeOrThrow(req.imagePng, "init image");
    throwIfAborted(req.signal);
    const imageName = await this.uploadImage(req.imagePng, req.signal);
    const graph = patchEdit(JSON.parse(wf.json) as ComfyGraph, wf.slots, { prompt: req.prompt, seed: req.seed, steps: req.steps, imageName });
    throwIfAborted(req.signal);
    return withSize(await this.execute(graph, req.signal));
  }

  /** Upscale an image. The pre-scale node, if the workflow has one, gets the size of the template. */
  async runUpscale(wf: ActiveWorkflow, req: { imagePng: Uint8Array; signal?: AbortSignal }): Promise<ComfyImageResult> {
    if (wf.role !== "upscale") throw new Error(`comfy: workflow role mismatch (${wf.role}, expected upscale)`);
    const size = pngSizeOrThrow(req.imagePng, "init image");
    // Before the upload, not after the run: an upscale model quadruples, and the result of a 16,000 px photo would
    // break the base64 string on the way back, after minutes on the server.
    const kante = Math.max(size.width, size.height);
    if (kante > MAX_UPSCALE_EDGE) {
      throw new Error(`comfy: template too large to upscale (${size.width}×${size.height}, longest edge ${kante} px, at most ${MAX_UPSCALE_EDGE} px) — scale it down or choose a crop first`);
    }
    throwIfAborted(req.signal);
    const imageName = await this.uploadImage(req.imagePng, req.signal);
    const graph = patchUpscale(JSON.parse(wf.json) as ComfyGraph, wf.slots, { imageName, ...size });
    throwIfAborted(req.signal);
    return withSize(await this.execute(graph, req.signal));
  }

  /** Redraw an image after the prompt. `denoise` below 1 decides how far it moves from the template; the result has the
   *  size of the template. */
  async runImg2img(
    wf: ActiveWorkflow,
    req: { imagePng: Uint8Array; prompt: string; negativePrompt: string; seed: number; steps: number; denoise?: number; signal?: AbortSignal },
  ): Promise<ComfyImageResult> {
    if (wf.role !== "img2img") throw new Error(`comfy: workflow role mismatch (${wf.role}, expected img2img)`);
    templateSizeOrThrow(req.imagePng, "redraw");
    throwIfAborted(req.signal);
    const imageName = await this.uploadImage(req.imagePng, req.signal);
    const { prompt, negativePrompt, seed, steps, denoise } = req;
    const graph = patchImg2img(JSON.parse(wf.json) as ComfyGraph, wf.slots, { prompt, negativePrompt, seed, steps, denoise, imageName });
    throwIfAborted(req.signal);
    return withSize(await this.execute(graph, req.signal));
  }

  /** Generate along the edges of a sketch. `width`/`height` are those of the result. */
  async runControlNet(
    wf: ActiveWorkflow,
    req: ComfyImageRequest & { imagePng: Uint8Array; strength?: number },
  ): Promise<ComfyImageResult> {
    if (wf.role !== "controlnet-canny") throw new Error(`comfy: workflow role mismatch (${wf.role}, expected controlnet-canny)`);
    templateSizeOrThrow(req.imagePng, "trace");
    throwIfAborted(req.signal);
    const imageName = await this.uploadImage(req.imagePng, req.signal);
    const { prompt, negativePrompt, seed, steps, width, height, strength } = req;
    const graph = patchControlNet(JSON.parse(wf.json) as ComfyGraph, wf.slots, { prompt, negativePrompt, seed, steps, width, height, strength, imageName });
    throwIfAborted(req.signal);
    return withSize(await this.execute(graph, req.signal));
  }

  /** Free and total memory of the server. */
  async systemStats(signal?: AbortSignal): Promise<ComfySystemStats> {
    const { status, json } = await this.bounded(() => this.transport.getJson(`${this.base}/system_stats`), signal);
    if (status !== 200) throw new Error(`comfy: /system_stats HTTP ${status}`);
    const r = json as { system?: { ram_total?: unknown; ram_free?: unknown }; devices?: unknown } | null;
    const ramTotal = r?.system?.ram_total;
    const ramFree = r?.system?.ram_free;
    if (typeof ramTotal !== "number" || typeof ramFree !== "number" || !Array.isArray(r?.devices)) {
      throw new Error("comfy: unexpected /system_stats response");
    }
    const devices = (r.devices as unknown[]).flatMap((raw) => {
      const d = raw as { name?: unknown; type?: unknown; vram_total?: unknown; vram_free?: unknown } | null;
      if (typeof d?.vram_total !== "number" || typeof d.vram_free !== "number") return [];
      return [{
        name: typeof d.name === "string" ? clipWithin(d.name, MAX_FIELD) : "",
        type: typeof d.type === "string" ? clipWithin(d.type, MAX_FIELD) : "",
        vramTotal: d.vram_total,
        vramFree: d.vram_free,
      }];
    });
    return { ramTotal, ramFree, devices };
  }

  /** Ask the server to unload its models and drop its caches. It only sets a flag that the queue worker acts on, so the
   *  memory is not free yet when this returns. The server is shared: other users' next run loads its models again. */
  async free(signal?: AbortSignal): Promise<void> {
    const body = { unload_models: true, free_memory: true };
    const { status } = await this.bounded(() => this.transport.postJson(`${this.base}/free`, body), signal);
    if (status !== 200) throw new Error(`comfy: /free HTTP ${status}`);
  }

  /** Submit, wait, fetch: the path shared by all tasks. */
  private async execute(graph: ComfyGraph, signal?: AbortSignal): Promise<string> {
    let promptId: string | null = null;
    const socket = this.openProgressSocket(() => promptId);
    try {
      promptId = await this.submit(graph, signal);
      const image = await this.waitForImage(promptId, signal);
      return await this.fetchImage(image, signal);
    } finally {
      try { socket?.close(); } catch { /* schon zu */ }
    }
  }

  /** The socket opens BEFORE the POST. Messages count only once the prompt_id is known: before that only progress of
   *  foreign jobs in the shared queue would arrive. */
  private openProgressSocket(promptId: () => string | null): { close(): void } | null {
    const { clientId, onProgress } = this.opts;
    if (!clientId || !this.transport.openProgress || !onProgress) return null;
    const url = comfyProgressSocketUrl(this.base, clientId);
    if (url === null) return null;
    try {
      return this.transport.openProgress(url, (raw) => {
        const id = promptId();
        if (id === null) return;
        const p = parseComfyProgress(raw, id);
        if (p !== null) onProgress(p);
      });
    } catch {
      return null;
    }
  }

  /** `work`, but no longer than the abort signal and the deadline allow. The request itself runs on; its late result or
   *  rejection is dropped. The clock is asked every `pollMs` through the injected `sleep`. */
  private async bounded<T>(work: () => Promise<T>, signal: AbortSignal | undefined, deadline = this.transport.now() + this.timeoutMs): Promise<T> {
    try {
      return await raceAbort(async () => {
        const settled = work().then((value) => ({ value }));
        for (;;) {
          const first = await Promise.race([settled, this.transport.sleep(this.pollMs).then(() => null)]);
          if (first !== null) return first.value;
          throwIfAborted(signal);
          if (this.transport.now() >= deadline) throw new Error(`comfy: timeout after ${this.timeoutMs} ms`);
        }
      }, signal);
    } catch (e) {
      throwIfAborted(signal);
      throw e;
    }
  }

  private parseWorkflow(): ComfyGraph {
    if (!this.workflowJson.trim()) throw new Error("comfy: no workflow configured");
    try {
      return JSON.parse(this.workflowJson) as ComfyGraph;
    } catch {
      throw new Error("comfy: workflow is not valid JSON");
    }
  }

  private async submit(prompt: ComfyGraph, signal?: AbortSignal): Promise<string> {
    const body: Record<string, unknown> = { prompt };
    if (this.opts.clientId) body.client_id = this.opts.clientId;

    const { status, json } = await this.bounded(() => this.transport.postJson(`${this.base}/prompt`, body), signal);
    // A refusal carries the cause in `node_errors`, with status 400 as well as with 200.
    const causes = nodeErrorSummary(json);
    if (status !== 200) {
      const message = errorMessageFrom(json) ?? `comfy: /prompt HTTP ${status}`;
      throw new Error(causes === null ? message : `${message} — ${causes}`);
    }
    if (causes !== null) throw new Error(`comfy: workflow rejected — ${causes}`);
    const promptId = (json as { prompt_id?: unknown })?.prompt_id;
    if (typeof promptId !== "string") throw new Error("comfy: no prompt_id in response");
    return promptId;
  }

  private async waitForImage(promptId: string, signal?: AbortSignal): Promise<ComfyImageRef> {
    const deadline = this.transport.now() + this.timeoutMs;
    const url = `${this.base}/history/${encodeURIComponent(promptId)}`;
    let badStatus: number | null = null;

    for (;;) {
      // Aborting from here on only means we stop waiting. The job stays in the queue and is computed: `/interrupt`
      // would act on a shared queue and might hit another user's job.
      throwIfAborted(signal);
      // A thrown poll does NOT end the run. `/history` is the result channel and ComfyUI stalls its loop regularly
      // (model loading, VAE decode of large images); one slow poll must not throw away a finished image. The limit
      // is the deadline below, not the single call.
      let json: unknown = undefined;
      let status = 200;
      try {
        ({ status, json } = await this.bounded(() => this.transport.getJson(url), signal, deadline));
      } catch {
        throwIfAborted(signal);
        json = undefined;
      }
      // Waiting does not cure a refused login. Any other status is polled on and named if the deadline passes.
      if (status === 401 || status === 403) throw new Error(`comfy: /history HTTP ${status}`);
      badStatus = status === 200 ? null : status;
      const entry = (json as Record<string, unknown> | undefined)?.[promptId] as
        | { status?: unknown; outputs?: Record<string, { images?: unknown[] }> }
        | undefined;

      if (entry) {
        const statusStr = (entry.status as { status_str?: string })?.status_str;
        if (statusStr === "error") throw new Error(`comfy: ${executionError(entry.status)}`);

        const image = this.firstImage(entry.outputs);
        if (image) return image;
        // The history entry is written when the job is over: a successful one without an image (no SaveImage or
        // PreviewImage node) never gets one, so polling on until the deadline would only hide that.
        if (statusStr === "success") throw new Error("comfy: workflow finished without an image");
      }

      if (this.transport.now() >= deadline) {
        const last = badStatus === null ? "" : ` (last /history HTTP ${badStatus})`;
        throw new Error(`comfy: timeout after ${this.timeoutMs} ms${last}`);
      }
      await this.transport.sleep(this.pollMs);
    }
  }

  private firstImage(outputs: Record<string, { images?: unknown[] }> | undefined): ComfyImageRef | null {
    const refs: ComfyImageRef[] = [];
    for (const node of Object.values(outputs ?? {})) {
      if (!Array.isArray(node?.images)) continue;
      for (const raw of node.images) {
        const img = raw as { filename?: unknown; subfolder?: unknown; type?: unknown } | null;
        if (typeof img?.filename !== "string") continue;
        // subfolder and type come FROM THE ANSWER: PreviewImage stores under type "temp", not "output".
        refs.push({
          filename: img.filename,
          subfolder: typeof img.subfolder === "string" ? img.subfolder : "",
          type: typeof img.type === "string" ? img.type : "output",
        });
      }
    }
    // A saved image beats a preview (a workflow may also show the template through PreviewImage). Without a saved
    // image the first preview is the result.
    return refs.find((r) => r.type === "output") ?? refs[0] ?? null;
  }

  private async fetchImage(img: ComfyImageRef, signal?: AbortSignal): Promise<string> {
    const q = new URLSearchParams({ filename: img.filename, subfolder: img.subfolder, type: img.type });
    const { status, base64 } = await this.bounded(() => this.transport.getBase64(`${this.base}/view?${q.toString()}`), signal);
    if (status !== 200) throw new Error(`comfy: /view HTTP ${status}`);
    if (!base64) throw new Error("comfy: empty image");
    return base64;
  }
}

/** Longest edge of a template for upscaling. A model quadruples: 2048 px give 8192 px (PNG around 100 to 150 MB,
 *  base64 about 200 M characters, below the V8 string limit of about 536 M). */
export const MAX_UPSCALE_EDGE = 2048;

/** Longest edge of an img2img or ControlNet template: the sampler's memory grows with the area. */
export const MAX_TEMPLATE_EDGE = 2048;

function templateSizeOrThrow(png: Uint8Array, what: string): void {
  const { width, height } = pngSizeOrThrow(png, "init image");
  if (Math.max(width, height) > MAX_TEMPLATE_EDGE) {
    throw new Error(`comfy: template too large to ${what} (${width}×${height}, longest edge at most ${MAX_TEMPLATE_EDGE} px) — scale it down or choose a crop first`);
  }
}

function pngSizeOrThrow(png: Uint8Array, what: string): { width: number; height: number } {
  const size = readPngSize(png);
  if (size === null) throw new Error(`comfy: ${what} is not a PNG`);
  return size;
}

/** Size from the head of the result: only the first 44 base64 characters (33 bytes) are decoded. */
function withSize(base64: string): ComfyImageResult {
  return { base64, ...pngSizeOrThrow(base64ToBytes(base64.slice(0, 44)), "result") };
}

function throwIfAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted === true) throw abortError("comfy: run aborted");
}

/** `{"type":"progress","data":{"value":3,"max":20,"prompt_id":"…"}}` gives `{value, max}`, anything else `null`.
 *  Messages with a foreign `prompt_id` do not count (the queue is shared); without one (older ComfyUI) they do. */
export function parseComfyProgress(raw: string, promptId: string | null): ComfyProgress | null {
  let msg: unknown;
  try {
    msg = JSON.parse(raw);
  } catch {
    return null;
  }
  const m = msg as { type?: unknown; data?: { value?: unknown; max?: unknown; prompt_id?: unknown } } | null;
  if (m?.type !== "progress" || typeof m.data !== "object" || m.data === null) return null;
  const { value, max, prompt_id: pid } = m.data;
  if (typeof pid === "string" && promptId !== null && pid !== promptId) return null;
  if (typeof value !== "number" || typeof max !== "number") return null;
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0 || value < 0 || value > max) return null;
  return { value, max };
}

/** `http(s)://host:port[/…]` gives `ws(s)://host:port/ws?clientId=…`; `null` for another scheme. */
export function comfyProgressSocketUrl(base: string, clientId: string): string | null {
  const m = /^(https?):\/\/([^/]+)/i.exec(base.trim());
  if (!m) return null;
  const scheme = must(m[1]).toLowerCase() === "https" ? "wss" : "ws";
  return `${scheme}://${m[2]}/ws?clientId=${encodeURIComponent(clientId)}`;
}
