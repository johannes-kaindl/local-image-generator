// vendored from code-kit@0.143.0, src/ts/pure/comfy-extra.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** Two ComfyUI tasks that `comfy-workflow` refuses: inpainting with a mask (`LoadImage` + `LoadImageMask`) and editing with several reference images (several
 *  `LoadImage`, also Qwen with the text field `prompt`). Only a file `comfy-workflow` refuses is looked at here: what it accepts stays as it judged it. The run
 *  goes through the public client interface (`uploadImage` per image, then `runEdit` with the prepared graph), no network path of its own. A module of its own
 *  and not a part of `comfy-workflow`, because `comfy-library` imports that one.
 *
 *  Origin: obsidian-kit `apps/local-image-generator/core/comfy-extra.ts`, moved in Welle 50. */
import type { ComfyClient, ComfyImageResult } from "./comfy-client";
import type { ComfyGraph, ComfyNode, WorkflowRole } from "./comfy-workflow";
import { activeEntry, entriesOf, type ActiveWorkflow, type LibraryEntry, type LibraryState, type WorkflowProblem } from "./comfy-library";

export type ExtraRole = "inpaint" | "references";

export interface ExtraSlots {
  sampler: string;
  positive: string;
  negative: string | null;
  seedField: "seed" | "noise_seed";
  workflowSteps: number | null;
  /** The `LoadImage` nodes in the order of their node number: the first gets the source image, the others the extra references. */
  images: string[];
  /** The `LoadImageMask` node (`inpaint` only): white = redraw. */
  mask: string | null;
}

export interface ExtraWorkflow {
  file: string;
  name: string;
  json: string;
  role: ExtraRole;
  slots: ExtraSlots;
}

export type ExtendedWorkflow = ActiveWorkflow | ExtraWorkflow;
export type ExtendedRole = Exclude<WorkflowRole, "img2img" | "controlnet-canny"> | ExtraRole;
export type ExtendedProblem = WorkflowProblem | { kind: "mask-channel" };

/** The verdict on one file of the folder: a role with its slots, or the reason. */
export type ExtendedClassified =
  | Exclude<LibraryEntry["classified"], { role: null }>
  | { role: ExtraRole; slots: ExtraSlots }
  | { role: null; error: ExtendedProblem };

const TEXT_FIELDS = ["text", "text_g", "text_l", "clip_l", "clip_g", "t5xxl", "llama"];
const MASK_CHANNELS = ["red", "green", "blue"];

function isNode(v: unknown): v is ComfyNode {
  if (typeof v !== "object" || v === null) return false;
  const n = v as Partial<ComfyNode>;
  return typeof n.class_type === "string" && typeof n.inputs === "object" && n.inputs !== null;
}

function link(v: unknown): string | null {
  return Array.isArray(v) && typeof v[0] === "string" ? v[0] : null;
}

/** `prompt` counts only as a string (Qwen `TextEncodeQwenImageEditPlus`): elsewhere it names the whole job. */
function textFieldsOf(n: ComfyNode): string[] {
  const fields = TEXT_FIELDS.filter((f) => f in n.inputs);
  if (typeof n.inputs.prompt === "string") fields.push("prompt");
  return fields;
}

/** All nodes `start` depends on, `start` included. */
function upstream(nodes: Record<string, unknown>, start: string): Set<string> {
  const seen = new Set<string>([start]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const n = nodes[queue[head] ?? ""];
    if (!isNode(n)) continue;
    for (const v of Object.values(n.inputs)) {
      const t = link(v);
      if (t !== null && !seen.has(t)) {
        seen.add(t);
        queue.push(t);
      }
    }
  }
  return seen;
}

