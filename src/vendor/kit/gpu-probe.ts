// vendored from code-kit@0.145.0, src/ts/web/gpu-probe.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// New in code-kit (Welle 48, E27), from local-image-generator `obsidian/ort-host.ts` `checkGpu` and three-d-codeblocks
// `obsidian/webgl.ts` `isWebGLAvailable` (obsidian-kit `src/apps/`). No `obsidian` import: the document is passed in.

/** The part of `navigator.gpu` that is asked. */
export interface GpuLike {
  requestAdapter(): Promise<{ features: { has(name: string): boolean } } | null>;
}

export interface WebGpuProbeOptions {
  /** Features the adapter must have, e.g. `["shader-f16"]`. */
  features?: readonly string[];
  /** Default `navigator.gpu`. Passing the key with `undefined` means "there is none". */
  gpu?: GpuLike | undefined;
}

export type WebGpuVerdict = "ok" | "no-webgpu" | "no-feature";

/** Is there a WebGPU adapter with these features? Never rejects. */
export async function probeWebGpu(opts: WebGpuProbeOptions = {}): Promise<WebGpuVerdict> {
  const gpu = "gpu" in opts ? opts.gpu : typeof navigator === "undefined" ? undefined : (navigator as Navigator & { gpu?: GpuLike }).gpu;
  if (!gpu) return "no-webgpu";
  const adapter = await Promise.resolve()
    .then(() => gpu.requestAdapter())
    .catch(() => null);
  if (!adapter) return "no-webgpu";
  return (opts.features ?? []).every((f) => adapter.features.has(f)) ? "ok" : "no-feature";
}

/** The part of a canvas that is asked. */
export interface CanvasLike {
  getContext(kind: string): unknown;
}

/** Can a `webgl2` or `webgl` context be created on a new canvas? The caller creates it (in a plugin `() => createEl("canvas")`; the
 *  Community Store reports a direct element creation in a vendored file). The probe's context is given back at once: it would
 *  otherwise count against the browser's limit until it is collected. */
export function isWebGlAvailable(createCanvas: () => CanvasLike): boolean {
  try {
    const canvas = createCanvas();
    const context = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    if (!context) return false;
    (context as { getExtension?: (name: string) => { loseContext(): void } | null }).getExtension?.("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}
