// vendored from obsidian-kit@0.166.0, src/apps/local-image-generator/core/history.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Prompt-Historie — pure. MRU: neueste zuerst. Dedup nach vollem Rezept (prompt+seed+steps),
// damit Variationen (gleicher Prompt, anderer Seed) erhalten bleiben, aber echte 1:1-
// Wiederholungen kollabieren. Das Limit ist bewusst eine Konstante (YAGNI, kein Regler).
import type { HistoryEntry } from "./settings";

export const HISTORY_LIMIT = 20;

function recipeKey(e: HistoryEntry): string {
  // Seit 0.4 mehrmodellig: model + Größe gehören zum Rezept — dasselbe Prompt-Tupel auf
  // anderem Modell/Format ist ein anderes Ergebnis und darf nicht kollabieren.
  // JSON-Tupel als Schlüssel, damit ein Prompt mit Ziffern/Leerzeichen keine falsche
  // Kollision mit Seed/Steps erzeugt.
  // Seit 0.5: negativePrompt + cfg gehören ebenfalls zum Rezept — ans Ende
  // angehängt, damit bestehende Kollisions-Logik für die älteren Felder unverändert bleibt.
  return JSON.stringify([
    e.prompt.trim(),
    e.seed,
    e.steps,
    e.model,
    e.width,
    e.height,
    e.negativePrompt.trim(),
    e.cfg,
    // Aufgabe und zusätzliche Referenzen: derselbe Prompt mit anderen Bildern ist ein anderes Rezept.
    e.task ?? "",
    e.references ?? [],
    // Vorlage, Ausschnitt, Stärke und Workflow ebenso: sonst verdrängt ein Lauf den vorigen aus dem Verlauf.
    e.initImage,
    e.initCrop,
    e.denoising,
    e.workflow ?? "",
  ]);
}

/** Nimmt ein Rezept vorn auf; identisches Rezept wandert nach vorn statt zu doppeln.
 *  Leere/Whitespace-Prompts werden ignoriert. Prompt wird getrimmt gespeichert. */
export function pushHistory(list: readonly HistoryEntry[], entry: HistoryEntry): HistoryEntry[] {
  const prompt = entry.prompt.trim();
  if (prompt === "") return [...list];
  const normalized: HistoryEntry = { ...entry, prompt };
  const key = recipeKey(normalized);
  return [normalized, ...list.filter((e) => recipeKey(e) !== key)].slice(0, HISTORY_LIMIT);
}

/** Gruppiert nach Prompt. Gruppen nach jüngstem Eintrag zuerst (die Liste ist MRU, also
 *  entspricht das der Reihenfolge des ersten Auftretens), innerhalb der Gruppe neueste zuerst. */
export function groupByPrompt(list: readonly HistoryEntry[]): { prompt: string; entries: HistoryEntry[] }[] {
  const groups: { prompt: string; entries: HistoryEntry[] }[] = [];
  const byPrompt = new Map<string, HistoryEntry[]>();
  for (const e of list) {
    let bucket = byPrompt.get(e.prompt);
    if (!bucket) {
      bucket = [];
      byPrompt.set(e.prompt, bucket);
      groups.push({ prompt: e.prompt, entries: bucket });
    }
    bucket.push(e);
  }
  return groups;
}

/** Entfernt genau den passenden Eintrag über Wert-Gleichheit (nicht Index — Index-Falle
 *  aus REGISTRY Z.84: eine parallele Mutation verschiebt Indizes). */
export function deleteEntry(list: readonly HistoryEntry[], entry: HistoryEntry): HistoryEntry[] {
  const key = recipeKey(entry);
  return list.filter((e) => !(e.created === entry.created && recipeKey(e) === key));
}

/** Länge des einzeiligen Labels in der Historie-Anzeige (Zeichen). Gekürzt wird mit `chatTitle` aus code-kit, Rückfall bei leerem Prompt ist `""`. */
export const HISTORY_LABEL_MAX = 60;
