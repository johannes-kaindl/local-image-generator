/**
 * GUI-Smoke-Treiber — fährt die Checkliste aus `docs/SMOKE.md` gegen ein **laufendes**
 * Obsidian statt von Hand.
 *
 * Herkunft: CDP-Brücke (Klasse `Cdp`, `waitFor`, `record`) unverändert vendored aus
 * `obsidian-plugins/repos/3d-codeblocks/scripts/gui-smoke.ts` (Skill `gui-smoke-setup`, n=2).
 * Sie trägt teuer erkaufte Details — Fenster-Auswahl per Vault-Titel, Fokus-Erzwingung,
 * Renderer-Ausnahmen durchreichen. Alles ab „Prüfpunkte" ist plugin-eigen.
 *
 * Warum getrackt (CORE-TEST-02 b): Die Naht zum Host sieht kein Unit-Test. Der Bug, den
 * 0.5.0 zuletzt trug (`1d1c046`: Draw Things meldet das Modell als `model`, nicht
 * `sd_model_checkpoint`), war auf Protokollebene messbar — aber dass er als
 * `model: unknown` in JEDER Ergebnis-Notiz landete, zeigte erst der Blick auf das Produkt.
 * Genau diese Kette prüft Punkt 3 und 8.
 *
 * ## Voraussetzung: eine Zweitinstanz, nie die laufende Instanz
 *
 * Obsidian ist geteilte Infrastruktur: ein `quit` trifft die Instanz, an der moeglicherweise eine
 * andere Session arbeitet. Dieser Treiber laeuft deshalb gegen eine eigene Instanz mit eigenem
 * Profil und eigenem Port; `--port` ist Pflicht, es gibt keinen Standardport.
 *
 * Lauf: `tools/obsidian-cdp/messlauf.sh` (Dach, README § Messlauf in einem Aufruf) startet die Zweitinstanz, hält den Lock (`--exclusive focus`, davor, mit `export`)
 * und räumt auf; das Rezept steht nur dort. Für diesen Treiber: `REPO=local-image-generator SETUP_BEFEHL='npm run shots -- --setup'`.
 *
 * Vertrauensdialog und Restricted Mode eines frischen Profils erledigt der Treiber selbst
 * (`bereiteInstanzVor`); je Messlauf ein frischer Prozess, der erste Lauf nach der Profilanlage ist
 * ein Aufwaermlauf. Der Treiber deployt und laedt das Plugin selbst neu.
 *
 * ## Bilanz
 *
 * Vier Zustaende (CORE-TEST-19): gruen · rot · uebersprungen · nichts gemessen. `PUNKTE` ist der
 * Nenner. „Uebersprungen" heisst nur: in dieser Lage nicht angefordert oder nicht anwendbar
 * (`--builtin` fehlt, `--quick`, kein WebGPU). Fehlt eine Vorbedingung (Server, Mock, Zustand
 * nicht herstellbar), ist der Punkt „nichts gemessen" und der Lauf endet mit Exit 1; ein Abbruch
 * des Treibers ist Exit 2.
 *
 * ⚠️ **Gefahren wird gegen den eigenen Staging-Vault (`$STAGING_VAULTS_DIR/<repo>`), nicht
 * gegen den Produktivvault.** Dort liegt der installierte Store-Build, und `manifest.version`
 * verraet den Unterschied nicht — beide tragen dieselbe Nummer. Ein Lauf gegen Pallas misst
 * also im Zweifel fremden Code (gemessen im Dach am 2026-08-28: 4 von 8 gruenen Laeufen jenes
 * Tages liefen auf Store-Builds).
 *
 * Dazu ein **laufender A1111-kompatibler Bildserver** (Draw Things, AUTOMATIC1111, Forge,
 * SD.Next) auf dem Endpunkt, der in den Plugin-Settings steht — ein fehlender Server ist kein
 * Plugin-Defekt, und der Treiber behandelt ihn auch nicht so: er prüft die Erreichbarkeit
 * vorab und sagt an, was fehlt. Ein vollständiger Lauf bricht dann ab (die Punkte 5–11
 * erzeugen ein echtes Bild); `--quick` läuft weiter, misst die Punkte 2, 3, 4 und 18e/19 aber
 * nicht („nichts gemessen", Exit 1) — sie vergleichen gegen den Server oder hängen an einer
 * bestehenden Verbindung — und überspringt 5–11 per Flag. Ein Teil-Lauf steht so in der
 * Abschlusszeile und endet nicht grün.
 *
 * Antwortet der Server dagegen FALSCH (HTTP-Fehler, kein Modellname), bleibt es ein Abbruch:
 * das ist ein Befund, keine fehlende Umgebung.
 *
 * Dann, mit deployter Plugin-Version (`npm run deploy`):
 *
 * ```bash
 * npm run smoke:gui -- --port <port> --vault <name>
 * npm run smoke:gui -- --port <port> --vault <name> --steps 8 --keep
 * npm run smoke:gui -- --port <port> --vault <name> --endpoint http://127.0.0.1:7861   # Endpunkt und Modus selbst setzen (ohne Angabe: Eintrag der Settings, sonst der Mock auf 7861)
 * npm run smoke:gui -- --port <port> --vault <name> --echter-server http://127.0.0.1:7860   # Punkt 51 gegen Draw Things, Rest am Mock
 * npm run smoke:gui -- --port <port> --vault <name> --builtin                # + Punkte 13–16, 20–25 (eingebaute Engine)
 *
 * Punkt 17 (modusabhängige Regler, gerendert gemessen) läuft in JEDEM Lauf — er braucht weder
 * Server noch Assets noch Generierung, nur einen Moduswechsel und `getComputedStyle`.
 *   (braucht `npm run smoke:assets` in einem zweiten Terminal — lokaler Asset-Server auf 7862;
 *    --assets <url> nennt eine andere Basis. Der Lauf löscht und lädt die Modell-Dateien des
 *    Plugin-Caches neu — deshalb nur gegen den lokalen Server, nie gegen das HF-Repo.)
 * ```
 *
 * ⚠️ Chromium drosselt das Rendering nicht-fokussierter Fenster: ohne `requireVisible` bleibt die
 * View leer und man debuggt ein Phantom (CORE-TEST-02). Nicht `osascript activate`: das holt die
 * laufende Instanz nach vorn statt der Zweitinstanz.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { join } from "node:path";
// Die CDP-Brücke liegt seit 2026-08-16 zentral im Dach (tools/obsidian-cdp/) und wird
// importiert, nicht vendored: sie ist plugin-neutral und lief zuvor byte-identisch in
// sechs Repos. Fehlt das Dach (fremder Checkout), bricht esbuild beim Auflösen ab — das
// ist die gewollte Meldung. Was ihr fehlt, wird DORT ergänzt, nicht hier nachgebaut.
import { Cdp, attachTo, beimAbbruch, bereiteInstanzVor, entferneFakeManager, istAbgebrochen, installFakeManager, klicke, rechtsklickMenue, requireVisible, schliesseEinstellungen, schliesseMenue } from "../../../tools/obsidian-cdp/cdp.js";
import { waehleEndpoint } from "./smoke-endpoint";
import { capture } from "../../../tools/obsidian-cdp/shot.js";
import { mobilAus, mobilEin } from "../../../tools/obsidian-cdp/chat-layout.js";
import { createBilanz, parseArgs, runDriver, type KlickModusArgs } from "../../../tools/obsidian-cdp/bilanz.js";
import { warteBis } from "../../../tools/obsidian-cdp/warten.js";
// Der Build-Guard liegt ebenfalls zentral: `requireEigenerBuild` bricht ab, wenn der Build im
// Vault nachweislich nicht der gebaute Repo-Stand ist, und WARNT nur, wo er nichts in der Hand
// hat (fehlender Vergleichsstand) — eine fehlende Umgebung ist kein Befund (CORE-TEST-02 g).
import { buildHerkunft, requireEigenerBuild } from "../../../tools/obsidian-cdp/vault.js";
import { DENOISING, SIZES, STEPS } from "../src/vendor/kit-app/local-image-generator/core/generation";
import { BUILTIN_MODELS, DEFAULT_BUILTIN_MODEL_ID, RUNTIME_WASM, assetsFor, cacheKey, filesFor, setEngineAssets, type BuiltinModelId } from "../src/vendor/kit-app/local-image-generator/core/model-manifest";
import { sumBytes } from "../src/vendor/kit/asset-bytes";
import { IMAGE_GENERATION_API_VERSION } from "../src/vendor/kit-app/local-image-generator/core/plugin-api";
import { formatBytes } from "../src/vendor/kit-app/local-image-generator/core/viewmodel";
import { registerI18n } from "../src/vendor/kit-app/local-image-generator/strings";
import { GENERATED_ASSETS, ORT_VERSION } from "../src/core/engine-manifest.generated";
import { pickLang, setLang, t } from "../src/vendor/kit/i18n";

// Der Katalog der eingebauten Modelle kommt wie im Plugin aus dem erzeugten Manifest (`npm run assets`).
setEngineAssets({ ortVersion: ORT_VERSION, ...GENERATED_ASSETS });

const PLUGIN_ID = "local-image-generator";
/** Name von Punkt 18d — an vier Stellen gebraucht (Messung + drei Auslass-Pfade). Eine
 *  Konstante, weil ein abweichend getippter Name den Punkt aus der Abschlusszeile fallen
 *  liesse, ohne dass irgendetwas rot wird. */
const NAME_18D = "18d. generate() im builtin-Modus laedt ohne Klick KEIN Byte";
/** Namen von Punkt 29/30 — an mehreren Stellen gebraucht (Messung + Auslass-Pfade), aus
 *  demselben Grund wie NAME_18D. */
const NAME_29 = "29. Steps-Regler erreicht 8 (Katalog-Erweiterung Task 1)";
const NAME_30 = "30. Denoise-Wert (0.6) kommt UNVERAENDERT in der Ergebnis-Notiz an";
/** Namen von Punkt 38/39 — je an zwei Stellen gebraucht (Messung + die Auslass-Liste in
 *  `runComfyChecks`), aus demselben Grund wie NAME_18D. */
const NAME_46 = "46. Nach dem Neuladen meldet status() mit eingerichtetem ComfyUI bereit, ohne dass ein Panel offen ist";
const NAME_38 = "38. Die Notiz traegt die vom Mock EMPFANGENE Schrittzahl";
const NAME_39 = "39. Die comfy-Notiz traegt KEINE cfg-Zeile (der Workflow bestimmt den Wert)";
const NAME_40 = "40. Die grossen Formate stehen im Server-Dropdown und NICHT im builtin";
/** Zielordner für Bild + Ergebnis-Notiz. Wird angelegt und am Ende wieder entfernt
 *  (außer mit `--keep`) — so muss der Treiber keine Dateien aus fremden Ordnern fischen. */
const SMOKE_FOLDER = "_lig-gui-smoke";
const SMOKE_PROMPT = "gui smoke test, a single grey pebble on white paper";

// --- Prüfpunkte -------------------------------------------------------------

/** Soll-Liste aller Pruefpunkte = der Nenner der Bilanz (CORE-TEST-19). Ein Punkt, der hier
 *  steht und nie aufgezeichnet wird, zaehlt als „nichts gemessen" — auch einer, den eine
 *  Vorbedingung stillschweigend ausliess; ein Name, der hier fehlt, laesst `createBilanz` werfen
 *  (Abbruch, Exit 2). Aus einem vollstaendigen Lauf und dem Quelltext abgeleitet. */
const PUNKTE = [
  "1. Hub öffnet sich mit dem Generate-Panel",
  "2. „Verbindung testen“ meldet den Modellnamen des Servers",
  "3. Generate-Panel zeigt den echten Modellnamen (Bug 1d1c046)",
  "4. „Generieren“ ist mit gesetztem Prompt bedienbar",
  "5. Der Klick auf „Generieren“ startet einen sichtbaren Lauf",
  "6. Die Statuszeile bewegt sich während des Laufs",
  "7. Die Generierung liefert ein Bild in die Karte",
  "8. Die Ergebnis-Notiz trägt den echten Modellnamen im Frontmatter",
  "9. Die Ergebnis-Notiz bettet das Bild ein",
  "10. Ein Klick in der Historie stellt Prompt UND Seed wieder her",
  "11. „Reroll“ würfelt einen neuen Seed und startet einen Lauf",
  "12. Die Einstellungen erscheinen in Obsidians Settings-Suche",
  "13. Engine auf „Eingebaut“ — Panel zeigt den Modellzustand",
  "14. Download über den Panel-Knopf endet auf „bereit“",
  "15. Die eingebaute Engine liefert ein Bild und eine Notiz mit model: sd-turbo",
  "16. Zurück auf „Server“ bringt die Regler zurück",
  "17. Die modusabhängigen Regler sind auch GERENDERT weg — und kommen zurück",
  "18a. Die Provider-API ist registriert und formtreu",
  "18b. status() meldet Faehigkeiten typgerecht",
  "18c. Ein gescheiterter Fremdlauf hinterlaesst keine Spur im Panel",
  "18d. generate() im builtin-Modus laedt ohne Klick KEIN Byte",
  "18e. recheck() heilt einen veralteten unreachable-Zustand",
  "18f. status().presets traegt die Stil-Presets der Einstellungen als Kopie",
  "19. Ein Lauf mit Vorlage geht an /sdapi/v1/img2img",
  "20. Modellwechsel im Settings-Tab ändert die Download-Zeile",
  "21. Panel-Modell-Picker zeigt sich erst ab zwei geladenen Modellen",
  "22. Die Größen-Zeile folgt dem gewählten Modell",
  "23. Abbruch am Bestätigungsdialog lädt kein Byte",
  "24. SD-Turbo liefert ein Bild mit echtem Inhalt, nicht Schwarz/uniform",
  "25. SDXL-Turbo liefert ein Bild mit echtem Inhalt, nicht Schwarz/uniform (VAE-fp16-Wächter)",
  "26. builtin-img2img (SD-Turbo): das Ergebnis bleibt nah an der Vorlage — str 1.0 entfernt sich",
  "27. builtin-img2img (SDXL-Turbo): fp32-Encoder-Wächter — nah an der Vorlage, Inhalt echt",
  "28. Eine Teil-Nachladung nennt die FEHLENDEN Bytes, nicht die Gesamtgroesse",
  "29. Steps-Regler erreicht 8 (Katalog-Erweiterung Task 1)",
  "30. Denoise-Wert (0.6) kommt UNVERAENDERT in der Ergebnis-Notiz an",
  "35. Modus-Wechsel zu ComfyUI blendet Negativ-Prompt/CFG richtig um (drei Modi, eigene Erwartungstabelle)",
  "36. Ein kaputter Workflow zeigt seinen Klartext — eine gueltige Datei bringt is-ok",
  "37. Ein echter Lauf gegen den ComfyUI-Mock liefert ein Bild",
  "38. Die Notiz traegt die vom Mock EMPFANGENE Schrittzahl",
  "39. Die comfy-Notiz traegt KEINE cfg-Zeile (der Workflow bestimmt den Wert)",
  "40. Die grossen Formate stehen im Server-Dropdown und NICHT im builtin",
  "41. Die Hilfe-Zeile steht als erste Zeile oben im Settings-Tab",
  "42. Backend-Wahl bietet Image Playground im Dropdown an und blendet Negativ-Prompt/CFG/Groesse/Steps/Seed/Reroll aus",
  "43. Settings zeigen die Kurzbefehl-Name-Zeile nur im playground-Modus",
  "44. Fehlerpfad: leerer Kurzbefehl-Name ist ein Fehler, ein gesetzter Name ist sofort bereit",
  "45. Mit Fake-Manager (Capability image) steht die Endpunkt-Sektion in den Settings, aber keine Modell-Zeile",
  "46. Nach dem Neuladen meldet status() mit eingerichtetem ComfyUI bereit, ohne dass ein Panel offen ist",
  "47. ComfyUI meldet den Fortschritt per Socket — Prozentwerte steigen, der Socket gehört zur clientId des POST",
  "48. Ausschnitt-Wahl: Rahmen ziehen und skalieren, OK — der Server bekommt nur den Ausschnitt",
  "49. Regler-Zeilen bei 300 px: Beschriftung, Regler und Wert jeder Gruppe stehen auf einer Zeile",
  "50. Gegenprobe zu 49: ohne das Raster (Klasse lig-controls) stehen die Gruppen versetzt — der Punkt wird rot",
  "51. Eine Vorlage mit abweichenden Maßen kommt am echten Bild-Server an (er verlangt width×height)",
  "52. ComfyUI: Aufgaben-Schalter und Workflow-Dropdown — ein Wechsel auf sdxl-pixel-art schickt den LoRA-Graphen",
  "53. ComfyUI: je Aufgabe sind genau die Regler sichtbar, die der Workflow nimmt (Erzeugen, Bearbeiten, Hochskalieren)",
  "54. ComfyUI-Bearbeiten: Upload, neue Datei, Notiz mit task edit und der GEMESSENEN Größe (96×64)",
  "55. ComfyUI-Hochskalieren: <quelle>-upscale.png, Notiz ohne Seed/Prompt, Breite = 4× Vorlage",
  "56. ComfyUI: eine gelöschte Workflow-Datei verschwindet aus dem Dropdown, ohne Neustart (Ordner mit „/“ vorn und hinten)",
  "57. ComfyUI: Erzeugen nach Bearbeiten mit gesetzter Vorlage lädt nichts hoch",
  "58. ComfyUI: Kontextmenü an Bilddatei und eingebettetem Bild bietet Bearbeiten/Hochskalieren, der Klick setzt Aufgabe und Vorlage",
  "59. ComfyUI: die Einstellungsseite zeigt das Feld Workflow-Ordner mit dem gespeicherten Wert",
  "60. Escape im echten Auswahldialog („Vorlage wählen“) liefert den Abbruch: das Versprechen löst mit null auf, die Vorlage bleibt",
  "61. Aufgaben-Schalter mit sieben Aufgaben in schmaler Seitenleiste ohne Überlauf",
  "62. „Maske malen…“ öffnet das Skizzenfenster ohne DrawPad",
  "63. Referenz-Zeilen lassen sich belegen und wieder leeren",
  "64. Server-Modus sagt, dass Masken und Referenzen dort nicht gehen (Englisch)",
  "65. Negativ-Prompt ist mit Grund gesperrt, wenn der Workflow keinen Textknoten dafür hat",
  "66. Bild einfügen behält den markierten Text",
  "67. Aufgaben-Schalter mit emulateMobile ohne Überlauf",
  "68. Server-Modus-Hinweis auf Deutsch",
  "69. Variante (img2img): Lauf mit Denoise-Regler, Vorlage geht in den Latent",
  "70. Skizze (ControlNet Canny): Lauf mit hochgeladener Vorlage",
  "71. Inpaint: gemalte Maske, Lauf",
  "72. Referenzen: Lauf mit zwei Bildern",
  "73. Speicherzeile steht im Panel; Schalter aus: kein /free",
  "74. Schalter „Modelle entladen“ an: nach dem Lauf genau ein /free",
  "75. Einfügen und dabei die Notiz wechseln, Zielnotiz auch im zweiten Bereich offen: kein Text geht verloren, kein Link fehlt ohne Meldung",
  "76. Einfügen und dabei die Notiz wechseln, Ausgangsnotiz auch im zweiten Bereich offen: kein Text geht verloren",
  "77. Bild einfügen in eine Tabellenzelle: der Link steht in der Zelle, auch auf der Platte, die Tabelle behält ihre Zeilen",
] as const;

/** Klick-Modus des Laufs (`--halten <ms>`, `--klick-gegenprobe`); Default 0 ms ohne Gegenprobe (Welle 21). */
let klickModus: KlickModusArgs = { haltenMs: 0, gegenprobe: false };
/** Duenne Huelle ueber `klicke` der Bruecke: gibt wie `clickReal` zurueck, ob der Klick ankam (`gegenprobe` zaehlt als ja, es unterbleibt nur der Klick). */
async function klick(cdp: Cdp, ausdruck: string): Promise<boolean> {
  return (await klicke(cdp, ausdruck, klickModus)).ok;
}

const bilanz = createBilanz({ punkte: PUNKTE });

function record(name: string, passed: boolean, detail: string): void {
  bilanz.record(name as (typeof PUNKTE)[number], passed, detail);
  // createBilanz gibt selbst eine Zeile aus.
}

/** „In dieser Lage nicht angefordert / nicht anwendbar" — Flag abgewaehlt (`--builtin` fehlt,
 *  `--quick`) oder das Geraet kann es nicht (kein WebGPU). Zaehlt als uebersprungen, Exit 0. */
function skip(name: string, grund: string): void {
  bilanz.skipped(name as (typeof PUNKTE)[number], grund);
}

/** Der Gegenstand wurde nicht erreicht (Vorbedingung fehlt, Server oder Mock nicht erreichbar,
 *  Zustand nicht herstellbar) — „nichts gemessen", Exit 1. Vorher stand das als „uebersprungen"
 *  in einer getrennten Liste und liess den Lauf gruen enden. */
function nichtGemessen(name: string, grund: string): void {
  bilanz.unmeasured(name as (typeof PUNKTE)[number], grund);
}

/** Vault-Guard (Welle 21, Pallas-Task): der Treiber schreibt Einstellungen und legt einen Ordner an, laeuft also nur in
 *  einem Staging-Vault dieses Repos (`local-image-generator`, `local-image-generator-shots`, …), nie im Arbeits-Vault. */
function vaultNameErlaubt(name: string): boolean {
  return name.startsWith(PLUGIN_ID);
}

/**
 * Meldet die Statuszeile einen Fehlschlag?
 *
 * Der Prüfling schreibt Fehler als `status.error` („Fehler: <text>") in dieselbe Zeile, in
 * der sonst der Fortschritt steht. Ein Prüfpunkt, der nur auf „Text ≠ Bereit" prüft, hält
 * das für einen gestarteten Lauf — gemessen 2026-08-17: Punkt 5 meldete grün, während die
 * Zeile bereits „Fehler: txt2img HTTP 422" trug und nie eine Generierung lief.
 */
function istFehler(text: string): boolean {
  const praefix = t("status.error", "").trim();
  return praefix !== "" && text.startsWith(praefix);
}

/** Im Renderer: warten, bis `check()` wahr wird (Rendering ist asynchron).
 *
 * ⚠️ Zwei Dinge, die jeden treffen, der hiermit oder daneben Renderer-Code schreibt:
 * 1. **Kein Backtick in Kommentaren innerhalb eines Renderer-Blocks.** Der Block IST ein
 *    Template-Literal; ein Backtick beendet es, und der Fehler kommt als `TS1005` an ganz
 *    anderer Stelle an. Zweimal passiert (2026-09-02, 2026-09-03).
 * 2. **`waitFor` erzeugt ein `return`** und ist damit nur als LETZTE Anweisung eines
 *    evaluate-Blocks brauchbar. Wer danach im selben Durchlauf weitermessen muss, schreibt
 *    zurecht eine eigene Schleife (siehe Punkt 20) — das ist kein Rückstand.
 */
const waitFor = (body: string, timeoutMs = 8000): string => `
  const deadline = Date.now() + ${timeoutMs};
  while (Date.now() < deadline) {
    const value = (() => { ${body} })();
    if (value) return value;
    await new Promise((r) => setTimeout(r, 100));
  }
  return null;
`;

/**
 * Download-Frist für Punkt 14, PROPORTIONAL zur Bytezahl des Modells, das gerade geladen wird
 * — nicht länger ein fixer Wert. Anlass: die Frist stammte aus der Zeit, in der SD-Turbo
 * (~2,5 GB) das einzige eingebaute Modell war; SDXL-Turbo ist mit ~6,4 GiB (gemessen aus dem
 * Manifest) das 2,8-fache, und ein voller lokaler Download (inkl. SHA-256-Verifikation +
 * Cache-API-Schreiben) lief in genau diesem Lauf über die alten 30 min hinaus. Ein drittes,
 * noch größeres Modell würde jede erneut fest verdrahtete Zahl wieder sprengen.
 *
 * Regel: ein Sockel für Verbindungsaufbau/Cache-API-Vorbereitung, die auch bei winzigen
 * Modellen nicht unterschritten wird, plus ein Aufschlag je GB — SD-Turbos ~30 min (die
 * bisherige Konstante) sind der Kalibrierungspunkt: 10 min Sockel + 8 min/GB × 2,5 GB ≈ 30 min.
 * Für SDXL-Turbo ergibt dieselbe Formel 10 min + 8 min/GB × 6,4 GB ≈ 61 min.
 */
const DOWNLOAD_DEADLINE_FLOOR_MS = 10 * 60_000;
const DOWNLOAD_DEADLINE_PER_GB_MS = 8 * 60_000;
function downloadDeadlineMs(bytes: number): number {
  const gb = bytes / 1_000_000_000;
  return DOWNLOAD_DEADLINE_FLOOR_MS + Math.ceil(gb * DOWNLOAD_DEADLINE_PER_GB_MS);
}

/**
 * Miss den tatsächlichen INHALT eines Panel-Bildes statt nur seine Form. Anlass: Phase 1–3 des
 * SDXL-Turbo-Debuggings (2026-08-24) — ein rein schwarzes 1024×1024-PNG erfüllt jede
 * Form-Prüfung (gültige PNG-Datei, richtige Größe, Status „Bereit"), war aber zu 100 % NaN aus
 * dem WebGPU-Renderer (SDXLs VAE-Decoder überschreitet in fp16 den Wertebereich, s.
 * `tools/convert/convert_model.py`, Modulkopf). 355 Unit-Tests, acht Gate-Schritte und 24
 * bisherige Smoke-Punkte hätten das nicht gesehen — keiner misst Pixel.
 *
 * Liest das aktuell angezeigte `.lig-image` über ein `<canvas>` (`getImageData`) und liefert
 * zwei UNABHÄNGIGE Maße über die LUMA (0,299 R + 0,587 G + 0,114 B je Pixel) — Standardabweichung
 * und Zahl distinkter Luma-STUFEN (auf 6 Bit / 64 Stufen quantisiert, gegen Kompressionsrauschen).
 *
 * BEWUSST Luma statt RGB-Farbkombinationen (Review-Fund, zweite Runde): eine frühere Fassung
 * zählte distinkte (R,G,B)-Tripel nach 4-Bit-Quantisierung je Kanal (max. 4096 erreichbar). Für
 * ein echtes Graustufenbild (R=G=B, wie der Smoke-Prompt „ein grauer Kieselstein" es nahelegt)
 * kollabieren die erreichbaren Werte auf die DIAGONALE — höchstens 16 von 4096 — gegen eine
 * Grenze von 64. Ein KORREKTES Graustufenbild wäre also per Konstruktion durchgefallen; nur
 * Sampling-Rauschen (Pixel, die knapp von der Diagonale abweichen) rettete den Punkt bislang,
 * belegt bei n=1. Die Luma-Zahl selbst ist für Grau- wie Farbbilder derselbe Wertebereich (0–63
 * Stufen erreichbar in beiden Fällen) — kein Bild wird für fehlende Buntheit bestraft.
 *
 * Zwei Maße statt eines, weil sie an unterschiedlichen Fehlerbildern hängen — ein reines
 * Schwarz steht bei BEIDEN auf 0/1, ein schwacher Farbverlauf (z. B. 0→40 über die ganze
 * Fläche) besetzt nur wenige Luma-Stufen (Stufenbreite 4 → ~10 von 64) und kann so bei der
 * Stufenzahl durchfallen, während seine Standardabweichung schon ausreicht — und umgekehrt
 * eine Standardabweichung, die zwei weit auseinanderliegende, aber je flache Cluster erzeugt,
 * bei der Stufenzahl durchfällt. Beide Grenzen müssen zugleich reißen.
 */
async function pixelStats(cdp: Cdp): Promise<{ width: number; height: number; stddev: number; distinctLuma: number } | null> {
  return cdp.evaluate(`
    const img = document.querySelector(".lig-image");
    if (!img || !img.src.startsWith("data:image/png")) return null;
    const bild = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Bild liess sich nicht laden"));
      el.src = img.src;
    });
    const canvas = document.createElement("canvas");
    canvas.width = bild.naturalWidth;
    canvas.height = bild.naturalHeight;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(bild, 0, 0);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let sum = 0, sumSq = 0;
    const stufen = new Set();
    const n = data.length / 4;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      sum += luma; sumSq += luma * luma;
      stufen.add(Math.min(63, Math.floor(luma / 4)));
    }
    const mean = sum / n;
    const variance = Math.max(0, sumSq / n - mean * mean);
    return { width: canvas.width, height: canvas.height, stddev: Math.sqrt(variance), distinctLuma: stufen.size };
  `);
}

/** Grenzwerte für `pixelStats()` — Verifikation in `phase4-fix-report.md` (Block 2): ein rein
 *  schwarzes Bild misst Stddev 0,0 und 1 distinkte Luma-Stufe (von 64 erreichbaren); eine echte
 *  Generierung (SD-Turbo wie SDXL-Turbo, gemessen an mehreren Prompts/Seeds) liegt weit über
 *  beiden Grenzen. Beide Grenzen müssen zugleich reißen, damit der Punkt grün wird — s.
 *  Kommentar an `pixelStats()`, warum ein Maß allein nicht reicht. */
const CONTENT_STDDEV_MIN = 8;
const CONTENT_LUMA_BUCKETS_MIN = 20;

/** Mindestabstand (RMSE) zwischen dem Bild bei `denoising 0.625` und denen bei 0.5 bzw. 0.75
 *  in den Punkten 26/27 — der Beleg, dass 0.625 ein EIGENER Einstiegspunkt ist und nicht auf
 *  einen alten Rasterpunkt zurueckfaellt. Ein gerastertes 0.625 laege exakt auf 0.5 oder 0.75
 *  und gaebe bei gleichem Seed/Prompt RMSE **0.000** — ohne jede Streuung, weil dieselbe
 *  Rechnung dasselbe Bild liefert. Die Schwelle liegt bewusst weit ueber null und weit unter
 *  den gemessenen Abstaenden (2026-09-05, erster Lauf: die Dreiecksungleichung auf den
 *  Vorlagen-Abstaenden zwingt SD-Turbo auf ≥ 8.6 und SDXL-Turbo auf ≥ 15.8 fuer den
 *  0.5-Nachbarn) — sie unterscheidet „ein eigener Punkt" von „derselbe Punkt", nicht zwei
 *  aehnliche Bilder. */
const ZWISCHENSTUFE_MIN_RMSE = 2;

/** Was der Server selbst über sein aktives Modell sagt — vom Treiber direkt geholt, nicht
 *  vom Plugin erfragt. Ein Prüfwerkzeug, das seine Erwartung aus dem Prüfling bezieht,
 *  bestätigt nur dessen Meinung: genau so blieb der `model`/`sd_model_checkpoint`-Fehlgriff
 *  unentdeckt. A1111/Forge/SD.Next melden `sd_model_checkpoint`, Draw Things `model`. */
async function serverModelName(endpoint: string): Promise<string | null> {
  const base = endpoint.replace(/\/+$/, "");
  const response = await fetch(`${base}/sdapi/v1/options`, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`Server antwortet mit HTTP ${response.status} auf /sdapi/v1/options`);
  const body = (await response.json()) as Record<string, unknown>;
  const raw = body["sd_model_checkpoint"] ?? body["model"];
  return typeof raw === "string" && raw.trim() !== "" ? raw.trim() : null;
}

/** Ergebnis des Server-Guards. Die Unterscheidung ist der ganze Zweck: ein Server, der NICHT
 *  ANTWORTET, ist eine fehlende Umgebungsbedingung — der Treiber konnte nicht messen. Ein
 *  Server, der FALSCH antwortet (HTTP-Fehler, kein Modellname), ist ein Befund und bleibt ein
 *  Abbruch. Ohne diese Trennung meldet ein abgeschalteter Bild-Server sich als Defekt am
 *  Prüfling, und die Suche beginnt an der falschen Stelle. */
type ServerProbe = { reachable: true; model: string } | { reachable: false; grund: string };

/** Antwortet der Bild-Server? Nur Transportfehler (Server aus, falscher Port, Timeout) gelten
 *  als „nicht erreichbar"; alles, was der Server selbst sagt, wird durchgereicht. */
async function probeServer(endpoint: string): Promise<ServerProbe> {
  let model: string | null;
  try {
    model = await serverModelName(endpoint);
  } catch (error: unknown) {
    // `fetch` wirft bei ECONNREFUSED/DNS/Timeout — die eigentliche Ursache steht in `cause`,
    // die äußere Meldung ist nur „fetch failed" und benennt nichts.
    if (error instanceof Error && error.message.startsWith("Server antwortet mit HTTP")) throw error;
    const cause = error instanceof Error && error.cause instanceof Error ? error.cause.message : null;
    const text = error instanceof Error ? error.message : String(error);
    return { reachable: false, grund: cause ? `${text} (${cause})` : text };
  }
  if (model === null) {
    throw new Error(
      `Der Server unter ${endpoint} nennt weder \`model\` noch \`sd_model_checkpoint\`. ` +
        `Ohne bekanntes Erwartungs-Modell ist Punkt 2/3 nicht prüfbar.`,
    );
  }
  return { reachable: true, model };
}

/**
 * Punkte 13–16: die eingebaute Engine — vom Modell-Download bis zur Ergebnis-Notiz. Läuft nach
 * den Server-Punkten im selben Panel; die Settings (Ordner, createMode) stehen noch auf Smoke.
 */
const NAME_28 = "28. Eine Teil-Nachladung nennt die FEHLENDEN Bytes, nicht die Gesamtgroesse";

/** Der 0.11-Migrationsfall, hergestellt statt abgewartet: EINE Datei aus dem Cache nehmen und
 *  nachsehen, was das Panel dann verspricht. Bestandsinstallationen aus 0.6–0.10 sind seit dem
 *  VAE-Encoder `not-downloaded`, obwohl ihnen genau diese eine Datei fehlt — Panel und Knopf
 *  nannten bis 0.12 trotzdem die Gesamtgroesse (2,6 GB fuer 68 MB; bei SDXL 7,1 GB fuer 137 MB).
 *
 *  Warum am Wirt und nicht im Unit-Test: die RECHNUNG (`missingBytes`) und der TEXT
 *  (`engineEmpty`) sind beide pure und getestet. Ungeprueft bleibt die VERDRAHTUNG in `main.ts`
 *  — dass `refreshEngineState()` die Zahl ueberhaupt in den State schreibt. Genau dort sitzt der
 *  Fehler, den kein vitest-Lauf sehen kann (dieselbe Lage wie bei Punkt 18c).
 *
 *  Der Punkt raeumt selbst auf: er laedt die entfernte Datei danach wieder und stellt `ready`
 *  her, weil die Punkte danach sie brauchen. */
async function runPartialDownloadCheck(cdp: Cdp): Promise<void> {
  const files = filesFor(DEFAULT_BUILTIN_MODEL_ID);
  const encoder = assetsFor(DEFAULT_BUILTIN_MODEL_ID).find((f) => f.key.includes("vae_encoder"));
  if (!encoder) {
    nichtGemessen(NAME_28, `kein vae_encoder in assetsFor(${DEFAULT_BUILTIN_MODEL_ID}) — Manifest umbenannt?`);
    return;
  }
  const gesamtText = formatBytes(sumBytes(files));
  const fehlendText = formatBytes(encoder.bytes);
  if (gesamtText === fehlendText) {
    nichtGemessen(NAME_28, `Gesamt- und Teilgroesse formatieren gleich (${gesamtText}) — der Punkt koennte nichts unterscheiden`);
    return;
  }

  // Der Cache-Name ist im Plugin ein nicht exportiertes Modul-Literal (model-store.ts). Hier
  // bewusst als Literal statt per Import: `model-store.ts` importiert `obsidian`, und der
  // Treiber wird gebuendelt — der Import zoege den Wirt ins Bundle. Ein falscher Name faellt
  // nicht still aus, sondern hier: `delete` meldet dann `false` und der Punkt wird rot.
  const entfernt = await cdp.evaluate<boolean>(`
    const c = await caches.open("local-image-generator-assets");
    return await c.delete(${JSON.stringify(cacheKey(encoder))});
  `);
  try {
    if (!entfernt) {
      record(NAME_28, false, `Cache-Eintrag ${encoder.key} liess sich nicht entfernen — Cache-Name oder Schluesselform geaendert?`);
      return;
    }
    await cdp.evaluate(`await app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].refreshEngineState(); return true;`);
    const gemessen = await warteBis(
      () =>
        cdp.evaluate<{ cta: string; text: string; kind: string }>(`
          const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
          const b = document.querySelector(".lig-empty button");
          const t = document.querySelector(".lig-empty");
          return { cta: b ? b.textContent.trim() : "", text: t ? t.textContent.trim() : "", kind: p.getEngineState().kind };
        `),
      (m) => m.kind === "not-downloaded" && m.cta !== "",
      20_000,
      "warte auf den Teil-Download-Zustand",
      { intervalMs: 500 },
    );
    if (gemessen === null) {
      record(NAME_28, false, "Panel kam nach dem Cache-Eingriff nicht in den Zustand „not-downloaded“ mit CTA");
      return;
    }
    // Drei Aussagen, und jede einzeln begruendet: der KNOPF verspricht nur die Kosten des
    // Klicks, er nennt die Gesamtgroesse NICHT (sonst waere der Befund ja unveraendert da), und
    // der TEXT nennt beide Zahlen — die grosse als das, was danach daliegt.
    const ctaNenntFehlend = gemessen.cta.includes(fehlendText);
    const ctaOhneGesamt = !gemessen.cta.includes(gesamtText);
    const textNenntBeide = gemessen.text.includes(fehlendText) && gemessen.text.includes(gesamtText);
    record(
      NAME_28,
      ctaNenntFehlend && ctaOhneGesamt && textNenntBeide,
      `fehlend ${fehlendText} / gesamt ${gesamtText} · CTA „${gemessen.cta}" · Knopf nennt Fehlendes: ${ctaNenntFehlend} · Knopf ohne Gesamt: ${ctaOhneGesamt} · Text nennt beide: ${textNenntBeide}`,
    );
  } finally {
    // Aufraeumen gehoert dem Punkt, nicht dem naechsten: 15/16/24 und die img2img-Punkte
    // brauchen `ready`. Gegen den lokalen Mock ist das eine Datei in etwa einer Sekunde.
    await cdp.evaluate(`await app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].startDownload(); return true;`).catch(() => undefined);
    await warteBis(
      () => cdp.evaluate<string>(`return app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].getEngineState().kind;`),
      (k) => k === "ready",
      120_000,
      "warte auf die Wiederherstellung des Modells",
      { intervalMs: 500 },
    );
  }
}

async function runBuiltinChecks(cdp: Cdp, assetsBase: string, generateTimeoutMs: number): Promise<void> {
  const readyText = t("status.ready");
  const engineState = () =>
    cdp.evaluate<{ kind: string; file?: string; received?: number; total?: number; message?: string; reason?: string }>(
      `return app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].getEngineState();`,
    );
  const statusText = () =>
    cdp.evaluate<string>(`const el = document.querySelector(".lig-status-text"); return el ? el.textContent.trim() : "";`);

  // 13-15 sind fuer SD-Turbo geschrieben (Punkt 15 prueft `model: sd-turbo`) und muessen das
  // deshalb selbst ETABLIEREN statt es aus data.json zu ERBEN — sonst haengt der Lauf am
  // Modell, das die letzte Session zufaellig hinterlassen hat (gemessen 2026-08-24: mit
  // "sdxl-turbo" geerbt schlug Punkt 13 den 7-GB-Download statt des 2,5-GB-Downloads vor,
  // Punkt 14 lief 66 Minuten, 15/16/24 wurden uebersprungen). Originalwert deshalb hier
  // gemerkt und im `finally` zurueckgestellt, wie `runModelStageChecks()` es vormacht.
  const originalModel = await cdp.evaluate<BuiltinModelId>(
    `return app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].settings.builtinModel;`,
  );
  try {
    // --- 13. Modus umstellen -------------------------------------------------
    await cdp.evaluate(`
      const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
      p.settings.assetBaseUrl = ${JSON.stringify(assetsBase)};
      await p.saveSettings();
      await p.setEngine("builtin");
      if (p.settings.builtinModel !== ${JSON.stringify(DEFAULT_BUILTIN_MODEL_ID)}) {
        await p.setBuiltinModel(${JSON.stringify(DEFAULT_BUILTIN_MODEL_ID)});
      }
      return true;
    `);

    // --- 29. Steps-Regler erreicht 8 (Katalog-Erweiterung Task 1) --------------
    // Unabhaengig vom GPU-Zustand: stepsMax kommt aus backendCapabilities(mode, builtinModel)
    // (src/core/generation.ts) und damit rein aus dem Katalog (model-manifest.ts), nicht aus
    // dem GPU-Check — deshalb hier gemessen, VOR dem `gpu-checking`-Poll. Am gerenderten
    // ATTRIBUT, nicht am Zustand: beide Anzeigefehler vom 2026-08-21 waren nur ueber die
    // gerenderte Darstellung sichtbar (AGENTS.md-Gotcha zum Steps-Regler).
    const stepsMax29 = await cdp.evaluate<string>(`return document.querySelector(".lig-steps")?.getAttribute("max") ?? "";`);
    record(NAME_29, stepsMax29 === "8", `max=${stepsMax29}`);

    let st = await warteBis(engineState, (e) => e.kind !== "gpu-checking", 30_000, "warte auf den GPU-Check", { intervalMs: 500 });
    if (st?.kind === "gpu-missing") {
      record("13. Engine auf „Eingebaut“ — Panel zeigt den Modellzustand", true, `GPU fehlt (${st.reason}) — Panel meldet es; 14–16, 24, 30 gegenstandslos`);
      for (const n of [
        "14. Download über den Panel-Knopf endet auf „bereit“",
        "15. Die eingebaute Engine liefert ein Bild und eine Notiz mit model: sd-turbo",
        "16. Zurück auf „Server“ bringt die Regler zurück",
        NAME_18D,
        "24. SD-Turbo liefert ein Bild mit echtem Inhalt, nicht Schwarz/uniform",
        NAME_28,
        NAME_30,
      ])
        skip(n, "kein WebGPU/shader-f16 auf diesem Gerät");
      return;
    }
    // Ein vorhandener Download wird entfernt, damit Punkt 14 den echten Weg misst — erlaubt,
    // weil die Quelle der lokale Server ist (siehe Kopfkommentar). BEDINGUNGSLOS, nicht nur
    // bei kind === "ready": nach einer Manifest-Erweiterung (0.11: vae_encoder wird
    // Pflichtteil) ist eine Bestandslage "not-downloaded" MIT fast vollem Cache — der
    // Download waere dann 68 MB in unter einer Sekunde, Punkt 14 saehe nie einen Fortschritt
    // und faellt rot, obwohl nichts kaputt ist (gemessen 2026-08-31, erster Lauf nach der
    // Erweiterung: „1 s · Fortschritt gesehen: false"). removeModel() auf leerem Cache ist
    // ein No-op.
    await cdp.evaluate(`await app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].removeModel(); return true;`);
    st = await warteBis(engineState, (e) => e.kind === "not-downloaded", 30_000, "warte auf das Entfernen", { intervalMs: 500 });
    // Gerendert messen, nicht die Klasse lesen: die war beim Bug vom 2026-08-21 gesetzt, während
    // die Zeile im Bild stand. Punkt 17 prüft das systematisch — hier bleibt es als Vorbedingung
    // von 14/15 stehen, weil ein Panel mit sichtbarem Negativ-Prompt kein builtin-Panel ist.
    const negHidden = await cdp.evaluate<boolean>(`
      const el = document.querySelector(".lig-negative-row");
      return !!el && getComputedStyle(el).display === "none";
    `);
    const ctaLabel = await cdp.evaluate<string>(`
      const b = document.querySelector(".lig-empty button");
      return b && getComputedStyle(b).display !== "none" ? b.textContent.trim() : "";
    `);
    const notDownloaded = t("status.notDownloaded");
    const status13 = await statusText();
    // Der CTA wird GENAU verglichen, nicht auf „nicht leer" geprueft — Gegenprobe zum Befund
    // vom 2026-09-02: nach `removeModel()` ist der Modell-Cache leer, die ORT-WASM aber NICHT
    // (sie gehoert keinem Modell). Die erste Fassung der Teil-Anzeige hielt das fuer eine
    // Teil-Nachladung und schrieb „Fehlende 2.6 GB herunterladen" — wahr und irrefuehrend
    // zugleich. Hier steht die Erwartung, die das ausschliesst; die Teil-Formulierung misst
    // Punkt 28 an dem Zustand, der sie verdient.
    const ctaErwartet = t("empty.downloadCta", formatBytes(sumBytes(filesFor(DEFAULT_BUILTIN_MODEL_ID))));
    record(
      "13. Engine auf „Eingebaut“ — Panel zeigt den Modellzustand",
      st?.kind === "not-downloaded" && status13 === notDownloaded && negHidden && ctaLabel === ctaErwartet,
      st?.kind !== "not-downloaded"
        ? `Engine-Zustand ${JSON.stringify(st)}`
        : `Status „${status13}" · Negativ-Prompt ausgeblendet: ${negHidden} · CTA „${ctaLabel}"${ctaLabel === ctaErwartet ? "" : ` (erwartet „${ctaErwartet}")`}`,
    );
    if (st?.kind !== "not-downloaded") {
      nichtGemessen("14. Download über den Panel-Knopf endet auf „bereit“", "Vorbedingung 13 nicht erreicht");
      nichtGemessen("15. Die eingebaute Engine liefert ein Bild und eine Notiz mit model: sd-turbo", "Vorbedingung 13 nicht erreicht");
      nichtGemessen("16. Zurück auf „Server“ bringt die Regler zurück", "Vorbedingung 13 nicht erreicht");
      nichtGemessen(NAME_18D, "Vorbedingung 13 nicht erreicht");
      nichtGemessen("24. SD-Turbo liefert ein Bild mit echtem Inhalt, nicht Schwarz/uniform", "Vorbedingung 13 nicht erreicht");
      nichtGemessen(NAME_28, "Vorbedingung 13 nicht erreicht");
      nichtGemessen(NAME_30, "Vorbedingung 13 nicht erreicht");
      return;
    }

    // --- 18d. Download-Verweigerung der Provider-API ---------------------------
    // Steht HIER und nicht bei 18a–c: der Zustand „not-downloaded" ist an genau dieser Stelle
    // GEPRUEFT (Punkt 13 hat ihn eben gemessen) statt angenommen, der Modus ist builtin, und
    // Punkt 14 stellt gleich darauf den geladenen Zustand wieder her. Der Punkt kostet damit
    // keinen eigenen Auf- und Abbau — anderswo im Lauf muesste er den Cache selbst leeren und
    // 2,5 GB Wiederbeschaffung verursachen.
    await runApiDownloadRefusalCheck(cdp);

    // --- 14. Download über den Panel-Knopf -------------------------------------
    const t0 = Date.now();
    // Frist proportional zum Modell — Punkt 13 hat es oben auf DEFAULT_BUILTIN_MODEL_ID
    // (sd-turbo) ETABLIERT, hier nicht erneut aus data.json lesen. Siehe downloadDeadlineMs()
    // für die Herleitung.
    const downloadDeadline14 = downloadDeadlineMs(sumBytes(filesFor(DEFAULT_BUILTIN_MODEL_ID)));
    await klick(cdp, `document.querySelector(".lig-empty button")`);
    let sawProgress = false;
    const done14 = await warteBis(
      async () => {
        const e = await engineState();
        if (e.kind === "downloading" && (e.received ?? 0) > 0) sawProgress = true;
        return e;
      },
      // „not-downloaded" ist der STARTzustand — als Ende zählt er erst nach gesehenem Fortschritt
      // (Abbruch). Gemessen 2026-08-19: ohne diese Bedingung endete der Prüfpunkt sofort rot.
      (e) => e.kind === "ready" || e.kind === "error" || (sawProgress && e.kind === "not-downloaded"),
      downloadDeadline14,
      "warte auf den Modell-Download",
      { intervalMs: 1000 },
    );
    const status14 = await statusText();
    record(
      "14. Download über den Panel-Knopf endet auf „bereit“",
      done14?.kind === "ready" && sawProgress && status14 === readyText,
      done14 === null
        ? `Download nach ${Math.round(downloadDeadline14 / 60_000)} min nicht fertig`
        : done14.kind === "ready"
          ? `${Math.round((Date.now() - t0) / 1000)} s · Fortschritt gesehen: ${sawProgress} · Status „${status14}"`
          : `Engine-Zustand ${JSON.stringify(done14)}`,
    );
    if (done14?.kind !== "ready") {
      nichtGemessen("15. Die eingebaute Engine liefert ein Bild und eine Notiz mit model: sd-turbo", "Vorbedingung 14 nicht erreicht");
      nichtGemessen("16. Zurück auf „Server“ bringt die Regler zurück", "Vorbedingung 14 nicht erreicht");
      nichtGemessen("24. SD-Turbo liefert ein Bild mit echtem Inhalt, nicht Schwarz/uniform", "Vorbedingung 14 nicht erreicht");
      nichtGemessen(NAME_28, "Vorbedingung 14 nicht erreicht");
      nichtGemessen(NAME_30, "Vorbedingung 14 nicht erreicht");
      return;
    }

    // --- 15. Bild + Notiz ------------------------------------------------------
    const notesBefore = await cdp.evaluate<number>(`return app.vault.getFiles().filter((f) => f.path.startsWith(${JSON.stringify(`${SMOKE_FOLDER}/`)}) && f.extension === "md").length;`);
    await cdp.evaluate(`
      const ta = document.querySelector(".lig-panel textarea.lig-prompt");
      ta.value = ${JSON.stringify(SMOKE_PROMPT + ", built-in")}; ta.dispatchEvent(new Event("input", { bubbles: true }));
      const seed = document.querySelector(".lig-panel input.lig-seed");
      seed.value = "4242"; seed.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    `);
    const t1 = Date.now();
    // Wie Punkt 7: es zählt nur ein NEUES Bild, nicht das aus dem Reroll von Punkt 11.
    const imageBefore15 = await cdp.evaluate<string>(`const img = document.querySelector(".lig-image"); return img ? String(img.src.length) + ":" + img.src.slice(-48) : "";`);
    await klick(cdp, `document.querySelector(".lig-generate")`);
    let sawLoading = false;
    const image15 = await warteBis(
      async () => {
        const r = await cdp.evaluate<{ length: number; status: string; sig: string }>(`
          const img = document.querySelector(".lig-image");
          const status = document.querySelector(".lig-status-text");
          return { length: img && img.src.startsWith("data:image/png") ? img.src.length : 0, status: status ? status.textContent.trim() : "", sig: img ? String(img.src.length) + ":" + img.src.slice(-48) : "" };
        `);
        if (r.status.includes("GPU")) sawLoading = true;
        return r;
      },
      (r) => (r.length > 5000 && r.sig !== imageBefore15 && r.status === readyText) || istFehler(r.status),
      generateTimeoutMs,
      "warte auf das Bild der eingebauten Engine",
      { intervalMs: 500 },
    );
    let note15: { model: string | null; steps: number | null } | null = null;
    if (image15 !== null && !istFehler(image15.status)) {
      const createLabel = t("generate.button.create");
      await cdp.evaluate(`
        const button = [...document.querySelectorAll(".lig-actions button")].find((b) => b.textContent.trim() === ${JSON.stringify(createLabel)});
        if (!button) throw new Error("Knopf nicht gefunden: " + ${JSON.stringify(createLabel)});
        button.click(); return true;
      `);
      const body = await warteBis(
        () =>
          cdp.evaluate<string | null>(`
            const files = app.vault.getFiles().filter((f) => f.path.startsWith(${JSON.stringify(`${SMOKE_FOLDER}/`)}) && f.extension === "md");
            if (files.length <= ${notesBefore}) return null;
            files.sort((a, b) => b.stat.ctime - a.stat.ctime);
            return await app.vault.cachedRead(files[0]);
          `),
        (b) => b !== null,
        60_000,
        "warte auf die Ergebnis-Notiz",
        { intervalMs: 1000 },
      );
      if (body) {
        const model = body.match(/^model:\s*(.+)$/m)?.[1]?.trim() ?? null;
        const stepsRaw = body.match(/^steps:\s*(\d+)$/m)?.[1];
        note15 = { model, steps: stepsRaw ? Number(stepsRaw) : null };
      }
    }
    record(
      "15. Die eingebaute Engine liefert ein Bild und eine Notiz mit model: sd-turbo",
      image15 !== null && !istFehler(image15.status) && note15?.model === "sd-turbo" && (note15.steps ?? 99) <= 4,
      image15 === null
        ? "kein Bild innerhalb der Frist"
        : istFehler(image15.status)
          ? `Lauf gescheitert, gemeldet vom Plugin: „${image15.status}"`
          : `${Math.round((Date.now() - t1) / 1000)} s · ${Math.round(image15.length / 1024)} KB · Ladephase gesehen: ${sawLoading} · Notiz: ${JSON.stringify(note15)}`,
    );

    // --- 24. Inhalt statt Form — billige Zusatzabsicherung fuer SD-Turbo -------
    // Kostet nichts extra: misst dasselbe Bild, das Punkt 15 ohnehin schon generiert hat, kein
    // zweiter Lauf. SD-Turbo hat keinen bekannten fp16-Defekt (siehe convert_model.py) — aber die
    // Pruefkette war bis Phase 4 komplett blind gegen ein rein schwarzes/uniformes Bild, und ob
    // ein spaeteres ORT-/Treiber-Upgrade SD-Turbo dieselbe Fehlerklasse eintraegt, ist unbekannt.
    // Fuer diese eine zusaetzliche Messung an einem ohnehin vorhandenen Bild lohnt sich das.
    const NAME24 = "24. SD-Turbo liefert ein Bild mit echtem Inhalt, nicht Schwarz/uniform";
    if (image15 !== null && !istFehler(image15.status)) {
      const stats15 = await pixelStats(cdp);
      record(
        NAME24,
        stats15 !== null && stats15.stddev >= CONTENT_STDDEV_MIN && stats15.distinctLuma >= CONTENT_LUMA_BUCKETS_MIN,
        stats15 === null
          ? "Bild nicht lesbar (kein PNG-Data-URL)"
          : `${stats15.width}×${stats15.height} · Luma-Stddev ${stats15.stddev.toFixed(1)} (Grenze ${CONTENT_STDDEV_MIN}) · ${stats15.distinctLuma} distinkte Luma-Stufen (Grenze ${CONTENT_LUMA_BUCKETS_MIN})`,
      );
    } else {
      nichtGemessen(NAME24, "Vorbedingung 15 nicht erreicht (kein Bild)");
    }

    // --- 30. Denoise-Wert kommt UNVERAENDERT in der Ergebnis-Notiz an ----------
    // Kern von Teil B am Wirt (Task 3: hardenParams reicht `denoising` seit dem Umbau
    // unquantisiert durch, Task 4 hat `rasterFor()`/`controls.denoiseRaster` entfernt). Ein
    // Unit-Test sieht die Haertung, nicht den Weg bis in die Notiz — bis 0.11 stand hier 0.75
    // statt des am Regler eingestellten Werts (Quantisierung auf ein 1/steps-Raster).
    // Baut auf dem Bild von Punkt 15 auf statt einen eigenen Lauf zu generieren: „als
    // Vorlage" (`.lig-init-from-result`) speichert es und macht es zur Vorlage — danach ist
    // der Denoise-Regler sichtbar (`controls.denoising` haengt an einer gesetzten Vorlage).
    if (image15 !== null && !istFehler(image15.status)) {
      try {
        await klick(cdp, `document.querySelector(".lig-init-from-result")`);
        const denoiseSichtbar = await warteBis(
          () =>
            cdp.evaluate<boolean>(`
              const el = document.querySelector(".lig-denoise");
              return !!el && getComputedStyle(el).display !== "none";
            `),
          (v) => v === true,
          15_000,
          "warte auf den sichtbaren Denoise-Regler",
          { intervalMs: 500 },
        );
        if (denoiseSichtbar !== true) {
          record(NAME_30, false, "Denoise-Regler wurde nach „als Vorlage“ nicht sichtbar — Vorlage nicht gesetzt?");
        } else {
          await cdp.evaluate(`
            const den = document.querySelector(".lig-denoise");
            den.value = "0.6"; den.dispatchEvent(new Event("input", { bubbles: true }));
            return true;
          `);
          const notesBefore30 = await cdp.evaluate<number>(
            `return app.vault.getFiles().filter((f) => f.path.startsWith(${JSON.stringify(`${SMOKE_FOLDER}/`)}) && f.extension === "md").length;`,
          );
          const imageBefore30 = await cdp.evaluate<string>(
            `const img = document.querySelector(".lig-image"); return img ? String(img.src.length) + ":" + img.src.slice(-48) : "";`,
          );
          const t30 = Date.now();
          await klick(cdp, `document.querySelector(".lig-generate")`);
          const image30 = await warteBis(
            () =>
              cdp.evaluate<{ length: number; status: string; sig: string }>(`
                const img = document.querySelector(".lig-image");
                const status = document.querySelector(".lig-status-text");
                return { length: img && img.src.startsWith("data:image/png") ? img.src.length : 0, status: status ? status.textContent.trim() : "", sig: img ? String(img.src.length) + ":" + img.src.slice(-48) : "" };
              `),
            (r) => (r.length > 5000 && r.sig !== imageBefore30 && r.status === readyText) || istFehler(r.status),
            generateTimeoutMs,
            "warte auf das Bild des Denoise-Laufs",
            { intervalMs: 500 },
          );
          if (image30 === null || istFehler(image30.status)) {
            record(
              NAME_30,
              false,
              image30 === null ? "kein Bild innerhalb der Frist" : `Lauf gescheitert, gemeldet vom Plugin: „${image30.status}“`,
            );
          } else {
            const createLabel = t("generate.button.create");
            await cdp.evaluate(`
              const button = [...document.querySelectorAll(".lig-actions button")].find((b) => b.textContent.trim() === ${JSON.stringify(createLabel)});
              if (!button) throw new Error("Knopf nicht gefunden: " + ${JSON.stringify(createLabel)});
              button.click(); return true;
            `);
            const body30 = await warteBis(
              () =>
                cdp.evaluate<string | null>(`
                  const files = app.vault.getFiles().filter((f) => f.path.startsWith(${JSON.stringify(`${SMOKE_FOLDER}/`)}) && f.extension === "md");
                  if (files.length <= ${notesBefore30}) return null;
                  files.sort((a, b) => b.stat.ctime - a.stat.ctime);
                  return await app.vault.cachedRead(files[0]);
                `),
              (b) => b !== null,
              60_000,
              "warte auf die Ergebnis-Notiz (Denoise-Lauf)",
              { intervalMs: 1000 },
            );
            const denoisingLine = body30?.match(/^denoising:\s*(.+)$/m)?.[1]?.trim() ?? null;
            record(
              NAME_30,
              denoisingLine === "0.6",
              body30 === null
                ? "keine Notiz innerhalb der Frist"
                : `${Math.round((Date.now() - t30) / 1000)} s · denoising: ${denoisingLine ?? "(fehlt)"} in der Notiz`,
            );
          }
        }
      } finally {
        // W2 (Final-Review 2026-09-05): die Vorlage MUSS hier wieder weg. `state.initImage`
        // ueberlebt Moduswechsel per Design — bleibt sie stehen, laeuft JEDE spaetere
        // panelgetriebene Erzeugung als img2img bei denoising 0.6 weiter, namentlich Punkt 25
        // (runSdxlContentCheck klickt .lig-generate). Der Punkt waere weiter gruen und maesse
        // trotzdem nicht mehr den Pfad, fuer den er existiert — genau die implizite
        // Reihenfolge-Abhaengigkeit, vor der der Kommentar in runSdxlContentCheck warnt.
        // Aufgeraeumt wird im finally-Muster der Nachbarpunkte, nicht am Ende des Erfolgspfads:
        // ein Abbruch mittendrin hinterliesse den Zustand sonst erst recht.
        await klick(cdp, `document.querySelector(".lig-init-clear")`).catch(() => undefined);
        const vorlageWeg = await warteBis(
          () =>
            cdp.evaluate<boolean>(`
              const el = document.querySelector(".lig-denoise");
              return !el || getComputedStyle(el).display === "none";
            `),
          (v) => v === true,
          10_000,
          "warte darauf, dass die img2img-Vorlage wieder entfernt ist",
          { intervalMs: 500 },
        );
        if (vorlageWeg !== true) {
          console.log("    ⚠️ Die img2img-Vorlage aus Punkt 30 liess sich nicht entfernen — spaetere Punkte (25) messen dann img2img statt txt2img.");
        }
      }
    } else {
      nichtGemessen(NAME_30, "Vorbedingung 15 nicht erreicht (kein Bild)");
    }

    // --- 28. Teil-Nachladung ---------------------------------------------------
    // Hier und nicht spaeter: der Cache ist durch Punkt 14 nachweislich VOLL, also ist der
    // Teil-Zustand mit einem einzigen `cache.delete` herstellbar. Nach Punkt 16 (Modus zurueck
    // auf Server) waere das Panel gar kein builtin-Panel mehr.
    await runPartialDownloadCheck(cdp);

    // --- 16. Zurück auf Server -------------------------------------------------
    await cdp.evaluate(`await app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].setEngine("server"); return true;`);
    await new Promise((r) => setTimeout(r, 1000));
    const back = await cdp.evaluate<{ neg: boolean; cfg: boolean; max: string }>(`
      const sichtbar = (sel) => {
        const el = document.querySelector(sel);
        return !!el && getComputedStyle(el).display !== "none";
      };
      return { neg: sichtbar(".lig-negative-row"), cfg: sichtbar(".lig-cfg"), max: document.querySelector(".lig-steps")?.max ?? "" };
    `);
    record("16. Zurück auf „Server“ bringt die Regler zurück", back.neg && back.cfg && back.max === String(STEPS.max), `Negativ ${back.neg} · CFG ${back.cfg} · Steps-Max ${back.max}`);
  } finally {
    // Gilt auch bei einem frühen `return` oben (GPU fehlt, Vorbedingung 13/14 nicht erreicht) —
    // ein Treiber, der das geerbte Modell überschreibt, muss es unabhängig vom Ausgang wieder
    // hinstellen, wie es dastand.
    await cdp
      .evaluate(`
        const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
        if (p.settings.builtinModel !== ${JSON.stringify(originalModel)}) {
          await p.setBuiltinModel(${JSON.stringify(originalModel)});
        }
        return true;
      `)
      .catch(() => undefined);
  }
}

/**
 * Punkt 17: sind die Regler, die ein Backend nicht kann, auch GERENDERT weg?
 *
 * Eigener Punkt statt einer Zeile in 13/16, aus zwei Gründen. Erstens misst er etwas anderes:
 * 13 und 16 fragen, ob das Panel den Zustand richtig setzt — 17 fragt, ob das CSS ihn auch
 * durchsetzt. Zweitens hängt er an nichts: kein Download, kein Asset-Server, keine
 * Generierung. Ein CSS-Regressionsschutz, der nur im Vollauf mitläuft, schützt genau dann
 * nicht, wenn man ihn braucht.
 *
 * Anlass (2026-08-21): `.is-hidden { display: none }` verlor gegen die später notierte Regel
 * `.lig-prompt-row { display: flex }` — gleiche Spezifität, die spätere gewinnt. Das Panel
 * hatte die Klasse korrekt gesetzt, 237 Unit-Tests und 16 Smoke-Punkte waren grün, und die
 * Negativ-Prompt-Zeile stand trotzdem im builtin-Modus im Bild. Genau der Fall, den ein
 * Prüfpunkt auf `classList.contains("is-hidden")` nicht sehen kann: er fragt den Prüfling
 * nach seiner Absicht, nicht nach dem Ergebnis.
 */
const MODUS_REGLER = [
  ".lig-negative-row",
  ".lig-cfg-label",
  ".lig-cfg",
  ".lig-cfg-value",
  // img2img: bis 0.10 hing die ganze Vorlagen-Zeile (.lig-init-row, .lig-init-from-result)
  // am Modus und stand hier. Seit 0.11 kann auch die eingebaute Engine img2img — die Zeile
  // ist in BEIDEN Modi sichtbar und gehoert deshalb NICHT mehr in diese Liste (hier gefuehrt,
  // meldete Punkt 17 die gewollte Sichtbarkeit als Defekt; gemessen 2026-08-31, erster Lauf
  // nach dem Caps-Flip). Der Denoise-Regler steht weiterhin BEWUSST nicht hier — er haengt
  // zusaetzlich daran, ob eine Vorlage gesetzt ist, und waere im Server-Modus ohne Vorlage
  // korrekterweise unsichtbar. Ihn hier zu fuehren hiesse, die zweite Sichtbarkeitsstufe als
  // Defekt zu melden.
  // Zweite Modellstufe (0.9): `.lig-model-pick` steht aus demselben Grund NICHT hier wie
  // `.lig-denoise` — es haengt an ZWEI unabhaengigen Bedingungen (showModelPicker UND
  // downloadedModels.length > 1), nicht am Modus allein. Im Server-Modus waere es korrekt
  // unsichtbar (kein builtin), im builtin-Modus mit nur einem geladenen Modell ebenso — hier
  // gefuehrt, meldete Punkt 17 diese zweite Stufe als Defekt. Eigener Prüfpunkt: 21.
  //
  // `.lig-size-slot` steht aus demselben Grund NICHT hier (seit der zweiten Modellstufe,
  // 2026-08-24 im GUI-Smoke gemessen): die Zeile haengt an ZWEI unabhaengigen Bedingungen
  // (Modus UND `sizes.length > 1` — sizes ist im Server-Modus ohnehin `null`, s.
  // viewmodel.ts). SDXL-Turbo hat zwei Groessen; im builtin-Modus MIT SDXL-Turbo ist die
  // Zeile deshalb korrekt sichtbar, waehrend Punkt 17 (der nur den MODUS wechselt, das
  // Modell aber unveraendert laesst, egal welches gerade in data.json steht) das als
  // "builtin trotzdem sichtbar" meldete. Eigener Prüfpunkt: 22 (misst beide Modelle explizit).
] as const;

/** Gerenderte Sichtbarkeit + Zustand jedes modusabhängigen Reglers, aus dem Renderer geholt.
 *  `display` kommt aus `getComputedStyle` (die Kaskade entsteht erst im Browser), `hidden`
 *  aus der Klasse — beide, damit ein Rot sagt, WELCHE der zwei Schichten gerissen ist. */
async function reglerSicht(cdp: Cdp): Promise<{
  regler: { sel: string; display: string; hidden: boolean; fehlt: boolean }[];
  steps: { wert: string; anzeige: string; max: string };
}> {
  return cdp.evaluate(`
    const sel = ${JSON.stringify(MODUS_REGLER)};
    const regler = sel.map((s) => {
      const el = document.querySelector(s);
      if (!el) return { sel: s, display: "", hidden: false, fehlt: true };
      return { sel: s, display: getComputedStyle(el).display, hidden: el.classList.contains("is-hidden"), fehlt: false };
    });
    const steps = document.querySelector(".lig-steps");
    const stepsValue = document.querySelector(".lig-steps-value");
    return {
      regler,
      steps: {
        wert: steps ? steps.value : "",
        anzeige: stepsValue ? stepsValue.textContent.trim() : "",
        max: steps ? steps.max : "",
      },
    };
  `);
}

/**
 * Beide Richtungen in einem Punkt: builtin versteckt, server bringt zurück. Ein Prüfpunkt, der
 * nur das Verstecken misst, ist mit `display: none !important` auf alles zu bestehen.
 */
async function runControlVisibilityCheck(cdp: Cdp): Promise<void> {
  const setzeModus = async (mode: "builtin" | "server"): Promise<void> => {
    await cdp.evaluate(`
      const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
      if (p.settings.engine !== ${JSON.stringify(mode)}) await p.setEngine(${JSON.stringify(mode)});
      p.refreshViews();
      return true;
    `);
    // Der Moduswechsel stößt einen GPU-Check an; die Regler hängen aber allein am Modus
    // (viewmodel.ts: `controls: builtin ? … : …`), das Rendern ist also nach einem Tick durch.
    await new Promise((r) => setTimeout(r, 800));
  };

  // Den Regler VOR dem Wechsel über das builtin-Maximum schieben — sonst findet das Klemmen
  // gar nicht statt und die Beschriftung kann nicht danebenliegen. Gemessen 2026-08-22 beim
  // Bau dieses Punktes: mit dem Standardwert 4 blieb er auch mit wieder eingebautem Defekt
  // grün. Ein Prüfpunkt, der die Vorbedingung seines Bugs nicht herstellt, misst nichts.
  await setzeModus("server");
  const stepsVorLauf = await cdp.evaluate<string>(`
    const el = document.querySelector(".lig-steps");
    const alt = el.value;
    el.value = el.max;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    return alt;
  `);
  const vorher = await reglerSicht(cdp);

  await setzeModus("builtin");
  const drin = await reglerSicht(cdp);

  // Bis 0.11 stand hier eine Messung, dass der Browser den Denoise-Regler bei einer
  // Steps-Aenderung NEU rastert (min/step liefen bis dahin auf 1/steps). Task 4
  // (0.12-img2img-Steuerung) hat genau diese Kopplung ERSATZLOS entfernt: min/step kommen
  // seither immer aus `DENOISING.min`/`DENOISING.step` (0 und 0.05), unabhaengig vom
  // Steps-Regler. Die Messung prueft jetzt das GEGENTEIL — die neue Zusage —: eine
  // Steps-Aenderung veraendert min/step/value/Beschriftung des Denoise-Reglers NICHT.
  const denoiseVorLauf = await cdp.evaluate<string>(`
    const steps = document.querySelector(".lig-steps");
    const den = document.querySelector(".lig-denoise");
    const alt = den.value;
    steps.value = "4"; steps.dispatchEvent(new Event("input", { bubbles: true }));
    den.value = "0.75"; den.dispatchEvent(new Event("input", { bubbles: true }));
    steps.value = "3"; steps.dispatchEvent(new Event("input", { bubbles: true }));
    return alt;
  `);
  const raster = await cdp.evaluate<{ min: string; step: string; wert: string; anzeige: string }>(`
    const den = document.querySelector(".lig-denoise");
    const span = document.querySelector(".lig-denoise-value");
    return { min: den.min, step: den.step, wert: den.value, anzeige: span ? span.textContent.trim() : "" };
  `);

  await setzeModus("server");
  const raus = await reglerSicht(cdp);
  // Zurückstellen: der Treiber gibt den Wirt so zurück, wie er ihn vorfand — auch in dem
  // bisschen UI-Zustand, das kein Setting ist und deshalb vom Aufräumblock nicht erfasst wird.
  await cdp.evaluate(`
    const el = document.querySelector(".lig-steps");
    el.value = ${JSON.stringify(stepsVorLauf)};
    el.dispatchEvent(new Event("input", { bubbles: true }));
    const den = document.querySelector(".lig-denoise");
    den.value = ${JSON.stringify(denoiseVorLauf)};
    den.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  `);

  const fehlend = [...drin.regler, ...raus.regler].filter((r) => r.fehlt).map((r) => r.sel);
  const nichtWeg = drin.regler.filter((r) => !r.fehlt && r.display !== "none");
  const nichtDa = raus.regler.filter((r) => !r.fehlt && r.display === "none");
  // Die Beschriftung neben dem Regler ist ein eigenes Span und wird nicht vom Browser
  // mitgeklemmt, wenn `max` sinkt — sie kann also stehenbleiben, während gerechnet wird.
  const stepsSchief = [vorher.steps, drin.steps, raus.steps].filter((s) => s.anzeige !== s.wert);
  // Ohne echtes Klemmen ist die Steps-Hälfte dieses Punktes gegenstandslos — das gehört in die
  // Meldung, nicht ins Schweigen.
  const geklemmt = Number(vorher.steps.wert) > Number(drin.steps.max);

  const teile: string[] = [];
  if (fehlend.length > 0) teile.push(`nicht im DOM: ${[...new Set(fehlend)].join(", ")}`);
  if (nichtWeg.length > 0) teile.push(`builtin trotzdem sichtbar: ${nichtWeg.map((r) => `${r.sel} → display:${r.display}${r.hidden ? "" : " (auch die Klasse fehlt)"}`).join(", ")}`);
  if (nichtDa.length > 0) teile.push(`server bleibt weg: ${nichtDa.map((r) => r.sel).join(", ")}`);
  if (stepsSchief.length > 0) teile.push(`Steps-Beschriftung ≠ Regler: ${stepsSchief.map((s) => `„${s.anzeige}" bei value ${s.wert} (max ${s.max})`).join(", ")}`);
  if (!geklemmt) teile.push(`Steps wurde nicht geklemmt (${vorher.steps.wert} → max ${drin.steps.max}) — die Beschriftung ist damit ungeprüft`);
  // Seit 0.12 (Task 4): min/step bleiben KONSTANT (DENOISING.min/step), unabhaengig von
  // Steps — eine Aenderung der Steps darf den Denoise-Regler nicht mehr anfassen.
  const dMin = String(DENOISING.min);
  const dStep = String(DENOISING.step);
  const rasterSchief: string[] = [];
  if (raster.min !== dMin || raster.step !== dStep) rasterSchief.push(`min/step ${raster.min}/${raster.step} (erwartet ${dMin}/${dStep} — konstant seit Task 4)`);
  if (raster.wert !== "0.75") rasterSchief.push(`value ${raster.wert} (erwartet 0.75 — eine Steps-Aenderung darf den Denoise-Wert nicht mehr veraendern)`);
  if (raster.anzeige !== "0.75") rasterSchief.push(`Beschriftung „${raster.anzeige}" ≠ 0.75`);
  // Positiv formuliert, nicht als verneinter Sollzustand: „reagiert (sollte nicht mehr)"
  // zwingt den Leser im Fehlerfall zu zwei Umkehrungen, bevor er weiss, was schieflief.
  if (rasterSchief.length > 0)
    teile.push(`Denoise-Regler muss eine Steps-Aenderung unveraendert ueberstehen (seit Task 4), hat sich aber veraendert: ${rasterSchief.join(", ")}`);

  record(
    "17. Die modusabhängigen Regler sind auch GERENDERT weg — und kommen zurück",
    teile.length === 0,
    teile.length === 0
      ? `${MODUS_REGLER.length} Regler je Richtung (getComputedStyle) · Steps geklemmt ${vorher.steps.wert} → ${drin.steps.anzeige}/${drin.steps.max}, zurück ${raus.steps.anzeige}/${raus.steps.max} · Denoise unveraendert bei Steps 4→3: min/step ${raster.min}/${raster.step}, value ${raster.wert} → „${raster.anzeige}"`
      : teile.join(" · "),
  );
}

/**
 * Punkt 40: die grossen Formate (0.12.1) stehen im SERVER-Dropdown und NICHT im builtin.
 *
 * Was die Unit-Tests bereits decken, misst dieser Punkt bewusst NICHT: Anzahl, 64er-
 * Vielfache, Paarigkeit (`tests/generation.test.ts`) und die builtin-Klemmung
 * (`tests/params.test.ts`). Gemessen wird die GERENDERTE Haelfte — dieselbe Lehre wie bei
 * den Anzeigefehlern vom 2026-08-21, die im Zustand korrekt waren und nur im DOM daneben
 * lagen. Der Weg von `SIZES` ins Dropdown ist zwar nur eine `for`-Schleife
 * (`generate-panel.ts`), aber genau dort sass 0.12.1s Anlass: die Beschraenkung auf 1024
 * stand in der LISTE, nicht im Backend, und niemand sah es, bis jemand einen
 * Desktop-Hintergrund erzeugen wollte.
 *
 * **Beide Richtungen, und die zweite ist die eigentliche Aussage.** Dass `2048x1152` im
 * Server-Modus auftaucht, belegt nur, dass die Liste ankommt. Dass es im builtin-Modus
 * FEHLT, belegt die Trennung der Quellen: dort speist der Modellkatalog
 * (`model-manifest.ts`), nicht `SIZES`. Ein Punkt, der nur die erste Richtung prueft,
 * bliebe gruen, wenn jemand `sizeOptions` auf `SIZES` verdrahtet — und dann boete das
 * Panel Formate an, die die eingebaute Engine gar nicht rechnen kann.
 *
 * ⓘ **Robust gegen die Modellwahl, gemessen statt angenommen:** von den builtin-Katalogen
 * traegt SD-Turbo `[512x512]` und SDXL-Turbo `[512x512, 1024x1024]` — `2048x1152` kommt in
 * KEINEM vor. Der Punkt braucht deshalb weder ein geladenes Modell noch einen bestimmten
 * `builtinModel`-Stand; er laeuft in jedem Setup. Kaeme je ein Modell mit grossem Katalog
 * dazu, ist diese Zeile die Stelle, an der man es merkt.
 */
async function runSizeListCheck(cdp: Cdp): Promise<void> {
  const NAME = NAME_40;
  const GROSS = "2048x1152";

  const vorherigerModus = await cdp.evaluate<string>(
    `return app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].settings.engine;`,
  );

  const optionenIn = async (mode: "builtin" | "server"): Promise<string[]> => {
    await cdp.evaluate(`
      const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
      if (p.settings.engine !== ${JSON.stringify(mode)}) await p.setEngine(${JSON.stringify(mode)});
      p.refreshViews();
      return true;
    `);
    await new Promise((r) => setTimeout(r, 800));
    // Gemessen wird das DOM, nicht `capabilities.sizes` — der Zustand war beim Anlass-Bug
    // korrekt und trotzdem stand die Option nicht im Dropdown.
    return await cdp.evaluate<string[]>(`
      const sel = document.querySelector(".lig-size");
      return sel ? [...sel.querySelectorAll("option")].map((o) => o.value) : [];
    `);
  };

  try {
    const server = await optionenIn("server");
    const builtin = await optionenIn("builtin");

    const teile: string[] = [];
    if (server.length === 0) teile.push("kein .lig-size-Dropdown im Server-Modus gefunden");
    else if (!server.includes(GROSS)) teile.push(`Server-Dropdown ohne ${GROSS} (hat: ${server.join(", ")})`);
    if (builtin.length === 0) teile.push("kein .lig-size-Dropdown im builtin-Modus gefunden");
    else if (builtin.includes(GROSS)) teile.push(`builtin-Dropdown bietet ${GROSS} an — dort speist der Modellkatalog, nicht SIZES`);

    record(
      NAME,
      teile.length === 0,
      teile.length === 0
        ? `server ${server.length} Optionen inkl. ${GROSS} · builtin ${builtin.length} ohne ${GROSS} (${builtin.join(", ")})`
        : teile.join(" · "),
    );
  } finally {
    await cdp
      .evaluate(`
        const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
        if (p.settings.engine !== ${JSON.stringify(vorherigerModus)}) await p.setEngine(${JSON.stringify(vorherigerModus)});
        p.refreshViews();
        return true;
      `)
      .catch(() => undefined);
  }
}

/**
 * Punkt 18: ist die Provider-API am laufenden Obsidian registriert und formtreu?
 *
 * Das ist die Aussage, die kein Unit-Test treffen kann. `plugin-api.test.ts` prueft die
 * Fassade gegen Fakes; ob `this.api` im onload wirklich gesetzt wird und ueber
 * `app.plugins.plugins[...]` erreichbar ist, sieht man nur am Wirt.
 *
 * 18b beweist nur die FORM, nicht den Wert — und das auch nur fuer den Server-Zweig. Zum
 * Zeitpunkt dieses Punktes steht der Modus auf "server" (Punkt 17 laesst ihn dort stehen);
 * `capabilities.negativePrompt`/`maxSteps` werden also im Server-Pfad gemessen, nicht im
 * builtin-Pfad. Die Download-Zusage (generate() im builtin-Modus OHNE Assets sagt
 * "model-not-downloaded" ab, statt zu laden) misst dieser Punkt bewusst NICHT: dafuer
 * muesste der Treiber den Modus wechseln und danach zuruecksetzen — und ob dieser Vault
 * gerade Assets liegen hat, ist unbekannt (ein frueherer --builtin-Lauf koennte sie
 * zurueckgelassen haben). Ein Wechsel ohne bekannten Ausgangszustand pruefte im Zweifel gar
 * nichts, waere aber der riskantere, zustandsveraendernde Teil des Punktes.
 *
 * Was die Zusage stattdessen traegt, ist STRUKTURELL, nicht gemessen: `ModelStore.getBuffer`/
 * `getText` gehen ueber `matchOrThrow` (src/obsidian/model-store.ts), das bei einem
 * Cache-Fehltreffer WIRFT und nie laedt. Der einzige Ladepfad ist `ModelStore.download`,
 * aufgerufen ausschliesslich von `startDownload()`, das an genau zwei vom Nutzer geklickte
 * Bedienelemente haengt und in `ApiDeps` (src/main.ts) nicht vorkommt. Selbst ohne das
 * Bereitschafts-Gate endet ein builtin-`generate()` ohne Assets als
 * `{ ok: false, reason: "failed" }` — nicht als stiller Download.
 */
async function runApiCheck(cdp: Cdp, endpoint: string, serverErreichbar: boolean): Promise<void> {
  const form = await cdp.evaluate<{ version: unknown; keys: string[]; status: Record<string, unknown> }>(`
    const api = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}]?.api;
    if (!api) return { version: null, keys: [], status: {} };
    return {
      version: api.apiVersion,
      keys: ["status", "generate", "save", "recheck"].filter((k) => typeof api[k] === "function"),
      status: api.status(),
    };
  `);

  record(
    "18a. Die Provider-API ist registriert und formtreu",
    form.version === IMAGE_GENERATION_API_VERSION && form.keys.length === 4,
    `apiVersion=${String(form.version)}, Methoden=${form.keys.join(",") || "keine"}`,
  );

  const caps = form.status["capabilities"] as Record<string, unknown> | undefined;
  record(
    "18b. status() meldet Faehigkeiten typgerecht",
    caps !== undefined && typeof caps["negativePrompt"] === "boolean" && typeof caps["maxSteps"] === "number",
    JSON.stringify(caps ?? null),
  );

  // 18f — die Stil-Presets stehen im Status, und es ist eine KOPIE: wer die Liste veraendert, veraendert die Einstellungen nicht.
  const presets = await cdp.evaluate<{ gleich: boolean; kopie: boolean; anzahl: number }>(`
    const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
    const s = p.api.status();
    const gleich = JSON.stringify(s.presets) === JSON.stringify(p.settings.presets.map(({ id, label, suffix }) => ({ id, label, suffix })));
    const vorher = JSON.stringify(p.settings.presets);
    if (Array.isArray(s.presets) && s.presets[0]) s.presets[0].suffix = "VERAENDERT-DURCH-KONSUMENT";
    return { gleich, kopie: JSON.stringify(p.settings.presets) === vorher, anzahl: Array.isArray(s.presets) ? s.presets.length : -1 };
  `);
  record(
    "18f. status().presets traegt die Stil-Presets der Einstellungen als Kopie",
    presets.gleich && presets.kopie && presets.anzahl > 0,
    `${presets.anzahl} Preset(s), gleich den Einstellungen: ${String(presets.gleich)}, Kopie: ${String(presets.kopie)}`,
  );

  await runApiFailureCheck(cdp, endpoint);
  await runRecheckCheck(cdp, endpoint, serverErreichbar);
}

/**
 * Schaltet den Fehlermodus des Mock-Servers (`scripts/mock-a1111.mjs`) und meldet, ob er
 * gegriffen hat. `false` heisst „hier laeuft kein Mock" — nicht „der Aufruf ist gescheitert":
 * beides ist fuer den Aufrufer dieselbe Entscheidung (den Punkt nicht messen).
 */
async function setMockFailure(endpoint: string, on: boolean): Promise<boolean> {
  try {
    const res = await fetch(`${endpoint.replace(/\/+$/, "")}/mock/fail?on=${on ? 1 : 0}`, {
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return false;
    const body = (await res.json()) as { failing?: unknown };
    return body.failing === on;
  } catch {
    return false;
  }
}

/**
 * Punkt 18c: ein GESCHEITERTER Fremdlauf darf im Panel keine Spur hinterlassen.
 *
 * Seit `f223c8f` faellt ein fehlgeschlagener API-Lauf im `catch` von `runGeneration()` auf
 * `{ kind: "idle" }` zurueck statt auf `error` mit der rohen Backend-Meldung. Das sieht wie
 * ein verschluckter Fehler aus und ist keiner: der Aufrufer bekommt den Fehlschlag als
 * RUECKGABEWERT, und die Statuszeile gehoert dem eigenen Klick des Nutzers — ein fremdes
 * Plugin darf sie nicht mit seinen Fehlern beschriften. Die Entscheidung liegt in `main.ts`,
 * der einzigen Schicht dieses Repos ohne Unit-Test-Ebene; ohne diesen Punkt traegt sie nur
 * ein Kommentar.
 *
 * Gemessen wird die GERENDERTE Zeile, nicht der Zustand — der Zustand war beim Bug vom
 * 2026-08-21 korrekt, waehrend die Darstellung daneben lag. Und der Erwartungswert ist
 * „unveraendert gegenueber vorher", nicht „kein Fehlertext": eine Zeile, die nach dem
 * Fremdlauf etwas ANDERES Richtiges zeigt, waere ebenfalls eine Spur.
 */
async function runApiFailureCheck(cdp: Cdp, endpoint: string): Promise<void> {
  const NAME = "18c. Ein gescheiterter Fremdlauf hinterlaesst keine Spur im Panel";
  const statusLine = () =>
    cdp.evaluate<{ text: string; cls: string }>(`
      const textEl = document.querySelector(".lig-status-text");
      const iconEl = document.querySelector(".lig-status-icon");
      return { text: textEl ? textEl.textContent.trim() : "", cls: iconEl ? iconEl.className : "" };
    `);

  // Vorbedingung HERSTELLEN statt erben: ein Panel, das schon vorher einen Fehler zeigt,
  // koennte den Fremdlauf-Fehler nicht von seinem eigenen unterscheiden — der Punkt waere
  // gruen, ohne seinen Gegenstand beruehrt zu haben.
  const before = await warteBis(
    statusLine,
    (line) => !line.cls.includes("is-error") && !istFehler(line.text),
    15_000,
    "warte auf ein fehlerfreies Panel",
    { intervalMs: 500 },
  );
  if (!before) {
    nichtGemessen(NAME, "Panel zeigt schon VOR dem Fremdlauf einen Fehler — sein eigener Fund waere nicht zuordenbar");
    return;
  }

  if (!(await setMockFailure(endpoint, true))) {
    nichtGemessen(
      NAME,
      `kein Mock unter ${endpoint} (/mock/fail antwortet nicht) — einen echten Bild-Server kann der Treiber nicht zum Scheitern bringen`,
    );
    return;
  }
  try {
    const outcome = await cdp.evaluate<{ ok: unknown; reason: unknown }>(`
      const api = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].api;
      const r = await api.generate({ prompt: ${JSON.stringify(`${SMOKE_PROMPT} — api failure probe`)} });
      return { ok: r.ok, reason: r.ok ? null : r.reason };
    `);
    // Erst nach einem Rendering-Fenster messen. Ohne die Pause misst der Punkt moeglicherweise,
    // BEVOR das Panel einen (fehlerhaften) Fehlerzustand zeichnen konnte — und waere gruen,
    // weil er zu frueh hinsieht.
    await new Promise((resolve) => setTimeout(resolve, 2000));
    const after = await statusLine();

    const abgewiesen = outcome.ok === false && outcome.reason === "failed";
    const unveraendert = after.text === before.text && after.cls === before.cls;
    const keineFremdmeldung = !/mock|failure|500/i.test(after.text) && !istFehler(after.text);
    record(
      NAME,
      abgewiesen && unveraendert && keineFremdmeldung,
      abgewiesen
        ? `generate() → {ok:false, reason:"failed"} · Statuszeile „${after.text}" (${after.cls}) ${unveraendert ? "unveraendert" : `WEICHT AB von „${before.text}" (${before.cls})`}`
        : `generate() lieferte ${JSON.stringify(outcome)} statt {ok:false, reason:"failed"}`,
    );
  } finally {
    await setMockFailure(endpoint, false);
  }
}

/**
 * Punkt 18e: `recheck()` heilt einen VERALTETEN `unreachable`-Zustand.
 *
 * Der Fall, der die Methode ueberhaupt noetig macht: kommt der Bild-Server erst nach Obsidians
 * Start hoch, steht `status().ready` auf false und `generate()` verweigert auf dem alten Stand —
 * dauerhaft, denn `status()` ist per Vertrag netzfrei und synchron und kann das nicht heilen.
 * Ein Konsument waere bis zum naechsten Panel-Klick des Nutzers ausgesperrt.
 *
 * Der Punkt misst in DREI Schritten, und der mittlere ist der wichtigste:
 *   1. stale herstellen — Endpunkt auf einen toten Port, `checkServer()`, `reason` = unreachable;
 *   2. Server wieder erreichbar machen, OHNE zu pruefen — `status()` muss WEITER unreachable
 *      melden. Ohne diesen Schritt koennte Schritt 3 gruen sein, weil irgendetwas anderes den
 *      Zustand nebenbei aufgefrischt hat, und der Punkt haette `recheck()` nie beruehrt;
 *   3. `recheck()` — jetzt ready.
 *
 * Der builtin-Zweig wird hier NICHT gemessen: dort ist `recheck()` bewusst ein No-op (es gibt
 * keinen entfernten Zustand), und das deckt `tests/plugin-api.test.ts` am injizierten Fake ab —
 * eine Zaehlung, die am Wirt gar nicht moeglich waere.
 */
async function runRecheckCheck(cdp: Cdp, endpoint: string, serverErreichbar: boolean): Promise<void> {
  const NAME = "18e. recheck() heilt einen veralteten unreachable-Zustand";
  // Der Punkt heilt gegen einen ERREICHBAREN Endpunkt — ohne ihn bleibt `recheck()` zurecht
  // bei `unreachable`, und der Punkt meldete einen Umgebungsmangel als Defekt am Prueflig.
  // Gemessen 2026-09-06 (CORE-TEST-02 (g)): 2/3/4 wurden korrekt uebersprungen, 18e und 19
  // rot. Gefaehrlich war das, weil `recheck()` in derselben Arbeit geaendert worden war und
  // „bekannt rot, betrifft den A1111-Pfad" die einzige Messung dieser Aenderung ausfallen
  // liess — mit einer Begruendung, die sich richtig anfuehlt.
  if (!serverErreichbar) {
    nichtGemessen(NAME, `Bild-Server unter ${endpoint} nicht erreichbar — ohne ihn kann recheck() nichts heilen`);
    return;
  }
  const zustand = () =>
    cdp.evaluate<{ ready: unknown; reason: unknown; mode: string }>(`
      const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
      const s = p.api.status();
      return { ready: s.ready, reason: s.reason, mode: s.engine };
    `);

  // Vorbedingung HERSTELLEN: der Punkt braucht den Server-Modus. Ihn zu erben hiesse, ihn im
  // builtin-Modus gegen ein No-op laufen zu lassen — gruen ohne Aussage.
  const vorherigerModus = (await zustand()).mode;
  try {
    if (vorherigerModus !== "server") {
      await cdp.evaluate(`await app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].setEngine("server"); return true;`);
    }

    const stale = await cdp.evaluate<{ reason: unknown }>(`
      const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
      p.settings.endpoint = "http://127.0.0.1:1";
      await p.saveSettings();
      await p.checkServer();
      return { reason: p.api.status().reason };
    `);
    if (stale.reason !== "unreachable") {
      nichtGemessen(NAME, `toter Endpunkt ergab reason=${JSON.stringify(stale.reason)} statt "unreachable" — Vorbedingung nicht herstellbar`);
      return;
    }

    // Erreichbar machen, aber NICHT pruefen. `status()` darf das nicht von selbst merken.
    const ohnePruefung = await cdp.evaluate<{ ready: unknown; reason: unknown }>(`
      const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
      p.settings.endpoint = ${JSON.stringify(endpoint)};
      await p.saveSettings();
      const s = p.api.status();
      return { ready: s.ready, reason: s.reason };
    `);

    const nachRecheck = await cdp.evaluate<{ ready: unknown; reason: unknown }>(`
      const s = await app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].api.recheck();
      return { ready: s.ready, reason: s.reason };
    `);

    const bliebStale = ohnePruefung.reason === "unreachable" && ohnePruefung.ready === false;
    const geheilt = nachRecheck.ready === true && nachRecheck.reason === null;
    record(
      NAME,
      bliebStale && geheilt,
      bliebStale
        ? `status() blieb unreachable · recheck() → ready=${String(nachRecheck.ready)}, reason=${JSON.stringify(nachRecheck.reason)}`
        : `status() heilte sich OHNE recheck() (${JSON.stringify(ohnePruefung)}) — der Punkt kann nichts belegen`,
    );
  } finally {
    await cdp
      .evaluate(`
        const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
        p.settings.endpoint = ${JSON.stringify(endpoint)};
        await p.saveSettings();
        if (${JSON.stringify(vorherigerModus)} !== "server") await p.setEngine(${JSON.stringify(vorherigerModus)});
        await p.checkServer();
        return true;
      `)
      .catch(() => undefined);
  }
}

/**
 * Punkt 18d: `generate()` im builtin-Modus OHNE Assets weist ab, statt 2,5 GB zu laden.
 *
 * „Ohne Klick fliesst kein Byte" ist die Zusage, mit der dieses Plugin einen 2,5-GB-Download
 * ueberhaupt rechtfertigt — ein Fremdplugin darf sie nicht umgehen koennen. Getragen wurde
 * sie bis 2026-08-30 nur STRUKTURELL (`ModelStore.getBuffer` geht ueber `matchOrThrow`, das
 * bei einem Cache-Fehltreffer wirft; der einzige Ladepfad `ModelStore.download` haengt an
 * zwei geklickten Bedienelementen und kommt in `ApiDeps` nicht vor). Ein Argument ist keine
 * Messung: es gilt fuer den Code, den es beschreibt, und niemand merkt, wenn ein spaeterer
 * Umbau ihm den Boden entzieht.
 *
 * Gemessen wird deshalb die WIRKUNG, nicht das Symbol: gezaehlt werden die Eintraege in
 * ALLEN Caches des Renderers, nicht nur im Asset-Cache des Plugins — ein Ladepfad, der
 * seinen Ablageort wechselt, bliebe einer namensgebundenen Pruefung sonst verborgen.
 *
 * ⚠️ Die Cache-Zaehlung allein reicht NICHT, und das ist gemessen: in der Gegenprobe vom
 * 2026-08-30 (ein `startDownload()` in `ApiDeps.readiness` eingebaut) stand die Zahl nach
 * den drei Sekunden Wartezeit noch unveraendert auf 22 — ein Download war laengst angelaufen,
 * hatte aber noch keine Datei fertig geschrieben. Rot wurde der Punkt allein ueber den
 * Engine-Zustand („downloading" statt „not-downloaded"). Wer diese dritte Bedingung fuer
 * redundant haelt und streicht, macht den Punkt blind fuer genau den Defekt, gegen den er
 * steht. Die Wartezeit zu verlaengern waere die schlechtere Antwort: sie macht jeden Lauf
 * langsamer und bleibt eine Wette auf die Schreibgeschwindigkeit der Quelle.
 */
async function runApiDownloadRefusalCheck(cdp: Cdp): Promise<void> {
  const NAME = NAME_18D;
  const cacheEntries = () =>
    cdp.evaluate<number>(`
      let n = 0;
      for (const name of await caches.keys()) n += (await (await caches.open(name)).keys()).length;
      return n;
    `);
  const engineKind = () =>
    cdp.evaluate<string>(`return app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].getEngineState().kind;`);

  const before = await cacheEntries();
  const outcome = await cdp.evaluate<{ ok: unknown; reason: unknown }>(`
    const api = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].api;
    const r = await api.generate({ prompt: ${JSON.stringify(`${SMOKE_PROMPT} — api download probe`)} });
    return { ok: r.ok, reason: r.ok ? null : r.reason };
  `);
  // Ein angelaufener Download braucht einen Moment, bis er sichtbar wird. Sofort zu messen
  // hiesse, die Abwesenheit von etwas zu bestaetigen, das noch gar nicht da sein KANN.
  await new Promise((resolve) => setTimeout(resolve, 3000));
  const after = await cacheEntries();
  const kind = await engineKind();

  record(
    NAME,
    outcome.ok === false && outcome.reason === "model-not-downloaded" && after === before && kind === "not-downloaded",
    outcome.ok === false && outcome.reason === "model-not-downloaded"
      ? `abgewiesen · Cache-Eintraege ${before} → ${after} · Engine bleibt „${kind}"`
      : `generate() lieferte ${JSON.stringify(outcome)} statt {ok:false, reason:"model-not-downloaded"} · Cache ${before} → ${after}`,
  );
}

/** Zähler des Mock-Servers (`.mock-a1111-counts.json`). null, wenn kein Mock läuft — dann
 *  ist Punkt 19 nicht messbar und wird übersprungen statt geraten. */
function mockCounts(): Record<string, number> | null {
  // NICHT relativ zu `import.meta.url`: dieser Treiber wird nach `.gui-smoke.mjs` ins
  // REPO-ROOT gebundelt, `../` zeigte von dort eine Ebene zu hoch (gemessen 2026-08-23 im
  // ersten Lauf — der Punkt uebersprang sich mit „Zaehlerdatei fehlt", obwohl der Mock lief).
  // Der Mock selbst liegt in scripts/ und rechnet dort korrekt mit `../`. npm-Skripte laufen
  // im Paket-Root, cwd ist damit die verlaessliche Bezugsgroesse.
  const file = join(process.cwd(), ".mock-a1111-counts.json");
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, "utf8")) as Record<string, number>;
  } catch {
    return null;
  }
}

/**
 * Punkt 19: geht ein Lauf MIT Vorlage wirklich an /sdapi/v1/img2img?
 *
 * Gemessen wird am ZÄHLER DES SERVERS, nicht am Zustand des Panels. Der Unterschied ist der
 * ganze Punkt: `state.initImage` kann gesetzt, `controls.denoising` sichtbar und das Rezept
 * korrekt sein, während die Anfrage trotzdem am txt2img-Endpunkt landet — genau die
 * Fehlerklasse, die ein zustandsbasierter Test nicht sehen kann (Lesson 2026-08-21).
 * Der Mock antwortet zusätzlich mit 400, wenn ein img2img ohne `init_images` ankommt; ein
 * reiner Endpunkt-Zähler würde diesen Fehler durchlassen.
 *
 * Der Lauf geht über die Provider-API statt über das Panel: dort ist die Vorlage ein
 * Base64-Parameter, der Punkt braucht also keine Vault-Datei und keinen Klickpfad — und er
 * misst denselben `runGeneration`-Weg, den auch der Generate-Knopf nimmt.
 *
 * Braucht den Server-Modus (die eingebaute Engine kann kein img2img) — bislang nur beim
 * Aufrufer dokumentiert und aus der Reihenfolge geerbt (17/18 lassen "server" stehen). Hier
 * zusätzlich selbst ETABLIERT, damit ein künftiger Punkt zwischen 18 und 19, der den Modus
 * wechselt und vergisst zurückzustellen, nicht zu einer falschen ROT-Meldung führt (die
 * Anfrage ginge dann an keinen Endpunkt, der Zähler bliebe bei 0).
 */
async function runImg2ImgCheck(cdp: Cdp, generateTimeoutMs: number, serverErreichbar: boolean, endpoint: string): Promise<void> {
  const NAME = "19. Ein Lauf mit Vorlage geht an /sdapi/v1/img2img";
  // Server-Guard VOR dem Modus-Wechsel: der Punkt schickt eine echte Anfrage an den
  // A1111-Endpunkt. Die Zaehlerdatei unten allein traegt das nicht — sie ueberlebt den
  // Mock-Prozess, ein Altbestand liest sich also als „Mock laeuft", und der Punkt wird rot,
  // weil niemand antwortet (gemessen 2026-09-06, CORE-TEST-02 (g)).
  if (!serverErreichbar) {
    nichtGemessen(NAME, `Bild-Server unter ${endpoint} nicht erreichbar — der Lauf haette keinen Adressaten`);
    return;
  }
  await cdp
    .evaluate(`
      const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
      if (p.settings.engine !== "server") await p.setEngine("server");
      return true;
    `)
    .catch(() => undefined);
  const vorher = mockCounts();
  // Die Zählerdatei überlebt den Mock-Prozess (Altbestand liest sich als „Mock läuft“): erst die Antwort des Mocks belegt, dass er da ist.
  if (vorher === null || !(await setMockFailure(endpoint, false))) {
    nichtGemessen(NAME, `kein Mock unter ${endpoint} (/mock/fail antwortet nicht) — die Anfragen am echten Server zählt niemand`);
    return;
  }

  // 1×1-PNG, transparent. Reicht als Vorlage: der Mock prüft die Form, nicht den Inhalt.
  const PIXEL =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

  // Mutation und Wartephase getrennt (AGENTS-Gotcha): `Cdp.send` bricht nach 30 s ab, ein
  // Bildlauf darf laenger dauern. Der Aufruf legt sein Ergebnis im Renderer ab, das Warten
  // passiert hier auf der Node-Seite.
  await cdp.evaluate(`
    const api = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}]?.api;
    window.__ligSmokeImg2Img = { fertig: false };
    if (!api) { window.__ligSmokeImg2Img = { fertig: true, ok: false, reason: "keine API" }; return true; }
    api.generate({ prompt: "smoke img2img", initImage: ${JSON.stringify(PIXEL)}, denoising: 0.4, steps: 1 })
      .then((r) => {
        window.__ligSmokeImg2Img = r.ok
          ? { fertig: true, ok: true, denoising: r.image.params.denoising }
          : { fertig: true, ok: false, reason: r.reason };
      })
      .catch((e) => { window.__ligSmokeImg2Img = { fertig: true, ok: false, reason: String(e) }; });
    return true;
  `);

  const lauf = (await warteBis(
    () =>
      cdp.evaluate<{ fertig: boolean; ok?: boolean; reason?: string; denoising?: number | null }>(
        `return window.__ligSmokeImg2Img ?? { fertig: false };`,
      ),
    (v) => v.fertig,
    generateTimeoutMs,
    "warte auf den img2img-Lauf",
    { intervalMs: 1000 },
  )) ?? { fertig: false, ok: false, reason: "Zeitlimit" };

  await cdp.evaluate(`delete window.__ligSmokeImg2Img; return true;`).catch(() => undefined);

  const nachher = mockCounts() ?? vorher;
  const img2img = (nachher["img2img"] ?? 0) - (vorher["img2img"] ?? 0);
  const txt2img = (nachher["txt2img"] ?? 0) - (vorher["txt2img"] ?? 0);

  const teile: string[] = [];
  if (!lauf.ok) teile.push(`generate() schlug fehl: ${lauf.reason ?? "unbekannt"}`);
  if (img2img !== 1) teile.push(`img2img-Anfragen: ${img2img} (erwartet 1)`);
  if (txt2img !== 0) teile.push(`txt2img-Anfragen: ${txt2img} (erwartet 0) — die Vorlage kam nicht an`);
  // Der Rückgabewert muss den Lauf als img2img ausweisen, sonst schreibt ein Konsument
  // txt2img-Metadaten in seine Notiz.
  if (lauf.ok && lauf.denoising !== 0.4) teile.push(`params.denoising: ${String(lauf.denoising)} (erwartet 0.4)`);

  record(NAME, teile.length === 0, teile.length === 0 ? `img2img +${img2img}, txt2img +${txt2img}, denoising ${String(lauf.denoising)}` : teile.join(" · "));
}


const NAME_51 = "51. Eine Vorlage mit abweichenden Maßen kommt am echten Bild-Server an (er verlangt width×height)";

/**
 * Punkt 51: ein Lauf mit einer Vorlage, deren Maße NICHT zur gewählten Größe passen (400×200 gegen 512×512), liefert ein Bild.
 *
 * Draw Things antwortet auf `init_images` mit abweichenden Maßen mit HTTP 422 („init_images height doesn't match …“, gemessen
 * 2026-11-18, App 26.1020.0); A1111 skaliert selbst. Bis 0.22.0 schickte das Plugin die Vorlage unverändert, img2img gegen Draw Things
 * scheiterte also bei jeder Vorlage, die nicht zufällig die Zielgröße hatte, und kein Punkt sah es: 19 und 48 messen am Mock, der jede
 * Größe nimmt. Dieser Punkt läuft deshalb nur gegen einen ECHTEN Server (antwortet `/mock/fail`, ist es der Mock und der Punkt
 * „nichts gemessen“), und zwar ohne Zähler: gemessen wird, dass der Lauf ein Bild liefert, das als img2img ausgewiesen ist.
 *
 * `--echter-server <url>` nennt den echten Server nur für diesen Punkt: der übrige Lauf bleibt am Mock (dessen Zähler und Fehlermodus
 * mehrere Punkte brauchen), hier wird der Endpunkt umgestellt und danach zurückgestellt. Ohne den Schalter gilt der Endpunkt des Laufs.
 */
async function runVorlagenMasseCheck(cdp: Cdp, generateTimeoutMs: number, serverErreichbar: boolean, laufEndpoint: string, echterServer?: string): Promise<void> {
  const NAME = NAME_51;
  const endpoint = echterServer ?? laufEndpoint;
  const erreichbar = echterServer === undefined ? serverErreichbar : (await probeServer(echterServer)).reachable;
  if (!erreichbar) {
    nichtGemessen(NAME, `Bild-Server unter ${endpoint} nicht erreichbar — der Lauf haette keinen Adressaten`);
    return;
  }
  if (await setMockFailure(endpoint, false)) {
    nichtGemessen(NAME, `unter ${endpoint} antwortet der Mock (/mock/fail) — er nimmt jede Größe; der Punkt braucht einen echten Server (Draw Things)`);
    return;
  }
  const stelleEndpunkt = (url: string) =>
    cdp.evaluate<string>(`
      const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
      const vorher = p.settings.endpoint;
      p.settings.endpoint = ${JSON.stringify(url)};
      await p.saveSettings();
      if (p.settings.engine !== "server") await p.setEngine("server");
      await p.checkServer();
      return vorher;
    `);
  const vorherigerEndpoint = await stelleEndpunkt(endpoint);
  await cdp.evaluate(`
    const api = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}]?.api;
    window.__ligSmoke51 = { fertig: false };
    (async () => {
      const c = document.createElement("canvas"); c.width = 400; c.height = 200;
      const g = c.getContext("2d");
      const grad = g.createLinearGradient(0, 0, 400, 0); grad.addColorStop(0, "#f00"); grad.addColorStop(1, "#00f");
      g.fillStyle = grad; g.fillRect(0, 0, 400, 200);
      const url = c.toDataURL("image/png");
      const r = await api.generate({ prompt: "smoke 51", initImage: url.slice(url.indexOf(",") + 1), denoising: 0.4, steps: 1 });
      window.__ligSmoke51 = r.ok ? { fertig: true, ok: true, denoising: r.image.params.denoising } : { fertig: true, ok: false, reason: r.reason };
    })().catch((e) => { window.__ligSmoke51 = { fertig: true, ok: false, reason: String(e) }; });
    return true;
  `);
  const lauf = (await warteBis(
    () => cdp.evaluate<{ fertig: boolean; ok?: boolean; reason?: string; denoising?: number | null }>(`return window.__ligSmoke51 ?? { fertig: false };`),
    (v) => v.fertig,
    generateTimeoutMs,
    "warte auf den Lauf mit abweichender Vorlage",
    { intervalMs: 500 },
  )) ?? { fertig: false, ok: false, reason: "Zeitlimit" };
  await cdp.evaluate(`delete window.__ligSmoke51; return true;`).catch(() => undefined);
  await stelleEndpunkt(vorherigerEndpoint);
  const ok = lauf.ok === true && lauf.denoising === 0.4;
  record(
    NAME,
    ok,
    ok
      ? `400×200-Vorlage gegen 512×512 an ${endpoint}: Lauf ok, als img2img ausgewiesen (denoising 0.4)`
      : `Lauf ${lauf.ok === true ? "ok" : `fehlgeschlagen (${String(lauf.reason ?? "unbekannt")})`} · denoising ${String(lauf.denoising)} (erwartet 0.4)`,
  );
}

const NAME_49 = "49. Regler-Zeilen bei 300 px: Beschriftung, Regler und Wert jeder Gruppe stehen auf einer Zeile";
const NAME_50 = "50. Gegenprobe zu 49: ohne das Raster (Klasse lig-controls) stehen die Gruppen versetzt — der Punkt wird rot";
const NAME_48 = "48. Ausschnitt-Wahl: Rahmen ziehen und skalieren, OK — der Server bekommt nur den Ausschnitt";

/** Gedrueckte Maus von `von` nach `nach` ziehen: echte CDP-Mausereignisse (vertrauenswuerdige
 *  pointer*-Ereignisse im Renderer), in Schritten und mit Pause nach dem Druecken — ein Ziehen
 *  ohne Haltedauer misst am Zeiger-Handling vorbei (Spec img2img-Steuerung R3). */
async function ziehe(cdp: Cdp, von: { x: number; y: number }, nach: { x: number; y: number }): Promise<void> {
  const common = { button: "left", clickCount: 1 } as const;
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: von.x, y: von.y, buttons: 0 });
  await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: von.x, y: von.y, buttons: 1, ...common });
  await new Promise((r) => setTimeout(r, 150));
  const SCHRITTE = 8;
  for (let i = 1; i <= SCHRITTE; i++) {
    const x = von.x + ((nach.x - von.x) * i) / SCHRITTE;
    const y = von.y + ((nach.y - von.y) * i) / SCHRITTE;
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, buttons: 1 });
    await new Promise((r) => setTimeout(r, 40));
  }
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: nach.x, y: nach.y, buttons: 0, ...common });
}

/** Letzte vom Mock empfangene Vorlagen-Groesse (`.mock-a1111-last.json`), null ohne Datei. */
function mockLastInit(): { initW: number; initH: number; reqW?: number; reqH?: number; initPixel?: number[] } | null {
  const file = join(process.cwd(), ".mock-a1111-last.json");
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, "utf8")) as { initW: number; initH: number; reqW?: number; reqH?: number; initPixel?: number[] };
  } catch {
    return null;
  }
}

/** Die vier Reglergruppen des Panels (Beschriftung · Regler · Wert); die Seed-Gruppe hat den Wuerfel statt eines Werts. */
const REGLER_GRUPPEN: { name: string; selektoren: [string, string, string] }[] = [
  { name: "Steps", selektoren: [".lig-steps-label", ".lig-steps", ".lig-steps-value"] },
  { name: "CFG", selektoren: [".lig-cfg-label", ".lig-cfg", ".lig-cfg-value"] },
  { name: "Denoise", selektoren: [".lig-denoise-label", ".lig-denoise", ".lig-denoise-value"] },
  { name: "Seed", selektoren: [".lig-seed-label", ".lig-seed", ".lig-seed-dice"] },
];

interface GruppenMessung { name: string; sichtbar: boolean; versetzt: boolean; detail: string }

/** Misst je Gruppe, ob ihre drei Elemente auf einer Zeile stehen (Mitten auf einer Hoehe, linke Kanten in Leserichtung). Eine Gruppe ohne sichtbares
 *  Element ist nicht gemessen; eine mit nur teils sichtbaren Elementen ist versetzt. Toleranz 4 px: ein Regler und ein Text haben verschiedene Hoehen,
 *  eine Zeile Versatz sind mehr als 14 px. */
async function messeReglerGruppen(cdp: Cdp): Promise<GruppenMessung[]> {
  return await cdp.evaluate<GruppenMessung[]>(`
    const gruppen = ${JSON.stringify(REGLER_GRUPPEN)};
    const root = document.querySelector(".lig-panel");
    return gruppen.map((g) => {
      const els = g.selektoren.map((s) => root ? root.querySelector(s) : null);
      const rects = els.map((e) => (e && e.getClientRects().length > 0 ? e.getBoundingClientRect() : null));
      const da = rects.filter((r) => r !== null).length;
      if (da === 0) return { name: g.name, sichtbar: false, versetzt: false, detail: "nicht sichtbar" };
      if (da < 3) return { name: g.name, sichtbar: true, versetzt: true, detail: da + " von 3 Elementen sichtbar" };
      const mitten = rects.map((r) => r.top + r.height / 2);
      const spanne = Math.max(...mitten) - Math.min(...mitten);
      const ordnung = rects[0].left < rects[1].left && rects[1].left < rects[2].left;
      return {
        name: g.name, sichtbar: true, versetzt: spanne > 4 || !ordnung,
        detail: "Mitten y " + mitten.map((m) => Math.round(m)).join("/") + " (Spanne " + Math.round(spanne) + " px), " + (ordnung ? "Reihenfolge ok" : "Reihenfolge verletzt"),
      };
    });
  `);
}

/**
 * Punkt 49/50 (Welle 26, Task „Slider-Beschriftungen stehen eine Zeile versetzt neben den Werten"): im schmalen Panel (300 px) standen Beschriftung, Regler und Wert
 * als flache Flex-Kinder in EINER umbrechenden Zeile; die Zeile brach hinter dem Wert um, die naechste Beschriftung landete am Zeilenende. Das Fake-DOM der Tests
 * sieht keine Kaskade: der Punkt misst im Renderer. Das Panel auf 300 px zu stellen kennt die Bruecke nicht, also gibt der Punkt der `.lig-panel`-Huelle eine
 * feste Breite (alles darin richtet sich nach ihr, wie in einer schmalen Seitenleiste) und stellt sie im finally zurueck.
 * Punkt 50 ist die Gegenprobe (CORE-TEST-01/-24): nimmt man der Reglerzeile die Klasse `lig-controls`, ist die Zeile wieder die alte Flex-Zeile und die Messung
 * MUSS mindestens eine versetzte Gruppe melden; sonst sieht Punkt 49 den Defekt nicht.
 */
async function runSliderLayoutCheck(cdp: Cdp): Promise<void> {
  const quelle = `${SMOKE_FOLDER}/regler-quelle.png`;
  const zurueck = async (): Promise<void> => {
    await cdp.evaluate(`
      const root = document.querySelector(".lig-panel");
      if (root) { root.style.width = ""; root.style.maxWidth = ""; root.style.boxSizing = ""; }
      const row = document.querySelector(".lig-steps")?.parentElement;
      if (row) row.classList.add("lig-controls");
      const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
      p.state.initImage = null; p.state.initCrop = null; p.refreshViews();
      const f = app.vault.getAbstractFileByPath(${JSON.stringify(quelle)});
      if (f) await app.vault.delete(f);
      return true;
    `).catch(() => undefined);
  };
  try {
    // Server-Modus (Steps, CFG, Seed) und eine Vorlage (Denoise): alle vier Gruppen stehen im DOM.
    const bereit = await cdp.evaluate<boolean>(`
      const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
      if (p.settings.engine !== "server") await p.setEngine("server");
      const c = document.createElement("canvas"); c.width = 64; c.height = 64;
      c.getContext("2d").fillRect(0, 0, 64, 64);
      const blob = await new Promise((r) => c.toBlob(r, "image/png"));
      const bytes = await blob.arrayBuffer();
      if (!app.vault.getAbstractFileByPath(${JSON.stringify(SMOKE_FOLDER)})) await app.vault.createFolder(${JSON.stringify(SMOKE_FOLDER)});
      const alt = app.vault.getAbstractFileByPath(${JSON.stringify(quelle)});
      if (alt) await app.vault.modifyBinary(alt, bytes); else await app.vault.createBinary(${JSON.stringify(quelle)}, bytes);
      await p.setInitImage(app.vault.getAbstractFileByPath(${JSON.stringify(quelle)}));
      p.refreshViews();
      const root = document.querySelector(".lig-panel");
      if (!root) return false;
      root.style.boxSizing = "border-box"; root.style.maxWidth = "300px"; root.style.width = "300px";
      await new Promise((r) => setTimeout(r, 500));
      return true;
    `);
    if (!bereit) {
      nichtGemessen(NAME_49, "kein .lig-panel im DOM — Panel nicht offen");
      nichtGemessen(NAME_50, "kein .lig-panel im DOM — Panel nicht offen");
      return;
    }
    const breite = await cdp.evaluate<number>(`return Math.round(document.querySelector(".lig-panel").getBoundingClientRect().width);`);
    const mit = await messeReglerGruppen(cdp);
    const sichtbar = mit.filter((g) => g.sichtbar);
    const fehlend = mit.filter((g) => !g.sichtbar).map((g) => g.name);
    const text = (ms: GruppenMessung[]): string => ms.map((g) => `${g.name}: ${g.detail}`).join(" · ");
    if (breite !== 300 || sichtbar.length < REGLER_GRUPPEN.length) {
      const grund = `Vorbedingung fehlt: Panelbreite ${breite} px (erwartet 300), sichtbare Gruppen ${sichtbar.length}/${REGLER_GRUPPEN.length}${fehlend.length ? ` (fehlen: ${fehlend.join(", ")})` : ""}`;
      nichtGemessen(NAME_49, grund);
      nichtGemessen(NAME_50, grund);
      return;
    }
    const schief = mit.filter((g) => g.versetzt);
    record(NAME_49, schief.length === 0, `bei ${breite} px ${schief.length === 0 ? "alle vier Gruppen auf einer Zeile" : `VERSETZT: ${schief.map((g) => g.name).join(", ")}`} · ${text(mit)}`);

    // Gegenprobe: das Raster abschalten (die Klasse am Container), dieselbe Messung.
    const ohne = await cdp.evaluate<GruppenMessung[] | null>(`
      const row = document.querySelector(".lig-steps")?.parentElement;
      if (!row || !row.classList.contains("lig-controls")) return null;
      row.classList.remove("lig-controls");
      await new Promise((r) => setTimeout(r, 300));
      return true;
    `).then(async (v) => (v === null ? null : await messeReglerGruppen(cdp)));
    if (ohne === null) {
      nichtGemessen(NAME_50, "die Reglerzeile traegt die Klasse lig-controls nicht — die Gegenprobe hat nichts abzuschalten");
      return;
    }
    const versetzt = ohne.filter((g) => g.sichtbar && g.versetzt);
    record(NAME_50, versetzt.length > 0, versetzt.length > 0
      ? `ohne lig-controls versetzt: ${versetzt.map((g) => g.name).join(", ")} → die Messung sieht den Defekt · ${text(ohne)}`
      : `ohne lig-controls bleibt die Messung gruen — Punkt 49 sieht den Defekt nicht · ${text(ohne)}`);
  } finally {
    await zurueck();
  }
}

/**
 * Punkt 48 (Welle 24, img2img Teil C): das CropModal am laufenden Wirt, mit echtem Ziehen.
 * Vorlage ist ein 400×200-Bild (nicht quadratisch, sonst gaebe es nichts zu waehlen). Gemessen
 * wird an drei Stellen, jede fuer sich nicht ausreichend: (1) der Rahmen BEWEGT sich unter den
 * gedrueckten Mausereignissen (getBoundingClientRect vorher/nachher) und skaliert an der Ecke,
 * (2) nach OK steht ein Ausschnitt im Zustand und die Vorlagen-Zeile sagt es, (3) ein Lauf mit
 * diesem Ausschnitt erreicht den Server als vorgeschnittenes, QUADRATISCHES Bild kleiner als das
 * Original (der Mock liest den PNG-Kopf). Der Rahmen-Ausgangszustand ist das zentrierte
 * Quadrat 200×200 — Verschieben nach rechts ist also moeglich, Verschieben nach links nicht.
 */
async function runCropCheck(cdp: Cdp, generateTimeoutMs: number, serverErreichbar: boolean, endpoint: string): Promise<void> {
  const NAME = NAME_48;
  if (!serverErreichbar || mockCounts() === null || !(await setMockFailure(endpoint, false))) {
    nichtGemessen(NAME, `Bild-Mock unter ${endpoint} nicht erreichbar (/mock/fail antwortet nicht) — der Lauf haette keinen Adressaten`);
    return;
  }
  const quelle = `${SMOKE_FOLDER}/crop-quelle.png`;
  try {
    await cdp.evaluate(`
      const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
      if (p.settings.engine !== "server") await p.setEngine("server");
      const c = document.createElement("canvas"); c.width = 400; c.height = 200;
      const g = c.getContext("2d");
      const grad = g.createLinearGradient(0, 0, 400, 0); grad.addColorStop(0, "#f00"); grad.addColorStop(1, "#00f");
      g.fillStyle = grad; g.fillRect(0, 0, 400, 200);
      const blob = await new Promise((r) => c.toBlob(r, "image/png"));
      const bytes = await blob.arrayBuffer();
      const alt = app.vault.getAbstractFileByPath(${JSON.stringify(quelle)});
      if (alt) await app.vault.modifyBinary(alt, bytes); else await app.vault.createBinary(${JSON.stringify(quelle)}, bytes);
      await p.setInitImage(app.vault.getAbstractFileByPath(${JSON.stringify(quelle)}));
      p.refreshViews();
      return true;
    `);
    const sichtbar = await cdp.evaluate<boolean>(`
      const b = document.querySelector(".lig-init-crop");
      return !!b && b.getClientRects().length > 0;
    `);
    if (!sichtbar) {
      nichtGemessen(NAME, "Knopf „Crop…“ (.lig-init-crop) nicht sichtbar — Panel offen und Server-Modus?");
      return;
    }
    const geklickt = await klick(cdp, `document.querySelector(".lig-init-crop")`);
    const modal = await warteBis(
      () => cdp.evaluate<boolean>(`const f = document.querySelector(".okit-crop-frame"); return !!f && f.getClientRects().length > 0 && document.querySelector(".okit-crop-img")?.naturalWidth > 0;`),
      (v) => v === true, 5000, "warte auf das CropModal", { intervalMs: 100 },
    );
    if (!geklickt || modal !== true) {
      nichtGemessen(NAME, `CropModal nicht erschienen (Klick angekommen: ${String(geklickt)})`);
      return;
    }
    const rect = (sel: string): Promise<{ x: number; y: number; w: number; h: number }> =>
      cdp.evaluate(`const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height };`);
    const info = (): Promise<string> => cdp.evaluate(`return document.querySelector(".okit-crop-info")?.textContent ?? ""`);

    // Abdunklung: der Rueckfallwert der Kit-Variable `--okit-crop-scrim` (schwarz 0,55), keine Theme-Variable und kein lokaler Override mehr.
    // Gemessen wird der berechnete Wert, nicht die Stylesheet-Zeile: ein Kit-Update, das den Wert oder die Variable aendert, faellt sonst nicht auf.
    const scrim = await cdp.evaluate<string>(`return getComputedStyle(document.querySelector(".okit-crop-frame")).boxShadow;`);
    const scrimOk = /rgba\(0, 0, 0, 0\.55\)/.test(scrim);
    const f0 = await rect(".okit-crop-frame");
    const i0 = await info();
    await ziehe(cdp, { x: f0.x + f0.w / 2, y: f0.y + f0.h / 2 }, { x: f0.x + f0.w / 2 + 60, y: f0.y + f0.h / 2 });
    const f1 = await rect(".okit-crop-frame");
    const h1 = await rect(".okit-crop-handle");
    await ziehe(cdp, { x: h1.x + h1.w / 2, y: h1.y + h1.h / 2 }, { x: h1.x + h1.w / 2 - 30, y: h1.y + h1.h / 2 - 30 });
    const f2 = await rect(".okit-crop-frame");
    const i2 = await info();
    const bewegt = f1.x > f0.x + 20 && Math.abs(f1.w - f0.w) < 1;
    const skaliert = f2.w < f1.w - 10 && Math.abs(f2.w - f2.h) < 2 && Math.abs(f2.x - f1.x) < 1;
    const ok = await klick(cdp, `document.querySelector(".okit-crop-ok")`);
    await new Promise((r) => setTimeout(r, 300));

    const zustand = await cdp.evaluate<{ crop: { x: number; y: number; w: number; h: number } | null; pfadText: string; modalOffen: boolean }>(`
      const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
      return { crop: p.state.initCrop, pfadText: document.querySelector(".lig-init-path")?.textContent ?? "", modalOffen: !!document.querySelector(".okit-crop-frame") };
    `);
    const zustandOk = ok && !zustand.modalOffen && zustand.crop !== null && zustand.crop.x > 0.2 && /crop chosen|Ausschnitt gewählt/.test(zustand.pfadText);

    let server = "kein Lauf";
    let serverOk = false;
    if (zustand.crop !== null) {
      const vorher = mockLastInit();
      await cdp.evaluate(`
        const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
        window.__ligCropRun = { fertig: false };
        (async () => {
          const bytes = await app.vault.readBinary(app.vault.getAbstractFileByPath(${JSON.stringify(quelle)}));
          let bin = ""; const u = new Uint8Array(bytes); for (let i = 0; i < u.length; i++) bin += String.fromCharCode(u[i]);
          const r = await p.api.generate({ prompt: "smoke crop 48", initImage: btoa(bin), initCrop: p.state.initCrop, denoising: 0.4, steps: 1 });
          window.__ligCropRun = { fertig: true, ok: r.ok, crop: r.ok ? r.image.params.initCrop : null, reason: r.ok ? null : r.reason };
        })().catch((e) => { window.__ligCropRun = { fertig: true, ok: false, reason: String(e) }; });
        return true;
      `);
      const lauf = (await warteBis(
        () => cdp.evaluate<{ fertig: boolean; ok?: boolean; crop?: unknown; reason?: string | null }>(`return window.__ligCropRun ?? { fertig: false };`),
        (v) => v.fertig, generateTimeoutMs, "warte auf den Crop-Lauf", { intervalMs: 500 },
      )) ?? { fertig: false, ok: false, reason: "Zeitlimit" };
      await cdp.evaluate(`delete window.__ligCropRun; return true;`).catch(() => undefined);
      const nachher = mockLastInit();
      // Seit Welle 36 bringt das Plugin die Vorlage auf width×height der Anfrage (Draw Things lehnt abweichende Maße ab): die Größe
      // sagt nicht mehr, ob der Ausschnitt ankam. Das tut das erste Pixel: Farbverlauf rot→blau über 400 px, links oben im
      // Ausschnitt ist Rot an der Stelle crop.x; das ganze Bild (zentriertes Quadrat) begänne bei x=100 (Rot 191).
      const sollPx = Math.round(zustand.crop.x * 400);
      const sollRot = Math.round(255 * (1 - sollPx / 400));
      const ganzRot = 191;
      const rot = nachher?.initPixel?.[0];
      const passtZurAnfrage = nachher !== null && nachher.reqW === nachher.initW && nachher.reqH === nachher.initH && nachher.initW === nachher.initH;
      const trennt = Math.abs(sollRot - ganzRot) > 10;
      const ausschnittAngekommen = rot !== undefined && Math.abs(rot - sollRot) <= 10;
      serverOk = lauf.ok === true && passtZurAnfrage && trennt && ausschnittAngekommen && lauf.crop !== null && lauf.crop !== undefined;
      server =
        `Lauf ${lauf.ok === true ? "ok" : `fehlgeschlagen (${String(lauf.reason)})`} · Server sah ${nachher === null ? "?" : `${nachher.initW}×${nachher.initH}`} ` +
        `(angefragt ${nachher?.reqW ?? "?"}×${nachher?.reqH ?? "?"}; vorher ${vorher === null ? "?" : `${vorher.initW}×${vorher.initH}`}) · ` +
        `Rot links oben ${rot ?? "?"} (Ausschnitt ab x=${sollPx}: ${sollRot}, ganzes Bild: ${ganzRot}${trennt ? "" : " — NICHT unterscheidbar, Rahmen zu nah an der Mitte"}) · params.initCrop ${lauf.crop ? "gesetzt" : "fehlt"}`;
    }
    record(
      NAME,
      bewegt && skaliert && zustandOk && serverOk && scrimOk,
      `Rahmen ${bewegt ? "bewegt" : "NICHT bewegt"} (x ${Math.round(f0.x)}→${Math.round(f1.x)}) · ${skaliert ? "skaliert" : "NICHT skaliert"} (Breite ${Math.round(f1.w)}→${Math.round(f2.w)}, Höhe ${Math.round(f2.h)}) · ` +
        `Info „${i0}“ → „${i2}“ · Abdunklung ${scrimOk ? "Rueckfallwert der Variable (schwarz 0,55)" : `ABWEICHEND (${scrim})`} · OK ${zustandOk ? "übernommen" : `NICHT übernommen (${JSON.stringify(zustand)})`} · ${server}`,
    );
  } finally {
    await cdp
      .evaluate(`
        document.querySelectorAll(".okit-crop-frame").forEach(() => document.querySelector(".okit-crop-cancel")?.click());
        const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
        p.state.initImage = null; p.state.initCrop = null; p.refreshViews();
        const f = app.vault.getAbstractFileByPath(${JSON.stringify(quelle)});
        if (f) await app.vault.delete(f);
        return true;
      `)
      .catch(() => undefined);
  }
}

// --- Zweite Modellstufe (SDXL-Turbo, Spec 0.9): Punkte 20–23 --------------------------------

/** Zähler des lokalen Asset-Mocks (`.mock-assets-counts.json`, Schlüssel = die URL-Pathname
 *  MIT führendem Slash, z. B. `/sdxl-turbo/unet/model.onnx` — NICHT `sdxl-turbo/...` ohne ihn;
 *  das war der Bug, den Punkt 23 bei der Selbstprüfung dieses Tasks zeigte, s. dort). Dasselbe
 *  Muster wie `mockCounts()` oben, eigene Datei: der Bild-Mock und der Asset-Mock laufen
 *  unabhängig voneinander. */
function mockAssetCounts(): Record<string, number> | null {
  const file = join(process.cwd(), ".mock-assets-counts.json");
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, "utf8")) as Record<string, number>;
  } catch {
    return null;
  }
}

/** Formatierter Name der Modell-Zeile im Settings-Tab, wie `settings-tab.ts` ihn baut
 *  (`t("settings.model.name", label, formatBytes(sumBytes(modelFiles(id))))`) — dieselbe
 *  Quelle wie das Plugin selbst, kein zweiter, driftender Erwartungswert im Treiber. */
function modelRowName(id: BuiltinModelId): string {
  const bytes = sumBytes(filesFor(id));
  return t("settings.model.name", BUILTIN_MODELS[id].label, formatBytes(bytes));
}

/** Lädt EIN Modell über den echten Weg (`startDownload()`), bestätigt einen eventuellen
 *  Dialog (nur bei einem Nicht-Default-Modell, Spec 0.9 §4). Wird von Punkt 21 gebraucht, um
 *  den Cache-Zustand „zwei geladene Modelle" ohne echten 6,4-GB-Netzabruf herzustellen — die
 *  Bytes kommen vom lokalen `mock-assets.mjs` (Ruling 2 des Controllers). */
async function downloadModelViaMock(cdp: Cdp, id: BuiltinModelId, timeoutMs: number): Promise<{ ok: boolean; detail: string }> {
  await cdp.evaluate(`
    const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
    if (p.settings.builtinModel !== ${JSON.stringify(id)}) await p.setBuiltinModel(${JSON.stringify(id)});
    window.__ligSmokeDl = { done: false };
    p.startDownload()
      .then(() => { window.__ligSmokeDl.done = true; })
      .catch((e) => { window.__ligSmokeDl = { done: true, error: String(e) }; });
    return true;
  `);
  if (id !== DEFAULT_BUILTIN_MODEL_ID) {
    const confirmLabel = t("confirm.bigModel.cta");
    const clicked = await warteBis(
      () =>
        cdp.evaluate<boolean>(`
          const btn = [...document.querySelectorAll(".modal-button-container button")]
            .find((b) => b.textContent.trim() === ${JSON.stringify(confirmLabel)});
          if (btn) { btn.click(); return true; }
          return false;
        `),
      (v) => v === true,
      10_000,
      `warte auf den Bestätigungs-Dialog (${id})`,
      { intervalMs: 300 },
    );
    if (clicked !== true) return { ok: false, detail: "Bestätigungs-Dialog nicht gefunden" };
  }
  const done = await warteBis(
    () => cdp.evaluate<{ done: boolean; error?: string }>(`return window.__ligSmokeDl ?? { done: false };`),
    (v) => v.done,
    timeoutMs,
    `warte auf den Download von ${id}`,
    { intervalMs: 1500 },
  );
  await cdp.evaluate(`delete window.__ligSmokeDl; return true;`).catch(() => undefined);
  if (done === null) return { ok: false, detail: "Zeitlimit" };
  if (done.error) return { ok: false, detail: done.error };
  return { ok: true, detail: "" };
}

/**
 * Punkt 20: ändert ein Modellwechsel im Settings-Tab wirklich die Download-Zeile darunter?
 *
 * Über das echte DROPDOWN geschaltet, nicht über einen direkten Settings-Write (Ruling des
 * Controllers, zweimal an einem Screenshot gemessen): nur `onChange` des Dropdowns ruft
 * `setBuiltinModel()` UND `update()`. Ein Test, der `settings.builtinModel` selbst setzt,
 * würde den Anlass des Wechsels wegnehmen und die Zeile bliebe unverändert stehen — ohne dass
 * das etwas über einen Bug im Plugin aussagt.
 */
async function runModelSwitchCheck(cdp: Cdp): Promise<void> {
  const NAME = "20. Modellwechsel im Settings-Tab ändert die Download-Zeile";
  const current = await cdp.evaluate<BuiltinModelId>(
    `return app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].settings.builtinModel;`,
  );
  const other: BuiltinModelId = current === "sd-turbo" ? "sdxl-turbo" : "sd-turbo";
  const erwartetVorher = modelRowName(current);
  const erwartetNachher = modelRowName(other);

  const result = await cdp.evaluate<{
    vorher: boolean;
    vorherAndereAbwesend: boolean;
    nachher: boolean;
    nachherAlteAbwesend: boolean;
    select: boolean;
  }>(`
    app.setting.open();
    app.setting.openTabById(${JSON.stringify(PLUGIN_ID)});
    await new Promise((r) => setTimeout(r, 300));
    // Obsidian 1.13 cacht getSettingDefinitions() und wertet sie nicht bei jedem Oeffnen neu
    // aus (AGENTS.md-Gotcha) — nur der eigene Dropdown-onChange ruft update(). Der Engine-
    // Wechsel VOR diesem Punkt lief ueber plugin.setEngine() direkt (Punkt 20 selbst braucht
    // das nicht — nur die anderen drei Punkte in diesem Block), der Settings-Tab weiss davon
    // also noch nichts. Erzwungenes update() gleicht das aus, bevor "vorher" gelesen wird; der
    // Wechsel UNTEN geht ueber das echte Dropdown und loest update() dann selbst aus.
    if (app.setting.activeTab && typeof app.setting.activeTab.update === "function") app.setting.activeTab.update();
    const doc = app.setting?.activeTab?.containerEl?.ownerDocument ?? document;
    const namen = () => [...doc.querySelectorAll(".setting-item-name")].map((el) => el.textContent.trim());
    // Nicht nur "die erwartete Zeile ist da", auch "die ANDERE Zeile ist NICHT (mehr) da" —
    // sonst besteht ein Settings-Tab, der beide Modell-Zeilen gleichzeitig zeigt (z. B. ein
    // Rebuild-Bug, der die alte Zeile nicht entfernt), denselben Punkt trotzdem.
    const vorherAlle = namen();
    const vorher = vorherAlle.includes(${JSON.stringify(erwartetVorher)});
    const vorherAndereAbwesend = !vorherAlle.includes(${JSON.stringify(erwartetNachher)});
    const select = [...doc.querySelectorAll("select")]
      .find((s) => [...s.options].some((o) => o.value === ${JSON.stringify(other)}));
    if (!select) {
      return { vorher, vorherAndereAbwesend, nachher: false, nachherAlteAbwesend: false, select: false };
    }
    const setter = Object.getOwnPropertyDescriptor(doc.defaultView.HTMLSelectElement.prototype, "value").set;
    setter.call(select, ${JSON.stringify(other)});
    select.dispatchEvent(new Event("change", { bubbles: true }));
    // Eigene Warteschleife statt des waitFor-Helfers derselben Datei — kein Versehen
    // (Nachlese 0.9.0 fuehrte es als eines): waitFor erzeugt ein return, ist also nur als
    // LETZTE Anweisung eines evaluate-Blocks verwendbar. Hier wird danach weitergearbeitet
    // (die alte Zeile muss zusätzlich als ABWESEND gemessen und der Settings-Dialog geschlossen
    // werden), und beides gehört in denselben Renderer-Durchlauf wie der Wechsel.
    let nachherAlle = vorherAlle;
    const grenze = Date.now() + 8000;
    while (Date.now() < grenze) {
      nachherAlle = namen();
      if (nachherAlle.includes(${JSON.stringify(erwartetNachher)})) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    const nachher = nachherAlle.includes(${JSON.stringify(erwartetNachher)});
    const nachherAlteAbwesend = !nachherAlle.includes(${JSON.stringify(erwartetVorher)});
    return { vorher, vorherAndereAbwesend, nachher, nachherAlteAbwesend, select: true };
  `);
  await schliesseEinstellungen(cdp);

  const teile: string[] = [];
  if (!result.select) teile.push("Modell-Dropdown im Settings-Tab nicht gefunden");
  if (!result.vorher) teile.push(`Zeile vor dem Wechsel nicht gefunden (erwartet „${erwartetVorher}")`);
  if (!result.vorherAndereAbwesend) teile.push(`Zeile des ANDEREN Modells stand schon vor dem Wechsel da (erwartet „${erwartetNachher}" abwesend)`);
  if (!result.nachher) teile.push(`Zeile nach dem Wechsel nicht gefunden (erwartet „${erwartetNachher}")`);
  if (!result.nachherAlteAbwesend) teile.push(`Zeile des ALTEN Modells steht nach dem Wechsel noch da (erwartet „${erwartetVorher}" abwesend)`);
  record(
    NAME,
    teile.length === 0,
    teile.length === 0 ? `„${erwartetVorher}" → „${erwartetNachher}" (jeweils die andere Zeile abwesend)` : teile.join(" · "),
  );
}

/**
 * Punkt 22: folgt die Größen-Zeile im Panel dem gewählten Modell — GERENDERT gemessen, nicht
 * über den State (dieselbe Lehre wie Punkt 17: die Klasse kann korrekt gesetzt sein, während
 * eine spätere CSS-Regel sie trotzdem zeigt).
 */
async function runSizeRowCheck(cdp: Cdp): Promise<void> {
  const NAME = "22. Die Größen-Zeile folgt dem gewählten Modell";
  const measure = async (id: BuiltinModelId) => {
    await cdp.evaluate(`
      const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
      if (p.settings.builtinModel !== ${JSON.stringify(id)}) await p.setBuiltinModel(${JSON.stringify(id)});
      return true;
    `);
    await new Promise((r) => setTimeout(r, 300));
    return cdp.evaluate<{ display: string | null; options: number }>(`
      const el = document.querySelector(".lig-size-slot");
      const select = document.querySelector(".lig-size");
      return { display: el ? getComputedStyle(el).display : null, options: select ? select.options.length : 0 };
    `);
  };
  const sd = await measure("sd-turbo");
  const sdxl = await measure("sdxl-turbo");

  const teile: string[] = [];
  if (sd.display !== "none") teile.push(`sd-turbo: Größen-Zeile sichtbar (display:${sd.display}) — erwartet none`);
  if (sdxl.display === "none" || sdxl.display === null) teile.push(`sdxl-turbo: Größen-Zeile weg (display:${sdxl.display}) — erwartet sichtbar`);
  if (sdxl.options !== BUILTIN_MODELS["sdxl-turbo"].sizes.length) teile.push(`sdxl-turbo: ${sdxl.options} Größen-Optionen (erwartet ${BUILTIN_MODELS["sdxl-turbo"].sizes.length})`);
  record(
    NAME,
    teile.length === 0,
    teile.length === 0 ? `sd-turbo:${sd.display} · sdxl-turbo:${sdxl.display} (${sdxl.options} Optionen)` : teile.join(" · "),
  );
}

/**
 * Punkt 21: zeigt sich `.lig-model-pick` erst, wenn BEIDE Bedingungen gelten (showModelPicker
 * UND mehr als ein geladenes Modell) — drei Messungen über `getComputedStyle`, nicht über die
 * Klasse (dieselbe Begründung wie Punkt 17).
 *
 * Die dritte Stufe (zwei geladene Modelle) braucht einen echten Cache-Zustand — dafür lädt
 * dieser Punkt bei Bedarf über `downloadModelViaMock()` (lokaler Server, kein HF-Traffic,
 * Ruling 2 des Controllers). Fehlt der Asset-Mock, überspringt sich der GANZE Punkt LAUT
 * (nicht nur die dritte Stufe) — die Gegenprobe auf den Skip-Pfad ist der State-Check davor:
 * es wird NUR übersprungen, wenn der Cache-Zustand „zwei Modelle" weder schon vorliegt noch
 * ohne Mock herstellbar ist. Liegt er zufällig schon vor (ein früherer --builtin-Lauf hat
 * beide Modelle dagelassen), misst der Punkt trotzdem — ohne jeden neuen Download.
 */
async function runModelPickerCheck(cdp: Cdp, assetsBase: string, generateTimeoutMs: number): Promise<void> {
  const NAME = "21. Panel-Modell-Picker zeigt sich erst ab zwei geladenen Modellen";
  const assetsUp = await fetch(`${assetsBase.replace(/\/+$/, "")}/sd-turbo/tokenizer/vocab.json`, { method: "HEAD", signal: AbortSignal.timeout(3000) })
    .then((r) => r.status === 200)
    .catch(() => false);

  const displayOf = (sel: string) =>
    cdp.evaluate<string | null>(`
      const el = document.querySelector(${JSON.stringify(sel)});
      return el ? getComputedStyle(el).display : null;
    `);
  const setPicker = async (on: boolean): Promise<void> => {
    await cdp.evaluate(`
      const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
      p.settings.showModelPicker = ${JSON.stringify(on)};
      await p.saveSettings();
      p.refreshViews();
      return true;
    `);
    await new Promise((r) => setTimeout(r, 300));
  };
  const geladeneModelle = () =>
    cdp.evaluate<BuiltinModelId[]>(`return app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].downloadedModels;`);

  let geladen = await geladeneModelle();

  // Gegenprobe auf den Skip-Pfad: NUR überspringen, wenn der Zustand "zwei Modelle" weder
  // schon da ist noch ohne Mock herstellbar wäre. Ohne ihn ist KEINE der drei Stufen ehrlich
  // messbar (auch nicht "Toggle aus" — s. u.), der ganze Punkt wird also übersprungen, nicht
  // nur die dritte Stufe.
  if (geladen.length < 2 && !assetsUp) {
    nichtGemessen(
      NAME,
      `weniger als zwei geladene Modelle (${geladen.length}) UND Asset-Mock unter ${assetsBase} nicht erreichbar (npm run smoke:assets) — der Zwei-Modell-Zustand ist ohne ihn nicht herstellbar, keine der drei Stufen ist damit ehrlich messbar`,
    );
    return;
  }

  // Zwei-Modell-Zustand HERSTELLEN, bevor irgendetwas gemessen wird (auch die Stufe "Toggle
  // aus"): fehlt hier eines der beiden, laedt der Helfer es nach — liegen beide schon vor
  // (z. B. ein frueherer Lauf), passiert nichts, der Zustand ist dann kostenlos gegeben.
  const herstellFehler: string[] = [];
  for (const id of ["sd-turbo", "sdxl-turbo"] as const) {
    geladen = await geladeneModelle();
    if (!geladen.includes(id)) {
      const dl = await downloadModelViaMock(cdp, id, generateTimeoutMs);
      if (!dl.ok) herstellFehler.push(`Download von ${id} fehlgeschlagen: ${dl.detail}`);
    }
  }
  if (herstellFehler.length > 0) {
    record(NAME, false, `Zwei-Modell-Zustand nicht herstellbar: ${herstellFehler.join(" · ")}`);
    return;
  }

  const teile: string[] = [];

  // a) Toggle aus — jetzt mit ZWEI geladenen Modellen gemessen, nicht vorher (Review-Fund):
  // mit nur einem geladenen Modell waere diese Stufe auch dann gruen, wenn showModelPicker
  // komplett ignoriert und die Sichtbarkeit allein an der Modellzahl haengen wuerde. Erst mit
  // dem Zwei-Modell-Zustand als Vorbedingung testet "aus" wirklich den TOGGLE.
  await setPicker(false);
  const aus = await displayOf(".lig-model-pick");

  // b) Toggle an, zwei Modelle — muss sichtbar sein.
  await setPicker(true);
  const an2 = await displayOf(".lig-model-pick");

  // c) Toggle an, EIN Modell — sdxl-turbo vorübergehend entfernen, danach wiederherstellen
  // (Nebenbefund Task 10 Gap 5: removeModel(id) darf NUR das eine Modell treffen).
  const entfernt = await cdp.evaluate<boolean>(
    `return await app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].removeModel(${JSON.stringify("sdxl-turbo" as BuiltinModelId)});`,
  );
  if (!entfernt) teile.push("removeModel(sdxl-turbo) für die Ein-Modell-Stufe fehlgeschlagen");
  await new Promise((r) => setTimeout(r, 300));
  const an1 = await displayOf(".lig-model-pick");
  const wiederhergestellt = await downloadModelViaMock(cdp, "sdxl-turbo", generateTimeoutMs);
  if (!wiederhergestellt.ok) teile.push(`Wiederherstellung von sdxl-turbo fehlgeschlagen: ${wiederhergestellt.detail}`);

  if (aus !== "none") teile.push(`Toggle aus (zwei Modelle geladen): display ${aus} (erwartet none)`);
  if (an1 !== "none") teile.push(`ein geladenes Modell: display ${an1} (erwartet none)`);
  if (an2 === "none" || an2 === null) teile.push(`zwei geladene Modelle: display ${an2} (erwartet sichtbar)`);

  // Die Beschriftung (seit 2026-09-03) muss GENAUSO verschwinden wie das Dropdown. Ein Label
  // ohne sein Bedienelement ist schlimmer als gar keines — es behauptet eine Einstellung, die
  // nicht da ist. Deshalb hier mitgemessen und nicht in einem eigenen Punkt: die beiden gehoeren
  // zusammen, und getrennte Punkte koennten auseinanderlaufen, ohne dass einer rot wird.
  const labelAn = await displayOf(".lig-model-pick-label");
  await setPicker(false);
  const labelAus = await displayOf(".lig-model-pick-label");
  await setPicker(true);
  if (labelAn === "none" || labelAn === null) teile.push(`Beschriftung bei sichtbarem Picker: display ${labelAn} (erwartet sichtbar)`);
  if (labelAus !== "none") teile.push(`Beschriftung bei verborgenem Picker: display ${labelAus} (erwartet none)`);

  record(
    NAME,
    teile.length === 0,
    teile.length === 0
      ? `aus:${aus} · 1 Modell:${an1} · 2 Modelle:${an2} · Label an:${labelAn}/aus:${labelAus}`
      : teile.join(" · "),
  );
}

/**
 * Punkt 23: lädt der Bestätigungsdialog vor einem großen Modell wirklich KEIN Byte, wenn man
 * ihn abbricht (Spec §4, „ohne Klick fließt kein Byte" — hier konkret: ein Klick auf den
 * FALSCHEN Knopf darf ebenfalls keinen fließen lassen). Gemessen am ZÄHLER DES SERVERS
 * (`.mock-assets-counts.json`), nicht am Panel-Zustand — dieselbe Begründung wie Punkt 19:
 * der Zustand kann korrekt aussehen, während die Anfrage trotzdem rausgeht.
 *
 * Zwei Review-Funde, beide hier behoben:
 *
 * 1. **Vorbedingung herstellen, nicht annehmen.** `ModelStore.download()` filtert bereits
 *    gecachte Dateien VOR jedem Netzwerkaufruf (`src/obsidian/model-store.ts`). Läuft dieser
 *    Punkt NACH Punkt 21 (der `sdxl-turbo` in beiden Zweigen vollständig geladen zurücklässt),
 *    wäre die Null-Messung unten bedeutungslos — sie träfe auch dann zu, wenn der Abbruch gar
 *    nichts täte, weil ohnehin nichts mehr zu laden war. Deshalb entfernt dieser Punkt
 *    `sdxl-turbo` selbst zuerst und bestätigt die Entfernung, unabhängig davon, in welcher
 *    Reihenfolge er aufgerufen wird.
 * 2. **Positiv-Kontrolle.** Ohne einen Lauf, der den Zähler nachweislich hochzählt, bewiese
 *    eine konstante Null nichts über den Abbruch — ein kaputter oder falsch gefilterter
 *    Zähler sähe identisch aus. Nach der Null-Messung bestätigt dieser Punkt deshalb einen
 *    zweiten Download-Versuch (`downloadModelViaMock`) und verlangt dort eine ECHTE Zunahme.
 */
async function runConfirmNoBytesCheck(cdp: Cdp, generateTimeoutMs: number): Promise<void> {
  const NAME = "23. Abbruch am Bestätigungsdialog lädt kein Byte";
  const startDatei = mockAssetCounts();
  if (startDatei === null) {
    nichtGemessen(NAME, "kein Asset-Mock (Zählerdatei fehlt) — am HF-Repo nicht messbar, ohne echten Download zu riskieren");
    return;
  }

  // Schluessel im Zaehler tragen den fuehrenden Slash aus der URL-Pathname (mock-assets.mjs:
  // `normalize(new URL(...).pathname)`), z. B. "/sdxl-turbo/unet/model.onnx" — NICHT
  // "sdxl-turbo/...". Ohne den Slash matcht `startsWith` nie und der Punkt waere immer
  // (falsch) gruen, ganz gleich ob Bytes flossen.
  const PREFIX = "/sdxl-turbo/";
  // `after` ist `null`, wenn die Datei nicht lesbar war (fehlt, oder von einem gleichzeitigen
  // Schreiben des Mocks getroffen) — das ist eine ANOMALIE der Messung, keine Null. Der
  // Aufrufer muss das getrennt von "0 Anfragen" behandeln, sonst wird ein Messfehler zum
  // stillen Erfolg.
  const diffSeit = (before: Record<string, number>, after: Record<string, number> | null): number | null => {
    if (after === null) return null;
    return Object.entries(after)
      .filter(([k]) => k.startsWith(PREFIX))
      .reduce((sum, [k, v]) => sum + (v - (before[k] ?? 0)), 0);
  };

  const teile: string[] = [];

  // Vorbedingung: sdxl-turbo NICHT im Cache — sonst filtert ModelStore.download() die Datei
  // schon vor jedem Netzaufruf heraus und die Null-Messung unten sagt nichts über den Klick.
  await schliesseEinstellungen(cdp);
  const entfernt = await cdp.evaluate<{ ok: boolean; downloadedAfter: BuiltinModelId[] }>(`
    const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
    const ok = await p.removeModel(${JSON.stringify("sdxl-turbo" as BuiltinModelId)});
    return { ok, downloadedAfter: p.downloadedModels };
  `);
  if (!entfernt.ok || entfernt.downloadedAfter.includes("sdxl-turbo")) {
    record(
      NAME,
      false,
      `Vorbedingung nicht herstellbar: sdxl-turbo liess sich nicht aus dem Cache entfernen (downloadedModels: ${JSON.stringify(entfernt.downloadedAfter)})`,
    );
    return;
  }

  // --- Abbruch-Messung: 0 Anfragen erwartet -------------------------------------------------
  const vorAbbruch = mockAssetCounts() ?? startDatei;
  const cancelLabel = t("modal.cancel");
  await cdp.evaluate(`
    const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
    if (p.settings.builtinModel !== ${JSON.stringify("sdxl-turbo" as BuiltinModelId)}) await p.setBuiltinModel(${JSON.stringify("sdxl-turbo" as BuiltinModelId)});
    window.__ligSmokeCancel = { done: false };
    p.startDownload()
      .then(() => { window.__ligSmokeCancel.done = true; })
      .catch((e) => { window.__ligSmokeCancel = { done: true, error: String(e) }; });
    return true;
  `);
  const geklickt = await warteBis(
    () =>
      cdp.evaluate<boolean>(`
        const btn = [...document.querySelectorAll(".modal-button-container button")]
          .find((b) => b.textContent.trim() === ${JSON.stringify(cancelLabel)});
        if (btn) { btn.click(); return true; }
        return false;
      `),
    (v) => v === true,
    10_000,
    "warte auf den Bestätigungs-Dialog",
    { intervalMs: 300 },
  );
  const fertig = await warteBis(
    () => cdp.evaluate<{ done: boolean }>(`return window.__ligSmokeCancel ?? { done: false };`),
    (v) => v.done,
    15_000,
    "warte auf den Abbruch von startDownload()",
    { intervalMs: 500 },
  );
  await cdp.evaluate(`delete window.__ligSmokeCancel; return true;`).catch(() => undefined);

  const nachAbbruch = mockAssetCounts();
  const sdxlAnfragenAbbruch = diffSeit(vorAbbruch, nachAbbruch);

  if (geklickt !== true) teile.push("Bestätigungsdialog nicht gefunden/angeklickt");
  if (fertig === null) teile.push("startDownload() endete nicht nach dem Abbrechen");
  if (sdxlAnfragenAbbruch === null) teile.push("Zählerdatei nach dem Abbruch nicht lesbar (Anomalie der Messung, nicht 0 Anfragen)");
  else if (sdxlAnfragenAbbruch !== 0) teile.push(`${sdxlAnfragenAbbruch} Anfragen für sdxl-turbo-Dateien nach dem Abbrechen — es floss Byte`);

  // --- Positiv-Kontrolle: bestätigen statt abbrechen, MUSS Bytes zeigen --------------------
  // Ohne diesen zweiten Lauf bewiese die Null-Messung oben nichts: ein Zähler, der wegen
  // eines Bugs immer 0 meldet (genau der Slash-Fehler, den die Selbstprüfung dieses Tasks an
  // dieser Stelle bereits einmal fand), sähe identisch aus wie ein korrekter Abbruch.
  const vorKontrolle = mockAssetCounts() ?? nachAbbruch ?? vorAbbruch;
  const kontrolle = await downloadModelViaMock(cdp, "sdxl-turbo", generateTimeoutMs);
  const nachKontrolle = mockAssetCounts();
  const sdxlAnfragenKontrolle = diffSeit(vorKontrolle, nachKontrolle);

  if (!kontrolle.ok) teile.push(`Positiv-Kontrolle: Download fehlgeschlagen: ${kontrolle.detail}`);
  if (sdxlAnfragenKontrolle === null) teile.push("Zählerdatei nach der Positiv-Kontrolle nicht lesbar");
  else if (sdxlAnfragenKontrolle <= 0)
    teile.push(`Positiv-Kontrolle: 0 Anfragen für sdxl-turbo-Dateien trotz bestätigtem Download — der Zähler misst nichts`);

  record(
    NAME,
    teile.length === 0,
    teile.length === 0
      ? `Abbruch: 0 Anfragen · Bestätigung: ${String(sdxlAnfragenKontrolle)} Anfragen`
      : teile.join(" · "),
  );
}

/** Wrapper für 20–23: schaltet einmalig auf "builtin" (nur dort unterscheiden sich Modelle),
 *  läuft die vier Punkte, schaltet danach zurück auf "server" — Punkt 19 (img2img) und alles
 *  Spätere braucht den Server-Modus. Bei fehlender GPU/WebGPU bleibt `downloadedModels` für
 *  immer leer (`refreshEngineState()` bricht vor der Cache-Prüfung ab) — 20 und 22 hängen
 *  NICHT daran (sie lesen nur `settings.builtinModel` bzw. den Modell-Katalog) und laufen
 *  trotzdem; 21 und 23 überspringen sich in diesem Fall selbst (s. dort). */
async function runModelStageChecks(cdp: Cdp, assetsBase: string, generateTimeoutMs: number): Promise<void> {
  // Alle vier Punkte wechseln settings.builtinModel UND settings.showModelPicker mehrfach hin
  // und her und lassen sie am Ende auf irgendeinem Stand stehen. Ungemerkt bliebe das ein
  // STILLER Seiteneffekt fuer alles, was NACH diesem Block laeuft: Punkt 17 (modusabhaengige
  // Regler) misst `.lig-size-slot` im builtin-Modus — mit "sdxl-turbo" aktiv ist die
  // Groessen-Zeile dort ZU RECHT sichtbar (zwei Groessen), und der Punkt meldete genau das als
  // Defekt, als der `builtinModel`-Restore hier noch fehlte (gemessen bei der ersten
  // Live-Messung dieses Tasks). Der Fehler lag im Treiber, nicht im Plugin. `showModelPicker`
  // liest zwar aktuell niemand nach diesem Block — dieselbe Asymmetrie waere aber nur einen
  // spaeteren Punkt entfernt, der genau das tut, und dann unbemerkt gegen den falschen
  // Ausgangswert liefe.
  const original = await cdp.evaluate<{ builtinModel: BuiltinModelId; showModelPicker: boolean }>(`
    const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
    return { builtinModel: p.settings.builtinModel, showModelPicker: p.settings.showModelPicker };
  `);
  try {
    await cdp.evaluate(`
      const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
      if (p.settings.engine !== "builtin") await p.setEngine("builtin");
      return true;
    `);
    await new Promise((r) => setTimeout(r, 500));

    await runModelSwitchCheck(cdp);
    await runSizeRowCheck(cdp);
    await runModelPickerCheck(cdp, assetsBase, generateTimeoutMs);
    await runConfirmNoBytesCheck(cdp, generateTimeoutMs);
  } finally {
    await cdp
      .evaluate(`
        const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
        const before = ${JSON.stringify(original)};
        if (p.settings.builtinModel !== before.builtinModel) await p.setBuiltinModel(before.builtinModel);
        if (p.settings.showModelPicker !== before.showModelPicker) {
          p.settings.showModelPicker = before.showModelPicker;
          await p.saveSettings();
          p.refreshViews();
        }
        if (p.settings.engine !== "server") await p.setEngine("server");
        return true;
      `)
      .catch(() => undefined);
  }
}

/**
 * Punkt 25: der eigentliche Regressionswächter aus Phase 4 des SDXL-Turbo-Debuggings
 * (2026-08-24) — misst INHALT, nicht Form. Vorgeschichte: SDXL-Turbo produzierte live ein
 * rein schwarzes Bild — gültige PNG-Datei, richtige Größe, Status „Bereit", aber der
 * VAE-Decoder-Ausgang war zu 100 % NaN (SDXLs Aktivierungen überschreiten in fp16 unter dem
 * WebGPU-EP den Wertebereich; ORTs CPU-Kernel zeigen das nicht — Details am Modulkopf von
 * `tools/convert/convert_model.py`). 355 Unit-Tests, acht Gate-Schritte, die bisherigen 24
 * Smoke-Punkte und drei Store-Review-Schichten hätten diesen Defekt NICHT gefunden — alle
 * messen Form. Der Fix (95471fd) hält den VAE-Decoder fp32; dieser Punkt ist die Gegenprobe,
 * dass ein künftiger fp16-Rückfall (an diesem Teil oder einem neuen) wieder auffällt.
 *
 * Ausdrücklich teuer: echte Session + echte Generierung mit SDXL-Turbo (~6,9 GB, mehrere
 * Sekunden GPU-Zeit) — deshalb NUR in derselben Gate-Bedingung wie 20–23 (`--builtin`, nicht
 * `--quick`, Asset-Server erreichbar), niemals lautlos. Ein übersprungener Lauf steht in der
 * Abschlusszeile wie jeder andere ausgelassene Punkt.
 *
 * Verifikation gegen den Vor-Fix-Zustand: siehe `phase4-fix-report.md` Block 2 — mit dem
 * fp16-Decoder aus dem Stand vor 95471fd misst dieser Punkt Luma-Stddev 0,0 und 1 distinkte
 * Farbe und fällt korrekt ROT; mit dem fp32-Decoder aus 95471fd misst er die Werte einer
 * echten Fotografie und ist GRÜN. Ein Wächter, den niemand rot gesehen hat, ist kein
 * bewiesener Wächter.
 *
 * `builtinModel`/`engine` in einem `finally` zurückgestellt, nicht dem Aufrufer überlassen —
 * dieselbe Begründung wie bei `runModelStageChecks()`: eine implizite Reihenfolge-Abhängigkeit
 * (hier: „Punkt 17 räumt danach ohnehin auf") ist genau der Fehlermodus, den dieses Muster
 * verhindern soll (Review-Fund, zweite Runde).
 */
async function runSdxlContentCheck(cdp: Cdp, generateTimeoutMs: number): Promise<void> {
  const NAME = "25. SDXL-Turbo liefert ein Bild mit echtem Inhalt, nicht Schwarz/uniform (VAE-fp16-Wächter)";
  const readyText = t("status.ready");

  const geladen = await cdp.evaluate<BuiltinModelId[]>(`return app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].downloadedModels;`);
  if (!geladen.includes("sdxl-turbo")) {
    const dl = await downloadModelViaMock(cdp, "sdxl-turbo", generateTimeoutMs);
    if (!dl.ok) {
      record(NAME, false, `sdxl-turbo nicht ladbar: ${dl.detail}`);
      return;
    }
  }

  // builtinModel/engine wie runModelStageChecks() zurueckstellen — NICHT dem Aufrufer
  // ueberlassen: dieser Punkt lief bisher ohne try/finally und hing an der Reihenfolge, dass
  // Punkt 17 (das naechste Element in main()) den Engine-Modus ohnehin zurueck auf "server"
  // zwingt. Genau diese implizite Reihenfolge-Abhaengigkeit ist der historische Bug, den
  // runModelStageChecks() mit seinem try/finally schon einmal beheben musste (s. dortiger
  // Kommentar) — ein spaeteres Umsortieren von main() haette sie lautlos wieder eingefuehrt.
  const original = await cdp.evaluate<{ builtinModel: BuiltinModelId; engine: string }>(`
    const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
    return { builtinModel: p.settings.builtinModel, engine: p.settings.engine };
  `);
  try {
    await cdp.evaluate(`
      const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
      if (p.settings.builtinModel !== ${JSON.stringify("sdxl-turbo" as BuiltinModelId)}) await p.setBuiltinModel(${JSON.stringify("sdxl-turbo" as BuiltinModelId)});
      if (p.settings.engine !== "builtin") await p.setEngine("builtin");
      return true;
    `);
    await new Promise((r) => setTimeout(r, 500));

    await cdp.evaluate(`
      const ta = document.querySelector(".lig-panel textarea.lig-prompt");
      ta.value = ${JSON.stringify(SMOKE_PROMPT + ", sdxl content check")}; ta.dispatchEvent(new Event("input", { bubbles: true }));
      const seed = document.querySelector(".lig-panel input.lig-seed");
      seed.value = "4242"; seed.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    `);
    const imageBefore = await cdp.evaluate<string>(
      `const img = document.querySelector(".lig-image"); return img ? String(img.src.length) + ":" + img.src.slice(-48) : "";`,
    );
    await klick(cdp, `document.querySelector(".lig-generate")`);
    const image25 = await warteBis(
      () =>
        cdp.evaluate<{ length: number; status: string; sig: string }>(`
          const img = document.querySelector(".lig-image");
          const status = document.querySelector(".lig-status-text");
          return { length: img && img.src.startsWith("data:image/png") ? img.src.length : 0, status: status ? status.textContent.trim() : "", sig: img ? String(img.src.length) + ":" + img.src.slice(-48) : "" };
        `),
      (r) => (r.length > 5000 && r.sig !== imageBefore && r.status === readyText) || istFehler(r.status),
      generateTimeoutMs,
      "warte auf das SDXL-Turbo-Bild (Punkt 25)",
      { intervalMs: 500 },
    );

    if (image25 === null || istFehler(image25.status)) {
      record(
        NAME,
        false,
        image25 === null ? "kein Bild innerhalb der Frist" : `Lauf gescheitert, gemeldet vom Plugin: „${image25.status}"`,
      );
      return;
    }
    const stats = await pixelStats(cdp);
    record(
      NAME,
      stats !== null && stats.stddev >= CONTENT_STDDEV_MIN && stats.distinctLuma >= CONTENT_LUMA_BUCKETS_MIN,
      stats === null
        ? "Bild nicht lesbar (kein PNG-Data-URL)"
        : `${stats.width}×${stats.height} · Luma-Stddev ${stats.stddev.toFixed(1)} (Grenze ${CONTENT_STDDEV_MIN}) · ${stats.distinctLuma} distinkte Luma-Stufen (Grenze ${CONTENT_LUMA_BUCKETS_MIN})`,
    );
  } finally {
    await cdp
      .evaluate(`
        const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
        const before = ${JSON.stringify(original)};
        if (p.settings.builtinModel !== before.builtinModel) await p.setBuiltinModel(before.builtinModel);
        if (p.settings.engine !== before.engine) await p.setEngine(before.engine);
        return true;
      `)
      .catch(() => undefined);
  }
}


/**
 * Punkte 26/27: builtin-img2img am lebenden Renderer — die INHALTLICHE Pruefung des ganzen
 * Weges Base64 → decodeInitImage (Crop/Kanalordnung) → VAE-Encoder → Teil-Denoising. Drei
 * echte Laeufe pro Modell ueber die Provider-API (voller Weg inkl. Haertung):
 * (A) txt2img-Basis · (B) img2img str 0.25 — muss NAH an A bleiben · (C) img2img str 1.0 —
 * muss sich WEITER entfernen als B. C ist die eingebaute Gegenprobe: waere die Vorlage
 * wirkungslos (Encoder liefert Rauschen, decodeInitImage vertauscht Kanaele), laegen B und C
 * gleich weit von A weg und die nah-Schwelle risse. Ein NaN-Encoder (fp16-Ueberlauf) macht B
 * schwarz — dieselbe Fehlerklasse wie Punkt 24/25, eine Stufe frueher in der Pipeline.
 *
 * Seit dem Final-Review 2026-09-05 kommen drei weitere Laeufe dazu: (D) 0.5 · (E) 0.625 ·
 * (F) 0.75. Grund: 0.25 und 1.0 sind bei steps=4 EXAKTE Punkte des alten 1/steps-Rasters — dort
 * ist neu == alt per Konstruktion, der Punkt konnte die Rueckkehr der Quantisierung also gar
 * nicht sehen. 0.625 liegt zwischen zwei Ankern und ist im alten Raster unerreichbar; rastete
 * es wieder, waere sein Bild mit D oder F IDENTISCH. Gemessen wird deshalb der Abstand
 * RMSE(D,E)/RMSE(E,F) gegen ZWISCHENSTUFE_MIN_RMSE — nicht die Reihenfolge der
 * Vorlagen-Abstaende, die bei SD-Turbo gemessen nicht monoton ist (s. Kommentar im Rumpf).
 * Erst damit ist dieser Punkt die „Regressionsbremse fuer den Engine-Umbau", als die
 * docs/SMOKE.md ihn fuehrt.
 * Spike-Referenz (2026-08-30, Node/CPU, SD-Turbo, steps 4): RMSE str25 ≈ 19, str100 ≈ 51,
 * Roundtrip-Boden 4,8. Punkt 27 ist zugleich der LIVE-Beweis fuer den fp32-VAE-Encoder von
 * SDXL unter WebGPU (torch-Hooks massen 300k–500k Peak — ein Node/CPU-Test kann diesen
 * Fehlermodus prinzipiell nicht sehen, s. tools/convert/convert_model.py).
 * Base64-Bilder bleiben im Renderer (window-Slots) — ueber CDP wandern nur Zahlen.
 */
async function runBuiltinImg2ImgCheck(
  cdp: Cdp,
  model: BuiltinModelId,
  name: string,
  grenzen: { nah: number; fern: number },
  generateTimeoutMs: number,
): Promise<void> {
  const geladen = await cdp.evaluate<BuiltinModelId[]>(`return app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].downloadedModels;`);
  if (!geladen.includes(model)) {
    const dl = await downloadModelViaMock(cdp, model, generateTimeoutMs);
    if (!dl.ok) {
      record(name, false, `${model} nicht ladbar: ${dl.detail}`);
      return;
    }
  }
  const original = await cdp.evaluate<{ builtinModel: BuiltinModelId; engine: string }>(`
    const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
    return { builtinModel: p.settings.builtinModel, engine: p.settings.engine };
  `);
  try {
    await cdp.evaluate(`
      const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
      if (p.settings.builtinModel !== ${JSON.stringify(model)}) await p.setBuiltinModel(${JSON.stringify(model)});
      if (p.settings.engine !== "builtin") await p.setEngine("builtin");
      return true;
    `);
    await new Promise((r) => setTimeout(r, 500));

    // Mutation und Wartephase getrennt (AGENTS-Gotcha): Cdp.send bricht nach 30 s ab, eine
    // Generierung (inkl. Session-Aufbau) darf laenger dauern. Ergebnis liegt im Renderer;
    // die grossen Base64-Strings verlassen ihn nie — gepollt wird nur der Zustand.
    const lauf = async (slot: string, req: string, kennung: string): Promise<{ ok: boolean; denoising?: number | null; reason?: string }> => {
      await cdp.evaluate(`
        const api = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}]?.api;
        window[${JSON.stringify(slot)}] = { fertig: false };
        if (!api) { window[${JSON.stringify(slot)}] = { fertig: true, ok: false, reason: "keine API" }; return true; }
        api.generate(${req})
          .then((r) => {
            window[${JSON.stringify(slot)}] = r.ok
              ? { fertig: true, ok: true, base64: r.image.base64, denoising: r.image.params.denoising }
              : { fertig: true, ok: false, reason: r.reason };
          })
          .catch((e) => { window[${JSON.stringify(slot)}] = { fertig: true, ok: false, reason: String(e) }; });
        return true;
      `);
      const r = await warteBis(
        () =>
          cdp.evaluate<{ fertig: boolean; ok?: boolean; reason?: string; denoising?: number | null }>(
            `const v = window[${JSON.stringify(slot)}] ?? { fertig: false }; return { fertig: v.fertig, ok: v.ok, reason: v.reason, denoising: v.denoising };`,
          ),
        (v) => v.fertig,
        generateTimeoutMs,
        kennung,
        { intervalMs: 1000 },
      );
      return r === null ? { ok: false, reason: "Zeitlimit" } : { ok: r.ok === true, denoising: r.denoising, reason: r.reason };
    };

    const basisPrompt = JSON.stringify(`${SMOKE_PROMPT}, i2i base (${model})`);
    const variationPrompt = JSON.stringify(`${SMOKE_PROMPT}, i2i variation (${model})`);
    const a = await lauf("__ligI2IA", `{ prompt: ${basisPrompt}, steps: 4, seed: 4711 }`, `warte auf txt2img-Basis (${name})`);
    const b = a.ok
      ? await lauf(
          "__ligI2IB",
          `{ prompt: ${variationPrompt}, steps: 4, seed: 999, initImage: window.__ligI2IA.base64, denoising: 0.25 }`,
          `warte auf img2img str 0.25 (${name})`,
        )
      : { ok: false as const, reason: "Basis fehlt" };
    const c = b.ok
      ? await lauf(
          "__ligI2IC",
          `{ prompt: ${variationPrompt}, steps: 4, seed: 999, initImage: window.__ligI2IA.base64, denoising: 1 }`,
          `warte auf img2img str 1.0 (${name})`,
        )
      : { ok: false as const, reason: "Vorlauf fehlt" };

    // Zwischenstufe (Final-Review-Befund G3): A/B/C messen mit 0.25 und 1.0 ausschliesslich
    // Werte, die AUCH im alten 1/steps-Raster (steps 4 → 0.25/0.5/0.75/1.0) exakte Anker
    // waren — dort ist „neu == alt" per Konstruktion, der Regressionswert dieses Punktes fuer
    // den Engine-Umbau war also kleiner, als die Zeile in docs/SMOKE.md klang. D/E/F schliessen
    // das: 0.625 liegt ZWISCHEN zwei Ankern und ist im alten Raster gar nicht erreichbar.
    //
    // GEMESSEN wird die UNTERSCHEIDBARKEIT, nicht die Reihenfolge — und das ist eine Korrektur
    // am ersten Entwurf dieses Blocks. Der forderte strikte Monotonie
    // RMSE(A,D) < RMSE(A,E) < RMSE(A,F) und ging am 2026-09-05 im ersten Lauf ROT: SD-Turbo
    // lieferte 14.48 / 23.08 / 21.42 — 0.625 liegt WEITER von der Vorlage weg als 0.75.
    // (SDXL-Turbo war im selben Lauf monoton: 19.13 / 34.89 / 36.59.) Das ist kein Defekt,
    // sondern eine Eigenschaft des Aufbaus. Bei steps=4 rechnet `denoiseEntry` t = (1−d)·4,
    // also: 0.5 → t=2.0 (Anker 2, frac 0) · 0.625 → t=1.5 (Anker 1, frac 0.5) · 0.75 → t=1.0
    // (Anker 1, frac 0). **Von den dreien ist 0.625 der EINZIGE mit interpoliertem Sigma und
    // Timestep** — 0.5 und 0.75 sind exakte Anker. Und SD-Turbo ist auf genau vier Timesteps
    // destilliert, ein Zwischenwert ist fuer sein UNet also leicht ausserhalb der Verteilung:
    // der eine interpolierte Punkt ist der eine, der aus der Reihe faellt.
    // ⓘ Diese Zeile behauptete bis 2026-09-06, 0.625 UND 0.75 seien interpoliert (Nachlese-
    // Befund N3). Das war falsch und machte das Argument zugleich schwaecher, als es ist. „Mehr denoising = weiter weg" gilt also grob (das prueft die
    // 0.25-gegen-1.0-Monotonie eine Zeile weiter unten), aber nicht zwischen benachbarten
    // Ankern. Ein Kriterium, das nur bei einem der beiden Modelle stimmt, misst das Modell,
    // nicht den Umbau.
    //
    // Was der Umbau wirklich zusagt, ist: 0.625 ist ein EIGENER Einstiegspunkt. Kaeme die
    // Quantisierung zurueck, rastete 0.625 auf 0.5 oder 0.75 und lieferte ein BYTE-IDENTISCHES
    // Bild — RMSE exakt 0.000, bei gleichem Seed und gleichem Prompt ohne jede Streuung.
    // Gefordert sind deshalb RMSE(D,E) und RMSE(E,F) oberhalb einer Schwelle, die weit ueber
    // null und weit unter den gemessenen Abstaenden liegt.
    const d = c.ok
      ? await lauf(
          "__ligI2ID",
          `{ prompt: ${variationPrompt}, steps: 4, seed: 999, initImage: window.__ligI2IA.base64, denoising: 0.5 }`,
          `warte auf img2img str 0.5 (${name})`,
        )
      : { ok: false as const, reason: "Vorlauf fehlt" };
    const e = d.ok
      ? await lauf(
          "__ligI2IE",
          `{ prompt: ${variationPrompt}, steps: 4, seed: 999, initImage: window.__ligI2IA.base64, denoising: 0.625 }`,
          `warte auf img2img str 0.625 — ZWISCHEN zwei alten Rasterpunkten (${name})`,
        )
      : { ok: false as const, reason: "Vorlauf fehlt" };
    const f = e.ok
      ? await lauf(
          "__ligI2IF",
          `{ prompt: ${variationPrompt}, steps: 4, seed: 999, initImage: window.__ligI2IA.base64, denoising: 0.75 }`,
          `warte auf img2img str 0.75 (${name})`,
        )
      : { ok: false as const, reason: "Vorlauf fehlt" };

    if (!a.ok || !b.ok || !c.ok || !d.ok || !e.ok || !f.ok) {
      record(
        name,
        false,
        `Lauf gescheitert: A ${a.ok ? "ok" : (a.reason ?? "?")} · B ${b.ok ? "ok" : (b.reason ?? "?")} · C ${c.ok ? "ok" : (c.reason ?? "?")}` +
          ` · D ${d.ok ? "ok" : (d.reason ?? "?")} · E ${e.ok ? "ok" : (e.reason ?? "?")} · F ${f.ok ? "ok" : (f.reason ?? "?")}`,
      );
      return;
    }

    // Auswertung komplett im Renderer: RMSE(A,B), RMSE(A,C) + Inhalts-Statistik von B
    // (Luma-Stddev + distinkte Stufen, dieselben Grenzen wie Punkt 24/25).
    const mess = await cdp.evaluate<{
      nah: number; fern: number; stddev: number; distinct: number;
      r50: number; r625: number; r75: number; dDE: number; dEF: number;
    }>(`
      const load = (b64) => new Promise((res, rej) => {
        const i = new Image();
        i.onload = () => res(i);
        i.onerror = () => rej(new Error("decode"));
        i.src = "data:image/png;base64," + b64;
      });
      const [ia, ib, ic, id, ie, iff] = await Promise.all([
        load(window.__ligI2IA.base64), load(window.__ligI2IB.base64), load(window.__ligI2IC.base64),
        load(window.__ligI2ID.base64), load(window.__ligI2IE.base64), load(window.__ligI2IF.base64),
      ]);
      const px = (img) => {
        const cv = document.createElement("canvas");
        cv.width = img.naturalWidth; cv.height = img.naturalHeight;
        const g = cv.getContext("2d");
        g.drawImage(img, 0, 0);
        return g.getImageData(0, 0, cv.width, cv.height).data;
      };
      const pa = px(ia), pb = px(ib), pc = px(ic), pd = px(id), pe = px(ie), pf = px(iff);
      const rmse = (x, y) => {
        let s = 0, n = 0;
        for (let i = 0; i < x.length; i += 4) for (let k = 0; k < 3; k++) { const d = x[i + k] - y[i + k]; s += d * d; n++; }
        return Math.sqrt(s / n);
      };
      let sum = 0, sq = 0;
      const buckets = new Set();
      const m = pb.length / 4;
      for (let i = 0; i < pb.length; i += 4) {
        const l = 0.2126 * pb[i] + 0.7152 * pb[i + 1] + 0.0722 * pb[i + 2];
        sum += l; sq += l * l; buckets.add(Math.round(l));
      }
      const mean = sum / m;
      return {
        nah: rmse(pa, pb), fern: rmse(pa, pc),
        r50: rmse(pa, pd), r625: rmse(pa, pe), r75: rmse(pa, pf),
        dDE: rmse(pd, pe), dEF: rmse(pe, pf),
        stddev: Math.sqrt(Math.max(0, sq / m - mean * mean)), distinct: buckets.size,
      };
    `);

    const teile: string[] = [];
    if (b.denoising !== 0.25) teile.push(`B meldet denoising ${String(b.denoising)} (erwartet 0.25)`);
    if (c.denoising !== 1) teile.push(`C meldet denoising ${String(c.denoising)} (erwartet 1)`);
    if (mess.stddev < CONTENT_STDDEV_MIN || mess.distinct < CONTENT_LUMA_BUCKETS_MIN)
      teile.push(`B ohne echten Inhalt: Luma-Stddev ${mess.stddev.toFixed(1)} (Grenze ${CONTENT_STDDEV_MIN}), ${mess.distinct} Stufen (Grenze ${CONTENT_LUMA_BUCKETS_MIN})`);
    if (mess.nah > grenzen.nah) teile.push(`str 0.25 zu weit von der Vorlage: RMSE ${mess.nah.toFixed(1)} (Grenze ${grenzen.nah})`);
    if (mess.fern < grenzen.fern) teile.push(`str 1.0 zu nah an der Vorlage: RMSE ${mess.fern.toFixed(1)} (Mindestabstand ${grenzen.fern})`);
    if (mess.fern <= mess.nah) teile.push(`keine Monotonie: str 1.0 (${mess.fern.toFixed(1)}) nicht weiter weg als str 0.25 (${mess.nah.toFixed(1)})`);
    if (e.denoising !== 0.625) teile.push(`E meldet denoising ${String(e.denoising)} (erwartet 0.625 — quantisiert die Haertung wieder?)`);
    if (mess.dDE < ZWISCHENSTUFE_MIN_RMSE || mess.dEF < ZWISCHENSTUFE_MIN_RMSE)
      teile.push(
        `str 0.625 ist kein eigener Einstiegspunkt: RMSE gegen 0.5 → ${mess.dDE.toFixed(2)}, gegen 0.75 → ${mess.dEF.toFixed(2)} (Mindestabstand ${ZWISCHENSTUFE_MIN_RMSE}; exakt 0 hiesse gerastert)`,
      );

    record(
      name,
      teile.length === 0,
      teile.length === 0
        ? `RMSE zur Vorlage: str 0.25 → ${mess.nah.toFixed(1)} (≤ ${grenzen.nah}) · str 1.0 → ${mess.fern.toFixed(1)} (≥ ${grenzen.fern}) · Zwischenstufe 0.625 eigenstaendig: ${mess.dDE.toFixed(2)} von 0.5, ${mess.dEF.toFixed(2)} von 0.75 entfernt (≥ ${ZWISCHENSTUFE_MIN_RMSE}) · Abstand zur Vorlage 0.5/0.625/0.75 → ${mess.r50.toFixed(2)}/${mess.r625.toFixed(2)}/${mess.r75.toFixed(2)} · B: Luma-Stddev ${mess.stddev.toFixed(1)}, ${mess.distinct} Stufen · denoising ${String(b.denoising)}/${String(c.denoising)}`
        : teile.join(" · "),
    );
  } finally {
    await cdp
      .evaluate(`delete window.__ligI2IA; delete window.__ligI2IB; delete window.__ligI2IC; delete window.__ligI2ID; delete window.__ligI2IE; delete window.__ligI2IF; return true;`)
      .catch(() => undefined);
    await cdp
      .evaluate(`
        const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
        const before = ${JSON.stringify(original)};
        if (p.settings.builtinModel !== before.builtinModel) await p.setBuiltinModel(before.builtinModel);
        if (p.settings.engine !== before.engine) await p.setEngine(before.engine);
        return true;
      `)
      .catch(() => undefined);
  }
}

// --- ComfyUI-Backend: Punkte 35–38 (Task 10) -------------------------------------------------

/**
 * Ein Workflow im ComfyUI-API-Format, der `inspectWorkflow()` (src/core/comfy/workflow.ts)
 * besteht: ein KSampler-Node nimmt positive/negative/latent_image entgegen, hat ein literales
 * `steps`-Feld (Startwert 20 — bewusst ANDERS als die Steps, die Punkt 37/38 anfragen, damit ein
 * Test, der versehentlich den Workflow-DEFAULT statt der vom Mock EMPFANGENEN Zahl misst, nicht
 * zufaellig durchrutscht), und der Latent-Node hat width/height.
 */
const COMFY_VALID_WORKFLOW = {
  "4": { class_type: "CheckpointLoaderSimple", inputs: { ckpt_name: "mock.safetensors" } },
  "5": { class_type: "EmptyLatentImage", inputs: { width: 512, height: 512, batch_size: 1 } },
  "6": { class_type: "CLIPTextEncode", inputs: { text: "", clip: ["4", 1] } },
  "7": { class_type: "CLIPTextEncode", inputs: { text: "", clip: ["4", 1] } },
  "3": {
    class_type: "KSampler",
    inputs: {
      seed: 0, steps: 20, cfg: 7, sampler_name: "euler", scheduler: "normal", denoise: 1,
      model: ["4", 0], positive: ["6", 0], negative: ["7", 0], latent_image: ["5", 0],
    },
  },
  "8": { class_type: "VAEDecode", inputs: { samples: ["3", 0], vae: ["4", 2] } },
  "9": { class_type: "SaveImage", inputs: { filename_prefix: "smoke", images: ["8", 0] } },
};

/** Kein Node nimmt positive+negative+latent_image gemeinsam entgegen — `inspectWorkflow()`
 *  liefert "no-sampler" (workflowProblemText -> t("workflow.err.noSampler")). */
const COMFY_BROKEN_WORKFLOW = {
  "6": { class_type: "CLIPTextEncode", inputs: { text: "" } },
  "9": { class_type: "SaveImage", inputs: {} },
};

/** Erwartete Sichtbarkeit modusabhaengiger Regler je Modus (Brief Schritt 2). Ersetzt fuer
 *  Punkt 35 bewusst NICHT `MODUS_REGLER`/`runControlVisibilityCheck` (Punkt 17): jene Liste ist
 *  als „im builtin versteckt, im server sichtbar" gebaut und stimmt fuer comfy nur bei CFG — der
 *  Negativ-Prompt ist dort SICHTBAR (`.lig-negative-row`), weil `backendCapabilities` ihn im
 *  comfy-Modus MIT gueltigem Workflow als vom Sampler garantiert fuehrt (generation.ts). Drei
 *  Modi, drei Erwartungen statt einer Liste, die stillschweigend nur zwei kennt. */
const MODUS_ERWARTUNG: Record<"builtin" | "server" | "comfy", { sichtbar: string[]; versteckt: string[] }> = {
  builtin: { sichtbar: [], versteckt: [".lig-negative-row", ".lig-cfg", ".lig-cfg-label", ".lig-cfg-value"] },
  server: { sichtbar: [".lig-negative-row", ".lig-cfg"], versteckt: [] },
  comfy: { sichtbar: [".lig-negative-row"], versteckt: [".lig-cfg", ".lig-cfg-label", ".lig-cfg-value"] },
};

async function comfySelectorSicht(cdp: Cdp, selectors: string[]): Promise<{ sel: string; display: string; fehlt: boolean }[]> {
  return cdp.evaluate<{ sel: string; display: string; fehlt: boolean }[]>(`
    const sel = ${JSON.stringify(selectors)};
    return sel.map((s) => {
      const el = document.querySelector(s);
      if (!el) return { sel: s, display: "", fehlt: true };
      return { sel: s, display: getComputedStyle(el).display, fehlt: false };
    });
  `);
}

/**
 * Punkt 35: Modus-Wechsel zu ComfyUI blendet Negativ-Prompt/CFG richtig um.
 *
 * Braucht einen bereits GUELTIGEN Workflow (`comfyWorkflowPath` zeigt auf einen Graphen, den
 * `inspectWorkflow()` akzeptiert) — ohne ihn liefert `backendCapabilities` im comfy-Modus
 * `negativePrompt: false` (kein Sampler gefunden, also keine Zusage moeglich), und die
 * Erwartungstabelle unten waere fuer den falschen Zustand geschrieben. Der Aufrufer
 * (`runComfyChecks`) stellt das VOR diesem Punkt her.
 */
async function runComfyVisibilityCheck(cdp: Cdp): Promise<void> {
  const NAME = "35. Modus-Wechsel zu ComfyUI blendet Negativ-Prompt/CFG richtig um (drei Modi, eigene Erwartungstabelle)";
  const setzeModus = async (mode: "builtin" | "server" | "comfy"): Promise<void> => {
    await cdp.evaluate(`
      const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
      if (p.settings.engine !== ${JSON.stringify(mode)}) await p.setEngine(${JSON.stringify(mode)});
      p.refreshViews();
      return true;
    `);
    // Wie Punkt 17: der Wechsel stoesst einen GPU-/Server-Check an, die Regler haengen aber
    // allein am Modus (viewmodel.ts) — nach einem Tick ist das Rendern durch.
    await new Promise((r) => setTimeout(r, 800));
  };

  const teile: string[] = [];
  for (const mode of ["builtin", "server", "comfy"] as const) {
    await setzeModus(mode);
    const erwartung = MODUS_ERWARTUNG[mode];
    const alle = [...erwartung.sichtbar, ...erwartung.versteckt];
    const sicht = await comfySelectorSicht(cdp, alle);
    const fehlend = sicht.filter((s) => s.fehlt).map((s) => s.sel);
    const sollteSichtbarSein = sicht.filter((s) => !s.fehlt && erwartung.sichtbar.includes(s.sel) && s.display === "none");
    const sollteWegSein = sicht.filter((s) => !s.fehlt && erwartung.versteckt.includes(s.sel) && s.display !== "none");
    if (fehlend.length > 0) teile.push(`${mode}: nicht im DOM: ${fehlend.join(", ")}`);
    if (sollteSichtbarSein.length > 0) teile.push(`${mode}: sollte sichtbar sein, ist versteckt: ${sollteSichtbarSein.map((s) => s.sel).join(", ")}`);
    if (sollteWegSein.length > 0) teile.push(`${mode}: sollte versteckt sein, ist sichtbar: ${sollteWegSein.map((s) => s.sel).join(", ")}`);
  }

  record(
    NAME,
    teile.length === 0,
    teile.length === 0 ? "builtin/server/comfy je gegen ihre eigene Erwartung (getComputedStyle)" : teile.join(" · "),
  );
}

/**
 * Punkt 36: ein kaputter Workflow zeigt seinen Klartext, eine gueltige Datei bringt is-ok.
 *
 * Beide Richtungen in einem Punkt (wie Punkt 17): eine Pruefung, die nur die Fehlermeldung
 * misst, ist mit einer Statuszeile zu bestehen, die IMMER denselben Fehlertext zeigt.
 */
async function runComfyWorkflowStatusCheck(cdp: Cdp, brokenPath: string, validPath: string): Promise<void> {
  const NAME = "36. Ein kaputter Workflow zeigt seinen Klartext — eine gueltige Datei bringt is-ok";
  const lesen = () =>
    cdp.evaluate<{ text: string; isOk: boolean; isError: boolean }>(`
      const el = document.querySelector(".lig-status-text");
      const icon = document.querySelector(".lig-status-icon");
      return {
        text: el ? el.textContent.trim() : "",
        isOk: icon ? icon.classList.contains("is-ok") : false,
        isError: icon ? icon.classList.contains("is-error") : false,
      };
    `);

  // Seit dem Workflow-Ordner: jede Datei liegt in einem eigenen Ordner, der Ordner ist die Einstellung.
  const setzeWorkflow = async (path: string): Promise<void> => {
    await setzeComfyOrdner(cdp, path.slice(0, path.lastIndexOf("/")), path.slice(path.lastIndexOf("/") + 1));
  };

  await setzeWorkflow(brokenPath);
  await new Promise((r) => setTimeout(r, 300));
  const kaputt = await lesen();

  await setzeWorkflow(validPath);
  const erwarteterOkText = t("status.ready");
  const gueltig =
    (await warteBis(lesen, (r) => r.isOk || r.text === erwarteterOkText, 10_000, "warte auf is-ok nach gueltigem Workflow", { intervalMs: 500 })) ??
    (await lesen());

  // Der einzige Eintrag im Ordner ist ungueltig: die Statuszeile nennt Datei und Grund.
  const erwarteterFehlertext = `${brokenPath.slice(brokenPath.lastIndexOf("/") + 1)}: ${t("workflow.err.noSampler")}`;
  const kaputtOk = kaputt.text === erwarteterFehlertext && kaputt.isError;
  const gueltigOk = gueltig.text === erwarteterOkText && gueltig.isOk;

  record(
    NAME,
    kaputtOk && gueltigOk,
    `kaputt: „${kaputt.text}" (is-error=${String(kaputt.isError)})${kaputtOk ? "" : ` — erwartet „${erwarteterFehlertext}"`} · ` +
      `gueltig: „${gueltig.text}" (is-ok=${String(gueltig.isOk)})${gueltigOk ? "" : ` — erwartet „${erwarteterOkText}"`}`,
  );
}

/** Zaehler + zuletzt empfangener Graph des ComfyUI-Mocks (`.mock-comfy-counts.json`). null,
 *  wenn kein Mock laeuft. Wie `mockCounts()`, aber ueber cwd statt `import.meta.url` (derselbe
 *  Grund: dieser Treiber wird nach `.gui-smoke.mjs` ins Repo-Root gebundelt). */
function mockComfyState(): { counts: Record<string, number>; graph: Record<string, { inputs?: Record<string, unknown> }> | null } | null {
  const file = join(process.cwd(), ".mock-comfy-counts.json");
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, "utf8")) as {
      counts: Record<string, number>;
      graph: Record<string, { inputs?: Record<string, unknown> }> | null;
    };
  } catch {
    return null;
  }
}

/**
 * Punkt 37: ein echter Lauf gegen den ComfyUI-Mock liefert ein Bild — gemessen an BYTES, die
 * der TREIBER SELBST vom Mock geholt hat, nicht an dem, was der Pruefling behauptet (Form wie
 * Punkt 2/3: der Treiber erfragt seine Erwartung selbst statt beim Pruefling).
 *
 * `Cdp.send` bricht nach 30 s ab (AGENTS-Gotcha) — der Aufruf legt sein Ergebnis in einer
 * Renderer-Variable ab, das Warten passiert auf der Node-Seite (Muster: `runImg2ImgCheck`).
 */
async function runComfyRealRunCheck(cdp: Cdp, comfyEndpoint: string, generateTimeoutMs: number): Promise<string | null> {
  const NAME = "37. Ein echter Lauf gegen den ComfyUI-Mock liefert ein Bild";
  const base = comfyEndpoint.replace(/\/+$/, "");
  const expected = await fetch(`${base}/view?filename=smoke.png&subfolder=&type=output`, { signal: AbortSignal.timeout(5000) })
    .then(async (r) => (r.status === 200 ? Buffer.from(await r.arrayBuffer()).toString("base64") : null))
    .catch(() => null);
  if (expected === null) {
    nichtGemessen(NAME, `Mock unter ${comfyEndpoint} beantwortet /view nicht — Vorbedingung nicht herstellbar`);
    return null;
  }

  await cdp.evaluate(`
    const api = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}]?.api;
    window.__ligComfyRun = { fertig: false };
    if (!api) { window.__ligComfyRun = { fertig: true, ok: false, reason: "keine API" }; return true; }
    api.generate({ prompt: "smoke comfy 37", steps: 3, seed: 4242 })
      .then((r) => {
        window.__ligComfyRun = r.ok
          ? { fertig: true, ok: true, base64: r.image.base64, steps: r.image.params.steps }
          : { fertig: true, ok: false, reason: r.reason ?? r.message };
      })
      .catch((e) => { window.__ligComfyRun = { fertig: true, ok: false, reason: String(e) }; });
    return true;
  `);

  const lauf = (await warteBis(
    () =>
      cdp.evaluate<{ fertig: boolean; ok?: boolean; base64?: string; steps?: number; reason?: string }>(
        `return window.__ligComfyRun ?? { fertig: false };`,
      ),
    (v) => v.fertig,
    generateTimeoutMs,
    "warte auf den ComfyUI-Lauf",
    { intervalMs: 1000 },
  )) ?? { fertig: false, ok: false, reason: "Zeitlimit" };
  await cdp.evaluate(`delete window.__ligComfyRun; return true;`).catch(() => undefined);

  const bildOk = lauf.ok === true && typeof lauf.base64 === "string" && lauf.base64.length > 0 && lauf.base64 === expected;
  record(
    NAME,
    bildOk,
    bildOk
      ? `generate() lieferte genau die ${lauf.base64!.length} Bytes, die der Treiber selbst per /view geholt hat`
      : lauf.ok === true
        ? `Bild weicht vom selbst geholten /view-Ergebnis ab (${String(lauf.base64?.length ?? 0)} vs. ${String(expected.length)} Zeichen) — kein echter Roundtrip?`
        : `generate() schlug fehl: ${lauf.reason ?? "unbekannt"}`,
  );
  return bildOk ? (lauf.base64 ?? null) : null;
}

/**
 * Punkte 38 und 39 aus EINEM Lauf: die Ergebnis-Notiz des comfy-Modus, von zwei Seiten.
 *
 * **38** misst, was DRINSTEHT: die Schrittzahl, die der Mock TATSAECHLICH empfangen hat —
 * nicht den Workflow-DEFAULT (20, absichtlich anders gewaehlt) und nicht blind den
 * Request-Rohwert, sondern das, was auf der Leitung ankam (Spec §4: nur Zahlen, die wirklich
 * gesetzt wurden).
 *
 * **39** misst, was NICHT drinsteht: keine `cfg:`-Zeile. `patchWorkflow` fasst das CFG-Feld
 * des Samplers nicht an, der Nutzer-Workflow rechnet mit seinem eigenen Wert — eine Zahl in
 * der Notiz waere eine Behauptung ueber etwas, das das Plugin nie gesetzt hat. Genau das war
 * der Critical, den elf gruene Task-Reviews ueberlebt haben (`cfg: 1` in JEDER comfy-Notiz);
 * gedeckt ist der Fix seither durch Unit-Tests und eine einmalige Live-Messung von Hand, also
 * durch nichts, was ein spaeterer Umbau wieder ausloesen wuerde.
 * ⚠️ Ein Punkt, der die ABWESENHEIT einer Zeile prueft, ist gruen, sobald die Notiz leer,
 * unvollstaendig oder gar nicht geschrieben ist — er muss also zuerst belegen, dass ueberhaupt
 * ein Rezept-Frontmatter dasteht. Dafuer `seed:` und `model:`: beide schreibt `buildImageNote`
 * unbedingt (kein `...(bedingung ? … : {})`), sie koennen also nicht aus demselben Grund
 * fehlen wie `cfg`.
 *
 * Ein eigener, kurzer Lauf (nicht der von Punkt 37): der Mock haelt nur den ZULETZT
 * empfangenen Graphen, ein gemeinsam genutzter Lauf waere ein Wettlauf mit Punkt 37s eigenem
 * Bild-Vergleich.
 */
async function runComfyNoteChecks(cdp: Cdp, vorbedingungErreicht: boolean): Promise<void> {
  const NAME = NAME_38;
  if (!vorbedingungErreicht) {
    nichtGemessen(NAME, "Vorbedingung 37 nicht erreicht (Mock/Lauf nicht messbar)");
    nichtGemessen(NAME_39, "Vorbedingung 37 nicht erreicht (Mock/Lauf nicht messbar)");
    return;
  }

  const notesBefore = await cdp.evaluate<number>(
    `return app.vault.getFiles().filter((f) => f.path.startsWith(${JSON.stringify(`${SMOKE_FOLDER}/`)}) && f.extension === "md").length;`,
  );
  const gespeichert = await cdp.evaluate<{ ok: boolean; reason?: string }>(`
    const api = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}]?.api;
    const r = await api.generate({ prompt: "smoke comfy 38", steps: 3, seed: 777 });
    if (!r.ok) return { ok: false, reason: r.reason ?? r.message };
    const saved = await api.save(r.image, { createNote: true });
    return saved.ok ? { ok: true } : { ok: false, reason: saved.reason };
  `);
  if (!gespeichert.ok) {
    const grund = `generate()/save() schlugen fehl: ${gespeichert.reason ?? "unbekannt"}`;
    record(NAME, false, grund);
    // 39 ebenfalls melden statt weglassen: ein Punkt, der aus der Bilanz verschwindet, sieht
    // aus wie einer, der nie existierte (CORE-TEST-19).
    nichtGemessen(NAME_39, grund);
    return;
  }

  const body = await warteBis(
    () =>
      cdp.evaluate<string | null>(`
        const files = app.vault.getFiles().filter((f) => f.path.startsWith(${JSON.stringify(`${SMOKE_FOLDER}/`)}) && f.extension === "md");
        if (files.length <= ${notesBefore}) return null;
        files.sort((a, b) => b.stat.ctime - a.stat.ctime);
        return await app.vault.cachedRead(files[0]);
      `),
    (b) => b !== null,
    30_000,
    "warte auf die Ergebnis-Notiz",
    { intervalMs: 1000 },
  );
  const notizSteps = body?.match(/^steps:\s*(\d+)$/m)?.[1];

  const mock = mockComfyState();
  const empfangeneSteps = Object.values(mock?.graph ?? {})
    .map((n) => n.inputs?.steps)
    .find((v) => typeof v === "number");

  const teile: string[] = [];
  if (body === null) teile.push("keine Ergebnis-Notiz gefunden");
  if (mock === null) teile.push("Mock-Zaehlerdatei fehlt — Vergleich nicht moeglich");
  if (typeof empfangeneSteps !== "number") teile.push("Mock hat keinen Graphen mit steps-Feld gespeichert");
  if (notizSteps === undefined) teile.push("Notiz traegt kein steps-Feld");
  if (teile.length === 0 && Number(notizSteps) !== empfangeneSteps) {
    teile.push(`Notiz: steps=${notizSteps ?? "?"} · vom Mock empfangen: steps=${String(empfangeneSteps)} (Workflow-Default waere 20)`);
  }

  record(
    NAME,
    teile.length === 0,
    teile.length === 0
      ? `Notiz und Mock stimmen ueberein: steps=${notizSteps ?? "?"} (Workflow-Default 20 haette abgewichen)`
      : teile.join(" · "),
  );

  // --- 39. Keine cfg-Zeile ---------------------------------------------------
  // Zuerst die Kontrollbedingung, dann die eigentliche Aussage: ohne `seed:` und `model:`
  // stuende hier kein Rezept-Frontmatter, und „keine cfg-Zeile" waere trivial wahr.
  const cfgZeile = body?.match(/^cfg:\s*(.*)$/m)?.[1];
  const kontrolle = body !== null && /^seed:\s*\S/m.test(body) && /^model:\s*\S/m.test(body);
  const cfgTeile: string[] = [];
  if (body === null) cfgTeile.push("keine Ergebnis-Notiz gefunden");
  else if (!kontrolle) cfgTeile.push("Notiz traegt kein Rezept-Frontmatter (seed/model fehlen) — die Abwesenheit von cfg waere hier ohne Aussage");
  else if (cfgZeile !== undefined) cfgTeile.push(`Notiz behauptet cfg: ${cfgZeile} — der Workflow rechnet mit seinem eigenen Wert, das Plugin setzt ihn nie`);

  record(
    NAME_39,
    cfgTeile.length === 0,
    cfgTeile.length === 0 ? "Rezept-Frontmatter vorhanden (seed/model), cfg-Zeile fehlt — wie vorgesehen" : cfgTeile.join(" · "),
  );
}


const NAME_47 = "47. ComfyUI meldet den Fortschritt per Socket — Prozentwerte steigen, der Socket gehört zur clientId des POST";

/**
 * Punkt 47 (Welle 24, ComfyUI-Fortschritt per WebSocket): ein Lauf gegen den Mock, dessen
 * Socket `progress`-Nachrichten schickt (4 Schritte, dazu eine FREMDE Nachricht mit anderer
 * prompt_id, die der Client ignorieren muss). Gemessen an zwei Seiten, weil jede allein
 * taeuschen kann: im Renderer die Folge der gemeldeten Prozentwerte (`onProgress` der API),
 * am Mock die Beobachtungen auf der LEITUNG (Origin des Handshakes, clientId des Sockets gleich
 * der `client_id` des POST). Ohne Socket zaehlte die Statuszeile Sekunden, `onProgress` bekaeme
 * nur `null` — genau dieser Unterschied ist der Punkt. Die Rueckfall-Haelfte (Handshake abgewiesen)
 * decken die Unit-Tests des Clients; der Mock kann sie mit `MOCK_COMFY_WS=off` zeigen.
 */
async function runComfyProgressSocketCheck(cdp: Cdp, generateTimeoutMs: number): Promise<void> {
  const NAME = NAME_47;
  const vorher = mockComfyState()?.counts.ws_progress ?? 0;
  await cdp.evaluate(`
    const api = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}]?.api;
    window.__ligComfyPct = { fertig: false, pcts: [] };
    api.generate({ prompt: "smoke comfy 47", steps: 3, seed: 4747, onProgress: (pct) => window.__ligComfyPct.pcts.push(pct) })
      .then((r) => { window.__ligComfyPct.fertig = true; window.__ligComfyPct.ok = r.ok; })
      .catch((e) => { window.__ligComfyPct.fertig = true; window.__ligComfyPct.ok = false; window.__ligComfyPct.fehler = String(e); });
    return true;
  `);
  const lauf = (await warteBis(
    () => cdp.evaluate<{ fertig: boolean; ok?: boolean; pcts: (number | null)[]; fehler?: string }>(`return window.__ligComfyPct ?? { fertig: false, pcts: [] };`),
    (v) => v.fertig,
    generateTimeoutMs,
    "warte auf den ComfyUI-Lauf mit Socket",
    { intervalMs: 500 },
  )) ?? { fertig: false, ok: false, pcts: [] as (number | null)[] };
  await cdp.evaluate(`delete window.__ligComfyPct; return true;`).catch(() => undefined);

  const mock = mockComfyState();
  const wsInfo = (mock as unknown as { ws?: { origin: string | null; clientId: string | null; postClientId: string | null } } | null)?.ws;
  if (mock === null || wsInfo === undefined) {
    nichtGemessen(NAME, "Mock liefert keine Socket-Beobachtungen (.mock-comfy-counts.json ohne ws) — alter Mock?");
    return;
  }
  const echte = lauf.pcts.filter((p): p is number => typeof p === "number");
  const gesendet = (mock.counts.ws_progress ?? 0) - vorher;
  const steigend = echte.length >= 2 && echte.every((p, i) => i === 0 || p >= echte[i - 1]!) && echte[echte.length - 1]! > echte[0]!;
  // Die fremde Nachricht des Mocks (prompt_id FREMD) ergaebe 99 % — sie darf nie ankommen.
  const keinFremder = !echte.includes(99);
  const leitungOk = wsInfo.clientId !== null && wsInfo.clientId === wsInfo.postClientId;
  const originOk = wsInfo.origin === "app://obsidian.md";
  const ok = lauf.ok === true && gesendet >= 1 && steigend && keinFremder && leitungOk && originOk;
  record(
    NAME,
    ok,
    `Lauf ${lauf.ok === true ? "ok" : `fehlgeschlagen (${lauf.fehler ?? "?"})`} · Mock schickte ${gesendet} Nachricht(en) · Prozentwerte [${echte.join(", ")}] ` +
      `(steigend: ${String(steigend)}, fremde Nachricht ignoriert: ${String(keinFremder)}) · Socket-clientId ${leitungOk ? "= client_id des POST" : `„${String(wsInfo.clientId)}“ ≠ „${String(wsInfo.postClientId)}“`} · Origin „${String(wsInfo.origin)}“`,
  );
}


// --- Workflow-Ordner, Bearbeiten und Hochskalieren (Punkte 52–57) ------------------------------------------------

const COMFY_TASK_NAMEN = [
  "52. ComfyUI: Aufgaben-Schalter und Workflow-Dropdown — ein Wechsel auf sdxl-pixel-art schickt den LoRA-Graphen",
  "53. ComfyUI: je Aufgabe sind genau die Regler sichtbar, die der Workflow nimmt (Erzeugen, Bearbeiten, Hochskalieren)",
  "54. ComfyUI-Bearbeiten: Upload, neue Datei, Notiz mit task edit und der GEMESSENEN Größe (96×64)",
  "55. ComfyUI-Hochskalieren: <quelle>-upscale.png, Notiz ohne Seed/Prompt, Breite = 4× Vorlage",
  "56. ComfyUI: eine gelöschte Workflow-Datei verschwindet aus dem Dropdown, ohne Neustart (Ordner mit „/“ vorn und hinten)",
  "57. ComfyUI: Erzeugen nach Bearbeiten mit gesetzter Vorlage lädt nichts hoch",
  "58. ComfyUI: Kontextmenü an Bilddatei und eingebettetem Bild bietet Bearbeiten/Hochskalieren, der Klick setzt Aufgabe und Vorlage",
  "59. ComfyUI: die Einstellungsseite zeigt das Feld Workflow-Ordner mit dem gespeicherten Wert",
] as const;

/** Workflow-Ordner setzen, eine Datei fuer Erzeugen waehlen und die Bibliothek neu lesen. */
async function setzeComfyOrdner(cdp: Cdp, folder: string, txt2img: string): Promise<void> {
  await cdp.evaluate(`
    const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
    p.settings.comfyWorkflowFolder = ${JSON.stringify(folder)};
    p.settings.comfyWorkflowSelection = { ...p.settings.comfyWorkflowSelection, txt2img: ${JSON.stringify(txt2img)} };
    await p.saveSettings();
    await p.loadComfyLibrary();
    p.refreshViews();
    return true;
  `);
}

/** Ein graues PNG beliebiger Groesse als Base64 (Node-Seite) — Vorlage fuer Bearbeiten und Hochskalieren. */
function grauesPng(w: number, h: number): string {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (b: Buffer): number => {
    let c = 0xffffffff;
    for (const x of b) c = crcTable[(c ^ x) & 0xff]! ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer): Buffer => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const row = Buffer.alloc(1 + w * 3, 0x60);
  row[0] = 0;
  const raw = Buffer.concat(Array.from({ length: h }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0)),
  ]).toString("base64");
}

/** Aufgabe per Klick auf den Segment-Schalter waehlen — der echte Bedienweg, nicht der State. */
async function waehleAufgabe(cdp: Cdp, task: "txt2img" | "edit" | "upscale"): Promise<boolean> {
  const ok = await klick(cdp, `document.querySelector('.lig-comfy-task-ctrl button[data-value="${task}"]')`);
  await new Promise((r) => setTimeout(r, 300));
  return ok;
}

/** Den Hauptknopf klicken und warten, bis der Lauf vorbei ist; liefert die Params des Ergebnisses (oder null). Ist der
 *  Knopf nicht da oder gesperrt, kommt sofort `{ width: -1, … date: "<Grund>" }` zurueck statt einer Wartezeit bis zur
 *  Frist — ein Klick ins Leere ist ein Befund ueber die Vorbedingung, kein langsamer Lauf. */
async function klickeUndWarte(cdp: Cdp, timeoutMs: number, vorherDate: string | null): Promise<{ task?: string; workflow?: string; width: number; height: number; date: string } | null> {
  const knopf = await cdp.evaluate<{ da: boolean; frei: boolean; status: string }>(`
    const b = document.querySelector(".lig-generate");
    return { da: b !== null, frei: b !== null && !b.disabled, status: document.querySelector(".lig-status-text")?.textContent?.trim() ?? "" };
  `);
  if (!knopf.da || !knopf.frei) return { width: -1, height: -1, date: `Knopf ${knopf.da ? "gesperrt" : "fehlt"} (Status „${knopf.status}“)` };
  await klick(cdp, `document.querySelector(".lig-generate")`);
  return warteBis(
    () => cdp.evaluate<{ task?: string; workflow?: string; width: number; height: number; date: string } | null>(`
      const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
      const st = p.state;
      if (st.run.kind !== "idle" && st.run.kind !== "error") return null;
      const params = st.image?.params ?? null;
      if (params === null || params.date === ${JSON.stringify(vorherDate)}) return st.run.kind === "error" ? { width: -1, height: -1, date: "error: " + st.run.message } : null;
      return { task: params.task, workflow: params.workflow, width: params.width, height: params.height, date: params.date };
    `),
    (v) => v !== null,
    timeoutMs,
    "warte auf das Ergebnis im Panel",
    { intervalMs: 500 },
  );
}

/** Neueste Notiz im Smoke-Ordner nach dem Speichern (createMode steht im Smoke auf "note"). */
async function speichereUndLiesNotiz(cdp: Cdp): Promise<{ note: string | null; image: string | null }> {
  const vorher = await cdp.evaluate<string[]>(`return app.vault.getFiles().map((f) => f.path);`);
  await cdp.evaluate(`await app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].saveImage("create"); return true;`);
  const neu = await warteBis(
    () => cdp.evaluate<string[]>(`
      const vorher = new Set(${JSON.stringify(vorher)});
      return app.vault.getFiles().map((f) => f.path).filter((p) => !vorher.has(p));
    `),
    (v) => v.some((p) => p.endsWith(".md")),
    15_000,
    "warte auf die Ergebnis-Notiz",
    { intervalMs: 500 },
  ) ?? [];
  const notePath = neu.find((p) => p.endsWith(".md")) ?? null;
  const image = neu.find((p) => p.endsWith(".png")) ?? null;
  const note = notePath === null ? null : await cdp.evaluate<string>(`return await app.vault.cachedRead(app.vault.getAbstractFileByPath(${JSON.stringify(notePath)}));`);
  return { note, image };
}

/**
 * Punkt 58: Rechtsklick auf die Vorlage in der Dateiliste, auf ihren Reiter und auf ihre Einbettung im Editor (Live Preview), Menü als DOM
 * (`rechtsklickMenue` stellt `nativeMenus` ab). Gegenprobe eingebaut: eine Notiz bekommt keine Eintraege. Der Klick auf
 * „Hochskalieren“ muss Aufgabe und Vorlage setzen und darf nichts rechnen (Upload-Zaehler unveraendert). In der Leseansicht
 * zeigt Obsidian 1.15.1 kein Kontextmenue am Bild (gemessen 2026-12-02), dort wird nichts erwartet.
 */
async function runKontextmenueCheck(cdp: Cdp, name: string, vorlage: string): Promise<void> {
  const notiz = `${SMOKE_FOLDER}/kontextmenue.md`;
  const bearbeiten = t("menu.edit");
  const hochskalieren = t("menu.upscale");
  const nativVorher = await cdp.evaluate<unknown>(`return app.vault.getConfig("nativeMenus");`);
  try {
    await cdp.evaluate(`
      if (!app.vault.getAbstractFileByPath(${JSON.stringify(notiz)})) await app.vault.create(${JSON.stringify(notiz)}, ${JSON.stringify(`![[${vorlage}|240]]\n`)});
      const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
      p.state.initImage = null; p.state.initCrop = null; p.state.comfyTask = "txt2img"; p.refreshViews();
      app.workspace.leftSplit.expand();
      const explorer = app.workspace.getLeavesOfType("file-explorer")[0];
      app.workspace.revealLeaf(explorer);
      explorer.view.revealInFolder(app.vault.getAbstractFileByPath(${JSON.stringify(vorlage)}));
      return true;
    `);
    await new Promise((r) => setTimeout(r, 600));
    const titel = async (selector: string): Promise<string[]> => {
      const liste = (await rechtsklickMenue(cdp, selector)).map((e) => e.titel);
      await schliesseMenue(cdp);
      return liste;
    };
    const dateiListe = await titel(`.nav-file-title[data-path="${vorlage}"]`);
    await cdp.evaluate(`
      const leaf = app.workspace.getLeaf(false);
      await leaf.openFile(app.vault.getAbstractFileByPath(${JSON.stringify(notiz)}), { state: { mode: "source", source: false } });
      app.workspace.setActiveLeaf(leaf, { focus: true });
      return true;
    `);
    await new Promise((r) => setTimeout(r, 1200));
    const einbettung = await titel(".workspace-leaf.mod-active .markdown-source-view .internal-embed img");
    const notizMenue = await titel(`.nav-file-title[data-path="${notiz}"]`);
    await cdp.evaluate(`
      const leaf = app.workspace.getLeaf(false);
      await leaf.openFile(app.vault.getAbstractFileByPath(${JSON.stringify(vorlage)}));
      app.workspace.setActiveLeaf(leaf, { focus: true });
      return true;
    `);
    await new Promise((r) => setTimeout(r, 600));
    const reiter = await titel(".workspace-split.mod-root .workspace-tab-header.is-active");
    const uploads = mockComfyState()?.counts.upload ?? 0;
    await rechtsklickMenue(cdp, `.nav-file-title[data-path="${vorlage}"]`);
    await cdp.evaluate(`[...document.querySelectorAll(".menu .menu-item")].find((i) => i.querySelector(".menu-item-title")?.textContent === ${JSON.stringify(hochskalieren)})?.click(); return true;`);
    const danach = await warteBis(
      () => cdp.evaluate<{ task: string; init: string | null; aktiv: string | null }>(`
        const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
        return { task: p.state.comfyTask, init: p.state.initImage?.path ?? null, aktiv: document.querySelector(".lig-comfy-task-ctrl button.is-active")?.getAttribute("data-value") ?? null };
      `),
      (v) => v.task === "upscale" && v.init === vorlage && v.aktiv === "upscale",
      3_000,
      "warte auf Aufgabe und Vorlage nach dem Menü-Klick",
      { intervalMs: 200 },
    );
    const beide = (l: string[]) => l.includes(bearbeiten) && l.includes(hochskalieren);
    const ohne = !notizMenue.includes(bearbeiten) && !notizMenue.includes(hochskalieren) && notizMenue.length > 0;
    const keinLauf = (mockComfyState()?.counts.upload ?? 0) === uploads;
    record(name, beide(dateiListe) && beide(einbettung) && beide(reiter) && ohne && danach !== null && keinLauf,
      `Dateiliste ${beide(dateiListe) ? "beide" : JSON.stringify(dateiListe)} · Einbettung ${beide(einbettung) ? "beide" : JSON.stringify(einbettung)} · Reiter ${beide(reiter) ? "beide" : JSON.stringify(reiter)} · Notiz ohne ${String(ohne)} · Klick → ${JSON.stringify(danach)} · kein Lauf ${String(keinLauf)}`);
  } finally {
    await schliesseMenue(cdp).catch(() => undefined);
    await cdp.evaluate(`app.vault.setConfig("nativeMenus", ${JSON.stringify(nativVorher ?? null)}); const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}]; p.state.initImage = null; p.state.initCrop = null; p.state.comfyTask = "txt2img"; p.refreshViews(); return true;`).catch(() => undefined);
  }
}

/**
 * Punkt 59: Das Feld steht im gerenderten Einstellungs-Tab, nicht nur in den Definitionen. Bis 0.24.0 leerte der Renderer die
 * Zeile, nachdem er das Feld angehängt hatte; alle Punkte davor setzen den Ordner über die Plugin-Einstellung und sahen das nie.
 */
async function runWorkflowFeldCheck(cdp: Cdp, name: string): Promise<void> {
  const r = await cdp.evaluate<{ breite: number; wert: string | null; zeile: string | null; soll: string }>(`
    app.setting.open();
    app.setting.openTabById(${JSON.stringify(PLUGIN_ID)});
    await new Promise((r) => setTimeout(r, 400));
    app.setting.activeTab.update();
    await new Promise((r) => setTimeout(r, 400));
    const input = [...app.setting.activeTab.containerEl.querySelectorAll("input")].find((i) => i.placeholder === ${JSON.stringify(t("settings.workflow.placeholder"))});
    return {
      breite: input ? input.getBoundingClientRect().width : 0,
      wert: input ? input.value : null,
      zeile: input?.closest(".setting-item")?.querySelector(".setting-item-name")?.textContent ?? null,
      soll: app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].settings.comfyWorkflowFolder,
    };
  `);
  await schliesseEinstellungen(cdp);
  const ok = r.breite > 0 && r.wert === r.soll && r.zeile === t("settings.workflow.name");
  record(name, ok, `Feldbreite ${Math.round(r.breite)} px · Wert „${String(r.wert)}“ (Soll „${r.soll}“) · Zeile „${String(r.zeile)}“`);
}

/**
 * Punkte 52–59: Workflow-Ordner mit den fuenf Referenz-Workflows aus `comfy/workflows`, eine Vorlage im Vault, Laeufe
 * gegen den Mock. Gemessen wird am DOM (Schalter, Dropdown, Sichtbarkeit), an der Leitung (Mock: Graph, Upload) und am
 * Produkt (Datei, Notiz) — die Groesse in der Notiz gegen die Groesse, die der Mock ABSICHTLICH anders liefert als das
 * Rezept (Bearbeiten 96×64, Hochskalieren das Vierfache der Vorlage).
 */
async function runComfyTaskChecks(cdp: Cdp, generateTimeoutMs: number): Promise<void> {
  const [N52, N53, N54, N55, N56, N57, N58, N59] = COMFY_TASK_NAMEN;
  const ordner = `${SMOKE_FOLDER}/comfy-flows`;
  const dateien = ["flux3-klein.api.json", "sdxl-base.api.json", "sdxl-pixel-art.api.json", "flux3-klein-edit.api.json", "upscale-4x-ultrasharp.api.json"];
  const inhalte = Object.fromEntries(dateien.map((d) => [d, readFileSync(join(process.cwd(), "comfy", "workflows", d), "utf8")]));
  const vorlage = `${SMOKE_FOLDER}/vorlage-turm.png`;
  await cdp.evaluate(`
    if (!app.vault.getAbstractFileByPath(${JSON.stringify(ordner)})) await app.vault.createFolder(${JSON.stringify(ordner)});
    const inhalte = ${JSON.stringify(inhalte)};
    for (const [name, text] of Object.entries(inhalte)) await app.vault.create(${JSON.stringify(ordner)} + "/" + name, text);
    const bin = Uint8Array.from(atob(${JSON.stringify(grauesPng(40, 24))}), (c) => c.charCodeAt(0));
    await app.vault.createBinary(${JSON.stringify(vorlage)}, bin.buffer);
    return true;
  `);
  await setzeComfyOrdner(cdp, ordner, "flux3-klein.api.json");
  // Vorbedingung herstellen, nicht erben: Punkt 46 laedt das Plugin neu und schliesst dabei das Panel.
  await cdp.evaluate(`
    const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
    await p.activateView();
    p.state.comfyTask = "txt2img"; p.state.initImage = null; p.state.initCrop = null;
    await p.checkServer();
    p.refreshViews();
    return true;
  `);
  await new Promise((r) => setTimeout(r, 500));
  const laufFrist = Math.min(generateTimeoutMs, 60_000);

  // --- 52 ----------------------------------------------------------------------------------------------------------
  const dom = await cdp.evaluate<{ tasks: string[]; options: string[]; selected: string }>(`
    const sel = document.querySelector(".lig-comfy-workflow");
    return {
      tasks: [...document.querySelectorAll(".lig-comfy-task-ctrl button")].map((b) => b.getAttribute("data-value")),
      options: sel ? [...sel.options].map((o) => o.value) : [],
      selected: sel ? sel.value : "",
    };
  `);
  await cdp.evaluate(`
    const sel = document.querySelector(".lig-comfy-workflow");
    sel.value = "sdxl-pixel-art.api.json";
    sel.dispatchEvent(new Event("change"));
    return true;
  `);
  await new Promise((r) => setTimeout(r, 400));
  const gewaehlt = await cdp.evaluate<string>(`return app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].settings.comfyWorkflowSelection.txt2img;`);
  const vorDate = await cdp.evaluate<string | null>(`return app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].state.image?.params.date ?? null;`);
  await cdp.evaluate(`const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}]; p.state.prompt = "pixel art, a lighthouse"; p.refreshViews(); return true;`);
  const lauf52 = await klickeUndWarte(cdp, laufFrist, vorDate);
  const graph52 = mockComfyState()?.graph ?? {};
  const lora = Object.values(graph52).some((n) => (n as { inputs?: Record<string, unknown> }).inputs?.lora_name === "pixel-art-xl.safetensors");
  const erwOptionen = ["flux3-klein.api.json", "sdxl-base.api.json", "sdxl-pixel-art.api.json"];
  const ok52 = JSON.stringify(dom.tasks) === JSON.stringify(["txt2img", "edit", "img2img", "controlnet-canny", "inpaint", "references", "upscale"]) && JSON.stringify(dom.options) === JSON.stringify(erwOptionen)
    && dom.selected === "flux3-klein.api.json" && gewaehlt === "sdxl-pixel-art.api.json" && lauf52?.workflow === "sdxl-pixel-art.api.json" && lora;
  record(N52, ok52, `Schalter [${dom.tasks.join(", ")}] · Dropdown [${dom.options.join(", ")}], gewählt „${dom.selected}“ · nach Wechsel gespeichert „${gewaehlt}“ · Lauf-Workflow „${String(lauf52?.workflow)}“ · LoRA im empfangenen Graphen: ${String(lora)}`);

  // --- 53 ----------------------------------------------------------------------------------------------------------
  const ZEILEN = {
    prompt: ".lig-prompt-row:not(.lig-negative-row)", chips: ".lig-chips", negative: ".lig-negative-row", init: ".lig-init-row",
    size: ".lig-size-slot", steps: ".lig-steps", seed: ".lig-seed", denoise: ".lig-denoise", cfg: ".lig-cfg",
  } as const;
  const SOLL: Record<"txt2img" | "edit" | "upscale", (keyof typeof ZEILEN)[]> = {
    txt2img: ["prompt", "chips", "negative", "size", "steps", "seed"],
    edit: ["prompt", "init", "steps", "seed"],
    upscale: ["init"],
  };
  const abweichungen: string[] = [];
  for (const task of ["txt2img", "edit", "upscale"] as const) {
    await waehleAufgabe(cdp, task);
    const sicht = await comfySelectorSicht(cdp, Object.values(ZEILEN));
    for (const [key, selector] of Object.entries(ZEILEN) as [keyof typeof ZEILEN, string][]) {
      const s = sicht.find((x) => x.sel === selector);
      const sichtbar = s !== undefined && !s.fehlt && s.display !== "none";
      const soll = SOLL[task].includes(key);
      if (sichtbar !== soll) abweichungen.push(`${task}: ${key} ${sichtbar ? "sichtbar" : "versteckt"} (soll ${soll ? "sichtbar" : "versteckt"})`);
    }
  }
  record(N53, abweichungen.length === 0, abweichungen.length === 0 ? "drei Aufgaben × neun Zeilen je gegen die Tabelle der Spec (getComputedStyle)" : abweichungen.join(" · "));

  // --- 54 ----------------------------------------------------------------------------------------------------------
  await waehleAufgabe(cdp, "edit");
  await cdp.evaluate(`
    const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
    await p.setInitImage(app.vault.getAbstractFileByPath(${JSON.stringify(vorlage)}));
    p.state.prompt = "make it rain";
    p.refreshViews();
    return true;
  `);
  const uploadsVor = mockComfyState()?.counts.upload ?? 0;
  const vor54 = await cdp.evaluate<string | null>(`return app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].state.image?.params.date ?? null;`);
  const lauf54 = await klickeUndWarte(cdp, laufFrist, vor54);
  const m54 = mockComfyState() as (ReturnType<typeof mockComfyState> & { task?: string; upload?: { size?: { width: number; height: number } | null } }) | null;
  const { note: note54, image: bild54 } = await speichereUndLiesNotiz(cdp);
  const fm = (n: string | null, k: string): string | undefined => n?.match(new RegExp(`^${k}:\\s*(.*)$`, "m"))?.[1];
  const t54: string[] = [];
  if (lauf54 === null || lauf54.task !== "edit") t54.push(`Lauf: ${JSON.stringify(lauf54)}`);
  if ((m54?.counts.upload ?? 0) <= uploadsVor) t54.push("kein Upload am Mock");
  if (m54?.task !== "edit") t54.push(`Mock sah Aufgabe „${String(m54?.task)}“`);
  if (m54?.upload?.size?.width !== 40) t54.push(`hochgeladene Vorlage ${JSON.stringify(m54?.upload?.size)} statt 40×24`);
  if (bild54 === null) t54.push("keine neue Bilddatei");
  if (fm(note54, "task") !== "edit") t54.push(`Notiz task=${String(fm(note54, "task"))}`);
  if (fm(note54, "width") !== "96" || fm(note54, "height") !== "64") t54.push(`Notiz ${String(fm(note54, "width"))}×${String(fm(note54, "height"))} statt 96×64 (gemessen, nicht Rezept)`);
  if (fm(note54, "cfg") !== undefined || fm(note54, "denoising") !== undefined) t54.push("Notiz behauptet cfg oder denoising");
  if (fm(note54, "workflow") !== "flux3-klein-edit.api.json") t54.push(`Notiz workflow=${String(fm(note54, "workflow"))}`);
  record(N54, t54.length === 0, t54.length === 0 ? `Upload 40×24, Bild ${String(bild54)}, Notiz task edit, 96×64, workflow flux3-klein-edit.api.json, ohne cfg/denoising` : t54.join(" · "));

  // --- 55 ----------------------------------------------------------------------------------------------------------
  await waehleAufgabe(cdp, "upscale");
  const vor55 = await cdp.evaluate<string | null>(`return app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].state.image?.params.date ?? null;`);
  const histVor = await cdp.evaluate<number>(`return app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].settings.history.length;`);
  const lauf55 = await klickeUndWarte(cdp, laufFrist, vor55);
  const histNach = await cdp.evaluate<number>(`return app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].settings.history.length;`);
  const { note: note55, image: bild55 } = await speichereUndLiesNotiz(cdp);
  const t55: string[] = [];
  if (lauf55 === null || lauf55.task !== "upscale") t55.push(`Lauf: ${JSON.stringify(lauf55)}`);
  if (bild55 === null || !/vorlage-turm-upscale(-\d+)?\.png$/.test(bild55)) t55.push(`Bilddatei ${String(bild55)} statt vorlage-turm-upscale.png`);
  if (fm(note55, "width") !== "160" || fm(note55, "height") !== "96") t55.push(`Notiz ${String(fm(note55, "width"))}×${String(fm(note55, "height"))} statt 160×96`);
  for (const k of ["seed", "prompt", "steps", "model", "cfg"]) if (fm(note55, k) !== undefined) t55.push(`Notiz behauptet ${k}`);
  if (fm(note55, "task") !== "upscale") t55.push(`Notiz task=${String(fm(note55, "task"))}`);
  if (histNach !== histVor) t55.push(`Verlauf wuchs von ${histVor} auf ${histNach} (Hochskalieren gehört nicht hinein)`);
  record(N55, t55.length === 0, t55.length === 0 ? `Bild ${String(bild55)}, Notiz 160×96 ohne seed/prompt/steps/model/cfg, Verlauf unverändert (${histVor})` : t55.join(" · "));

  // --- 56 ----------------------------------------------------------------------------------------------------------
  await waehleAufgabe(cdp, "txt2img");
  // Der Ordner steht absichtlich mit „/“ vorn und hinten in den Einstellungen: Laden und Wächter müssen ihn gleich
  // normalisieren, sonst erkennt der Wächter die Löschung nicht (Review-Befund M7).
  await setzeComfyOrdner(cdp, `/${ordner}/`, "flux3-klein.api.json");
  await cdp.evaluate(`await app.vault.delete(app.vault.getAbstractFileByPath(${JSON.stringify(`${ordner}/sdxl-base.api.json`)})); return true;`);
  const nachLoeschen = await warteBis(
    () => cdp.evaluate<string[]>(`const s = document.querySelector(".lig-comfy-workflow"); return s ? [...s.options].map((o) => o.value) : [];`),
    (v) => !v.includes("sdxl-base.api.json"),
    2_000,
    "warte, bis die gelöschte Datei aus dem Dropdown verschwindet",
    { intervalMs: 200 },
  );
  record(N56, nachLoeschen !== null, nachLoeschen !== null ? `Dropdown danach [${nachLoeschen.join(", ")}]` : "sdxl-base.api.json stand nach 2 s noch im Dropdown");

  // --- 57 ----------------------------------------------------------------------------------------------------------
  // Vorlage aus 54/55 ist noch gesetzt; Erzeugen darf sie nicht hochladen.
  const hatVorlage = await cdp.evaluate<boolean>(`return app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].state.initImage !== null;`);
  const uploads57 = mockComfyState()?.counts.upload ?? 0;
  const vor57 = await cdp.evaluate<string | null>(`return app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].state.image?.params.date ?? null;`);
  await cdp.evaluate(`const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}]; p.state.prompt = "a lighthouse 57"; p.refreshViews(); return true;`);
  const lauf57 = await klickeUndWarte(cdp, laufFrist, vor57);
  const m57 = mockComfyState() as (ReturnType<typeof mockComfyState> & { task?: string }) | null;
  const ok57 = hatVorlage && lauf57 !== null && lauf57.task === undefined && (m57?.counts.upload ?? 0) === uploads57 && m57?.task === "txt2img";
  record(N57, ok57, `Vorlage gesetzt: ${String(hatVorlage)} · Lauf ${JSON.stringify(lauf57)} · Uploads ${uploads57} → ${String(m57?.counts.upload)} · Mock-Aufgabe „${String(m57?.task)}“`);

  await runKontextmenueCheck(cdp, N58, vorlage);
  await runWorkflowFeldCheck(cdp, N59);

  await cdp.evaluate(`const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}]; p.state.initImage = null; p.state.initCrop = null; p.state.comfyTask = "txt2img"; p.refreshViews(); return true;`);
}

/**
 * Orchestriert Punkte 35–39: EIGENER Zustand (Endpunkt, Workflow-Pfad, Modus), im `finally`
 * vollstaendig zurueckgesetzt — Konvention „Vorbedingung herstellen, nicht erben" (wie
 * `runRecheckCheck`). Braucht `scripts/mock-comfy.mjs` (`npm run smoke:comfy`); ohne ihn
 * werden alle fuenf Punkte uebersprungen statt geraten.
 */
async function runComfyChecks(cdp: Cdp, comfyEndpoint: string, generateTimeoutMs: number): Promise<void> {
  const NAMEN = [
    "35. Modus-Wechsel zu ComfyUI blendet Negativ-Prompt/CFG richtig um (drei Modi, eigene Erwartungstabelle)",
    "36. Ein kaputter Workflow zeigt seinen Klartext — eine gueltige Datei bringt is-ok",
    "37. Ein echter Lauf gegen den ComfyUI-Mock liefert ein Bild",
    NAME_38,
    NAME_39,
    NAME_46,
    NAME_47,
    ...COMFY_TASK_NAMEN,
  ];
  const up = await fetch(`${comfyEndpoint.replace(/\/+$/, "")}/system_stats`, { signal: AbortSignal.timeout(3000) })
    .then((r) => r.status === 200)
    .catch(() => false);
  if (!up) {
    for (const n of NAMEN) nichtGemessen(n, `ComfyUI-Mock unter ${comfyEndpoint} antwortet nicht (npm run smoke:comfy)`);
    return;
  }

  const vorher = await cdp.evaluate<{ engine: string; endpoint: string; comfyWorkflowFolder: string; comfyWorkflowSelection: unknown }>(`
    const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
    return { engine: p.settings.engine, endpoint: p.settings.endpoint, comfyWorkflowFolder: p.settings.comfyWorkflowFolder, comfyWorkflowSelection: p.settings.comfyWorkflowSelection };
  `);

  const validPath = `${SMOKE_FOLDER}/comfy-valid/comfy-valid.json`;
  const brokenPath = `${SMOKE_FOLDER}/comfy-broken/comfy-broken.json`;

  try {
    await cdp.evaluate(`
      for (const d of [${JSON.stringify(`${SMOKE_FOLDER}/comfy-valid`)}, ${JSON.stringify(`${SMOKE_FOLDER}/comfy-broken`)}]) {
        if (!app.vault.getAbstractFileByPath(d)) await app.vault.createFolder(d);
      }
      await app.vault.create(${JSON.stringify(validPath)}, ${JSON.stringify(JSON.stringify(COMFY_VALID_WORKFLOW))});
      await app.vault.create(${JSON.stringify(brokenPath)}, ${JSON.stringify(JSON.stringify(COMFY_BROKEN_WORKFLOW))});
      return true;
    `);

    await cdp.evaluate(`
      const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
      p.settings.endpoint = ${JSON.stringify(comfyEndpoint)};
      p.settings.comfyWorkflowFolder = ${JSON.stringify(`${SMOKE_FOLDER}/comfy-valid`)};
      p.settings.comfyWorkflowSelection = { txt2img: "comfy-valid.json", edit: "", upscale: "" };
      await p.saveSettings();
      if (p.settings.engine !== "comfy") { await p.setEngine("comfy"); }
      else { await p.checkServer(); await p.loadComfyLibrary(); }
      p.refreshViews();
      return true;
    `);

    await runComfyVisibilityCheck(cdp);
    await runComfyWorkflowStatusCheck(cdp, brokenPath, validPath);
    const base64 = await runComfyRealRunCheck(cdp, comfyEndpoint, generateTimeoutMs);
    await runComfyNoteChecks(cdp, base64 !== null);
    await runComfyReadinessCheck(cdp);
    await runComfyProgressSocketCheck(cdp, generateTimeoutMs);
    await runComfyTaskChecks(cdp, generateTimeoutMs);
  } finally {
    await cdp
      .evaluate(`
        const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
        const before = ${JSON.stringify(vorher)};
        p.settings.endpoint = before.endpoint;
        p.settings.comfyWorkflowFolder = before.comfyWorkflowFolder;
        p.settings.comfyWorkflowSelection = before.comfyWorkflowSelection;
        await p.saveSettings();
        if (p.settings.engine !== before.engine) await p.setEngine(before.engine);
        else await p.checkServer();
        p.refreshViews();
        return true;
      `)
      .catch(() => undefined);
  }
}

/**
 * Punkt 46 (Task „readiness not-configured bis loadWorkflow läuft“, Welle 23): Ein Konsument (yijing-oracle) fragt `api.status()`
 * gleich nach dem Start und ohne Oberfläche. Steht `engine: "comfy"`, ein erreichbarer Endpunkt und ein vorhandener Workflow-Pfad in
 * den Einstellungen, muss er „bereit“ lesen. `status()` ist netzfrei und synchron und liest `state.workflow`, das `onload` mit einem
 * nicht abgewarteten `loadWorkflow()` füllt. Gemessen wird deshalb VOR jedem Warten: das Plugin wird neu geladen (Panels zu), die erste
 * Antwort von `status()` zählt, danach die Zeit bis „bereit“ als Nebenbefund. Zustand (Panels) kommt im finally zurück.
 */
async function runComfyReadinessCheck(cdp: Cdp): Promise<void> {
  const geoeffnet = await cdp.evaluate<number>(`return app.workspace.getLeavesOfType("local-image-generator").length;`).catch(() => 0);
  try {
    await cdp.evaluate(`
      for (const l of app.workspace.getLeavesOfType("local-image-generator")) l.detach();
      return true;
    `);
    const r = await cdp.evaluate<{ erste: unknown; nachMs: number | null; zustandEnde: unknown }>(`
      const id = ${JSON.stringify(PLUGIN_ID)};
      await app.plugins.disablePlugin(id);
      await app.plugins.enablePlugin(id);
      const p = app.plugins.plugins[id];
      const erste = p.api.status();
      const t0 = Date.now();
      let nachMs = null;
      for (let i = 0; i < 60; i += 1) {
        if (p.api.status().ready === true) { nachMs = Date.now() - t0; break; }
        await new Promise((r) => setTimeout(r, 50));
      }
      return { erste, nachMs, zustandEnde: p.api.status() };
    `);
    const erstBereit = (r.erste as { ready?: boolean }).ready === true;
    record(NAME_46, erstBereit,
      `erste Antwort ${JSON.stringify(r.erste)}; bereit nach ${r.nachMs === null ? "nie (3 s)" : `${r.nachMs} ms`}`);
  } finally {
    if (geoeffnet > 0) {
      await cdp.evaluate(`
        const leaf = app.workspace.getRightLeaf(false);
        if (leaf) await leaf.setViewState({ type: "local-image-generator", active: false });
        return true;
      `).catch(() => undefined);
    }
  }
}

/**
 * Version aus einer `manifest.json` auf Platte — `null`, wenn sie fehlt oder unlesbar ist.
 * Gegenstueck zu `plugin.manifest.version` aus dem Renderer, die etwas anderes meint (s. u.).
 */
/**
 * Punkt 41: die Hilfe-Zeile ist die ERSTE Zeile des gerenderten Settings-Tabs (UI-STANDARD §8),
 * mit Text-Knopf „Open documentation“ und dem `bug`-Knopf (Tooltip = einziger zugaenglicher Name).
 * Gemessen am DOM des offenen Tabs, nicht an den Definitionen — der Host kann sie umsortieren.
 * Geklickt wird nicht: der Klick oeffnete einen Browser. Die URLs deckt tests/help-row.test.ts.
 */
async function runHelpRowCheck(cdp: Cdp): Promise<void> {
  const NAME = "41. Die Hilfe-Zeile steht als erste Zeile oben im Settings-Tab";
  const r = await cdp.evaluate<{ erste: string | null; knopf: string | null; bug: string | null }>(`
    app.setting.open();
    app.setting.openTabById(${JSON.stringify(PLUGIN_ID)});
    await new Promise((r) => setTimeout(r, 300));
    if (app.setting.activeTab && typeof app.setting.activeTab.update === "function") app.setting.activeTab.update();
    await new Promise((r) => setTimeout(r, 300));
    const tab = app.setting.activeTab.containerEl;
    const first = tab.querySelector(".setting-item");
    const out = {
      erste: first?.querySelector(".setting-item-name")?.textContent?.trim() ?? null,
      knopf: first?.querySelector("button")?.textContent?.trim() ?? null,
      bug: first?.querySelector(".extra-setting-button")?.getAttribute("aria-label") ?? null,
    };
    return out;
  `);
  await schliesseEinstellungen(cdp);
  const ok = (r.erste === "Help" || r.erste === "Hilfe") && r.knopf !== null && r.knopf.length > 0 && r.bug !== null && r.bug.length > 0;
  record(NAME, ok, `erste Zeile „${r.erste}“, Knopf „${r.knopf}“, bug-Tooltip „${r.bug}“`);
}

/**
 * Punkt 60: Escape am echten Auswahldialog (`pickNote`). „Nichts passiert" sieht von aussen genauso aus wie ein
 * Versprechen, das nie aufloest (der Defekt der frueheren Eigenfassung), deshalb wird das Versprechen selbst
 * beobachtet: nur fuer den synchronen Klick ersetzt eine mitschreibende Unterklasse `window.Promise`; das erste
 * dabei gebaute Versprechen ist das von `pickNote`. Escape kommt als echte Taste ueber CDP. Kein Server, keine Generierung.
 */
async function runPickCancelCheck(cdp: Cdp): Promise<void> {
  const NAME = "60. Escape im echten Auswahldialog („Vorlage wählen“) liefert den Abbruch: das Versprechen löst mit null auf, die Vorlage bleibt";
  const offen = await cdp.evaluate<{ dialog: boolean; versprechen: number } | null>(`
    const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
    if (p.settings.engine !== "server") await p.setEngine("server");
    p.state.initImage = null;
    p.refreshViews();
    document.querySelector('.okit-hub-tab[data-tab="generate"]')?.click();
    await new Promise((r) => setTimeout(r, 400));
    const knopf = [...document.querySelectorAll(".lig-init-row button")]
      .find((b) => b.textContent.trim() === ${JSON.stringify(t("generate.initImagePick"))});
    if (!knopf || knopf.getClientRects().length === 0) return null;
    const Original = window.Promise;
    const log = (window.__ligPick = []);
    window.Promise = class extends Original {
      constructor(executor) {
        const eintrag = { geloest: false, wert: "offen" };
        super((resolve, reject) => executor((v) => { if (!eintrag.geloest) { eintrag.geloest = true; eintrag.wert = v; } resolve(v); }, reject));
        log.push(eintrag);
      }
    };
    try { knopf.click(); } finally { window.Promise = Original; }
    await new Promise((r) => setTimeout(r, 500));
    return { dialog: !!activeDocument.querySelector(".prompt-input"), versprechen: log.length };
  `);
  if (offen === null || !offen.dialog || offen.versprechen === 0) {
    nichtGemessen(NAME, offen === null ? "Knopf zum Wählen der Vorlage nicht sichtbar" : `Dialog offen: ${offen.dialog}, mitgeschriebene Versprechen: ${offen.versprechen}`);
    return;
  }
  const taste = { key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 };
  await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", ...taste });
  await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", ...taste });
  const danach = await cdp.evaluate<{ dialog: boolean; geloest: boolean; istNull: boolean; vorlage: boolean }>(`
    await new Promise((r) => setTimeout(r, 500));
    const erstes = window.__ligPick[0];
    delete window.__ligPick;
    return {
      dialog: !!activeDocument.querySelector(".prompt-input"),
      geloest: erstes.geloest,
      istNull: erstes.wert === null,
      vorlage: app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].state.initImage !== null,
    };
  `);
  record(
    NAME,
    !danach.dialog && danach.geloest && danach.istNull && !danach.vorlage,
    `Dialog zu: ${!danach.dialog} · Versprechen gelöst: ${danach.geloest} · Wert null: ${danach.istNull} · Vorlage gesetzt: ${danach.vorlage}`,
  );
}

/**
 * Punkte 42–44: Image-Playground-Backend (Spec Baustein 5, Welle 13) — Backend-Wahl,
 * Settings-Zeile und Fehlerpfad. Der echte Kurzbefehl-Rundlauf ist am CDP nicht ehrlich
 * pruefbar (Kit-Kommentar shortcuts-bridge.ts: "kein automatisierter GUI-Smoke moeglich" —
 * keine Kurzbefehle-App im Container/der Zweitinstanz); gemessen wird bis zur Modus-/
 * Settings-/Statuszeilen-Grenze, wie bei den drei bestehenden Backends VOR ihrem jeweiligen
 * Netzweg auch.
 */
/**
 * Punkt 45: Die Endpunkt-Sektion des Kit-Bausteins (`buildEndpointSourceSection`) entsteht nur, wenn
 * ein `llm-endpoint-manager` im Slot liegt — in der Staging-Lage liegt keiner, der Fake-Manager aus
 * der Bruecke (Capability `image`) stellt ihn her. Gemessen am DOM des offenen Tabs: die Zeile
 * „Endpoint" da (Sektion gerendert), die Zeile „Model" nicht (der Server bestimmt das Modell,
 * `resolveEndpointFor` verwirft es; AGENTS.md, Keine-Attrappen-Linie). Der Unit-Beleg der Option
 * `modelRow: false` liegt im Kit. Zustand (Slot, Modus) wird im finally zurueckgesetzt.
 */
async function runEndpointSourceCheck(cdp: Cdp): Promise<void> {
  const NAME = "45. Mit Fake-Manager (Capability image) steht die Endpunkt-Sektion in den Settings, aber keine Modell-Zeile";
  const engineVorher = await cdp.evaluate<string>(`return app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].settings.engine;`);
  let installiert = false;
  try {
    const r = await installFakeManager(cdp, {
      endpunkte: [{ id: "smoke-image", url: "http://127.0.0.1:7861", models: ["smoke-model-a", "smoke-model-b"], capabilities: ["image"] }],
      invalidiere: [PLUGIN_ID],
    });
    installiert = r.installiert;
    if (!r.installiert) {
      bilanz.unmeasured(NAME as (typeof PUNKTE)[number], `Fake-Manager nicht installiert (${r.grund ?? "ohne Grund"}; vorher: ${r.vorher})`);
      return;
    }
    const zeilen = await cdp.evaluate<string[]>(`
      const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
      if (p.settings.engine !== "server") await p.setEngine("server");
      app.setting.open();
      app.setting.openTabById(${JSON.stringify(PLUGIN_ID)});
      await new Promise((r) => setTimeout(r, 300));
      if (app.setting.activeTab && typeof app.setting.activeTab.update === "function") app.setting.activeTab.update();
      await new Promise((r) => setTimeout(r, 600));
      const namen = Array.from(app.setting.activeTab.containerEl.querySelectorAll(".setting-item-name")).map((el) => (el.textContent || "").trim());
      return namen;
    `);
    await schliesseEinstellungen(cdp);
    const sektion = zeilen.some((n) => n === "Endpoint" || n === "Endpunkt");
    const modellZeile = zeilen.some((n) => n === "Model" || n === "Modell");
    record(NAME, sektion && !modellZeile, `Sektion ${sektion ? "da" : "FEHLT"} · Modell-Zeile ${modellZeile ? "FAELSCHLICH da" : "korrekt weg"} · Zeilen: ${zeilen.join(" | ").slice(0, 160)}`);
  } finally {
    await schliesseEinstellungen(cdp).catch(() => undefined);
    if (installiert) await entferneFakeManager(cdp, { invalidiere: [PLUGIN_ID] }).catch(() => undefined);
    await cdp.evaluate(`
      const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
      if (p.settings.engine !== ${JSON.stringify(engineVorher)}) await p.setEngine(${JSON.stringify(engineVorher)});
      p.refreshViews();
      return true;
    `).catch(() => undefined);
  }
}

async function runPlaygroundChecks(cdp: Cdp): Promise<void> {
  const setzeModus = async (mode: "builtin" | "server" | "comfy" | "playground"): Promise<void> => {
    await cdp.evaluate(`
      const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
      if (p.settings.engine !== ${JSON.stringify(mode)}) await p.setEngine(${JSON.stringify(mode)});
      p.refreshViews();
      return true;
    `);
    await new Promise((r) => setTimeout(r, 300));
  };
  const setzeKurzbefehlName = async (name: string): Promise<void> => {
    await cdp.evaluate(`
      const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
      p.settings.playgroundShortcutName = ${JSON.stringify(name)};
      await p.saveSettings();
      p.refreshViews();
      return true;
    `);
    await new Promise((r) => setTimeout(r, 300));
  };
  const statuszeile = () =>
    cdp.evaluate<{ text: string; isOk: boolean; isError: boolean }>(`
      const el = document.querySelector(".lig-status-text");
      const icon = document.querySelector(".lig-status-icon");
      return {
        text: el ? el.textContent.trim() : "",
        isOk: icon ? icon.classList.contains("is-ok") : false,
        isError: icon ? icon.classList.contains("is-error") : false,
      };
    `);

  // --- 42. Backend-Wahl: das Settings-Dropdown fuehrt "playground" als echte <option>,
  //     der Wechsel blendet Negativ-Prompt/CFG/Groesse aus (dieselbe Erwartung wie builtin,
  //     aus demselben Grund: der Kurzbefehl nimmt nur den Prompt entgegen). ----------------
  {
    const NAME = "42. Backend-Wahl bietet Image Playground im Dropdown an und blendet Negativ-Prompt/CFG/Groesse/Steps/Seed/Reroll aus";
    const dropdownOptionen = await cdp.evaluate<string[]>(`
      app.setting.open();
      app.setting.openTabById(${JSON.stringify(PLUGIN_ID)});
      await new Promise((r) => setTimeout(r, 300));
      if (app.setting.activeTab && typeof app.setting.activeTab.update === "function") app.setting.activeTab.update();
      await new Promise((r) => setTimeout(r, 300));
      const select = app.setting.activeTab.containerEl.querySelector("select");
      const out = select ? Array.from(select.options).map((o) => o.textContent.trim()) : [];
      return out;
    `);
    await schliesseEinstellungen(cdp);
    const hatPlaygroundOption = dropdownOptionen.includes(t("settings.engine.playground"));
    await setzeModus("playground");
    const wirklichUmgeschaltet = await cdp.evaluate<string>(`
      return app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].settings.engine;
    `);
    // `.lig-size` (das <select>) traegt `is-hidden` NICHT selbst — der Wrapper
    // `.lig-size-slot` tut es (generate-panel.ts). `getComputedStyle` eines Kindes bleibt
    // von einem `display:none` des Vorfahren unberuehrt, deshalb ist der Wrapper der
    // richtige Messpunkt (erster Lauf dieses Punkts mass genau daran vorbei — CORE-TEST-15).
    // Abnahme-Befund (Master, nach dem ersten gruenen Lauf dieser Welle): Steps-Regler,
    // Seed-Feld/Wuerfel-Knopf UND "Reroll" hatten kein eigenes Sichtbarkeits-Signal und
    // blieben bedienbar, obwohl der Kurzbefehl beide ignoriert — dieselbe Keine-Attrappen-
    // Linie wie bei Negativ-Prompt/CFG/Groesse. `.lig-steps`/`.lig-seed` tragen `is-hidden`
    // SELBST (anders als `.lig-size`), Reroll steckt in der Ergebnis-Karte (`.lig-reroll`).
    const sicht = await comfySelectorSicht(cdp, [
      ".lig-negative-row", ".lig-cfg", ".lig-cfg-label", ".lig-cfg-value", ".lig-size-slot",
      ".lig-steps-label", ".lig-steps", ".lig-steps-value",
      ".lig-seed-label", ".lig-seed", ".lig-seed-dice", ".lig-reroll",
    ]);
    const nichtVersteckt = sicht.filter((s) => !s.fehlt && s.display !== "none");
    const fehlend = sicht.filter((s) => s.fehlt);
    const ok = hatPlaygroundOption && wirklichUmgeschaltet === "playground" && nichtVersteckt.length === 0 && fehlend.length === 0;
    record(
      NAME,
      ok,
      ok
        ? `Dropdown-Option „${t("settings.engine.playground")}“ vorhanden, engine=„${wirklichUmgeschaltet}“, alle modusabhaengigen Regler versteckt`
        : `Option: ${hatPlaygroundOption ? "vorhanden" : "FEHLT"} (gefunden: ${dropdownOptionen.join(", ") || "keine"}) · engine nach Wechsel: „${wirklichUmgeschaltet}“ · noch sichtbar: ${nichtVersteckt.map((s) => s.sel).join(", ") || "keine"} · nicht im DOM: ${fehlend.map((s) => s.sel).join(", ") || "keine"}`,
    );
  }

  // --- 43. Settings: die Kurzbefehl-Name-Zeile erscheint NUR im playground-Modus ---------
  {
    const NAME = "43. Settings zeigen die Kurzbefehl-Name-Zeile nur im playground-Modus";
    // Der Name der Zeile kommt aus der laufenden Definition, gesucht über den Settings-Schlüssel: die Zeile ist seit
    // 2026-12 die Kit-Zeile (`shortcutNameDefinition`), ihr Text steht im Kit, der App-String `settings.playground.name`
    // ist weg. Der Treiber fragte weiter nach ihm und verglich gegen den rohen Schlüssel (Falsch-Rot seit der Umstellung).
    const zeile = async (bekannt: string | null): Promise<{ name: string | null; imDom: boolean }> => {
      const r = await cdp.evaluate<{ name: string | null; imDom: boolean }>(`
        app.setting.open();
        app.setting.openTabById(${JSON.stringify(PLUGIN_ID)});
        await new Promise((r) => setTimeout(r, 300));
        if (app.setting.activeTab && typeof app.setting.activeTab.update === "function") app.setting.activeTab.update();
        await new Promise((r) => setTimeout(r, 300));
        const flach = (l) => l.flatMap((d) => [d, ...flach(d.items ?? [])]);
        const def = flach(app.setting.activeTab.getSettingDefinitions()).find((d) => d.control?.key === "playgroundShortcutName");
        const name = def?.name ?? ${JSON.stringify(bekannt)};
        const namen = Array.from(app.setting.activeTab.containerEl.querySelectorAll(".setting-item-name")).map((el) => el.textContent.trim());
        return { name: def?.name ?? null, imDom: !!name && namen.includes(name) };
      `);
      await schliesseEinstellungen(cdp);
      return r;
    };
    const imPlaygroundModus = await zeile(null);
    await setzeModus("builtin");
    const imBuiltinModus = await zeile(imPlaygroundModus.name);
    await setzeModus("playground");
    const da = imPlaygroundModus.name !== null && imPlaygroundModus.imDom;
    const weg = imBuiltinModus.name === null && !imBuiltinModus.imDom;
    const ok = da && weg;
    record(NAME, ok, `playground: ${da ? `vorhanden („${imPlaygroundModus.name}“)` : "fehlt"} · builtin: ${weg ? "korrekt weg" : "faelschlich vorhanden"}`);
  }

  // --- 44. Fehlerpfad: leerer Kurzbefehl-Name meldet sich als Fehler, ein gesetzter Name
  //     ist sofort "Bereit" — ohne jeden Netzweg (kein Server, kein Workflow-Check). -------
  {
    const NAME = "44. Fehlerpfad: leerer Kurzbefehl-Name ist ein Fehler, ein gesetzter Name ist sofort bereit";
    await setzeKurzbefehlName("");
    const leer = await statuszeile();
    await setzeKurzbefehlName("Generate Image (Obsidian)");
    const gesetzt = await statuszeile();
    const erwarteterFehlertext = t("status.noShortcut");
    const erwarteterOkText = t("status.ready");
    const ok = leer.isError && leer.text === erwarteterFehlertext && gesetzt.isOk && gesetzt.text === erwarteterOkText;
    record(
      NAME,
      ok,
      ok
        ? `leer → „${leer.text}“ (is-error) · gesetzt → „${gesetzt.text}“ (is-ok)`
        : `leer: „${leer.text}“ (erwartet „${erwarteterFehlertext}“) · gesetzt: „${gesetzt.text}“ (erwartet „${erwarteterOkText}“)`,
    );
  }
}

const W50 = PUNKTE.slice(PUNKTE.findIndex((n) => n.startsWith("61.")));

/** Welle 50: neue Bedienteile des ComfyUI-Modus, Server-Hinweis, Einfügen, schmale Leiste und Mobil. Läuft zuletzt: `emulateMobile` und der Sprachwechsel laden die App neu, die Verbindung wird ersetzt. */
async function runW50Checks(start: Cdp, port: number, vault: string | undefined, comfyEndpoint: string, serverEndpoint: string): Promise<Cdp> {
  let cdp = start;
  const [N61, N62, N63, N64, N65, N66, N67, N68] = W50 as unknown as [string, string, string, string, string, string, string, string];
  const pause = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
  const bilder = parseArgs(process.argv.slice(2)).value("bilder");
  const bild = async (name: string): Promise<void> => {
    if (!bilder) return;
    mkdirSync(bilder, { recursive: true });
    writeFileSync(join(bilder, `${name}.png`), await capture(cdp));
  };
  const up = await fetch(`${comfyEndpoint.replace(/\/+$/, "")}/system_stats`, { signal: AbortSignal.timeout(3000) }).then((r) => r.status === 200).catch(() => false);
  if (!up) { for (const n of W50) nichtGemessen(n, `ComfyUI-Mock unter ${comfyEndpoint} antwortet nicht`); return cdp; }

  const lese = (f: string): Record<string, { class_type: string; inputs: Record<string, unknown> }> => JSON.parse(readFileSync(join(process.cwd(), "comfy", "workflows", f), "utf8"));
  const basis = lese("sdxl-base.api.json");
  const sampler = Object.keys(basis).find((k) => basis[k]!.class_type === "KSampler")!;
  // Ohne eigenen Negativ-Knoten: der Sampler bekommt die genullte positive Bedingung.
  const ohneNeg = lese("sdxl-base.api.json");
  const negId = (ohneNeg[sampler]!.inputs.negative as [string, number])[0];
  delete ohneNeg[negId];
  ohneNeg["90"] = { class_type: "ConditioningZeroOut", inputs: { conditioning: ohneNeg[sampler]!.inputs.positive } };
  ohneNeg[sampler]!.inputs.negative = ["90", 0];
  const maske = lese("sdxl-base.api.json");
  const vae = (Object.values(maske).find((n) => n.class_type === "VAEDecode")!.inputs.vae) as [string, number];
  maske["91"] = { class_type: "LoadImage", inputs: { image: "PLACEHOLDER.png" } };
  maske["92"] = { class_type: "LoadImageMask", inputs: { image: "MASK.png", channel: "red" } };
  maske["93"] = { class_type: "VAEEncode", inputs: { pixels: ["91", 0], vae } };
  maske["94"] = { class_type: "SetLatentNoiseMask", inputs: { samples: ["93", 0], mask: ["92", 0] } };
  delete maske[(maske[sampler]!.inputs.latent_image as [string, number])[0]];
  maske[sampler]!.inputs.latent_image = ["94", 0];
  const refs = lese("flux3-klein-edit.api.json");
  refs["91"] = { class_type: "LoadImage", inputs: { image: "PLACEHOLDER2.png" } };
  refs["92"] = { class_type: "LoadImage", inputs: { image: "PLACEHOLDER3.png" } };
  const multi = Object.values(refs).find((n) => n.class_type === "ReferenceMultiLatent")!;
  multi.inputs["images.image1"] = ["91", 0];
  multi.inputs["images.image2"] = ["92", 0];

  const ordner = `${SMOKE_FOLDER}/w50-flows`;
  const vaeRef = vae;
  // Variante (img2img): Vorlage über VAEEncode in den Latent, denoise unter 1.
  const variante = lese("sdxl-base.api.json");
  delete variante[(variante[sampler]!.inputs.latent_image as [string, number])[0]];
  variante["91"] = { class_type: "LoadImage", inputs: { image: "PLACEHOLDER.png" } };
  variante["93"] = { class_type: "VAEEncode", inputs: { pixels: ["91", 0], vae: vaeRef } };
  variante[sampler]!.inputs.latent_image = ["93", 0];
  variante[sampler]!.inputs.denoise = 0.55;
  // Skizze (ControlNet Canny): leerer Latent, Vorlage über Canny in den Apply-Knoten.
  const skizze = lese("sdxl-base.api.json");
  skizze["91"] = { class_type: "LoadImage", inputs: { image: "PLACEHOLDER.png" } };
  skizze["95"] = { class_type: "Canny", inputs: { image: ["91", 0], low_threshold: 0.4, high_threshold: 0.8 } };
  skizze["96"] = { class_type: "ControlNetLoader", inputs: { control_net_name: "canny.safetensors" } };
  skizze["97"] = { class_type: "ControlNetApplyAdvanced", inputs: { positive: skizze[sampler]!.inputs.positive, negative: skizze[sampler]!.inputs.negative, control_net: ["96", 0], image: ["95", 0], strength: 0.8, start_percent: 0, end_percent: 1 } };
  skizze[sampler]!.inputs.positive = ["97", 0];
  skizze[sampler]!.inputs.negative = ["97", 1];
  const dateien = {
    "g-variante.api.json": variante, "h-skizze.api.json": skizze,
    "a-sdxl-base.api.json": basis, "b-ohne-negativ.api.json": ohneNeg, "c-inpaint.api.json": maske, "d-referenzen.api.json": refs,
    "e-edit.api.json": lese("flux3-klein-edit.api.json"), "f-upscale.api.json": lese("upscale-4x-ultrasharp.api.json"),
  };
  const vorlage = `${SMOKE_FOLDER}/w50-vorlage.png`;
  const zweite = `${SMOKE_FOLDER}/w50-zweite.png`;
  const P = `app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}]`;
  await cdp.evaluate(`
    for (const d of [${JSON.stringify(SMOKE_FOLDER)}, ${JSON.stringify(ordner)}]) if (!app.vault.getAbstractFileByPath(d)) await app.vault.createFolder(d);
    for (const [name, g] of Object.entries(${JSON.stringify(dateien)})) await app.vault.create(${JSON.stringify(ordner)} + "/" + name, JSON.stringify(g));
    const bin = Uint8Array.from(atob(${JSON.stringify(grauesPng(256, 160))}), (c) => c.charCodeAt(0));
    for (const n of [${JSON.stringify(vorlage)}, ${JSON.stringify(zweite)}]) await app.vault.createBinary(n, bin.buffer.slice(0));
    const p = ${P};
    p.settings.endpoint = ${JSON.stringify(comfyEndpoint)};
    p.settings.comfyWorkflowFolder = ${JSON.stringify(ordner)};
    p.settings.comfyWorkflowSelection = { ...p.settings.comfyWorkflowSelection, txt2img: "a-sdxl-base.api.json" };
    p.settings.outputFolder = ${JSON.stringify(SMOKE_FOLDER)};
    await p.saveSettings();
    if (p.settings.engine !== "comfy") await p.setEngine("comfy");
    await p.activateView();
    p.state.comfyTask = "txt2img"; p.state.initImage = null; p.state.initCrop = null;
    await p.checkServer(); await p.loadComfyLibrary(); p.refreshViews();
    document.querySelector('.okit-hub-tab[data-tab="generate"]')?.click();
    return true;
  `);
  await pause(800);

  // Ein liegengebliebener Hinweis („Saved: …“ aus 75/76) deckt den Schalter ab, und der Klick kommt nicht an.
  const aufgabe = async (task: string): Promise<void> => { await cdp.evaluate(`document.querySelectorAll(".notice").forEach((n) => n.remove()); return true;`); await klick(cdp, `document.querySelector('.lig-comfy-task-ctrl button[data-value="${task}"]')`); await pause(400); };
  const schalterJs = `
    const c = document.querySelector(".lig-comfy-task-ctrl");
    if (!c) return null;
    const panel = c.closest(".lig-panel");
    const pr = panel.getBoundingClientRect();
    const knoepfe = [...c.querySelectorAll("button")].map((b) => { const r = b.getBoundingClientRect(); return { t: b.textContent.trim(), aussen: r.right > pr.right + 1 || r.left < pr.left - 1, abgeschnitten: b.scrollWidth > b.clientWidth + 1, h: Math.round(r.height), sichtbar: r.width > 0 }; });
    return { panel: Math.round(pr.width), schalter: Math.round(c.getBoundingClientRect().width), panelUeberlauf: panel.scrollWidth - panel.clientWidth, knoepfe };
  `;
  interface Schalter { panel: number; schalter: number; panelUeberlauf: number; knoepfe: { t: string; aussen: boolean; abgeschnitten: boolean; h: number; sichtbar: boolean }[] }
  const schalterGut = (z: Schalter | null): boolean => z !== null && z.knoepfe.length === 7 && z.panelUeberlauf <= 1 && z.knoepfe.every((k) => k.sichtbar && !k.aussen && !k.abgeschnitten);

  const breiteWar = await cdp.evaluate<number>(`const s = app.workspace.rightSplit; const w = s.containerEl.getBoundingClientRect().width; s.setSize(250); await new Promise((r) => setTimeout(r, 600)); return Math.round(w);`);
  const z61 = await cdp.evaluate<Schalter | null>(schalterJs);
  await bild("w50-schalter-schmal");
  record(N61, schalterGut(z61) && (z61?.panel ?? 999) <= 320, JSON.stringify(z61));
  // Breit genug für alle fünf Aufgaben: die folgenden Punkte klicken „Referenzen“ und prüfen nicht den Überlauf (das tun 61 und 67).
  void breiteWar;
  await cdp.evaluate(`app.workspace.rightSplit.setSize(480); return true;`);
  await pause(600);

  const setzeVorlage = (): Promise<boolean> => cdp.evaluate<boolean>(`await ${P}.setInitImage(app.vault.getAbstractFileByPath(${JSON.stringify(vorlage)})); return true;`);
  await aufgabe("inpaint");
  await setzeVorlage();
  await pause(600);
  const gekl = await klick(cdp, `document.querySelector(".lig-mask-paint")`);
  await pause(1000);
  const z62 = await cdp.evaluate<{ breite: number; fenster: number; leiste: string; drawpad: boolean; knoepfe: number } | null>(`
    const m = document.querySelector(".modal.okit-sketch-modal");
    if (!m) return null;
    const bar = m.querySelector(".okit-sketch-toolbar");
    return { breite: Math.round(m.getBoundingClientRect().width), fenster: innerWidth, leiste: bar ? getComputedStyle(bar).display : "", drawpad: !!app.plugins.plugins["drawpad"], knoepfe: m.querySelectorAll(".okit-sketch-btn").length };
  `);
  await bild("w50-maske-malen");
  record(N62, gekl && z62 !== null && !z62.drawpad && z62.leiste === "flex" && z62.breite >= z62.fenster * 0.9, `geklickt ${gekl} · ${JSON.stringify(z62)}`);
  if (z62 !== null) {
    await klick(cdp, `document.querySelector(".okit-sketch-modal button.mod-warning")`);
    await pause(600);
    // Das Kit fragt vor dem Verwerfen nach: ohne Antwort läge der Dialog über allen folgenden Klicks.
    await cdp.evaluate(`const m = [...document.querySelectorAll(".modal-container .modal")].at(-1); const b = m && [...m.querySelectorAll(".modal-button-container button")].find((x) => /discard/i.test(x.textContent || "")); if (b) b.click(); return true;`);
    await pause(600);
    const offen = await cdp.evaluate<number>(`return document.querySelectorAll(".modal-container").length;`);
    if (offen > 0) throw new Error(`Nach dem Skizzenfenster ist noch ein Dialog offen (${offen})`);
  }

  await aufgabe("references");
  await setzeVorlage();
  await pause(600);
  const zeilen = (): Promise<{ label: string; pfad: string; bild: boolean; entfernen: boolean }[]> => cdp.evaluate(`
    return [...document.querySelectorAll(".lig-reference-row")].map((r) => ({ label: r.querySelector(".lig-label").textContent.trim(), pfad: r.querySelector(".lig-init-path").textContent.trim(), bild: !!r.querySelector("img"), entfernen: !!r.querySelector(".lig-reference-remove") }));
  `);
  const leer = await zeilen();
  await klick(cdp, `document.querySelector(".lig-reference-row .lig-reference-pick")`);
  await pause(600);
  await cdp.send("Input.insertText", { text: "w50-zweite" });
  await pause(500);
  const enter = { key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 };
  await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", ...enter });
  await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", ...enter });
  await pause(900);
  const belegt = await zeilen();
  await bild("w50-referenzen");
  await klick(cdp, `document.querySelector(".lig-reference-remove")`);
  await pause(600);
  const danach = await zeilen();
  record(N63, leer.length === 2 && leer.every((z) => !z.bild && !z.entfernen) && belegt[0]?.pfad === zweite && belegt[0].bild && belegt[0].entfernen && danach.length === 2 && !danach[0]!.bild && !danach[0]!.entfernen,
    `leer ${JSON.stringify(leer)} · belegt ${JSON.stringify(belegt[0])} · nach Entfernen ${JSON.stringify(danach[0])}`);

  await aufgabe("txt2img");
  const neg = (file: string): Promise<{ gesperrt: boolean; hinweis: string | null; sichtbar: boolean }> => cdp.evaluate(`
    const sel = document.querySelector(".lig-comfy-workflow");
    sel.value = ${JSON.stringify(file)}; sel.dispatchEvent(new Event("change"));
    await new Promise((r) => setTimeout(r, 600));
    const h = document.querySelector(".lig-negative-hint");
    const i = document.querySelector("textarea.lig-negative, input.lig-negative, .lig-negative");
    return { gesperrt: i.disabled, hinweis: h && h.getClientRects().length ? h.textContent.trim() : null, sichtbar: i.getClientRects().length > 0 };
  `);
  const gesperrt = await neg("b-ohne-negativ.api.json");
  await bild("w50-negativ-gesperrt");
  const offen = await neg("a-sdxl-base.api.json");
  record(N65, gesperrt.sichtbar && gesperrt.gesperrt && (gesperrt.hinweis ?? "").length > 0 && !offen.gesperrt && offen.hinweis === null, `ohne Textknoten ${JSON.stringify(gesperrt)} · mit ${JSON.stringify(offen)}`);

  const vorDate = await cdp.evaluate<string | null>(`return ${P}.state.image?.params.date ?? null;`);
  await cdp.evaluate(`const p = ${P}; p.state.prompt = "a paper boat"; p.refreshViews(); return true;`);
  const lauf = await klickeUndWarte(cdp, 60_000, vorDate);
  const notiz = `${SMOKE_FOLDER}/w50-einfuegen.md`;
  await cdp.evaluate(`
    const f = await app.vault.create(${JSON.stringify(notiz)}, "Alpha MARKIERT Omega\\n");
    const l = app.workspace.getLeaf("tab");
    await l.openFile(f, { state: { mode: "source" } });
    app.workspace.setActiveLeaf(l, { focus: true });
    l.view.editor.setSelection({ line: 0, ch: 6 }, { line: 0, ch: 14 });
    return true;
  `);
  await pause(500);
  // Das Panel wertet „gibt es einen Editor“ nur beim Neuzeichnen aus: gemeldet wird der Knopf vor dem Anstoß, gemessen wird das Einfügen danach.
  const insertKnopf = `[...document.querySelectorAll(".lig-actions button")].find((b) => b.textContent.trim() === ${JSON.stringify(t("generate.button.insert"))})`;
  const gesperrtVorher = await cdp.evaluate<boolean>(`return ${insertKnopf}.disabled;`);
  await cdp.evaluate(`${P}.refreshViews(); return true;`);
  await pause(300);
  const einfg = await klick(cdp, `[...document.querySelectorAll(".lig-actions button")].find((b) => b.textContent.trim() === ${JSON.stringify(t("generate.button.insert"))})`);
  await pause(1500);
  const text = await cdp.evaluate<string>(`const l = app.workspace.getLeavesOfType("markdown").find((x) => x.view.file?.path === ${JSON.stringify(notiz)}); return l.view.editor.getValue();`);
  record(N66, (lauf?.width ?? -1) > 0 && einfg && text.startsWith("Alpha MARKIERT") && text.includes("![[") && text.includes("Omega"), `Lauf ${JSON.stringify(lauf)} · Knopf nach Öffnen der Notiz gesperrt ${gesperrtVorher} (danach neu gezeichnet) · geklickt ${einfg} · Notiz ${JSON.stringify(text)}`);

  // Punkt 77 (obsidian-kit 0.169.0, `inline`): im Quellmodus, weil Live Preview eine Tabelle als eigenen Editor zeichnet.
  const N77 = (W50 as unknown as string[])[16]!;
  const tabelle = `${SMOKE_FOLDER}/w50-tabelle.md`;
  await cdp.evaluate(`
    const f = await app.vault.create(${JSON.stringify(tabelle)}, "| A | B |\\n| --- | --- |\\n| eins |  |\\n| zwei | drei |\\n");
    const l = app.workspace.getLeaf("tab");
    await l.openFile(f, { state: { mode: "source", source: true } });
    app.workspace.setActiveLeaf(l, { focus: true });
    l.view.editor.setCursor({ line: 2, ch: 9 });
    ${P}.refreshViews();
    return true;
  `);
  await pause(500);
  const einfg77 = await klick(cdp, insertKnopf);
  const platte77 = await warteBis(() => cdp.evaluate<string | null>(`const x = await app.vault.adapter.read(${JSON.stringify(tabelle)}); return x.includes("![[") ? x : null;`), (x) => x !== null, 10_000, "warte auf den Link in der Tabelle").catch(() => null);
  const zeilen77 = (platte77 ?? "").trimEnd().split("\n");
  record(N77, einfg77 && zeilen77.length === 4 && /^\| eins \|.*!\[\[.+\]\].*\|$/.test((zeilen77[2] ?? "").trimEnd()) && zeilen77[3] === "| zwei | drei |", `geklickt ${einfg77} · Datei ${JSON.stringify(platte77)}`);

  // Punkte 75 und 76 (Review-Urteil 51, bild-1 und bild-7): Notizwechsel zu zwölf Zeitpunkten um das Speichern des Bildes. Auf schneller Platte ist das Fenster zu kurz zum
  // Treffen, deshalb dauert jeder Dateizugriff 60 ms länger. Verzögert wird `adapter.fsPromises`: Obsidian ruft es INNERHALB seiner Warteschlange, die Reihenfolge bleibt also echt.
  const [N75, N76] = (W50 as unknown as string[]).slice(14) as [string, string];
  type Wechsel = { imBild: boolean; verlust: string | null; falsch: boolean; link: boolean; meldung: boolean; getippt: boolean | null };
  const wechsel = (modus: "ziel" | "quelle", i: number): Promise<Wechsel | null> => cdp.evaluate(`
    const warte = (ms) => new Promise((r) => setTimeout(r, ms));
    const p = ${P}, ad = app.vault.adapter, echt = ad.fsPromises, i = ${i}, stamm = ${JSON.stringify(`${SMOKE_FOLDER}/w50-wechsel-${modus}-${i}`)};
    const textB = "B-Anfang " + i + "\\n\\nB-Ende " + i + "\\n";
    const a = await app.vault.create(stamm + "-a.md", "A-Anfang " + i + "\\n\\nA-Ende " + i + "\\n");
    const b = await app.vault.create(stamm + "-b.md", textB);
    const quelle = { state: { mode: "source" } };
    const links = app.workspace.getLeaf("tab");
    await links.openFile(a, quelle);
    const rechts = app.workspace.getLeaf("split");
    await rechts.openFile(${modus === "ziel" ? "b" : "a"}, quelle);
    app.workspace.setActiveLeaf(links, { focus: true });
    links.view.editor.setCursor({ line: 1, ch: 0 });
    p.refreshViews();
    await warte(300);
    const alt = new Set(document.querySelectorAll(".notice"));
    const knopf = ${insertKnopf};
    let bildSchreiben = 0, imBild = false;
    const tippt = i % 2 === 1;
    try {
      if (!knopf || knopf.disabled) return null;
      ad.fsPromises = Object.create(echt, {
        readFile: { value: async (...x) => { await warte(60); return echt.readFile(...x); } },
        writeFile: { value: async (...x) => {
          const istBild = typeof x[1] !== "string";
          if (istBild) bildSchreiben++;
          try { await warte(60); return await echt.writeFile(...x); } finally { if (istBild) bildSchreiben--; }
        } },
      });
      knopf.click();
      await warte(i * 30);
      imBild = bildSchreiben > 0;
      if (tippt) links.view.editor.replaceRange("x", { line: 0, ch: 0 });
      await links.openFile(b, quelle);
      await warte(1500);
    } finally { ad.fsPromises = echt; }
    // Was im Editor steht, sichert Obsidian ohnehin; hier gleich, damit die Platte den Endstand zeigt.
    for (const l of [links, rechts]) await l.view.save();
    const aPlatte = await ad.read(a.path), bPlatte = await ad.read(b.path);
    const meldung = [...document.querySelectorAll(".notice")].some((n) => !alt.has(n) && /no link was inserted/.test(n.textContent));
    links.detach(); rechts.detach();
    const aGut = aPlatte.includes("A-Anfang " + i) && aPlatte.includes("A-Ende " + i) && !aPlatte.includes("B-");
    const bOhneLink = bPlatte.replace(/!\\[\\[[^\\]]*\\]\\]\\n*/g, "");
    const bGut = bOhneLink.includes("B-Anfang " + i) && bOhneLink.includes("B-Ende " + i) && !bOhneLink.includes("A-");
    return { imBild, verlust: aGut && bGut ? null : JSON.stringify({ a: aPlatte, b: bPlatte }), falsch: bPlatte.includes("![["), link: aPlatte.includes("![["), meldung, getippt: tippt ? aPlatte.startsWith("x") : null };
  `);
  for (const [name, modus] of [[N75, "ziel"], [N76, "quelle"]] as const) {
    const alle: (Wechsel | null)[] = [];
    for (let i = 0; i < 12; i++) alle.push(await wechsel(modus, i));
    const gut = alle.filter((w): w is Wechsel => w !== null);
    const zahl = (f: (w: Wechsel) => boolean): number => gut.filter(f).length;
    const imBild = zahl((w) => w.imBild), verluste = gut.flatMap((w) => (w.verlust === null ? [] : [w.verlust]));
    const falsch = zahl((w) => w.falsch), still = zahl((w) => !w.link && !w.meldung);
    const detail = `${gut.length} von 12 Wechseln, ${imBild} davon während das Bild geschrieben wurde · Textverlust ${verluste.length}${verluste[0] ? ` (${verluste[0]})` : ""} · Link in der falschen Notiz ${falsch} · Link fehlt ohne Meldung ${still} · Link da ${zahl((w) => w.link)} · gemeldet ${zahl((w) => w.meldung)} · getipptes Zeichen weg ${zahl((w) => w.getippt === false)}`;
    if (gut.length < 12 || imBild < 2) { nichtGemessen(name, `der Wechsel traf das Speichern nicht oft genug: ${detail}`); continue; }
    // Dieselbe Notiz in zwei Bereichen: Hier kann der Link laut Nachbau still fehlen, wie dort auch getippter Text; er steht im Detail und zählt nur bei 75.
    record(name, verluste.length === 0 && falsch === 0 && (modus === "quelle" || still === 0), detail);
  }

  // Punkte 69–74: je Aufgabe ein echter Lauf gegen den Mock, Speicherzeile, Schalter „entladen“.
  const [N69, N70, N71, N72, N73, N74] = (W50 as unknown as string[]).slice(8) as [string, string, string, string, string, string];
  const mockDatei = (): { counts: Record<string, number>; graph: Record<string, { class_type?: string; inputs?: Record<string, unknown> }> | null; upload?: { name: string; bytes: number } | null; free?: unknown } =>
    JSON.parse(readFileSync(join(process.cwd(), ".mock-comfy-counts.json"), "utf8"));
  const lauf1 = async (prompt: string): Promise<{ task?: string; workflow?: string; width: number; height: number; date: string } | null> => {
    const vorher = await cdp.evaluate<string | null>(`return ${P}.state.image?.params.date ?? null;`);
    await cdp.evaluate(`const p = ${P}; p.state.prompt = ${JSON.stringify(prompt)}; p.refreshViews(); document.querySelector('.okit-hub-tab[data-tab="generate"]')?.click(); return true;`);
    await pause(400);
    return klickeUndWarte(cdp, 60_000, vorher);
  };
  const knoten = (klasse: string): number => Object.values(mockDatei().graph ?? {}).filter((n) => n.class_type === klasse).length;
  const samplerWert = (feld: string): unknown => Object.values(mockDatei().graph ?? {}).find((n) => n.class_type === "KSampler")?.inputs?.[feld];
  const reglerSichtbar = (): Promise<{ regler: string | null; speicher: string | null }> => cdp.evaluate(`
    const d = document.querySelector("input.lig-denoise"); const m = document.querySelector(".lig-comfy-memory");
    return { regler: d && d.getClientRects().length ? d.value : null, speicher: m && m.getClientRects().length ? m.textContent.trim() : null };
  `);
  await cdp.evaluate(`const p = ${P}; p.settings.comfyFreeAfterRun = false; await p.saveSettings(); return true;`);

  // Zähler des Mocks laufen über mehrere Smoke-Läufe weiter: gemessen wird der Zuwachs ab hier.
  const freeStart = mockDatei().counts.free ?? 0;
  await aufgabe("img2img");
  await setzeVorlage();
  await pause(600);
  const ui69 = await reglerSichtbar();
  await bild("w50-variante");
  const l69 = await lauf1("a paper boat at night");
  record(N69, (l69?.width ?? -1) > 0 && knoten("VAEEncode") === 1 && samplerWert("denoise") === 0.55 && ui69.regler !== null, `Lauf ${JSON.stringify(l69)} · Regler ${ui69.regler} · denoise empfangen ${String(samplerWert("denoise"))} · VAEEncode ${knoten("VAEEncode")}`);

  await aufgabe("controlnet-canny");
  await setzeVorlage();
  await pause(600);
  await bild("w50-skizze");
  const l70 = await lauf1("a lighthouse sketch");
  record(N70, (l70?.width ?? -1) > 0 && knoten("Canny") === 1 && knoten("ControlNetApplyAdvanced") === 1 && mockDatei().upload !== null, `Lauf ${JSON.stringify(l70)} · Canny ${knoten("Canny")} · Apply ${knoten("ControlNetApplyAdvanced")} · Upload ${JSON.stringify(mockDatei().upload)}`);

  await aufgabe("inpaint");
  await setzeVorlage();
  await pause(600);
  await klick(cdp, `document.querySelector(".lig-mask-paint")`);
  await pause(1200);
  const flaeche = await cdp.evaluate<{ x: number; y: number; w: number; h: number } | null>(`
    const c = [...document.querySelectorAll(".okit-sketch-modal canvas")].at(-1);
    if (!c) return null;
    const r = c.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height };
  `);
  if (flaeche !== null) {
    await ziehe(cdp, { x: flaeche.x + flaeche.w * 0.3, y: flaeche.y + flaeche.h * 0.5 }, { x: flaeche.x + flaeche.w * 0.7, y: flaeche.y + flaeche.h * 0.5 });
    await pause(400);
    await bild("w50-maske-gemalt");
    await klick(cdp, `document.querySelector(".okit-sketch-modal button.mod-cta")`);
    await pause(1200);
  }
  const maskeDa = await cdp.evaluate<boolean>(`return ${P}.state.mask !== null;`);
  await bild("w50-inpaint");
  const l71 = await lauf1("a red door");
  record(N71, flaeche !== null && maskeDa && (l71?.width ?? -1) > 0 && knoten("LoadImageMask") === 1, `Fläche ${JSON.stringify(flaeche)} · Maske ${maskeDa} · Lauf ${JSON.stringify(l71)}`);

  await aufgabe("references");
  await setzeVorlage();
  await pause(600);
  // Der Lauf wird erst frei, wenn jeder Referenz-Platz des Workflows belegt ist: beide Plätze nacheinander füllen.
  const knopfStand = (): Promise<{ gesperrt: boolean; status: string }> => cdp.evaluate(`return { gesperrt: document.querySelector(".lig-generate").disabled, status: document.querySelector(".lig-status-text")?.textContent?.trim() ?? "" };`);
  const teils: string[] = [];
  for (const platz of [0, 1]) {
    teils.push(JSON.stringify(await knopfStand()));
    await klick(cdp, `document.querySelectorAll(".lig-reference-row .lig-reference-pick")[${platz}]`);
    await pause(600);
    await cdp.send("Input.insertText", { text: "w50-zweite" });
    await pause(500);
    await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", ...enter });
    await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", ...enter });
    await pause(900);
  }
  await bild("w50-referenzen-belegt");
  console.log(`  (Referenzen, Knopf vor jedem Belegen: ${teils.join(" · ")})`);
  const uploadVorher = mockDatei().counts.upload ?? 0;
  const l72 = await lauf1("combine both");
  const uploads72 = (mockDatei().counts.upload ?? 0) - uploadVorher;
  record(N72, (l72?.width ?? -1) > 0 && uploads72 >= 2 && knoten("LoadImage") >= 2, `Lauf ${JSON.stringify(l72)} · Uploads ${uploads72} · LoadImage ${knoten("LoadImage")}`);

  const ui73 = await reglerSichtbar();
  await bild("w50-speicherzeile");
  const free0 = (mockDatei().counts.free ?? 0) - freeStart;
  record(N73, ui73.speicher !== null && /\d/.test(ui73.speicher) && free0 === 0, `Zeile ${JSON.stringify(ui73.speicher)} · /free bei Schalter aus ${free0}`);

  await cdp.evaluate(`const p = ${P}; p.settings.comfyFreeAfterRun = true; await p.saveSettings(); return true;`);
  await aufgabe("txt2img");
  const l74 = await lauf1("a paper boat again");
  await pause(2500);
  const free1 = (mockDatei().counts.free ?? 0) - freeStart;
  record(N74, (l74?.width ?? -1) > 0 && free1 === 1, `Lauf ${JSON.stringify(l74)} · /free ${free1} · Körper ${JSON.stringify(mockDatei().free)}`);
  await cdp.evaluate(`const p = ${P}; p.settings.comfyFreeAfterRun = false; await p.saveSettings(); return true;`);

  const serverHinweis = async (): Promise<string | null> => {
    await cdp.evaluate(`const p = ${P}; p.settings.endpoint = ${JSON.stringify(serverEndpoint)}; await p.saveSettings(); await p.setEngine("server"); await p.activateView(); await p.setInitImage(app.vault.getAbstractFileByPath(${JSON.stringify(vorlage)})); p.refreshViews(); document.querySelector('.okit-hub-tab[data-tab="generate"]')?.click(); return true;`);
    await pause(900);
    return cdp.evaluate<string | null>(`const e = document.querySelector(".lig-comfy-only"); return e && e.getClientRects().length ? e.textContent.trim() : null;`);
  };
  const en = await serverHinweis();
  await bild("w50-server-hinweis-en");
  record(N64, en !== null && /need ComfyUI mode/.test(en), JSON.stringify(en));

  const anhaengen = async (): Promise<Cdp> => {
    // Unter Last lädt Obsidian länger neu als die festen vier Sekunden in `mobilEin` (gemessen 2026-12-25, Last 38): suchen, bis es da ist.
    let neu: Cdp | null = null;
    for (const bis = Date.now() + 40_000; !neu && Date.now() < bis;) {
      neu = await attachTo("workspace", port, vault).catch(() => null);
      if (!neu) await pause(1000);
    }
    if (!neu) throw new Error("nach dem Neuladen 40 s lang kein Hauptfenster");
    await requireVisible(neu);
    return neu;
  };
  cdp = await mobilEin(cdp, anhaengen);
  await cdp.evaluate(`
    for (let i = 0; i < 40 && !${P}; i++) await new Promise((r) => setTimeout(r, 250));
    const p = ${P};
    p.settings.endpoint = ${JSON.stringify(comfyEndpoint)}; await p.saveSettings(); await p.setEngine("comfy");
    await p.activateView(); p.state.comfyTask = "txt2img"; await p.checkServer(); await p.loadComfyLibrary(); p.refreshViews();
    app.workspace.rightSplit.expand();
    document.querySelector('.okit-hub-tab[data-tab="generate"]')?.click();
    return true;
  `);
  await pause(1200);
  const z67 = await cdp.evaluate<Schalter | null>(schalterJs);
  await bild("w50-schalter-mobil");
  record(N67, schalterGut(z67), JSON.stringify(z67));

  // Deutsch: die Sprache wird beim Laden gelesen, `mobilAus` lädt die App neu.
  await cdp.evaluate(`window.localStorage.setItem("language", "de"); return true;`);
  await mobilAus(cdp);
  try { cdp.close(); } catch { /* Kontext schon weg */ }
  await pause(3000);
  cdp = await anhaengen();
  await cdp.evaluate(`location.reload(); return true;`).catch(() => undefined);
  try { cdp.close(); } catch { /* Kontext schon weg */ }
  await pause(5000);
  cdp = await anhaengen();
  await cdp.evaluate(`for (let i = 0; i < 40 && !${P}; i++) await new Promise((r) => setTimeout(r, 250)); return true;`);
  const de = await serverHinweis();
  await bild("w50-server-hinweis-de");
  record(N68, de !== null && /ComfyUI-Modus|ComfyUI/.test(de) && !/need ComfyUI/.test(de), JSON.stringify(de));
  await cdp.evaluate(`window.localStorage.setItem("language", "en"); return true;`);
  return cdp;
}

function manifestVersion(pfad: string): string | null {
  if (!existsSync(pfad)) return null;
  try {
    const roh: unknown = JSON.parse(readFileSync(pfad, "utf8"));
    const version = (roh as { version?: unknown }).version;
    return typeof version === "string" ? version : null;
  } catch {
    return null;
  }
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  klickModus = args.klickModus();
  const flag = (name: string): string | undefined => args.value(name);
  const port = Number(flag("port"));
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new Error("--port <1024-65535> ist Pflicht (Port deiner Zweitinstanz, vom Lock gehalten) — es gibt keinen Standardport.");
  }
  const keep = args.has("--keep");
  const quick = args.has("--quick");
  const builtin = args.has("--builtin");
  if (builtin) {
    // Profilgrenze der Brücke (`OBSIDIAN_CDP_PROFIL_GRENZE_MB`, Standard 1024): `--builtin` lädt BEIDE Modelle in die Cache API des Profils
    // (`Service Worker/CacheStorage`). Das ist Inhalt, kein Wachstum: gemessen 2026-10-23 an zwei Läufen hintereinander im selben Profil,
    // CacheStorage beide Male 9271,4 MB, Profil 9766,8 und 9766,9 MB (Task „Testprofil wächst auf 9,5 GB“). Die Grenze folgt deshalb der
    // Summe der Modelle plus 1024 MB für den Rest des Profils; ein Wachstum darüber (Cache, der je Lauf neue Einträge anlegt) bleibt ein Rot.
    // Ohne `--builtin` gilt weiter der Standard. Eine gesetzte Umgebungsvariable gewinnt.
    const modelleMB = Math.ceil(
      (Object.keys(BUILTIN_MODELS) as BuiltinModelId[]).reduce((summe, id) => summe + sumBytes(filesFor(id)), 0) / (1024 * 1024),
    );
    process.env.OBSIDIAN_CDP_PROFIL_GRENZE_MB ??= String(modelleMB + 1024);
  }
  const assetsBase = flag("assets") ?? "http://127.0.0.1:7862";
  const comfyEndpoint = flag("comfy") ?? "http://127.0.0.1:8189";
  const vault = flag("vault");
  // Wenige Steps und die kleinste Größe: der Smoke prüft die Kette, nicht die Bildqualität.
  // Bei FLUX.2 dev kostet der Default (20) rund vier Minuten pro Bild — zweimal im Lauf.
  const steps = Math.min(STEPS.max, Math.max(STEPS.min, Number(flag("steps") ?? 4)));
  const size = SIZES[0]!;
  /** Obergrenze pro Bild. Großzügig: ein langsamer Server ist kein Defekt. */
  const generateTimeoutMs = Number(flag("timeout") ?? 900) * 1000;

  // Selbsttest des Vault-Guards: ein fremder Name MUSS abgewiesen, ein eigener angenommen werden.
  if (vaultNameErlaubt("Pallas") || vaultNameErlaubt("ghostline") || !vaultNameErlaubt(PLUGIN_ID) || !vaultNameErlaubt(`${PLUGIN_ID}-shots`)) {
    throw new Error("Selbsttest des Vault-Guards fehlgeschlagen: er unterscheidet eigene und fremde Vault-Namen nicht.");
  }
  console.log(`GUI-Smoke — Obsidian auf Port ${port}`);
  // `attachTo` unterscheidet Haupt- und Einstellungen-Fenster an der Sache (nur das
  // Hauptfenster trägt einen Workspace), nicht am lokalisierten Titel.
  let cdp = (await attachTo("workspace", port, vault))!;
  if (!cdp) {
    throw new Error(
      `Kein Obsidian-Hauptfenster auf Port ${port}` +
        (vault ? ` für Vault „${vault}“` : "") +
        ". Läuft Obsidian mit --remote-debugging-port? (siehe Kopfkommentar)",
    );
  }

  // Alle Vorwerte AUSSERHALB des try: das finally muss sie auch nach einem Abbruch mitten
  // im Lauf zurückschreiben können — sonst bliebe der Vault im Smoke-Zustand stehen.
  let previous: { createMode: string; outputFolder: string; noteFolder: string; history: unknown[]; engine: string; assetBaseUrl: string; builtinModel: string; showModelPicker: boolean } | null = null;
  let createdFolder = false;
  /** Gesetzt, wenn der Build-Guard die Herkunft nicht belegen konnte — s. Abschlusszeile. */
  let herkunftsWarnung: string | null = null;

  // Wirt-Zustand zurückschreiben (Einstellungen, Smoke-Ordner, Einstellungsfenster): idempotent, im Abbruch ohne Warten.
  // Im Normalweg läuft er über `schliesse()` im `finally`, nach Ctrl-C ruft ihn das Abbruch-Modul (Welle 21).
  const zustandZurueck = async (): Promise<void> => {
    await schliesseEinstellungen(cdp).catch(() => undefined);
    if (previous !== null) {
      await cdp
        .evaluate(`
          const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
          const before = ${JSON.stringify(previous)};
          p.settings.createMode = before.createMode;
          p.settings.outputFolder = before.outputFolder;
          p.settings.noteFolder = before.noteFolder;
          p.settings.history = before.history;
          p.settings.assetBaseUrl = before.assetBaseUrl;
          p.settings.builtinModel = before.builtinModel;
          p.settings.showModelPicker = before.showModelPicker;
          p.settings.playgroundShortcutName = before.playgroundShortcutName;
          await p.saveSettings();
          if (p.settings.engine !== before.engine) await p.setEngine(before.engine);
          p.refreshViews();
          return true;
        `)
        .catch(() => undefined);
    }
    if (createdFolder && !keep) {
      await cdp
        .evaluate(`
          const folder = app.vault.getAbstractFileByPath(${JSON.stringify(SMOKE_FOLDER)});
          if (folder) await app.vault.delete(folder, true);
          return true;
        `)
        .catch(() => undefined);
    } else if (keep) {
      console.log(`\n(--keep: ${SMOKE_FOLDER} bleibt liegen, Settings sind zurückgesetzt)`);
    }
  };
  const zustand = beimAbbruch(zustandZurueck, "Plugin-Einstellungen, Smoke-Ordner und Einstellungsfenster zurücksetzen");

  try {
    // Ohne Fokus drosselt Chromium den Renderer. `Page.bringToFront` allein genuegt auf
    // macOS NICHT: es holt das Fenster innerhalb der App nach vorn, nicht die App nach
    // vorn. Man debuggt sonst ein Phantom: Zustand richtig, Anzeige nicht da.
    // `requireVisible` zielt auf das VERBUNDENE Fenster; `osascript activate` holte die laufende
    // Instanz nach vorn statt der Zweitinstanz (gemessen von kl-w19, 2026-10-12).
    await requireVisible(cdp);
    // Frisches Profil: Vertrauensdialog bestaetigen, Restricted Mode aufheben, Plugin laden.
    // Wirft nicht; ein nicht geladenes Plugin meldet der Abbruch unten mit diesem Hinweis.
    const instanz = await bereiteInstanzVor(cdp, { pluginIds: [PLUGIN_ID], nurVault: PLUGIN_ID, sprache: "en" });
    console.log(`Instanz: ${instanz.hinweis}`);

    // Der Pfad des gemessenen Vaults kommt aus der LAUFENDEN Instanz, nicht aus
    // `stagingVaultDir(...)`: ein Treiber dockt per `--vault` an ein beliebiges Fenster an, und
    // ein Check gegen den KONFIGURIERTEN Ort prueft dann eine Datei, die mit dem Lauf nichts zu
    // tun hat — er versagt genau in dem Fall, fuer den er gebaut ist (Lesson 2026-09-02,
    // kuro-gamification: geprueft wird, was gemessen wird).
    const vaultInfo = await cdp.evaluate<{ name: string; basePath: string; configDir: string } | null>(`
      if (!window.app?.appId) return null;
      return { name: app.vault.getName(), basePath: app.vault.adapter.basePath, configDir: app.vault.configDir };
    `);
    if (!vaultInfo) throw new Error("Obsidians `app` ist im Renderer nicht erreichbar.");
    if (!vaultNameErlaubt(vaultInfo.name)) {
      throw new Error(`Vault „${vaultInfo.name}“ ist kein Staging-Vault von ${PLUGIN_ID} — der Treiber schreibt Einstellungen und legt einen Ordner an und läuft nie in einem fremden Vault (Abbruch vor dem ersten Schreibzugriff).`);
    }
    console.log(`Vault: ${vaultInfo.name}`);

    // Misst dieser Lauf ueberhaupt DIESEN Checkout? Die Frage, gegen die die Versionszeile
    // unten strukturell blind ist: Store-Build, vergessener Deploy und Repo-Stand tragen
    // dieselbe Nummer. Gemessen im Dach am 2026-08-30 — 69 von 150 gruenen Pruefpunkten einer
    // ganzen Runde standen auf einem Build, der nicht belegt der Repo-Stand war; in
    // 3d-codeblocks lag dabei ein zwei Wochen alter Build im richtigen Vault.
    const deployedDir = join(vaultInfo.basePath, vaultInfo.configDir, "plugins", PLUGIN_ID);
    requireEigenerBuild(
      join(deployedDir, "main.js"),
      // Der Vergleichsstand muss frisch sein — `npm run deploy` baut ihn unmittelbar davor.
      // Fehlt er, bleibt nur die billige Aussage (Store-Suffix ja/nein) und es WARNT.
      join(process.cwd(), "main.js"),
      (meldung) => {
        herkunftsWarnung = meldung;
        console.warn(meldung);
      },
    );

    // Zweiter Vergleich, repo-eigen: `npm run deploy` kopiert AUCH `styles.css`, und dieses
    // Repo misst gerendertes CSS (Punkt 17 ueber `getComputedStyle`; die `.is-hidden`-Reihenfolge
    // in AGENTS.md ist ein reiner Stylesheet-Defekt). Ein veraltetes Stylesheet neben einer
    // frischen main.js waere derselbe Fehlstand in der Haelfte, die der zentrale Guard nicht
    // anfasst — und Punkt 17 meldete ihn als Plugin-Befund.
    const cssHerkunft = buildHerkunft(join(deployedDir, "styles.css"), join(process.cwd(), "styles.css"));
    if (cssHerkunft.art === "fehlt") {
      throw new Error(`Im Vault liegt kein styles.css: ${cssHerkunft.pfad}\nZuerst deployen (npm run deploy).`);
    }
    if (cssHerkunft.art === "fremd") {
      const zahl = (n: number) => n.toLocaleString("de-DE");
      throw new Error(
        `Das styles.css im Vault ist nicht der gebaute Repo-Stand: ${cssHerkunft.pfad}\n` +
          `  im Vault: ${zahl(cssHerkunft.bytes)} Bytes\n` +
          `  gebaut:   ${zahl(cssHerkunft.erwarteteBytes)} Bytes\n` +
          "Punkt 17 misst gerendertes CSS. Zuerst deployen, dann erneut laufen.",
      );
    }

    const plugin = await cdp.evaluate<{ ok: boolean; version?: string }>(`
      const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
      return p ? { ok: true, version: p.manifest.version } : { ok: false };
    `);
    if (!plugin.ok) throw new Error(`Plugin ${PLUGIN_ID} ist nicht aktiv (${instanz.hinweis}). Erst \`npm run deploy\`.`);
    // ⚠️ `plugin.manifest.version` meldet den VAULT-START, nicht die Datei auf Platte:
    // `enablePlugin` laedt den Code neu, das Manifest NICHT (gemessen 2026-09-02 im Dach —
    // der Renderer sagte 1.3.0, waehrend `manifest.json` im selben Vault 1.4.0 trug). Der
    // Plattenstand steht deshalb daneben, sobald beide auseinanderlaufen.
    const versionAufPlatte = manifestVersion(join(deployedDir, "manifest.json"));
    console.log(
      `Plugin-Version im Vault: ${plugin.version}` +
        (versionAufPlatte !== null && versionAufPlatte !== plugin.version
          ? ` (im Speicher seit dem Vault-Start — auf Platte liegt ${versionAufPlatte})`
          : ""),
    );

    // Den Prueflig HERSTELLEN, nicht annehmen: `npm run deploy` kopiert Dateien, Obsidian laedt
    // sie nicht nach. Ohne diesen Neustart misst der Lauf den Code, der beim letzten Start des
    // Fensters im Speicher landete — und die Manifest-Version verraet das nicht, weil sie sich
    // zwischen zwei Bauten desselben Standes nicht aendert. Gemessen 2026-08-21: nach dem
    // Kit-0.27.0-Vendoring meldete der Lauf 15/16, weil die Tab-Leiste im DOM noch das alte
    // `lig-hub-`-Praefix trug, waehrend die deployte main.js ausschliesslich `okit-hub-` enthielt.
    // Das kostet 1,5 s und macht den Lauf reproduzierbar.
    await cdp.evaluate(`
      await app.plugins.disablePlugin(${JSON.stringify(PLUGIN_ID)});
      await app.plugins.enablePlugin(${JSON.stringify(PLUGIN_ID)});
      return true;
    `);
    const reloaded = await warteBis(
      () => cdp.evaluate<boolean>(`return !!app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}]?.settings;`),
      (ok) => ok === true,
      15_000,
      "warte auf das neu geladene Plugin",
    );
    if (reloaded === null) throw new Error(`Plugin ${PLUGIN_ID} kam nach dem Neuladen nicht zurueck.`);
    console.log("Plugin neu geladen — gemessen wird der deployte Stand");

    // NACH dem Reload lesen, nicht davor. Der Wert oben stammt aus der Plugin-Instanz, die beim
    // letzten Fensterstart geladen wurde — wer die Settings zwischen zwei Laeufen aendert (etwa
    // den Endpunkt eintraegt), bekaeme hier einen Abbruch, obwohl der Wert laengst in der
    // data.json steht. Und der naechste Lauf ginge „von selbst" durch, was die Ursache
    // verschleiert. Dieselbe Lesson, die dieser Treiber zwanzig Zeilen weiter oben selbst
    // zitiert: den Pruefling HERSTELLEN, dann messen — das gilt fuer seine Einstellungen genauso
    // wie fuer seinen Code (Nachlese 0.9.0).
    // Seit Welle 48 stellt der Treiber Endpunkt und Modus selbst her (Task „GUI-Smoke bricht nach frischem Setup ab“): `--endpoint <url>`
    // gewinnt, ein Eintrag aus den Settings bleibt, ohne beides gilt der Mock auf 7861 (`node scripts/mock-a1111.mjs`).
    const wahl = waehleEndpoint(
      flag("endpoint"),
      await cdp.evaluate<string>(`
        return app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}]?.settings?.endpoint ?? "";
      `),
    );
    const endpoint = wahl.endpoint;
    if (wahl.einrichten) {
      await cdp.evaluate(`
        const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
        p.settings.endpoint = ${JSON.stringify(endpoint)};
        await p.saveSettings();
        if (p.settings.engine !== "server") await p.setEngine("server");
        return true;
      `);
      console.log(`Endpunkt gesetzt: ${endpoint} (Modus Server)`);
    }

    // Die Sprache des Wirts übernehmen, damit die Label-Vergleiche unten gegen genau die
    // Strings laufen, die der Renderer rendert. Die Strings kommen aus src/ — derselben
    // Quelle wie im Plugin, kein zweiter, driftender Satz Erwartungen im Treiber.
    // ⚠️ NICHT `localStorage.getItem("language")` allein: Obsidian schreibt den Key nur, wenn
    // die Sprache EXPLIZIT umgestellt wurde. Laeuft die App auf der Systemsprache, ist er leer,
    // waehrend der Renderer sehr wohl uebersetzt — der Treiber fiele auf "en" zurueck und
    // vergliche englische Erwartungen gegen deutsche Darstellung. Das ergibt rote Punkte, die
    // nichts ueber den Pruefling sagen (gemessen 2026-09-06 an Punkt 36: `ls: null`,
    // `i18next.language: "de"`, `documentElement.lang: "de"`).
    // Erste Quelle ist deshalb `document.documentElement.lang` — dort spiegelt Obsidian die
    // GELADENE Sprache, also das, was `getLanguage()` liefert und woraus auch das Plugin
    // selbst seine Sprache zieht (`src/main.ts`). `localStorage` bleibt als Rueckfallebene.
    //
    // ⓘ **Uebernommen aus `vault-rag/scripts/gui-smoke.ts:347` (2026-09-03), nicht selbst
    // erfunden** — dort ist derselbe Defekt zwei Wochen frueher aufgetreten, und in
    // `apple-health/scripts/shots.ts:676` (2026-08-18) noch einmal drei Wochen frueher, dort
    // mit der schaerferen Beobachtung: `localStorage` sagte "de", waehrend die Oberflaeche
    // auf Englisch stand. Diese Fassung ist damit die dritte unabhaengige Entdeckung
    // derselben Sache und die erste, die die beiden anderen kennt.
    // ⚠️ Der verifizierte Lauf vom 2026-09-06 fuhr mit `i18next.language` an erster Stelle;
    // die Umstellung auf `documentElement.lang` ist durch dieselbe Messung gedeckt (beide
    // Quellen lieferten "de", `localStorage` lieferte `null`), aber nicht durch einen
    // eigenen Lauf. Bewusst angeglichen statt eine dritte Variante zu etablieren.
    const rawLang = await cdp.evaluate<string | null>(
      `return document.documentElement.lang || (window.localStorage && localStorage.getItem("language")) || null;`,
    );
    registerI18n();
    setLang(pickLang(rawLang));

    // Unabhängiges Orakel: was sagt der Server selbst? Zugleich der Guard für die
    // Umgebungsbedingung „Bild-Server läuft" — geprüft an der Quelle, die sie kennt, mit
    // Ansage statt Abbruch mitten im Lauf. Ein abgeschalteter Server ist keine Aussage über
    // das Plugin: die server-freien Punkte laufen weiter, die anderen werden übersprungen.
    const probe = await probeServer(endpoint);
    const expectedModel = probe.reachable ? probe.model : null;
    if (probe.reachable) {
      console.log(`Server meldet Modell: ${expectedModel}`);
    } else if (quick) {
      console.log(
        `⚠ Bild-Server unter ${endpoint} antwortet nicht — ${probe.grund}.\n` +
          `  Die Punkte 2, 3 und 4 brauchen ihn und werden übersprungen; 1 und 12 laufen.`,
      );
    } else {
      // Ein Freigabe-Smoke läuft vollständig oder gar nicht: Punkte 5–11 erzeugen ein echtes
      // Bild, das ist ohne Server gegenstandslos. Lieber hier klar abbrechen als eine
      // Teilmessung liefern, die später als „Smoke war grün" zitiert wird.
      throw new Error(
        `Bild-Server unter ${endpoint} antwortet nicht — ${probe.grund}.\n` +
          `  Ein vollständiger Smoke braucht ihn (Punkte 2, 3 und 5–11 messen gegen den Server).\n` +
          `  Server starten — oder \`--quick\` fahren: das misst die server-freien Punkte 1 und 12.`,
      );
    }
    console.log(`Lauf: ${steps} Steps · ${size.width}×${size.height}\n`);

    // --- Szene herstellen ---------------------------------------------------
    // Ausgabe in einen eigenen Ordner lenken und createMode auf "note" stellen, damit
    // Punkt 8 die Ergebnis-Notiz überhaupt zu sehen bekommt. Vorwerte gemerkt (finally).
    // Punkte 1–11 messen den Server-Pfad; die eingebaute Engine kommt in 13–16 dran. Der Modus
    // wird deshalb hier auf „server" gestellt und im finally zurückgeschrieben (setEngine räumt
    // GPU-Sessions ab und prüft den Server neu — genau wie ein Klick im Dropdown).
    previous = await cdp.evaluate<{ createMode: string; outputFolder: string; noteFolder: string; history: unknown[]; engine: string; assetBaseUrl: string; builtinModel: string; showModelPicker: boolean; playgroundShortcutName: string }>(`
      const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
      const before = {
        createMode: p.settings.createMode,
        outputFolder: p.settings.outputFolder,
        noteFolder: p.settings.noteFolder,
        history: JSON.parse(JSON.stringify(p.settings.history)),
        engine: p.settings.engine,
        assetBaseUrl: p.settings.assetBaseUrl,
        builtinModel: p.settings.builtinModel,
        showModelPicker: p.settings.showModelPicker,
        playgroundShortcutName: p.settings.playgroundShortcutName,
      };
      p.settings.createMode = "note";
      p.settings.outputFolder = ${JSON.stringify(SMOKE_FOLDER)};
      p.settings.noteFolder = ${JSON.stringify(SMOKE_FOLDER)};
      await p.saveSettings();
      if (p.settings.engine !== "server") await p.setEngine("server");
      return before;
    `);

    createdFolder = await cdp.evaluate<boolean>(`
      const path = ${JSON.stringify(SMOKE_FOLDER)};
      if (app.vault.getAbstractFileByPath(path)) return false; // fremder Ordner — nicht anfassen
      await app.vault.createFolder(path);
      return true;
    `);
    if (!createdFolder) {
      throw new Error(
        `Der Ordner ${SMOKE_FOLDER} existiert bereits. Er wird vom Smoke angelegt UND gelöscht — ` +
          `ein vorhandener könnte fremde Dateien tragen. Bitte von Hand prüfen und entfernen.`,
      );
    }

    // Hub über den echten Command öffnen (nicht über die interne API): das ist der Weg,
    // den auch ein Mensch nimmt.
    await cdp.evaluate(`
      await app.commands.executeCommandById(${JSON.stringify(`${PLUGIN_ID}:open`)});
      return true;
    `);

    // --- 1. Der Hub öffnet sich und trägt das Generate-Panel ----------------
    const panel = await cdp.evaluate<number | null>(
      waitFor(`
        const prompts = document.querySelectorAll(".lig-panel .lig-prompt");
        return prompts.length >= 1 ? prompts.length : 0;
      `),
    );
    record("1. Hub öffnet sich mit dem Generate-Panel", panel !== null && panel >= 2, `${panel ?? 0} Prompt-Felder (Prompt + Negativ)`);

    // Punkt 2 und 3 vergleichen gegen das, was der SERVER meldet — ohne ihn haben sie
    // keinen Gegenstand. Übersprungen, nicht rot: der Prüfling ist hier nicht gefragt.
    if (expectedModel === null) {
      nichtGemessen("2. „Verbindung testen“ meldet den Modellnamen des Servers", "Bild-Server nicht erreichbar");
      nichtGemessen("3. Generate-Panel zeigt den echten Modellnamen (Bug 1d1c046)", "Bild-Server nicht erreichbar");
    } else {
      // --- 2. „Verbindung testen" meldet den Modellnamen ----------------------
      // Der echte Klick im echten Settings-Tab, nicht plugin.checkServer(): geprüft wird die
      // Kette Knopf → checkServer → Notice, nicht die Funktion allein.
      const testLabel = t("settings.server.test");
      // ⚠️ NICHT im globalen `document` suchen. Sind mehrere Obsidian-Fenster desselben Vaults
      // offen, öffnet `app.setting.open()` das Modal im AKTUELLEN Fenster der App — das muss
      // nicht das Fenster sein, an dem CDP hängt. Gemessen 2026-08-06: `app.setting.activeTab.id`
      // war korrekt "local-image-generator" und `s.win.document` enthielt das Modal, während
      // `document.querySelectorAll(".modal")` leer blieb. Das las sich als „Modal hat sich nicht
      // geöffnet" — ein Umgebungs-Artefakt, das wie ein Plugin-Defekt aussieht.
      //
      // Gegriffen wird deshalb am Tab-Container selbst (fenster-unabhängig) und, für die Notice,
      // über alle beteiligten Dokumente. Geprüft wird dadurch unverändert die echte Kette:
      // Obsidians Settings-Maschine baut den Tab, wir klicken den echten Knopf.
      // Die Herkunft einer Notice steht nicht im DOM — sie laesst sich aber aus der eigenen
      // Textvorlage ABLEITEN statt duplizieren: `t(key, SENTINEL)` gespalten am Sentinel gibt
      // genau das Praefix vor der Einsetzstelle ("Server OK — Modell: "). Das ist NICHT
      // zirkulaer: die Herkunft erkennt das Praefix, gemessen wird der Modellname dahinter.
      const SENTINEL = "\u0000";
      const serverOkPrefix = t("notice.serverOk", SENTINEL).split(SENTINEL)[0] ?? "";
      if (serverOkPrefix === "") throw new Error("notice.serverOk hat keine Einsetzstelle {0} mehr — Punkt 2 kann seine Notice nicht mehr zuordnen");
      const noticeText = await cdp.evaluate<string | null>(`
        app.setting.open();
        app.setting.openTabById(${JSON.stringify(PLUGIN_ID)});
        const docs = () => [...new Set([
          document,
          app.setting?.win?.document,
          app.setting?.activeTab?.containerEl?.ownerDocument,
        ].filter(Boolean))];
        const findButton = () => {
          const scope = app.setting?.activeTab?.containerEl ?? app.setting?.containerEl;
          if (!scope) return null;
          return [...scope.querySelectorAll("button")].find((b) => b.textContent.trim() === ${JSON.stringify(testLabel)}) ?? null;
        };
        // NICHT \`deadline\` nennen: das eingespleißte waitFor() unten deklariert denselben
        // Namen im selben Scope — beides zusammen ergibt einen SyntaxError, der als
        // "Renderer: Uncaught" ankommt. Eine Falle des String-Splicing-Entwurfs, die jeden
        // trifft, der neben einem waitFor() eine eigene Warteschleife schreibt.
        const buttonDeadline = Date.now() + 8000;
        let button = findButton();
        while (!button && Date.now() < buttonDeadline) {
          await new Promise((r) => setTimeout(r, 100));
          button = findButton();
        }
        if (!button) {
          const tab = app.setting?.activeTab?.id ?? null;
          return tab === ${JSON.stringify(PLUGIN_ID)}
            ? "(Settings-Tab offen, aber kein Knopf " + ${JSON.stringify(testLabel)} + ")"
            : "(falscher Settings-Tab aktiv: " + tab + ")";
        }
        // ACHTUNG beim Bearbeiten: dieser Block steht IN einem Template-Literal — ein Backtick
        // im Kommentar beendet es und der Fehler kommt als TS1005 an ganz anderer Stelle an.
        // Die Klasse .notice gehoert ALLEN Plugins. Die vorherige Fassung raeumte die Leiste
        // vor dem Klick leer (remove() auf jede gefundene) und nahm danach die erste Notice im
        // DOM — zwei Fehler in einer Zeile: sie loeschte FREMDE Meldungen (an einer Instanz mit
        // siebzehn offenen Fenstern ein echter Eingriff in eine andere Session) und haette eine
        // fremde Notice als eigene gelesen. Stattdessen: die vorhandenen Elemente merken und
        // danach nur betrachten, was NEU dazukam — Identitaet, nicht Text, damit eine
        // gleichlautende alte Meldung nicht als Treffer durchgeht.
        // Referenzform: koda-agent/scripts/gui-smoke.ts (e907f4c, Fremdzaehler + pop() +
        // Titelpruefung statt "nimm das erste Element").
        const vorher = new Set();
        for (const d of docs()) for (const n of d.querySelectorAll(".notice")) vorher.add(n);
        button.click();
        ${waitFor(
          `
          const neu = [], fremde = [];
          for (const d of docs()) for (const n of d.querySelectorAll(".notice")) {
            if (vorher.has(n)) continue;
            const text = n.textContent.trim();
            (text.startsWith(${JSON.stringify(serverOkPrefix)}) || text === ${JSON.stringify(t("notice.serverFail"))} ? neu : fremde).push(text);
          }
          return neu.length > 0 ? JSON.stringify({ meine: neu, fremde }) : 0;
        `,
          15_000,
        )}
      `);
      const gemeldet: { meine: string[]; fremde: string[] } =
        noticeText === null ? { meine: [], fremde: [] } : (JSON.parse(noticeText) as { meine: string[]; fremde: string[] });
      const meine = gemeldet.meine[0] ?? null;
      const fremdHinweis = gemeldet.fremde.length > 0 ? ` · ${gemeldet.fremde.length} fremde Notice(s) ignoriert: ${JSON.stringify(gemeldet.fremde)}` : "";
      record(
        "2. „Verbindung testen“ meldet den Modellnamen des Servers",
        meine !== null && meine.includes(expectedModel),
        (meine === null ? "keine eigene Notice erschienen" : meine) + fremdHinweis,
      );
      await schliesseEinstellungen(cdp);

      // --- 3. DER BEFUND: das Generate-Panel zeigt den echten Modellnamen -----
      // Regression zu `1d1c046`: parseOptionsModel las nur `sd_model_checkpoint`, Draw Things
      // meldet `model` → modelName blieb null → hier stand der Platzhalter „(in der
      // Server-App gewählt)". Verglichen wird gegen das, was der SERVER sagt (Orakel oben).
      const modelInfo = await cdp.evaluate<string | null>(
        waitFor(`
          const el = document.querySelector(".lig-model-info");
          return el && el.textContent.trim() !== "" ? el.textContent.trim() : 0;
        `),
      );
      record(
        "3. Generate-Panel zeigt den echten Modellnamen (Bug 1d1c046)",
        modelInfo === t("generate.modelInfo", expectedModel),
        modelInfo === null
          ? "Modellzeile leer"
          : modelInfo === t("generate.modelInApp")
            ? `Platzhalter statt Name — erwartet „${expectedModel}"`
            : modelInfo,
      );
    }

    // --- Rezept in die echten Felder schreiben ------------------------------
    // Über DOM + `input`-Event, nicht über den Plugin-State: nur so laufen dieselben
    // Listener wie bei einem Menschen (setPrompt → refresh → generateEnabled).
    const seedUsed = await cdp.evaluate<number>(`
      const fire = (el, type) => el.dispatchEvent(new Event(type, { bubbles: true }));
      const prompt = document.querySelector(".lig-prompt:not(.lig-negative)");
      prompt.value = ${JSON.stringify(SMOKE_PROMPT)};
      fire(prompt, "input");
      const stepsEl = document.querySelector(".lig-steps");
      stepsEl.value = ${JSON.stringify(String(steps))};
      fire(stepsEl, "input");
      const sizeEl = document.querySelector(".lig-size");
      sizeEl.value = ${JSON.stringify(`${size.width}x${size.height}`)};
      fire(sizeEl, "change");
      // Seed frisch würfeln — über den echten Würfel-Knopf. Ohne das prüft Punkt 4 sich
      // selbst kaputt: hält das Plugin noch das Bild eines vorigen Laufs und ist unser
      // Rezept zeichengleich, sperrt \`recipeUnchanged\` den Generate-Knopf VÖLLIG ZU RECHT
      // (ein Klick ergäbe byte-identisch dasselbe Bild). Gemessen 2026-08-06 als Falsch-Rot.
      // Ein Prüfpunkt muss seine Voraussetzung herstellen, nicht auf sie hoffen.
      const seedEl = document.querySelector(".lig-seed");
      const dice = seedEl.parentElement.querySelector("button.clickable-icon");
      if (dice) dice.click();
      return Number(seedEl.value);
    `);

    // --- 4. Generate ist bedienbar ------------------------------------------
    const generateReady = await cdp.evaluate<{ found: boolean; enabled: boolean }>(`
      const b = document.querySelector(".lig-generate");
      return { found: !!b, enabled: !!b && !b.disabled };
    `);
    // Auch dieser Punkt hängt am Server, wenn auch nur mittelbar: `generateEnabled` verlangt
    // `server.kind === "ok"` (src/core/viewmodel.ts). Ohne erreichbaren Server ist der Knopf
    // ZURECHT gesperrt — ihn dann rot zu melden, hiesse dem Plugin vorzuwerfen, dass es die
    // fehlende Umgebung korrekt abbildet. Beim ersten Lauf mit dem Guard genau so passiert.
    if (expectedModel === null) {
      nichtGemessen(
        "4. „Generieren“ ist mit gesetztem Prompt bedienbar",
        "Bild-Server nicht erreichbar — ohne Verbindung ist der Knopf zurecht gesperrt",
      );
    } else {
      record(
        "4. „Generieren“ ist mit gesetztem Prompt bedienbar",
        generateReady.found && generateReady.enabled,
        generateReady.found
          ? generateReady.enabled
            ? `Seed ${seedUsed}`
            : "Knopf ist gesperrt"
          : "Knopf nicht gefunden",
      );
    }

    // --- 12. Die Einstellungen sind über die Settings-SUCHE auffindbar -------
    // Trägt die Nummer 12 und läuft trotzdem hier: er braucht keine Generierung, gehört
    // also in den --quick-Teil, aber eine Umnummerierung von 5–11 würde die Befund-
    // Rückverweise in docs/SMOKE.md („Punkt 4 war ein Falsch-Rot", „Punkt 3 und 8")
    // stillschweigend auf andere Prüfungen zeigen lassen. Nummern sind hier Namen, keine
    // Reihenfolge.
    //
    // Was hier misslingen kann und sonst NICHTS meldet: Der Store-Linter prüft nur, DASS
    // getSettingDefinitions() existiert — nicht, ob die Zeilen beim Nutzer in der Suche
    // ankommen. Genau das war der Befund, der 0.5.0 auf „Satisfactory" hielt.
    //
    // Die Erwartung kommt aus der Definition selbst, nicht aus einer Literal-Liste: sonst
    // misst der Prüfpunkt beim nächsten Umbenennen oder in einer anderen UI-Sprache am
    // eigenen Gedächtnis vorbei. (Beim Bau dieses Punktes zweimal genau so danebengegriffen:
    // gesucht wurde „Ausgabeordner", die Zeile heißt „Bilderordner" — das las sich zwei
    // Runden lang wie ein Produktdefekt.) Unsichtbare Zeilen (visible-Prädikat, z. B. der
    // Legacy-Cache-Aufräumer ohne Alt-Gewichte) sind ausgenommen — sie SOLLEN nicht auftauchen.
    // `skip` und `befund` sind bewusst zwei Felder, keine zwei Texte in einem: fehlt die
    // Settings-SUCHE (Obsidian < 1.13), konnte nicht gemessen werden — fehlt dagegen
    // `getSettingDefinitions()`, IST das der Befund, den 0.5.0 auf „Satisfactory" hielt.
    // Ihn als „übersprungen" zu führen hiesse, den gesuchten Defekt als Nichtmessung zu
    // verbuchen: die Gegenprobe (Migration zurückgebaut) liefe dann durch, ohne rot zu werden.
    //
    // ⚠️ EIN evaluate pro SUCHE, nicht eine Schleife IM Renderer (Reparatur 2026-09-05).
    // Die frühere Fassung fuhr alle Suchen in einem einzigen `Runtime.evaluate` — und dessen
    // Laufzeit wächst linear mit der Zahl SICHTBARER Settings-Zeilen. Sobald BEIDE eingebauten
    // Modelle im Cache liegen, kommen zwei bedingte Zeilen dazu („Modell", „Modellwahl im
    // Panel anzeigen"); aus 8 Suchen wurden 10, und der Aufruf riss `Cdp.send`s 30-s-Grenze
    // mit `Zeitüberschreitung: Runtime.evaluate` — der Lauf brach nach Punkt 4 ab, ohne dass
    // irgendetwas am Plugin defekt war. Es ist derselbe Fehlermodus wie beim alten `waitFor`
    // (AGENTS: **Mutation und Wartephase trennen**): eine Wartezeit im Renderer ist unsichtbar,
    // bis genug davon zusammenkommt. Die Node-seitige Schleife hält jeden einzelnen Aufruf bei
    // rund zwei Sekunden, egal wie viele Zeilen der Tab hat.
    const NAME_12 = "12. Die Einstellungen erscheinen in Obsidians Settings-Suche";
    const vorbereitung = await cdp.evaluate<{ befund?: string; skip?: string; namen: string[] }>(`
      const tab = (app.setting.pluginTabs ?? []).find((t) => t.id === ${JSON.stringify(PLUGIN_ID)});
      if (!tab) return { befund: "kein Settings-Tab registriert", namen: [] };
      // NICHT \`typeof tab.getSettingDefinitions === "function"\` prüfen: Obsidian 1.13 bringt
      // die Methode in PluginSettingTab selbst mit, der Ausdruck ist also IMMER wahr und der
      // Guard tot. Gemessen 2026-08-14 an der Gegenprobe: nach dem Rückbau der Migration hiess
      // die eigene Methode anders — und \`typeof tab.getSettingDefinitions\` blieb "function".
      // Gefragt ist, ob das PLUGIN sie definiert; das steht auf dem Prototyp seiner Klasse.
      if (!Object.prototype.hasOwnProperty.call(Object.getPrototypeOf(tab), "getSettingDefinitions")) {
        return { befund: "das Plugin definiert getSettingDefinitions() nicht — es erbt nur Obsidians Vorgabe (der Store-Befund von 0.5.0)", namen: [] };
      }
      const sichtbar = (d) => {
        const v = d.visible;
        return v === undefined || v === true || (typeof v === "function" && v());
      };
      const namen = tab.getSettingDefinitions()
        .filter(sichtbar)
        .flatMap((d) => (d.type === "group" || d.type === "list" ? (d.items ?? []) : [d]))
        .filter(sichtbar)
        .map((d) => d.name)
        .filter((n) => typeof n === "string" && n.length > 0);

      app.setting.open();
      app.setting.openTabById(${JSON.stringify(PLUGIN_ID)});
      await new Promise((r) => setTimeout(r, 500));

      // Am Tab-Container greifen, nicht am globalen document: bei mehreren Vault-Fenstern
      // hängt das Settings-Modal in einem EIGENEN Fenster (Falle (4) in docs/SMOKE.md).
      const doc = app.setting.activeTab?.containerEl?.ownerDocument ?? document;
      if (!doc.querySelector(".setting-search-container input")) {
        return { skip: "keine Settings-Suche in dieser Obsidian-Version", namen };
      }
      return { namen };
    `);
    if (vorbereitung.skip !== undefined) await schliesseEinstellungen(cdp);

    // Eine Suche = ein Aufruf. Der Renderer-Teil ist bewusst wortgleich zur alten Fassung
    // (nativer value-Setter, weil eine direkte .value-Zuweisung Obsidians Eingabe-Beobachter
    // nicht bemerkt) — nur die Schleife ist herausgezogen.
    const suche = async (q: string): Promise<boolean> =>
      (await cdp.evaluate<boolean>(`
        const doc = app.setting.activeTab?.containerEl?.ownerDocument ?? document;
        const win = doc.defaultView;
        const input = doc.querySelector(".setting-search-container input");
        if (!input) return false;
        const setter = Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, "value").set;
        setter.call(input, "");
        input.dispatchEvent(new Event("input", { bubbles: true }));
        await new Promise((r) => setTimeout(r, 150));
        setter.call(input, ${JSON.stringify(q)});
        input.dispatchEvent(new Event("input", { bubbles: true }));
        await new Promise((r) => setTimeout(r, 600));
        const box = doc.querySelector(".setting-search-results");
        return !!box && box.textContent.includes(${JSON.stringify(q)});
      `)) === true;

    const searchable: { skip?: string; befund?: string; gesucht: string[]; gefunden: string[]; fehlend: string[]; negativkontrolle: boolean } =
      vorbereitung.befund !== undefined || vorbereitung.skip !== undefined
        ? { ...vorbereitung, gesucht: vorbereitung.namen, gefunden: [], fehlend: [], negativkontrolle: false }
        : await (async () => {
            const gefunden: string[] = [];
            const fehlend: string[] = [];
            for (const n of vorbereitung.namen) ((await suche(n)) ? gefunden : fehlend).push(n);
            // Gegenprobe: findet die Suche ALLES, beweist ein Treffer nichts.
            const negativkontrolle = !(await suche("zzz-gibt-es-nicht-zzz"));
            await cdp
              .evaluate(`
                const doc = app.setting.activeTab?.containerEl?.ownerDocument ?? document;
                const input = doc.querySelector(".setting-search-container input");
                if (input) {
                  const setter = Object.getOwnPropertyDescriptor(doc.defaultView.HTMLInputElement.prototype, "value").set;
                  setter.call(input, "");
                  input.dispatchEvent(new Event("input", { bubbles: true }));
                }
                return true;
              `)
              .catch(() => undefined);
            await schliesseEinstellungen(cdp);
            return { gesucht: vorbereitung.namen, gefunden, fehlend, negativkontrolle };
          })();
    if (searchable.skip) {
      nichtGemessen(NAME_12, searchable.skip);
    } else if (searchable.befund) {
      record(NAME_12, false, searchable.befund);
    } else {
      record(
        NAME_12,
        searchable.fehlend.length === 0 && searchable.negativkontrolle && searchable.gesucht.length > 0,
        searchable.gesucht.length === 0
          ? "getSettingDefinitions() liefert keine Zeilen — nichts, was in der Suche stehen könnte"
          : searchable.fehlend.length > 0
            ? `nicht gefunden: ${searchable.fehlend.join(", ")}`
            : !searchable.negativkontrolle
              ? "Gegenprobe fiel durch — die Suche liefert auf jede Eingabe Treffer"
              : `${searchable.gefunden.length}/${searchable.gesucht.length} Zeilen gefunden`,
      );
    }

    // Die Punkte 5–11 brauchen eine echte Generierung. Auf einem FLUX.2-Server kostet
    // das auch bei 4 Steps rund neun Minuten pro Bild — zweimal im Lauf. --quick lässt
    // sie aus und prüft nur die UI-Verdrahtung (1–4 und 12): der Modus für die Schleife
    // während einer UI-Änderung. Ein Freigabe-Smoke läuft IMMER vollständig.
    if (quick) {
      console.log("\n(--quick: Punkte 5–11 übersprungen — sie brauchen eine echte Generierung)");
      for (const n of PUNKTE.filter((n) => /^(5|6|7|8|9|10|11)\. /.test(n))) skip(n, "--quick: keine Generierung");
    } else {
      // --- 5. Der Lauf startet sichtbar ---------------------------------------
      const readyText = t("status.ready");
      // Stand des Bildes VOR dem Klick: Punkt 7 muss ein NEUES Bild sehen, nicht das aus dem
      // vorigen Lauf, das die Karte noch zeigt, wenn das Plugin zwischen zwei Läufen nicht neu
      // geladen wurde. Gemessen 2026-08-19: ohne diesen Vergleich war 7 sofort grün, 8 las die
      // Notiz des alten Bildes (model: sd-turbo statt des Mock-Servers) und 10 klickte in eine
      // Historie, in der der neue Lauf noch gar nicht angekommen war — dieselbe Falle wie beim
      // Aufnahme-Rezept am 2026-08-17 („ist ein Bild da" ≠ „ist ein NEUES Bild da").
      const imageBefore = await cdp.evaluate<string>(`const img = document.querySelector(".lig-image"); return img ? String(img.src.length) + ":" + img.src.slice(-48) : "";`);
      const started = await cdp.evaluate<string | null>(`
        document.querySelector(".lig-generate").click();
        ${waitFor(
          `
          const el = document.querySelector(".lig-status-text");
          const text = el ? el.textContent.trim() : "";
          return text !== "" && text !== ${JSON.stringify(readyText)} ? text : 0;
        `,
          15_000,
        )}
      `);
      record(
        "5. Der Klick auf „Generieren“ startet einen sichtbaren Lauf",
        started !== null && !istFehler(started),
        started === null
          ? `Statuszeile blieb auf „${readyText}"`
          : istFehler(started)
            ? `kein Lauf — der Server lehnte sofort ab: „${started}"`
            : started,
      );

      // --- 6. Die Statuszeile lebt während des Laufs --------------------------
      // Draw Things kennt /sdapi/v1/progress nicht (404) → der Sekundenzähler ist dort der
      // Normalfall, nicht die Ausnahme. Geprüft wird, dass sich die Zeile überhaupt bewegt:
      // eine eingefrorene Statuszeile ist von einem Hänger nicht zu unterscheiden.
      const firstStatus = started ?? "";
      const movedStatus = await warteBis(
        () => cdp.evaluate<string>(`const el = document.querySelector(".lig-status-text"); return el ? el.textContent.trim() : "";`),
        (text) => text !== firstStatus && text !== "",
        30_000,
        "warte auf Bewegung in der Statuszeile",
        { intervalMs: 1500 },
      );
      record(
        "6. Die Statuszeile bewegt sich während des Laufs",
        movedStatus !== null,
        movedStatus === null ? `blieb auf „${firstStatus}"` : `„${firstStatus}" → „${movedStatus}"`,
      );

      // --- 7. Das Bild kommt an ------------------------------------------------
      const image = await warteBis(
        () =>
          cdp.evaluate<{ visible: boolean; length: number; status: string; sig: string }>(`
            const card = document.querySelector(".lig-card");
            const img = document.querySelector(".lig-image");
            const status = document.querySelector(".lig-status-text");
            return {
              visible: !!card && getComputedStyle(card).display !== "none",
              length: img && img.src.startsWith("data:image/png") ? img.src.length : 0,
              status: status ? status.textContent.trim() : "",
              sig: img ? String(img.src.length) + ":" + img.src.slice(-48) : "",
            };
          `),
        // Zwei Ausgänge, nicht einer: das Bild ODER ein gemeldeter Fehlschlag. Ohne den
        // zweiten sitzt der Prüfpunkt die volle Frist ab, obwohl das Ergebnis nach Sekunden
        // feststeht — am 2026-08-17 zwanzig Minuten lang, während „Fehler: txt2img HTTP 422"
        // sichtbar in der Statuszeile stand. Die Wartezeit war nicht das Schlimmste daran:
        // „kein Bild innerhalb der Frist" liest sich wie ein langsamer Server und verschweigt,
        // dass der Prüfling den Grund die ganze Zeit angezeigt hat.
        (r) => (r.visible && r.length > 5000 && r.sig !== imageBefore) || istFehler(r.status),
        generateTimeoutMs,
        "warte auf das Bild",
      );
      const laufFehler = image !== null && istFehler(image.status) ? image.status : null;
      record(
        "7. Die Generierung liefert ein Bild in die Karte",
        image !== null && laufFehler === null,
        laufFehler !== null
          ? `Lauf gescheitert, gemeldet vom Plugin: „${laufFehler}"`
          : image === null
            ? "kein Bild innerhalb der Frist (und kein gemeldeter Fehler — der Lauf hängt)"
            : `${Math.round(image.length / 1024)} KB Data-URL`,
      );
      if (image === null || laufFehler !== null) {
        throw new Error(
          laufFehler !== null
            ? `Ohne Bild sind die Punkte 8–10 gegenstandslos. Das Plugin meldet: „${laufFehler}" — ` +
              "das ist ein Zustand des Servers, nicht des Prüflings."
            : "Ohne Bild sind die Punkte 8–10 gegenstandslos — Abbruch.",
        );
      }

      // --- 8. DIE NUTZLAST DES BUGS: die Ergebnis-Notiz ------------------------
      // `1d1c046` schrieb `model: unknown` ins Frontmatter JEDER Notiz — also genau in das
      // Feld, das ein Rezept reproduzierbar machen soll. Hier wird das Produkt gelesen,
      // nicht der Zustand: die Datei, die im Vault landet.
      const createLabel = t("generate.button.create");
      await cdp.evaluate(`
        const button = [...document.querySelectorAll(".lig-actions button")]
          .find((b) => b.textContent.trim() === ${JSON.stringify(createLabel)});
        if (!button) throw new Error("Knopf nicht gefunden: " + ${JSON.stringify(createLabel)});
        button.click();
        return true;
      `);
      const note = await warteBis(
        () =>
          cdp.evaluate<{ path: string; body: string } | null>(`
            const file = app.vault.getFiles().find((f) => f.path.startsWith(${JSON.stringify(`${SMOKE_FOLDER}/`)}) && f.extension === "md");
            if (!file) return null;
            return { path: file.path, body: await app.vault.cachedRead(file) };
          `),
        (r) => r !== null,
        60_000,
        "warte auf die Ergebnis-Notiz",
        { intervalMs: 1000 },
      );
      const modelLine = note?.body.match(/^model:\s*(.+)$/m)?.[1]?.trim() ?? null;
      record(
        "8. Die Ergebnis-Notiz trägt den echten Modellnamen im Frontmatter",
        modelLine === expectedModel,
        note === null
          ? "keine Notiz angelegt"
          : modelLine === null
            ? "kein `model:`-Feld im Frontmatter"
            : `model: ${modelLine}`,
      );

      const imageEmbedded = note !== null && /!\[\[.+\.png\]\]/.test(note.body);
      record(
        "9. Die Ergebnis-Notiz bettet das Bild ein",
        imageEmbedded,
        note === null ? "keine Notiz" : imageEmbedded ? note.path : "kein PNG-Embed gefunden",
      );

      // --- 10. Die Historie stellt das Rezept wieder her -----------------------
      // Jays 0.2-Befund: „Historie merkt sich nur den Prompt" — seit 0.3 soll ein Klick das
      // ganze Rezept zurückholen. Geprüft wird der Effekt in den Feldern, nicht der State.
      // Der Tab-Knopf trägt `data-tab` (Kit-Hub, buildHubInto) — daran greifen statt am übersetzten Label:
      // ein Selektor, der die Sprache des Wirts nicht kennen muss, kann an ihr auch nicht
      // scheitern. Beide Panels sind immer gemountet; der Klick löst zusätzlich onShow() aus,
      // das die Liste neu rendert — genau der Pfad, den ein Mensch nimmt.
      const restored = await cdp.evaluate<{ rows: number; prompt: string; seed: number } | null>(`
        const historyTab = document.querySelector('.okit-hub-tab[data-tab="history"]');
        if (!historyTab) return null;
        // Erst auf „generate", dann auf „history" — der Wechsel muss ECHT sein. Der Kit-Hub
        // steigt bei setTab(aktueller Tab) sofort aus ("if (id === navState) return"), es gibt
        // also kein onShow() und damit kein render(). Der aktive Tab überlebt im Workspace-State:
        // ab dem zweiten Lauf stand er schon auf „history", und die Liste zeigte den Stand VOR
        // dem Lauf, während der neue Eintrag längst im State lag. Gemessen 2026-08-21 — der
        // Prüfpunkt war dadurch flaky (Lauf 2 grün, Lauf 3 rot, ohne Codeänderung dazwischen).
        document.querySelector('.okit-hub-tab[data-tab="generate"]').click();
        await new Promise((r) => setTimeout(r, 250));
        historyTab.click();
        await new Promise((r) => setTimeout(r, 400));
        const rows = document.querySelectorAll(".lig-hist-row, .lig-hist-var");
        if (rows.length === 0) return { rows: 0, prompt: "", seed: 0 };
        // Felder verstellen, damit ein Wiederherstellen messbar ist statt zufällig gleich:
        // sonst wäre der Prüfpunkt auch dann grün, wenn restoreRecipe gar nichts täte.
        const promptEl = document.querySelector(".lig-prompt:not(.lig-negative)");
        promptEl.value = "";
        promptEl.dispatchEvent(new Event("input", { bubbles: true }));
        rows[0].click();
        await new Promise((r) => setTimeout(r, 400));
        return {
          rows: rows.length,
          prompt: document.querySelector(".lig-prompt:not(.lig-negative)").value,
          seed: Number(document.querySelector(".lig-seed").value),
        };
      `);
      record(
        "10. Ein Klick in der Historie stellt Prompt UND Seed wieder her",
        restored !== null && restored.prompt === SMOKE_PROMPT && restored.seed === seedUsed,
        restored === null
          ? "History-Reiter nicht gefunden (Selektor .okit-hub-tab[data-tab=\"history\"]) — laeuft der deployte Stand?"
          : restored.rows === 0
          ? "keine Historien-Zeile vorhanden"
          : `Prompt ${restored.prompt === SMOKE_PROMPT ? "✓" : "✗"} · Seed ${restored.seed}${restored.seed === seedUsed ? " ✓" : ` ✗ (erwartet ${seedUsed})`}`,
      );

      // --- 11. Reroll würfelt und startet -------------------------------------
      const rerollLabel = t("generate.button.reroll");
      const reroll = await cdp.evaluate<{ found: boolean; seedBefore: number; seedAfter: number; status: string }>(`
        const button = [...document.querySelectorAll(".lig-actions button")]
          .find((b) => b.textContent.trim() === ${JSON.stringify(rerollLabel)});
        const seedEl = document.querySelector(".lig-seed");
        const seedBefore = Number(seedEl.value);
        if (!button) return { found: false, seedBefore, seedAfter: seedBefore, status: "" };
        button.click();
        await new Promise((r) => setTimeout(r, 1200));
        const status = document.querySelector(".lig-status-text");
        return {
          found: true,
          seedBefore,
          seedAfter: Number(seedEl.value),
          status: status ? status.textContent.trim() : "",
        };
      `);
      record(
        "11. „Reroll“ würfelt einen neuen Seed und startet einen Lauf",
        reroll.found && reroll.seedAfter !== reroll.seedBefore && reroll.status !== readyText && reroll.status !== "",
        !reroll.found
          ? `Knopf nicht gefunden: ${rerollLabel}`
          : `Seed ${reroll.seedBefore} → ${reroll.seedAfter} · Status „${reroll.status}"`,
      );

      // Den zweiten Lauf auslaufen lassen, BEVOR das finally die Historie zurückschreibt —
      // sonst schiebt er seinen Eintrag nach der Wiederherstellung nach und der Smoke
      // hinterlässt genau das, was er aufräumen wollte.
      console.log("    … warte auf das Ende des Reroll-Laufs (Aufräum-Voraussetzung)");
      const settled = await warteBis(
        () => cdp.evaluate<string>(`const el = document.querySelector(".lig-status-text"); return el ? el.textContent.trim() : "";`),
        (text) => text === readyText || text.startsWith(t("status.error", "").trim()),
        generateTimeoutMs,
        "warte auf Lauf-Ende",
      );
      if (settled === null) {
        console.log("    ⚠️ Der Reroll-Lauf war nach der Frist noch aktiv — die Historie kann einen Extra-Eintrag behalten.");
      }
    }

    // --- 13–16, 20–25. Die eingebaute Engine + die zweite Modellstufe (Spec 0.6/0.9) ---------
    // Nur mit --builtin und nur gegen einen erreichbaren lokalen Asset-Server: der Block löscht
    // die Modell-Dateien aus dem Plugin-Cache und lädt sie neu (2,5 GB, Punkt 21 im ungünstigen
    // Fall zusätzlich 6,4 GB SDXL-Turbo, Punkt 25 baut zusätzlich eine echte SDXL-Turbo-Session
    // und generiert damit) — gegen das HF-Repo wäre das ein Missbrauch der Leitung, gegen den
    // lokalen Server dauert es Sekunden bis wenige Minuten.
    const NAME_26 = "26. builtin-img2img (SD-Turbo): das Ergebnis bleibt nah an der Vorlage — str 1.0 entfernt sich";
    const NAME_27 = "27. builtin-img2img (SDXL-Turbo): fp32-Encoder-Wächter — nah an der Vorlage, Inhalt echt";
    const ZWEITE_STUFE = [
      "20. Modellwechsel im Settings-Tab ändert die Download-Zeile",
      "21. Panel-Modell-Picker zeigt sich erst ab zwei geladenen Modellen",
      "22. Die Größen-Zeile folgt dem gewählten Modell",
      "23. Abbruch am Bestätigungsdialog lädt kein Byte",
      "25. SDXL-Turbo liefert ein Bild mit echtem Inhalt, nicht Schwarz/uniform (VAE-fp16-Wächter)",
      NAME_26,
      NAME_27,
    ];
    // Flag abgewaehlt = „nicht angefordert", also uebersprungen — und zwar JEDER builtin-Punkt
    // einzeln: bis 2026-10-12 standen hier nur drei (24, 28, 18d), die anderen dreizehn
    // (13–16, 20–23, 25–27, 29, 30) tauchten in keiner Zeile und keiner Zahl auf.
    const BUILTIN_PUNKTE = PUNKTE.filter((n) => /^(13|14|15|16|18d|20|21|22|23|24|25|26|27|28|29|30)\. /.test(n));
    if (!builtin) {
      console.log("\n(ohne --builtin: Punkte 13–16, 18d, 20–30 übersprungen — sie brauchen den lokalen Asset-Server)");
      // 18d haengt am geprueften Zustand „not-downloaded", den nur Punkt 13 herstellt — ohne
      // ihn koennte der Punkt nur eine unbekannte Cache-Lage messen.
      for (const n of BUILTIN_PUNKTE) skip(n, "ohne --builtin nicht angefordert");
    } else if (quick) {
      console.log("\n(--quick: Punkte 13–16, 18d, 20–27 übersprungen — sie brauchen Download und/oder Generierung)");
      for (const n of BUILTIN_PUNKTE) skip(n, "--quick: keine Generierung");
    } else {
      const assetsUp = await fetch(`${assetsBase.replace(/\/+$/, "")}/sd-turbo/tokenizer/vocab.json`, { method: "HEAD", signal: AbortSignal.timeout(3000) })
        .then((r) => r.status === 200)
        .catch(() => false);
      if (!assetsUp) {
        for (const n of [
          "13. Engine auf „Eingebaut“ — Panel zeigt den Modellzustand",
          "14. Download über den Panel-Knopf endet auf „bereit“",
          "15. Die eingebaute Engine liefert ein Bild und eine Notiz mit model: sd-turbo",
          "16. Zurück auf „Server“ bringt die Regler zurück",
          NAME_18D,
          "24. SD-Turbo liefert ein Bild mit echtem Inhalt, nicht Schwarz/uniform",
          NAME_28,
          NAME_29,
          NAME_30,
          ...ZWEITE_STUFE,
        ])
          nichtGemessen(n, `Asset-Server unter ${assetsBase} antwortet nicht (npm run smoke:assets)`);
      } else {
        await runBuiltinChecks(cdp, assetsBase, generateTimeoutMs);
        await runModelStageChecks(cdp, assetsBase, generateTimeoutMs);
        await runSdxlContentCheck(cdp, generateTimeoutMs);
        await runBuiltinImg2ImgCheck(cdp, "sd-turbo", NAME_26, { nah: 35, fern: 40 }, generateTimeoutMs);
        // nah-Schwelle am Live-Lauf kalibriert (Spec §7): gemessen 9.1 (str 0.25) vs. 46.5
        // (Mutations-Gegenprobe) — die provisorische 45 war nur mit ~3 % Marge rot. 28 haelt
        // dieselbe relative Luft wie SD-Turbo (9.1→28 ≈ Faktor 3, wie SD-Turbos 10.0→35).
        await runBuiltinImg2ImgCheck(cdp, "sdxl-turbo", NAME_27, { nah: 28, fern: 30 }, generateTimeoutMs);
      }
    }

    // --- 17. Modusabhängige Regler, gerendert gemessen ------------------------
    // Bewusst ausserhalb der --builtin/--quick-Bedingung: der Punkt wechselt nur den Modus und
    // liest `getComputedStyle` — kein Download, kein Asset-Server, keine Generierung. Er läuft
    // damit in jedem Lauf, auch im schnellen.
    await runControlVisibilityCheck(cdp);

    // --- 40. Groessenliste, gerendert gemessen ------------------------------
    // Ebenfalls ausserhalb der --builtin/--quick-Bedingung: er wechselt nur den Modus und
    // liest Optionen — kein Download, kein Server, keine Generierung.
    await runSizeListCheck(cdp);

    // --- 18. Die Provider-API am laufenden Obsidian --------------------------
    // Bewusst ausserhalb der --builtin/--quick-Bedingung: 18a–18d brauchen weder Server
    // noch Assets, nur die registrierte Plugin-Instanz. 18e braucht den Server sehr wohl —
    // die Erreichbarkeit wird deshalb durchgereicht, nicht dort neu erhoben (dieselbe
    // Quelle wie fuer 2/3/4, ein Guard-Begriff im ganzen Treiber).
    await runApiCheck(cdp, endpoint, probe.reachable);

    // --- 19. img2img am laufenden Wirt ---------------------------------------
    // Braucht den Server-Modus (die eingebaute Engine kann kein img2img) UND einen
    // antwortenden Endpunkt — beides, nicht nur das erste.
    await runImg2ImgCheck(cdp, generateTimeoutMs, probe.reachable, endpoint);

    // --- 48. Ausschnitt-Wahl der Vorlage (Welle 24, Teil C) ------------------
    await runCropCheck(cdp, generateTimeoutMs, probe.reachable, endpoint);

    // --- 51. Vorlage mit abweichenden Maßen am echten Server (Welle 36) ------
    await runVorlagenMasseCheck(cdp, generateTimeoutMs, probe.reachable, endpoint, flag("echter-server"));

    // --- 49/50. Regler-Zeilen im schmalen Panel (Welle 26) -------------------
    // Kein Server, kein Download: nur Server-Modus, eine Vorlage und `getBoundingClientRect`.
    await runSliderLayoutCheck(cdp);

    // --- 35–38. ComfyUI-Backend (Task 10) ------------------------------------
    // Eigener Mock (scripts/mock-comfy.mjs, `npm run smoke:comfy`), eigener Zustand — die
    // Funktion stellt Endpunkt/Workflow/Modus selbst her und setzt sie im finally zurueck.
    await runComfyChecks(cdp, comfyEndpoint, generateTimeoutMs);

    // --- 41. Hilfe-Zeile in den Settings -------------------------------------
    await runHelpRowCheck(cdp);

    // --- 42–44. Image-Playground-Backend (Welle 13) --------------------------
    // Ausserhalb der --builtin/--quick-Bedingung wie 18a-d: kein Server, kein Download,
    // kein Netzweg — nur Modus-Wechsel, Settings-DOM und Statuszeile.
    await runPlaygroundChecks(cdp);

    // --- 45. Endpunkt-Sektion mit Fake-Manager (Welle 20) ---------------------
    await runEndpointSourceCheck(cdp);

    // --- 60. Escape im echten Auswahldialog -----------------------------------
    await runPickCancelCheck(cdp);

    // --- 61–68. Welle 50 -------------------------------------------------------
    cdp = await runW50Checks(cdp, port, vault, comfyEndpoint, endpoint);
  } finally {
    // Aufräumen darf nie am Ergebnis hängen: auch ein abgebrochener Lauf gibt den Vault
    // so zurück, wie er ihn vorgefunden hat.
    await zustand.schliesse();
    if (istAbgebrochen()) return;
    cdp.close();
  }

  if (herkunftsWarnung !== null) {
    console.log("⚠️  Herkunft des gemessenen Builds UNGEPRUEFT — s. Warnung oben. Der Lauf belegt den Repo-Stand nicht.");
  }
  bilanz.abschluss();
}

runDriver(main);
