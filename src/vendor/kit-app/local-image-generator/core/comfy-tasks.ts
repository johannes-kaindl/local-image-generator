// vendored from obsidian-kit@0.166.0, src/apps/local-image-generator/core/comfy-tasks.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Die Aufgaben des comfy-Modus: code-kits Rollen aus `comfy-workflow` plus die beiden aus `comfy-extra`.
// code-kit 0.142.0 nimmt in `extendedEntries`/`extendedActive` die Typen `img2img` und `controlnet-canny` nicht an (`ExtendedRole`); für die
// beiden fragt dieses Modul `comfy-library` direkt, was code-kit für sie intern auch tut. Entfällt, sobald `ExtendedRole` sie umfasst.
import { extendedActive, extendedEntries, type ExtendedWorkflow, type ExtraRole } from "../../../kit/comfy-extra";
import { activeEntry, entriesOf, type LibraryState } from "../../../kit/comfy-library";
import type { WorkflowRole } from "../../../kit/comfy-workflow";

export type ComfyTask = WorkflowRole | ExtraRole;

/** Die gültigen Workflows einer Aufgabe in Ordner-Reihenfolge. */
export function taskEntries(lib: LibraryState, task: ComfyTask): ExtendedWorkflow[] {
  return task === "img2img" || task === "controlnet-canny" ? entriesOf(lib, task) : extendedEntries(lib, task);
}

/** Der Workflow, mit dem eine Aufgabe rechnet: die gewählte Datei, sonst die erste gültige, sonst `null`. */
export function taskActive(lib: LibraryState, task: ComfyTask, selected: string): ExtendedWorkflow | null {
  return task === "img2img" || task === "controlnet-canny" ? activeEntry(lib, task, selected) : extendedActive(lib, task, selected);
}