/** The nearest text nodes behind one side of the sampler; `clip` and `model` carry no conditioning. */
function textNodes(nodes: Record<string, unknown>, start: string, side: "positive" | "negative"): string[] {
  const found: string[] = [];
  const seen = new Set<string>([start]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const id = queue[head] ?? "";
    const n = nodes[id];
    if (!isNode(n)) continue;
    if (textFieldsOf(n).length > 0) {
      found.push(id);
      continue;
    }
    const fork = link(n.inputs.positive) !== null && link(n.inputs.negative) !== null;
    const next = fork ? [n.inputs[side]] : Object.entries(n.inputs).filter(([k]) => k !== "clip" && k !== "model").map(([, v]) => v);
    for (const v of next) {
      const t = link(v);
      if (t !== null && !seen.has(t)) {
        seen.add(t);
        queue.push(t);
      }
    }
  }
  return found;
}

/** Images the text node reads as `image1`, `image2` …, in that order; the rest by node number. */
function promptOrder(nodes: Record<string, unknown>, text: ComfyNode, loads: string[]): string[] {
  const numbered = Object.keys(text.inputs)
    .filter((k) => /^image\d+$/.test(k))
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  const out: string[] = [];
  for (const key of numbered) {
    const start = link(text.inputs[key]);
    if (start === null) continue;
    const behind = upstream(nodes, start);
    for (const id of loads) if (behind.has(id) && !out.includes(id)) out.push(id);
  }
  return [...out, ...loads.filter((id) => !out.includes(id))];
}

/** `null`: not a case for the two extra tasks (the verdict of `comfy-workflow` holds). */
function classifyGraph(graph: unknown): { role: ExtraRole; slots: ExtraSlots } | { role: null; error: ExtendedProblem } | null {
  if (typeof graph !== "object" || graph === null || Array.isArray(graph)) return null;
  const nodes = graph as Record<string, unknown>;
  const ids = Object.keys(nodes);
  const samplers = ids.filter((id) => {
    const n = nodes[id];
    return isNode(n) && "positive" in n.inputs && "negative" in n.inputs && "latent_image" in n.inputs;
  });
  if (samplers.length !== 1) return null;
  const sampler = samplers[0] ?? "";
  const inputs = (nodes[sampler] as ComfyNode).inputs;
  if (!("steps" in inputs)) return null;

  const loads = ids.filter((id) => {
    const n = nodes[id];
    return isNode(n) && typeof n.inputs.image === "string" && Object.values(n.inputs).every((v) => link(v) === null);
  });
  const masks = loads.filter((id) => (nodes[id] as ComfyNode).class_type === "LoadImageMask");
  const unordered = loads.filter((id) => !masks.includes(id)).sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  if (unordered.length === 0 || masks.length > 1) return null;

  const start = link(inputs.positive);
  const negStart = link(inputs.negative);
  if (start === null || negStart === null) return null;
  const positive = textNodes(nodes, start, "positive");
  if (positive.length !== 1) return null;
  const prompt = positive[0] ?? "";
  const negative = textNodes(nodes, negStart, "negative").filter((id) => id !== prompt);
  if (negative.length > 1) return null;

  const used = upstream(nodes, sampler);
  if (!loads.every((id) => used.has(id))) return null;
  // An image loader with a linked input is not counted above: it would silently take the server file written into the workflow.
  const hidden = [...used].some((id) => {
    const n = nodes[id];
    return isNode(n) && typeof n.inputs.image === "string" && !loads.includes(id);
  });
  if (hidden) return null;
  const images = promptOrder(nodes, nodes[prompt] as ComfyNode, unordered);

  const rawSteps = inputs.steps;
  const slots: ExtraSlots = {
    sampler,
    positive: prompt,
    negative: negative[0] ?? null,
    seedField: "noise_seed" in inputs ? "noise_seed" : "seed",
    workflowSteps: typeof rawSteps === "number" && Number.isInteger(rawSteps) ? rawSteps : null,
    images,
    mask: masks[0] ?? null,
  };

  if (slots.mask !== null) {
    if (images.length !== 1) return null;
    // The mask channel must read the picture: `alpha` would read an empty mask from our opaque PNG without complaint.
    const channel = (nodes[slots.mask] as ComfyNode).inputs.channel;
    if (typeof channel !== "string" || !MASK_CHANNELS.includes(channel)) return { role: null, error: { kind: "mask-channel" } };
    return { role: "inpaint", slots };
  }
  const usesPromptField = typeof (nodes[prompt] as ComfyNode).inputs.prompt === "string";
  return images.length > 1 || usesPromptField ? { role: "references", slots } : null;
}

