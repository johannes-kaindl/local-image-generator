// vendored from code-kit@0.143.0, src/ts/pure/comfy-library.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** A folder of ComfyUI workflows, sorted by role. The caller reads the folder and passes paths and contents.
 *
 *  Origin: local-image-generator `core/comfy/library.ts` (obsidian-kit).
 */
import { classifyWorkflow, type Classified, type RoleError, type WorkflowRole } from "./comfy-workflow";
import { baseName } from "./rel-path";

type Valid = Exclude<Classified, { role: null }>;

/** Why a file in the folder cannot be used, one reason per way out. */
export type WorkflowProblem = RoleError | { kind: "json" };

export interface LibraryEntry {
  path: string;
  /** File name in the folder; the key of the selection. */
  file: string;
  /** Display name: file name without `.api.json` or `.json`. Two files can share it. */
  name: string;
  /** The raw JSON as stored: the client parses it itself and works on the unchanged graph. */
  json: string;
  classified: Valid | { role: null; error: WorkflowProblem };
}

export type LibraryState =
  | { kind: "unconfigured" }
  | { kind: "missing"; folder: string }
  | { kind: "ok"; folder: string; entries: LibraryEntry[] };

/** A valid workflow of one role, ready for the client. */
export type ActiveWorkflow = { file: string; name: string; json: string } & Valid;

function displayName(file: string): string {
  if (file.endsWith(".api.json")) return file.slice(0, -".api.json".length);
  return file.endsWith(".json") ? file.slice(0, -".json".length) : file;
}

/** `files` is the content of the folder (any depth, any extension; only direct `.json` children count), or `null` when
 *  the folder is missing. An empty `folder` means "not set", `"/"` means the root. */
export function libraryFrom(folder: string, files: { path: string; raw: string }[] | null): LibraryState {
  if (folder.trim() === "") return { kind: "unconfigured" };
  const dir = folder.trim().replace(/[\\/]+/g, "/").replace(/^\/|\/$/g, "");
  if (files === null) return { kind: "missing", folder: dir };
  const entries: LibraryEntry[] = [];
  for (const f of files) {
    if (f.path !== (dir === "" ? baseName(f.path) : `${dir}/${baseName(f.path)}`) || !f.path.endsWith(".json")) continue;
    const file = baseName(f.path);
    let classified: LibraryEntry["classified"];
    try {
      classified = classifyWorkflow(JSON.parse(f.raw));
    } catch {
      classified = { role: null, error: { kind: "json" } };
    }
    entries.push({ path: f.path, file, name: displayName(file), json: f.raw, classified });
  }
  entries.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
  return { kind: "ok", folder: dir, entries };
}

function toActive(e: LibraryEntry): ActiveWorkflow | null {
  const c = e.classified;
  return c.role === null ? null : { file: e.file, name: e.name, json: e.json, ...c };
}

/** The valid workflows of a role, in folder order. */
export function entriesOf(s: LibraryState, role: WorkflowRole): ActiveWorkflow[] {
  if (s.kind !== "ok") return [];
  return s.entries.map(toActive).filter((a): a is ActiveWorkflow => a !== null && a.role === role);
}

/** The workflow a role runs with: the selected file, else the first valid one of that role, else `null`. A deleted
 *  selection leaves the role usable instead of blocking it silently. */
export function activeEntry(s: LibraryState, role: WorkflowRole, selected: string): ActiveWorkflow | null {
  const all = entriesOf(s, role);
  return all.find((a) => a.file === selected) ?? all[0] ?? null;
}
