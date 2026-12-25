// vendored from obsidian-kit@0.168.0, src/apps/local-image-generator/obsidian/sketch-init.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Skizze als Vorlage (DrawPad-Brücke 4): die Zeichenfläche kommt aus dem Kit (DrawPad übernimmt, wenn es bereit ist, sonst öffnet das Kit dieselbe Fläche). Abgelegt wird nur das
// PNG — der Verlauf stellt eine Vorlage über ihren Vault-Pfad wieder her, und dafür braucht es eine Bilddatei. Die Skizze selbst wird nicht gespeichert (`save: false`).
import { Notice, type App, type TFile } from "obsidian";
import { requestSketchWithKit } from "../../../kit-obsidian/sketch-host";
import { isSketchError } from "../../../kit/drawpad-provider";
import { readSketchSvg } from "../../../kit/sketch-svg";
import { errorMessage } from "../../../kit/error-message";
import { localFileStamp } from "../../../kit/local-stamp";
import { t } from "../../../kit/i18n";

export interface SketchInitOptions {
  /** Plugin-ID des Aufrufers. */
  caller: string;
  /** Rahmen in Pixeln: die eingestellte Ergebnisgröße. */
  frame: { width: number; height: number };
  /** Legt das PNG im Vault ab (der Schreibweg der App, mit freiem Namen und Reservierung). */
  write: (filename: string, bytes: ArrayBuffer) => Promise<TFile>;
}

/** `null`: abgebrochen oder gescheitert (dann steht die Meldung schon da). */
export async function sketchToInitFile(app: App, o: SketchInitOptions): Promise<TFile | null> {
  const sketch = await requestSketchWithKit(app, { caller: o.caller, frame: o.frame, save: false });
  if (sketch === null) return null;
  // Schließen ohne Strich gilt im Fenster als „fertig“; ein leeres PNG soll weder im Vault landen noch die gewählte Vorlage ersetzen.
  const read = readSketchSvg(sketch.svg);
  if (read.ok && read.document.strokes.length === 0) return null;
  const png = await sketch.toPng();
  if (isSketchError(png)) {
    new Notice(t("notice.saveFailed", png.message));
    return null;
  }
  try {
    return await o.write(`lig-${localFileStamp(new Date(), { compact: true, seconds: true })}-sketch.png`, new Uint8Array(png).buffer);
  } catch (e) {
    new Notice(t("notice.saveFailed", errorMessage(e)));
    return null;
  }
}
