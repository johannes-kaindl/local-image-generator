// vendored from code-kit@0.143.0, src/ts/pure/comfy-workflow.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** Read and patch a ComfyUI workflow in API format.
 *
 *  The insertion points are found through the explicit node links (`"positive": ["6", 0]`), not through class names, so
 *  one code path serves SDXL, Flux and Z-Image-Turbo graphs, which are built differently. A text node is recognised by the
 *  name of its prompt inputs ({@link TEXT_FIELDS}), and every one it has receives the prompt.
 *
 *  Origin: local-image-generator `core/comfy/workflow.ts` (obsidian-kit), itself from yijing-oracle.
 */

/** An element or field the code above has already established. A plain `!` is "unnecessary" for code-kit's lint and required
 *  under a consumer's `noUncheckedIndexedAccess`; a call satisfies both. */
function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error("comfy: a value the workflow check established is missing");
  return value;
}

export interface ComfyNode {
  class_type: string;
  inputs: Record<string, unknown>;
}
export type ComfyGraph = Record<string, ComfyNode>;

export interface WorkflowSlots {
  sampler: string;
  /** The node that receives the prompt in its text inputs: the node linked to `positive`, or the one text node upstream of it. */
  positive: string;
  /** As `positive`, for the negative prompt. `null` when the negative side has no text node of its own (for example
   *  `ConditioningZeroOut` over the positive text): the negative prompt has no place then and `patchWorkflow` drops it. A host
   *  that offers a negative field should disable it. */
  negative: string | null;
  latent: string;
  /** Differs by sampler: KSampler has "seed", KSamplerAdvanced and SamplerCustom have "noise_seed". */
  seedField: "seed" | "noise_seed";
  /** Not nullable: a sampler without a steps field is refused, so a caller always knows the step count it ran with. */
  stepsField: "steps";
  /** The step count set in the workflow, as a start value for a slider. `null` when the field links to another node. */
  workflowSteps: number | null;
}

export type InspectError =
  | { kind: "not-an-object" }
  | { kind: "no-sampler" }
  | { kind: "ambiguous-sampler"; ids: string[] }
  | { kind: "dangling-ref"; field: string; id: string }
  | { kind: "no-steps-field" }
  | { kind: "no-size-fields" }
  | { kind: "no-prompt-node" }
  | { kind: "ambiguous-prompt-node"; ids: string[] };

export type InspectResult =
  | { ok: true; slots: WorkflowSlots }
  | { ok: false; error: InspectError };

const LINK_FIELDS = ["positive", "negative", "latent_image"] as const;

function isNode(v: unknown): v is ComfyNode {
  if (typeof v !== "object" || v === null) return false;
  const n = v as Partial<ComfyNode>;
  return typeof n.class_type === "string" && typeof n.inputs === "object" && n.inputs !== null;
}

/** The prompt inputs of the text encode nodes, read off ComfyUI 0.43.0: `text` (`CLIPTextEncode`, SDXL refiner),
 *  `text_g`/`text_l` (`CLIPTextEncodeSDXL`), `clip_l`/`t5xxl` (`CLIPTextEncodeFlux`), with `clip_g` (`CLIPTextEncodeSD3`)
 *  and `llama` (`CLIPTextEncodeHiDream`). */
const TEXT_FIELDS = ["text", "text_g", "text_l", "clip_l", "clip_g", "t5xxl", "llama"] as const;

function textFields(n: ComfyNode): string[] {
  return TEXT_FIELDS.filter((f) => f in n.inputs);
}

/** The same prompt into every prompt input the node has. */
function writeText(n: ComfyNode, value: string): void {
  for (const f of textFields(n)) n.inputs[f] = value;
}

/** A link in the API format is `[nodeId, outputIndex]`. */
function refTarget(v: unknown): string | null {
  return Array.isArray(v) && typeof v[0] === "string" ? v[0] : null;
}