/** The verdict of `comfy-workflow`, unless it is a refusal and one of the two extra tasks fits. */
export function extendedClassified(entry: LibraryEntry): ExtendedClassified {
  const c = entry.classified;
  if (c.role !== null) return c;
  let graph: unknown;
  try {
    graph = JSON.parse(entry.json);
  } catch {
    return c;
  }
  return classifyGraph(graph) ?? c;
}

function isExtra(role: ExtendedRole): role is ExtraRole {
  return role === "inpaint" || role === "references";
}

/** The valid workflows of a task in folder order. */
export function extendedEntries(lib: LibraryState, role: ExtendedRole): ExtendedWorkflow[] {
  if (!isExtra(role)) return entriesOf(lib, role);
  if (lib.kind !== "ok") return [];
  const out: ExtendedWorkflow[] = [];
  for (const e of lib.entries) {
    const c = extendedClassified(e);
    if (c.role === role) out.push({ file: e.file, name: e.name, json: e.json, role: c.role, slots: c.slots });
  }
  return out;
}

/** The workflow a task runs with: the chosen file, else the first valid one, else `null`. */
export function extendedActive(lib: LibraryState, role: ExtendedRole, selected: string): ExtendedWorkflow | null {
  if (!isExtra(role)) return activeEntry(lib, role, selected);
  const all = extendedEntries(lib, role);
  return all.find((w) => w.file === selected) ?? all[0] ?? null;
}

export interface ExtraRun {
  /** PNG bytes: the source image first, then one per further `LoadImage`. */
  images: Uint8Array[];
  /** PNG, white on black, as large as the source; `inpaint` only. */
  mask: Uint8Array | null;
  prompt: string;
  negativePrompt: string;
  seed: number;
  steps: number;
  signal?: AbortSignal;
}

/** Uploads the extra images, prepares the graph and runs it as an edit. */
export async function runExtra(client: ComfyClient, wf: ExtraWorkflow, run: ExtraRun): Promise<ComfyImageResult> {
  const { slots } = wf;
  const [first, ...rest] = run.images;
  if (first === undefined || run.images.length !== slots.images.length) {
    throw new Error(`comfy: this workflow needs ${slots.images.length} image(s), got ${run.images.length}`);
  }
  if (slots.mask !== null && run.mask === null) throw new Error("comfy: this workflow needs a mask");

  const graph = JSON.parse(wf.json) as ComfyGraph;
  const set = (id: string, key: string, value: unknown): void => {
    const n = graph[id];
    if (n !== undefined) n.inputs[key] = value;
  };
  const writeText = (id: string, value: string): void => {
    const n = graph[id];
    if (n !== undefined) for (const f of textFieldsOf(n)) n.inputs[f] = value;
  };
  writeText(slots.positive, run.prompt);
  if (slots.negative !== null) writeText(slots.negative, run.negativePrompt);
  for (const [i, bytes] of rest.entries()) set(slots.images[i + 1] ?? "", "image", await client.uploadImage(bytes, run.signal));
  if (slots.mask !== null && run.mask !== null) set(slots.mask, "image", await client.uploadImage(run.mask, run.signal));

  const edit: ActiveWorkflow = {
    file: wf.file,
    name: wf.name,
    json: JSON.stringify(graph),
    role: "edit",
    slots: {
      image: slots.images[0] ?? "",
      sampler: slots.sampler,
      prompt: slots.positive,
      seedField: slots.seedField,
      stepsField: "steps",
      workflowSteps: slots.workflowSteps,
    },
  };
  return client.runEdit(edit, { imagePng: first, prompt: run.prompt, seed: run.seed, steps: run.steps, signal: run.signal });
}
