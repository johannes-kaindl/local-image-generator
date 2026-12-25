// vendored from code-kit@0.145.0, src/ts/pure/oom-error.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// New in code-kit (Welle 48, E27), from local-image-generator `core/engine-errors.ts` (obsidian-kit `src/apps/`).
// A best-effort reading of error text, no guarantee: no reliable signal is measured for the WebGPU path of a renderer. The words
// are those of the layers the data runs through: C++ `bad_alloc`, Emscripten `Aborted(OOM)`, V8 `Array buffer allocation failed`,
// and the WebGPU object `GPUOutOfMemoryError`. A miss leaves the caller its generic error path.

const OOM_SIGNALS: readonly string[] = ["bad_alloc", "out of memory", "aborted(oom)", "gpuoutofmemoryerror", "array buffer allocation failed"];

function errorText(e: unknown): string {
  try {
    if (e instanceof Error) return `${e.name} ${e.message}`;
    // A `GPUOutOfMemoryError` is a `GPUError`, not an `Error`: its default `toString` carries the name.
    return String(e);
  } catch {
    return "";
  }
}

/** Does this caught value say that memory ran out? Never throws. `extraSignals` are further lower-case substrings. */
export function isOutOfMemoryError(e: unknown, extraSignals: readonly string[] = []): boolean {
  const text = errorText(e).toLowerCase();
  return [...OOM_SIGNALS, ...extraSignals].some((signal) => text.includes(signal));
}