/** The nodes that take the prompt of one side of the sampler: `start` itself if it has a text input, else the nearest
 *  nodes with one upstream of it. A node that takes both `positive` and `negative` (`ControlNetApplyAdvanced`) is followed
 *  on the asked side only. */
function textNodes(nodes: Record<string, unknown>, start: string, side: "positive" | "negative"): string[] {
  const found: string[] = [];
  const seen = new Set<string>([start]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const id = must(queue[head]);
    const n = nodes[id];
    if (!isNode(n)) continue;
    if (textFields(n).length > 0) {
      found.push(id);
      continue;
    }
    const fork = refTarget(n.inputs.positive) !== null && refTarget(n.inputs.negative) !== null;
    // `clip` and `model` carry no conditioning; a loader behind them may have a `text` of its own (LoRA tag loader).
    const next = Object.entries(n.inputs).filter(([name]) => name !== "clip" && name !== "model").map(([, v]) => v);
    for (const v of fork ? [n.inputs[side]] : next) {
      const t = refTarget(v);
      if (t !== null && !seen.has(t)) {
        seen.add(t);
        queue.push(t);
      }
    }
  }
  return found;
}

export function inspectWorkflow(graph: unknown): InspectResult {
  if (typeof graph !== "object" || graph === null || Array.isArray(graph)) {
    return { ok: false, error: { kind: "not-an-object" } };
  }
  const nodes = graph as Record<string, unknown>;

  // The sampler is the node that takes positive, negative AND latent_image. No class name list: KSampler,
  // KSamplerAdvanced and SamplerCustom all satisfy this (measured against ComfyUI 0.30.0), and so will future ones.
  const candidates = Object.keys(nodes).filter((id) => {
    const n = nodes[id];
    return isNode(n) && LINK_FIELDS.every((f) => f in n.inputs);
  });

  if (candidates.length === 0) return { ok: false, error: { kind: "no-sampler" } };
  if (candidates.length > 1) {
    return { ok: false, error: { kind: "ambiguous-sampler", ids: candidates } };
  }

  const samplerId = must(candidates[0]);
  const sampler = nodes[samplerId] as ComfyNode;

  const resolved: Record<string, string> = {};
  for (const field of LINK_FIELDS) {
    const target = refTarget(sampler.inputs[field]);
    if (target === null || !isNode(nodes[target])) {
      return { ok: false, error: { kind: "dangling-ref", field, id: String(target ?? "") } };
    }
    resolved[field] = target;
  }

  // Usable means every value can be set. The check sits here and not in `patchWorkflow`, which does not judge.
  if (!("steps" in sampler.inputs)) return { ok: false, error: { kind: "no-steps-field" } };
  const latentInputs = (nodes[must(resolved.latent_image)] as ComfyNode).inputs;
  if (!("width" in latentInputs) || !("height" in latentInputs)) {
    return { ok: false, error: { kind: "no-size-fields" } };
  }
  const rawSteps = sampler.inputs.steps;

  // The linked node need not be the text node (FluxGuidance in between): writing a text there would lose the prompt silently.
  const positive = textNodes(nodes, must(resolved.positive), "positive");
  if (positive.length === 0) return { ok: false, error: { kind: "no-prompt-node" } };
  if (positive.length > 1) return { ok: false, error: { kind: "ambiguous-prompt-node", ids: positive } };
  // A negative side that ends in the positive text node has no text of its own; writing there would overwrite the prompt.
  const negative = textNodes(nodes, must(resolved.negative), "negative").filter((id) => id !== positive[0]);
  if (negative.length > 1) return { ok: false, error: { kind: "ambiguous-prompt-node", ids: negative } };

  return {
    ok: true,
    slots: {
      sampler: samplerId,
      positive: must(positive[0]),
      negative: negative[0] ?? null,
      latent: must(resolved.latent_image),
      // Read the field name off the node: a blind `seed` on KSamplerAdvanced adds an unused field and every run comes
      // out identical, silently.
      seedField: "noise_seed" in sampler.inputs ? "noise_seed" : "seed",
      stepsField: "steps",
      // A link (["9", 0]) can be patched but is no start value; only a literal shows what the author set.
      workflowSteps: typeof rawSteps === "number" && Number.isInteger(rawSteps) ? rawSteps : null,
    },
  };
}

export interface PatchValues {
  prompt: string;
  negativePrompt: string;
  seed: number;
  /** See {@link WorkflowSlots.stepsField}. */
  steps: number;
  width: number;
  height: number;
}

/** Set the values in a **copy** of the graph. Everything not named in `slots` stays: sampler name, scheduler, CFG,
 *  LoRAs and upscalers belong to the user. **Contract:** `slots` comes from `inspectWorkflow()` of the **same graph**. */
export function patchWorkflow(graph: ComfyGraph, slots: WorkflowSlots, v: PatchValues): ComfyGraph {
  const out = structuredClone(graph);

  writeText(must(out[slots.positive]), v.prompt);
  if (slots.negative !== null) writeText(must(out[slots.negative]), v.negativePrompt);
  must(out[slots.sampler]).inputs[slots.seedField] = v.seed;
  must(out[slots.sampler]).inputs[slots.stepsField] = v.steps;

  // Not every latent node has a size (LatentFromBatch); a blind width/height would add a dead field.
  const latent = must(out[slots.latent]).inputs;
  if ("width" in latent) latent.width = v.width;
  if ("height" in latent) latent.height = v.height;

  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// The role of a workflow, read off the graph: generate (txt2img), edit, upscale, img2img, ControlNet Canny.
//
// An image input is a node whose `image` input is a file name (string literal) and which takes no link itself (the shape
// of ComfyUI's `LoadImage`). Without one, `inspectWorkflow` decides alone. With one, the graph says what the image does:
//  - img2img: it goes through `VAEEncode` (`pixels`) into the sampler's latent and the sampler's `denoise` is below 1.
//    Inpainting (a latent node with a `mask`) is refused.
//  - controlnet-canny: an apply node (`control_net`, `image`, `strength`) gets the image through an edge detector (a node
//    with `low_threshold`/`high_threshold`, ComfyUI's `Canny`) and the latent is an empty one with a size.
//  - edit: it reaches the sampler's latent without `VAEEncode`. No negative slot: behind a reference node such as
//    `ReferenceMultiLatent` both text nodes are reachable from `positive`.

export type WorkflowRole = "txt2img" | "edit" | "upscale" | "img2img" | "controlnet-canny";

export interface EditSlots {
  /** The image input; receives the name of the uploaded template. */
  image: string;
  sampler: string;
  /** The one text node upstream of `positive`; receives the instruction. */
  prompt: string;
  seedField: "seed" | "noise_seed";
  stepsField: "steps";
  /** As {@link WorkflowSlots.workflowSteps}. */
  workflowSteps: number | null;
}

export interface UpscaleSlots {
  image: string;
  /** A node with `width`/`height` directly behind the image input and in front of the upscaler (ComfyUI's
   *  `ImageScale`); it is set to the size of the template. `null` if there is none: the workflow runs, but on Apple
   *  GPUs the upscale models produce stripes without this step. */
  prescale: string | null;
}

export interface Img2imgSlots {
  image: string;
  sampler: string;
  positive: string;
  /** As {@link WorkflowSlots.negative}. */
  negative: string | null;
  seedField: "seed" | "noise_seed";
  stepsField: "steps";
  /** As {@link WorkflowSlots.workflowSteps}. */
  workflowSteps: number | null;
  /** The `denoise` set on the sampler (below 1), as a start value for a slider. */
  workflowDenoise: number;
}

/** The txt2img slots (the size is that of the empty latent) plus the image and the apply node. */
export interface ControlNetSlots extends WorkflowSlots {
  image: string;
  /** The node with `control_net`, `image` and `strength`. */
  apply: string;
  /** `null` when `strength` links to another node. */
  workflowStrength: number | null;
}

export type RoleError =
  | InspectError
  | { kind: "ambiguous-image-input"; ids: string[] }
  | { kind: "img2img-unsupported" }
  | { kind: "controlnet-unsupported" }
  | { kind: "image-not-in-latent" }
  | { kind: "no-upscaler" };

export type Classified =
  | { role: "txt2img"; slots: WorkflowSlots }
  | { role: "edit"; slots: EditSlots }
  | { role: "upscale"; slots: UpscaleSlots }
  | { role: "img2img"; slots: Img2imgSlots }
  | { role: "controlnet-canny"; slots: ControlNetSlots }
  | { role: null; error: RoleError };

function isImageInput(n: ComfyNode): boolean {
  if (typeof n.inputs.image !== "string") return false;
  return Object.values(n.inputs).every((v) => refTarget(v) === null);
}

/** Every node `start` depends on, `start` included (breadth-first over all links). */
function upstream(nodes: Record<string, unknown>, start: string): Set<string> {
  const seen = new Set<string>([start]);
  const queue = [start];
  // By index, not `shift()`: shifting is linear per step and the walk was quadratic on a long chain.
  for (let head = 0; head < queue.length; head++) {
    const n = nodes[must(queue[head])];
    if (!isNode(n)) continue;
    for (const v of Object.values(n.inputs)) {
      const t = refTarget(v);
      if (t !== null && !seen.has(t)) {
        seen.add(t);
        queue.push(t);
      }
    }
  }
  return seen;
}

export function classifyWorkflow(graph: unknown): Classified {
  if (typeof graph !== "object" || graph === null || Array.isArray(graph)) {
    return { role: null, error: { kind: "not-an-object" } };
  }
  const nodes = graph as Record<string, unknown>;
  const ids = Object.keys(nodes);
  const node = (id: string): ComfyNode | null => (isNode(nodes[id]) ? nodes[id] : null);

  const images = ids.filter((id) => {
    const n = node(id);
    return n !== null && isImageInput(n);
  });
  if (images.length > 1) return { role: null, error: { kind: "ambiguous-image-input", ids: images } };
  if (images.length === 0) {
    const r = inspectWorkflow(graph);
    return r.ok ? { role: "txt2img", slots: r.slots } : { role: null, error: r.error };
  }
  const image = must(images[0]);

  const samplers = ids.filter((id) => {
    const n = node(id);
    return n !== null && LINK_FIELDS.every((f) => f in n.inputs);
  });

  if (samplers.length === 0) {
    const upscaler = ids.find((id) => refTarget(node(id)?.inputs.upscale_model) !== null);
    if (upscaler === undefined) return { role: null, error: { kind: "no-upscaler" } };
    const before = upstream(nodes, upscaler);
    const prescale = ids.find((id) => {
      const n = node(id);
      return n !== null && before.has(id) && typeof n.inputs.width === "number" && typeof n.inputs.height === "number"
        && refTarget(n.inputs.image) === image;
    });
    return { role: "upscale", slots: { image, prescale: prescale ?? null } };
  }
  if (samplers.length > 1) return { role: null, error: { kind: "ambiguous-sampler", ids: samplers } };
  const samplerId = must(samplers[0]);
  const sampler = must(node(samplerId));

  if (ids.some((id) => refTarget(node(id)?.inputs.control_net) !== null)) return classifyControlNet(nodes, image);
  const latentId = refTarget(sampler.inputs.latent_image);
  const latent = latentId === null ? null : node(latentId);
  if (latentId === null || latent === null) {
    return { role: null, error: { kind: "dangling-ref", field: "latent_image", id: String(latentId ?? "") } };
  }
  if (refTarget(latent.inputs.pixels) !== null) return classifyImg2img(nodes, image, samplerId, latent);
  if (!upstream(nodes, latentId).has(image)) return { role: null, error: { kind: "image-not-in-latent" } };

  const positiveId = refTarget(sampler.inputs.positive);
  if (positiveId === null || node(positiveId) === null) {
    return { role: null, error: { kind: "dangling-ref", field: "positive", id: String(positiveId ?? "") } };
  }
  const reach = upstream(nodes, positiveId);
  const texts = ids.filter((id) => {
    const n = node(id);
    return n !== null && reach.has(id) && textFields(n).length > 0;
  });
  if (texts.length === 0) return { role: null, error: { kind: "no-prompt-node" } };
  if (texts.length > 1) return { role: null, error: { kind: "ambiguous-prompt-node", ids: texts } };

  if (!("steps" in sampler.inputs)) return { role: null, error: { kind: "no-steps-field" } };
  const rawSteps = sampler.inputs.steps;
  return {
    role: "edit",
    slots: {
      image,
      sampler: samplerId,
      prompt: must(texts[0]),
      seedField: "noise_seed" in sampler.inputs ? "noise_seed" : "seed",
      stepsField: "steps",
      workflowSteps: typeof rawSteps === "number" && Number.isInteger(rawSteps) ? rawSteps : null,
    },
  };
}

function classifyImg2img(nodes: Record<string, unknown>, image: string, samplerId: string, latent: ComfyNode): Classified {
  const sampler = nodes[samplerId] as ComfyNode;
  const { denoise, steps } = sampler.inputs;
  // At 1 the template is ignored; a link gives no start value; a mask means inpainting.
  if (typeof denoise !== "number" || !(denoise >= 0 && denoise < 1) || "mask" in latent.inputs) {
    return { role: null, error: { kind: "img2img-unsupported" } };
  }
  if (!upstream(nodes, must(refTarget(latent.inputs.pixels))).has(image)) {
    return { role: null, error: { kind: "image-not-in-latent" } };
  }
  const side: Record<"positive" | "negative", string[]> = { positive: [], negative: [] };
  for (const field of ["positive", "negative"] as const) {
    const target = refTarget(sampler.inputs[field]);
    if (target === null || !isNode(nodes[target])) {
      return { role: null, error: { kind: "dangling-ref", field, id: String(target ?? "") } };
    }
    side[field] = textNodes(nodes, target, field);
  }
  const { positive } = side;
  if (positive.length === 0) return { role: null, error: { kind: "no-prompt-node" } };
  if (positive.length > 1) return { role: null, error: { kind: "ambiguous-prompt-node", ids: positive } };
  const negative = side.negative.filter((id) => id !== positive[0]);
  if (negative.length > 1) return { role: null, error: { kind: "ambiguous-prompt-node", ids: negative } };
  if (!("steps" in sampler.inputs)) return { role: null, error: { kind: "no-steps-field" } };
  return {
    role: "img2img",
    slots: {
      image,
      sampler: samplerId,
      positive: must(positive[0]),
      negative: negative[0] ?? null,
      seedField: "noise_seed" in sampler.inputs ? "noise_seed" : "seed",
      stepsField: "steps",
      workflowSteps: typeof steps === "number" && Number.isInteger(steps) ? steps : null,
      workflowDenoise: denoise,
    },
  };
}

function classifyControlNet(nodes: Record<string, unknown>, image: string): Classified {
  const unsupported: Classified = { role: null, error: { kind: "controlnet-unsupported" } };
  const ids = Object.keys(nodes);
  // `SetUnionControlNetType` takes a `control_net` link too; only an apply node takes an image and a strength with it.
  const applies = ids.filter((id) => {
    const n = nodes[id];
    return isNode(n) && refTarget(n.inputs.control_net) !== null && refTarget(n.inputs.image) !== null && "strength" in n.inputs;
  });
  if (applies.length !== 1) return unsupported;
  const applyId = must(applies[0]);
  const apply = nodes[applyId] as ComfyNode;
  const hint = upstream(nodes, must(refTarget(apply.inputs.image)));
  if (!hint.has(image)) return unsupported;
  const canny = [...hint].some((id) => {
    const n = nodes[id];
    return isNode(n) && "low_threshold" in n.inputs && "high_threshold" in n.inputs;
  });
  if (!canny) return unsupported;

  const inspected = inspectWorkflow(nodes);
  if (!inspected.ok) return { role: null, error: inspected.error };
  const { slots } = inspected;
  // ControlNet on top of img2img is a third promise; an apply node the sampler does not use does nothing.
  if ("pixels" in (nodes[slots.latent] as ComfyNode).inputs) return unsupported;
  if (!upstream(nodes, must(refTarget((nodes[slots.sampler] as ComfyNode).inputs.positive))).has(applyId)) return unsupported;
  const strength = apply.inputs.strength;
  return {
    role: "controlnet-canny",
    slots: { ...slots, image, apply: applyId, workflowStrength: typeof strength === "number" ? strength : null },
  };
}

/** Instruction, seed, steps and the uploaded image name in a **copy**. **Contract** as for `patchWorkflow`: `slots`
 *  comes from `classifyWorkflow` of the same graph. */
export function patchEdit(
  graph: ComfyGraph,
  slots: EditSlots,
  v: { prompt: string; seed: number; steps: number; imageName: string },
): ComfyGraph {
  const out = structuredClone(graph);
  writeText(must(out[slots.prompt]), v.prompt);
  must(out[slots.sampler]).inputs[slots.seedField] = v.seed;
  must(out[slots.sampler]).inputs[slots.stepsField] = v.steps;
  must(out[slots.image]).inputs.image = v.imageName;
  return out;
}

/** The uploaded image name and, if there is a pre-scale node, its size, in a **copy**. The size is that of the
 *  template: the pre-scale must not change the picture. **Contract** as for `patchEdit`. */
export function patchUpscale(
  graph: ComfyGraph,
  slots: UpscaleSlots,
  v: { imageName: string; width: number; height: number },
): ComfyGraph {
  const out = structuredClone(graph);
  must(out[slots.image]).inputs.image = v.imageName;
  if (slots.prescale !== null) {
    must(out[slots.prescale]).inputs.width = v.width;
    must(out[slots.prescale]).inputs.height = v.height;
  }
  return out;
}

/** Prompts, seed, steps, denoise and the uploaded image name in a **copy**. The result has the size of the template.
 *  Without `denoise` the workflow's own value stays. **Contract** as for `patchEdit`. */
export function patchImg2img(
  graph: ComfyGraph,
  slots: Img2imgSlots,
  v: { prompt: string; negativePrompt: string; seed: number; steps: number; denoise?: number; imageName: string },
): ComfyGraph {
  const out = structuredClone(graph);
  writeText(must(out[slots.positive]), v.prompt);
  if (slots.negative !== null) writeText(must(out[slots.negative]), v.negativePrompt);
  const sampler = must(out[slots.sampler]).inputs;
  sampler[slots.seedField] = v.seed;
  sampler[slots.stepsField] = v.steps;
  if (v.denoise !== undefined) sampler.denoise = v.denoise;
  must(out[slots.image]).inputs.image = v.imageName;
  return out;
}

/** As `patchWorkflow`, plus the uploaded sketch and, if given, the strength, in a **copy**. **Contract** as for `patchEdit`. */
export function patchControlNet(
  graph: ComfyGraph,
  slots: ControlNetSlots,
  v: PatchValues & { imageName: string; strength?: number },
): ComfyGraph {
  const out = patchWorkflow(graph, slots, v);
  must(out[slots.image]).inputs.image = v.imageName;
  if (v.strength !== undefined) must(out[slots.apply]).inputs.strength = v.strength;
  return out;
}
