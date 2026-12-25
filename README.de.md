# Local Image Generator

Bilder in Obsidian erzeugen — auf dem eigenen Rechner mit der eingebauten Engine oder deinem Server, oder über Apples Image Playground. Vier Wege, wählbar in den Einstellungen:

- **Eingebaut (Standard):** ein Modell rechnet **auf deiner GPU in Obsidian** per WebGPU — wählbar in den Einstellungen. **SD-Turbo** (≈ 2,6 GB, 512×512) ist die Vorgabe; **SDXL-Turbo** (≈ 7,1 GB, bis 1024×1024, schärfere Bilder) ist ein optionales zweites Modell, auf das du selbst umstellst. Nichts zu installieren: **Modell herunterladen** klicken (per Prüfsumme geprüft, außerhalb des Vaults abgelegt), dann Prompt eingeben und Generieren.
- **Server:** ein lokaler Bild-Server, den du selbst betreibst — [Draw Things](https://drawthings.ai/), [AUTOMATIC1111](https://github.com/AUTOMATIC1111/stable-diffusion-webui), [Forge](https://github.com/lllyasviel/stable-diffusion-webui-forge) oder [SD.Next](https://github.com/vladmandic/sdnext) über deren gemeinsame, A1111-kompatible HTTP-API — mit den Modellen, die er geladen hat, und allen Reglern (Negativ-Prompt, Guidance, Größen).
- **ComfyUI:** zeigt auf deinen eigenen laufenden ComfyUI-Server und einen Vault-Ordner mit Workflows, die du im API-Format exportiert hast. Das Plugin erkennt an jedem Graphen, zu welcher von sieben Aufgaben er gehört (*Erzeugen · Bearbeiten · Variante · Skizze · Maske · Referenzen · Hochskalieren*, siehe [ComfyUI-Aufgaben](#comfyui-aufgaben)), und im Panel wechselst du zwischen den Aufgaben und zwischen deinen Workflows, ohne die Einstellungen zu öffnen. Vor jedem Lauf setzt es Prompt, Seed und Schrittzahl in den Workflow ein, dazu Größe, Änderungsstärke und Negativ-Prompt, wo die Aufgabe sie kennt, und lässt alles andere (Sampler, Scheduler, CFG, LoRAs, Upscaler) so, wie du es gebaut hast. Eine Aufgabe, die von einem Bild ausgeht, lädt es hoch, und die Notiz hält die Größe fest, die tatsächlich herauskam. Die Statuszeile zeigt einen Prozentwert, wenn dein ComfyUI eine WebSocket-Verbindung aus Obsidian annimmt (ComfyUI 0.37 mit `--enable-cors-header app://obsidian.md` tut das); sonst zählt sie Sekunden. Einen CFG-Regler gibt es in diesem Modus nicht.
- **Image Playground (mobil):** der Modus für das Handy — die anderen drei sind für Desktop-Obsidian gebaut (GPU oder erreichbarer Server) und auf dem Telefon nicht getestet. Er läuft über Apples Image Playground per einem einmalig installierten Kurzbefehl (siehe [Image Playground einrichten](#image-playground-mobil-einrichten) unten). Wo das Bild berechnet wird, bestimmt Apple, nicht das Plugin: Neuere Systeme rechnen Image Playground in Apples Private Cloud Compute, dein Prompt kann das Gerät also verlassen. Die erzeugte Datei landet wie bei jedem anderen Backend in deinem Anhang-Ordner. Die Stile sind die, die Apples Image Playground anbietet; es gibt weder Negativ-Prompt noch Größenwahl, CFG oder ein Ausgangsbild. Braucht iOS/macOS 26+ und Apple Intelligence.

Mit der eingebauten Engine bleiben Prompts und Bilder auf deinem Rechner. Im Server- und ComfyUI-Modus gehen sie an den Server, den du gewählt hast: an die Adresse, die du einträgst, oder an einen Bild-Endpunkt des LLM Endpoint Managers, falls dieses Plugin installiert ist. Ist das ein anderer Rechner, werden sie dorthin geschickt. Mit Image Playground werden sie an Apple übergeben.

[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue.svg)](https://github.com/johannes-kaindl/local-image-generator/blob/main/LICENSE) [![Docs: CC BY-SA 4.0](https://img.shields.io/badge/docs-CC%20BY--SA%204.0-lightgrey.svg)](https://github.com/johannes-kaindl/local-image-generator/blob/main/LICENSE-DOCS) [![Release](https://img.shields.io/github/v/release/johannes-kaindl/local-image-generator?label=release)](https://github.com/johannes-kaindl/local-image-generator/releases) [![Obsidian](https://img.shields.io/badge/obsidian-1.16.2%2B-purple)](https://obsidian.md)

> **Hinweis:** Diese Übersetzung folgt der englischen [`README.md`](README.md). Bei Abweichungen gilt die englische Fassung.

<p align="center">
  <img src="https://raw.githubusercontent.com/johannes-kaindl/local-image-generator/main/docs/images/hero-clip.webp" alt="Das Generator-Panel (englische Oberfläche) mit dem Prompt „a lighthouse at dawn“: ein Klick auf den Chip „Watercolor“ hängt seine Wörter an den Prompt, ein Klick auf „Generate“ startet die eingebaute Engine, und der Leuchtturm erscheint als Aquarell" width="800">
</p>

Stil wählen, „Generate“ drücken: das eingebaute Modell (SD-Turbo) zeichnet das Bild in Obsidian. Zwei Aufnahmen brauchten vom Klick bis zum Bild 2,1 s und 5,1 s auf einem Apple M5 Pro mit bereits geladenem Modell; der Clip zeigt den 2,1-s-Lauf in echter Zeit.

## Features

<p align="center">
  <img src="https://raw.githubusercontent.com/johannes-kaindl/local-image-generator/main/docs/images/generate-panel.png" alt="Das Generator-Panel in Obsidians rechter Seitenleiste mit einsatzbereiter eingebauter Engine: Prompt-Feld, Stil-Chips sowie Regler für Schritte und Seed. Negativ-Prompt, Guidance und Größe fehlen, weil SD-Turbo sie nicht unterstützt." width="456">
</p>

- Den Generator über das Ribbon-Icon oder den Befehl **Seitenleiste öffnen** aufrufen.
- Einen Prompt eingeben, optional einen **Negativ-Prompt** (was vermieden werden soll), eine **Größe** aus 10 kuratierten Seitenverhältnissen wählen (quadratisch, hoch, quer, bis 2048) und **Schritte** (1–50), **CFG** (Führungsstärke, 1–15) sowie den **Seed** nach Geschmack einstellen. Ein Klick auf einen Stil-Chip (Sumi-e, Watercolor, Photo, Oil — in den Einstellungen änder- und erweiterbar) hängt dessen Anmutung an den Prompt; ein zweiter Klick nimmt sie wieder weg. Im ComfyUI-Modus ist der Negativ-Prompt mit Begründung gesperrt, wenn der Workflow keinen eigenen Text-Knoten dafür hat.
- **Generieren** nutzt den Seed aus dem Feld (würfelt nie neu) und wird ausgegraut, sobald Prompt, Negativ-Prompt, Seed, Schritte, Größe und CFG exakt deinem letzten Ergebnis entsprechen — ein erneuter Lauf ohne Änderung brächte dasselbe Bild. **Neu würfeln** zieht einen frischen Seed und erzeugt trotzdem eine neue Variante; das Würfel-Symbol würfelt den Seed, ohne zu erzeugen.
- **Von einem vorhandenen Bild ausgehen** (img2img, eingebaute und Server-Engine): eine Vorlage aus dem Vault wählen — oder am gerade erzeugten Bild auf **Speichern & als Vorlage** klicken, oder **Skizzieren…** und selbst zeichnen (in DrawPad, falls installiert, sonst auf der eingebauten Zeichenfläche; die Zeichnung wird als PNG-Anhang abgelegt) — und einstellen, wie weit sich das Modell davon entfernen darf. Der Regler **Änderungsstärke** ist in beiden Modi ein stufenloser Bereich von 0 bis 1 und erscheint erst, wenn wirklich eine Vorlage gesetzt ist. Ohne Auswahl schneidet der eingebaute Modus die Vorlage per Center-Crop auf die quadratische Eingabegröße des Modells zu (ein 16:9-Bild wird beschnitten, nicht verzerrt); der Server-Modus skaliert das Bild vor dem Senden auf die gewählte Größe und schneidet mittig ab, was nicht passt. **Ausschnitt…** zeigt das Bild mit einem quadratischen Rahmen: zum gewünschten Teil ziehen, an der Ecke skalieren. Beide Modi rechnen dann nur mit diesem Teil (bei einer nicht quadratischen Größe schneidet der Server-Modus ihn zusätzlich auf deren Form zu), die Ergebnis-Notiz hält ihn als `init_crop` fest. Mehr Schritte geben auch dem Denoise-Regler mehr Spielraum. Achtung: der eingestellte Wert *bedeutet* bei anderer Schrittzahl etwas anderes — ein bei 4 Schritten gespeichertes Rezept sieht bei 8 Schritten anders aus. Ein ehrlicher Vorbehalt für die eingebaute **SD-Turbo** bei wenigen Schritten: den Regler höher zu stellen entfernt das Ergebnis nicht immer weiter von der Vorlage. Bei 4 Schritten gemessen lag 0,625 *weiter* vom Original weg als 0,75. Das ist eine Eigenschaft des Modells, kein Fehler des Reglers — SD-Turbo ist auf genau vier Rauschstufen destilliert, und 0,625 ist von den dreien der einzige Wert, der zwischen zweien davon landet, wo das Modell leicht außerhalb seines Erfahrungsbereichs rechnet. Mit steigender Schrittzahl wird der Effekt kleiner, und SDXL-Turbo zeigt ihn nicht. Sieht ein Wert falsch aus, lohnt eher der Blick auf seine Nachbarn als noch weiter in dieselbe Richtung.
- Der Reiter **Verlauf** zeigt frühere Erzeugungen als vollständige Rezepte (Prompt · Negativ-Prompt · Seed · Schritte · Größe · CFG · Zeit) — nach Prompt gruppierbar, per Klick zurück in den Generator ladbar, einzeln löschbar oder komplett leerbar.
- **Erstellen** speichert das Bild als neuen Anhang. Standardmäßig ist das alles (es öffnet das Bild außerdem) — stellt man die Auswahl **Erstellen-Knopf** in den Einstellungen auf **Bild + Notiz**, entsteht zusätzlich eine Notiz mit Prompt, Seed, Schritten, Größe und Datum im Frontmatter und eingebettetem Bild, und diese Notiz wird geöffnet. **Einfügen** speichert das Bild immer nur und bettet es an der Cursorposition der offenen Notiz ein, auch wenn gerade die Seitenleiste den Fokus hat. Markierter Text bleibt stehen, das Bild kommt dahinter. Steht der Cursor in den Eigenschaften der Notiz oder in einem Codeblock, kommt das Bild dahinter. In einem Codeblock, der nie geschlossen wird oder in einem Zitat, Callout oder einer Liste steckt, speichert das Plugin das Bild nur und sagt, warum es nicht eingebettet wurde. Wechselst du während des Speicherns die Notiz, schließt sie oder schaltest in die Leseansicht, wird kein Link eingefügt; das Bild ist gespeichert, und eine Meldung nennt Datei und Grund. In der Leseansicht ist der Knopf gesperrt.
- **Eingebaute Engine:** beide Katalog-Modelle sind destilliert — 1–8 Schritte, keine Guidance — deshalb zeigt das Panel in diesem Modus nur, was ein Modell auch beachtet: Prompt, Schritte (1–8), Seed und die Stil-Chips, dazu eine Größenwahl, sobald es mehr als eine Größe gibt (SD-Turbo ist fest auf 512×512; SDXL-Turbo bietet zusätzlich 1024×1024). Negativ-Prompt und CFG bleiben so oder so server-only — kein eingebautes Modell kennt Guidance.
- **Server:** Welches Modell tatsächlich läuft, entscheidest du in deiner Server-App (Draw Things, AUTOMATIC1111, …), nicht in diesem Plugin — es schickt generische Erzeugungsparameter und zeigt den Namen des aktiven Modells als Statushinweis.

Die Oberfläche gibt es auf Englisch und Deutsch und folgt automatisch der Spracheinstellung von Obsidian — eine eigene Sprachoption gibt es nicht.

<p align="center">
  <img src="https://raw.githubusercontent.com/johannes-kaindl/local-image-generator/main/docs/images/style-chips.png" alt="Die Stil-Chips unter dem Prompt-Feld: Sumi-e, Watercolor, Photo und Oil." width="380">
</p>

### ComfyUI-Aufgaben

Im ComfyUI-Modus zeigt das Panel einen Schalter mit sieben Aufgaben. Eine Aufgabe läuft, sobald in deinem Workflow-Ordner ein Workflow der passenden Form liegt:

| Aufgabe | Was sie tut | Welchen Workflow sie braucht |
|---|---|---|
| **Erzeugen** | Macht ein Bild aus einem Prompt. | Ein Sampler mit leerem Latent |
| **Bearbeiten** | Ändert ein Bild nach Anweisung, zum Beispiel mit FLUX.3 klein Edit. | Ein `LoadImage`, das ohne `VAEEncode` ins Latent des Samplers mündet |
| **Variante** | Zeichnet ein Bild neu. **Änderungsstärke** legt fest, wie weit das Ergebnis sich davon entfernen darf, und beginnt beim Wert des Workflows; das Ergebnis hat die Größe des Bildes. | `LoadImage` über `VAEEncode` in den Sampler, mit einem Denoise unter 1 und ohne Maske |
| **Skizze** | Macht ein neues Bild, das den Umrissen eines Bildes oder einer Zeichnung folgt, in der gewählten Größe. | Ein ControlNet-Apply-Knoten mit Canny-Kanten des Bildes und ein leeres Latent |
| **Maske** | Zeichnet nur den Bereich neu, den du übermalst. | Ein `LoadImage` und ein `LoadImageMask`, das den Rot-, Grün- oder Blaukanal liest |
| **Referenzen** | Macht ein Bild aus mehreren Referenzbildern. | Mehrere `LoadImage`-Knoten, die alle zum Sampler führen, und ein Prompt-Knoten für dessen positive-Eingang. Auch Workflows für Qwen Image Edit gehören hierher, selbst mit nur einem Bild |
| **Hochskalieren** | Vergrößert ein Bild, zum Beispiel mit 4x-UltraSharp. | `LoadImage` und ein Upscale-Modell, kein Sampler |

- **Rechtsklick auf ein Bild** (in der Dateiliste, auf seinem Reiter oder eingebettet in einer Notiz im Editor), um davon auszugehen: *Bild mit ComfyUI bearbeiten*, *Variante mit ComfyUI erzeugen*, *Als Skizze in ComfyUI verwenden*, *Bereich mit ComfyUI neu zeichnen*, *Als erste Referenz in ComfyUI verwenden* und *Bild mit ComfyUI hochskalieren*. Das Menü zeigt nur die Aufgaben, für die dein Workflow-Ordner einen nutzbaren Workflow hat. Das Panel öffnet in dieser Aufgabe mit dem Bild; gerechnet wird erst auf Klick.
- **Maske:** Mit **Maske malen…** übermalst du den Bereich, der neu gezeichnet werden soll, in DrawPad, falls installiert, sonst auf der eingebauten Zeichenfläche. Die Maske wird weder im Vault noch im Verlauf gespeichert, nach dem Laden eines Rezepts malst du sie also neu. Ein anderes Bild oder ein anderer Ausschnitt verwirft sie. Die längste Kante darf höchstens 2048 px haben, dieselbe Grenze gilt für Variante und Hochskalieren. Sonst einen Ausschnitt oder ein kleineres Bild wählen.
- **Referenzen:** Das erste Bild kommt in die Zeile **Vorlage**, die weiteren in **Referenz 2**, **Referenz 3** und so weiter. Wie viele es sind, bestimmt der Workflow, und der Lauf bleibt gesperrt, bis jede Zeile ein Bild hat. Eine Ergebnis-Notiz führt sie unter `references` auf.
- **Speicher:** Das Panel zeigt, wie viel Speicher der Server frei hat, zum Beispiel *ComfyUI-Speicher: 38,2 GB frei von 68,7 GB*. **Modelle nach jedem Lauf entladen** in den Einstellungen bittet ComfyUI nach einem Lauf, den Speicher freizugeben. Das ist ab Werk aus, weil der nächste Lauf die Modelle dann neu laden muss, für alle, die diesen Server benutzen.
- **Was getestet ist:** Der Code hinter Erzeugen, Bearbeiten und Hochskalieren lief gegen ein echtes ComfyUI (0.43). Variante, Skizze, Maske, Referenzen, die Speicherzeile und das Entladen liefen bisher nur gegen einen nachgebauten ComfyUI-Server.

Masken und weitere Referenzbilder gehen nur im ComfyUI-Modus; der Server-Modus kann sie nicht annehmen.

## Für Plugin-Entwickler

Dieses Plugin macht Bilderzeugung für andere Obsidian-Plugins nutzbar. Defensiv abfragen — es kann fehlen oder deaktiviert sein:

```ts
const api = (app as any).plugins?.plugins?.["local-image-generator"]?.api;
if (api?.apiVersion === 1) {
  const s = api.status();               // synchron, kein Netzwerk
  if (s.ready) {
    const r = await api.generate({ prompt: "a quiet lake at dawn" });
    if (r.ok) {
      // r.image.base64 — PNG, ohne data:-Präfix
      // r.image.params — was TATSÄCHLICH berechnet wurde, nicht was angefragt war
      await api.save(r.image);          // optional: schreibt in den Ausgabeordner des Nutzers
    }
  }
}
```

`status().presets` nennt die Stil-Vorlagen des Nutzers (`{ id, label, suffix }`), damit du sie neben deinen eigenen anbieten kannst, statt eine zweite Liste zu führen. Die Liste gehört dem Nutzer und kann sich zwischen zwei Aufrufen ändern: Lies sie, wenn du sie brauchst, und merk dir höchstens die `id`; eine gemerkte `id` kann inzwischen gelöscht sein. Es ist eine Kopie, Änderungen daran berühren die Einstellungen des Plugins nicht. Ältere Versionen tragen das Feld nicht.

`status().capabilities` sagt dir, was das aktive Backend wirklich kann. Die eingebaute Engine ist guidance-frei und fest auf 512×512 — ein CFG- oder Größenregler in deiner Oberfläche wäre in diesem Modus eine Attrappe. `capabilities.initImage` ist bei der eingebauten Engine und beim Server `true`; im ComfyUI-Modus ist es nur dann `true`, wenn der Workflow-Ordner einen nutzbaren Workflow für Variante enthält, und `generate()` rechnet dann diesen. `capabilities.negativePrompt` ist im ComfyUI-Modus `false`, wenn der Workflow für Erzeugen keinen eigenen Text-Knoten dafür hat. Frag die Felder, nicht den Modus.

`r.image.params.cfg` kann `null` sein: das heißt, das Plugin hat den Wert nicht bestimmt — im ComfyUI-Modus trägt der Workflow des Nutzers sein eigenes CFG. Wer die Params in eine eigene Notiz schreibt, lässt das Feld dann weg, statt eine Zahl einzusetzen.

Für einen Lauf mit Vorlage: das Bild als Base64 (ohne `data:`-Präfix) mitgeben, dazu optional `denoising` zwischen 0 und 1 (Vorgabe `0.75`, im ComfyUI-Modus der Wert des Workflows für Variante; höher heißt weiter weg vom Original):

```ts
if (api.status().capabilities.initImage) {
  const r = await api.generate({ prompt: "derselbe See, in der Dämmerung", initImage: pngBase64, denoising: 0.4 });
  // r.image.params.denoising sagt, was tatsächlich angewandt wurde — null heißt, es wurde
  // ignoriert (es wurde keine Vorlage geschickt).
}
```

Die eingebaute Engine kann nur einen Teil ihres festen Schritte-Zeitplans neu durchrechnen, interpoliert den Einstiegspunkt aber statt darauf zu rastern — `denoising` ist deshalb auch dort kontinuierlich, genau wie beim Server-Backend. In beiden Fällen ist `r.image.params.denoising` der Wert, der tatsächlich gilt — als Quelle der Wahrheit behandeln, nicht den eingegebenen Wert. Im ComfyUI-Modus ist `r.image.params.task` bei einem solchen Lauf `"img2img"`, und `width` und `height` sind am Ergebnis gemessen. Mehr Schritte geben ihm auch mehr Spielraum: derselbe `denoising`-Wert wirkt bei 4 Schritten anders als bei 8.

**Bearbeiten und Hochskalieren (ComfyUI-Modus).** `capabilities.edit` und `capabilities.upscale` sagen, ob der Workflow-Ordner einen Bearbeiten- bzw. Hochskalieren-Workflow enthält; außerhalb des ComfyUI-Modus sind beide `false`. Beide nutzen den Workflow, den der Nutzer im Panel gewählt hat. Skizze, Maske und Referenzen lassen sich über die API nicht starten.

```ts
const caps = api.status().capabilities;
if (caps.edit) {
  const r = await api.generate({ task: "edit", prompt: "mach daraus einen regnerischen Abend, der Laden bleibt unverändert", initImage: pngBase64 });
  // r.image.params.task === "edit"; Breite und Höhe sind am Ergebnis gemessen (der Bearbeiten-Workflow rechnet auf
  // etwa ein Megapixel um), negativePrompt ist "", cfg und denoising sind null.
}
if (caps.upscale) {
  const r = await api.upscale({ image: pngBase64 });
  // r.image.params ist { task: "upscale", workflow, width, height, created } — ein Hochskalieren hat weder Prompt noch Seed noch Steps.
  if (r.ok) await api.save(r.image);
}
```

Beide Felder und `upscale()` sind additiv (`apiVersion` bleibt 1); ältere Installationen tragen sie nicht, prüfe deshalb `typeof api.upscale === "function"`.

Die API startet nie selbst einen Download. Fehlt das Modell, bekommst du `{ ok: false, reason: "model-not-downloaded" }` — den Knopf muss der Nutzer selbst klicken.

**`status()` kann veraltet sein, dafür gibt es `recheck()`.** `status()` ist synchron und macht keinen Netzaufruf: Im Server- und ComfyUI-Modus meldet es die *zuletzt bekannte* Erreichbarkeit, geprüft beim Laden, nach einem fehlgeschlagenen Lauf, nach einem Wechsel von Engine oder Adresse, wenn der LLM Endpoint Manager ein- oder ausgeschaltet wird oder einen seiner Endpunkte ändert, oder wenn der Nutzer **Verbindung testen** oder **Erneut versuchen** klickt. Kommt ein zuvor nicht erreichbarer Server wieder hoch, bleibt `status().ready` `false` (und `generate()` lehnt weiter ab), bis jemand neu prüft.

`recheck()` ist diese Prüfung: ein Netzaufruf, danach der frische Zustand.

```ts
let s = api.status();                   // kostenlos, kann veraltet sein
if (!s.ready && s.reason === "unreachable") {
  s = await api.recheck();              // ein Netzaufruf, jetzt aktuell
}
if (s.ready) { /* … */ }
```

Ruf es auf, wenn dich ein veraltetes `unreachable` aufhalten würde, nicht vor jeder Erzeugung. Im eingebauten Modus tut es nichts und liefert den aktuellen Zustand. `recheck()` gibt es seit 0.10.0; `apiVersion` bleibt `1`, prüfe für ältere Installationen `typeof api.recheck === "function"`.

Die `reason` bei einem Fehlschlag von `generate()`:

| `reason` | wann |
| --- | --- |
| `busy` | es läuft bereits eine Erzeugung (deine, die eines anderen Plugins oder die des Panels) |
| `not-configured` | Server- oder ComfyUI-Modus, nichts eingerichtet: keine Adresse und kein Bild-Endpunkt, oder ComfyUI-Modus ohne nutzbaren Workflow für Erzeugen |
| `unreachable` | Server- oder ComfyUI-Modus, Endpunkt gesetzt, antwortet aber nicht, oder der LLM Endpoint Manager kann ihn gerade nicht anbieten (abgeschaltet, Schlüssel fehlt, Manager nicht aktiv, keiner nutzbar) — siehe den Hinweis zur Veraltung oben |
| `model-not-downloaded` | eingebauter Modus, das Modell ist nicht heruntergeladen — dieses Plugin lädt nie von selbst |
| `no-gpu` | eingebauter Modus, die GPU erfüllt die Anforderungen der eingebauten Engine nicht |
| `failed` | das Backend hat beim Rechnen geworfen; `message` trägt seinen rohen, unübersetzten Text |
| `unsupported` | `task: "edit"` (oder `upscale()`) außerhalb des ComfyUI-Modus, ohne passenden Workflow im Workflow-Ordner oder ohne Bild |

`save(image, opts?)` liefert `{ ok: true, imagePath, notePath }` — `notePath` ist `null`, wenn keine Notiz angefragt war (`opts.createNote === false`, oder es gilt die eigene Einstellung des Nutzers) oder wenn das Schreiben der Notiz selbst fehlschlug, nachdem das Bild schon gespeichert war (der Bild-Save zählt trotzdem als Erfolg) — oder `{ ok: false, reason: "write-failed", message }`, wenn das Schreiben des *Bildes* fehlschlug (Datenträgerfehler, oder das Plugin wurde zwischen deinem `generate()`- und `save()`-Aufruf deaktiviert).

`onProgress?(pct, phase)` in der Anfrage lässt dich eine Ladephase statt eines Hängers zeigen: `phase` ist `"loading-model"` oder `"generating"`; `pct` liegt zwischen `0` und `100`, oder ist `null`, wenn das Backend keinen Fortschritt meldet (Draw Things hat keinen Fortschritts-Endpunkt) — zeig in dem Fall einen unbestimmten Spinner.


### Einen Lauf abbrechen

Ein `AbortSignal` mitgeben, dann kommt der Lauf als `{ ok: false, reason: "aborted" }` zurück:

```js
const ctl = new AbortController();
const r = await api.generate({ prompt: "ein See in der Dämmerung", signal: ctl.signal });
```

**Was ein Abbruch bewirkt, hängt vom Modus ab.** Eingebaut: ein echter Stopp — die Diffusionsschleife hört zwischen zwei Schritten auf, der Decoder läuft gar nicht erst. Server und ComfyUI: es endet nur das *Warten*; der Server rechnet das Bild fertig, wir sehen es nur nicht mehr an. Obsidians `requestUrl` kennt weder Abort noch Timeout, ein laufender HTTP-Aufruf lässt sich also nicht zurücknehmen.

Für einen Stapellauf ist das trotzdem die nützliche Hälfte: das begonnene Bild läuft aus, das nächste startet nicht mehr. Ohne Signal ändert sich nichts — `apiVersion` bleibt 1.

## Installation

Es gibt zwei Wege, das Plugin zu bekommen.

**Empfohlen — über den [AnySource Sideloader](https://github.com/johannes-kaindl/anysource-sideloader)**, der Plugins von jeder git-Forge installiert und aktuell hält. Diesen Katalog einmal abonnieren:

```
https://git.jkaindl.de/jkaindl/obsidian-catalog/raw/branch/main/catalog.json
```

Local Image Generator taucht danach in der Plugin-Liste des Sideloaders auf und aktualisiert sich wie jedes andere Plugin — kein Kopieren von Hand, und jeder Download wird gegen seine Prüfsumme geprüft. Wer nur dieses eine Plugin will, trägt statt des Katalogs seine Repository-URL als Quelle ein: `https://github.com/johannes-kaindl/local-image-generator`.

**Von Hand**, wer sich kein weiteres Plugin dafür installieren möchte:

1. `main.js`, `manifest.json` und `styles.css` aus dem [letzten Release](https://github.com/johannes-kaindl/local-image-generator/releases) laden.
2. Nach `<vault>/.obsidian/plugins/local-image-generator/` kopieren.
3. Obsidian → Einstellungen → Community-Plugins → **Local Image Generator** aktivieren.

Aktualisieren heißt dann: dasselbe noch einmal. Genau dafür gibt es den Sideloader-Weg.

Nach der Installation:

1. **Eingebaute Engine (Standard):** den Generator öffnen und **Modell herunterladen** klicken — oder in **Einstellungen → Local Image Generator → Engine**. Der Knopf nennt die Größe des gerade gewählten Modells (Vorgabe SD-Turbo, ≈ 2,6 GB); dort zuerst SDXL-Turbo wählen, wenn stattdessen das schärfere, größere Modell gewünscht ist. Sobald der Status *Bereit* meldet, generieren. Das ist die ganze Einrichtung.
2. **Lieber ein Server?** **Engine** auf *Server (Draw Things / A1111)* stellen, die URL des Servers unter **Server-Endpoint** eintragen und **Verbindung testen** klicken. Für ComfyUI siehe [ComfyUI einrichten](#comfyui-einrichten-optional).

<p align="center">
  <img src="https://raw.githubusercontent.com/johannes-kaindl/local-image-generator/main/docs/images/first-run.png" alt="Das Generator-Panel direkt nach der Installation: Prompt-Feld, Stil-Chips und Regler, darunter der Hinweis, dass das eingebaute Modell noch nicht geladen ist, mit dem Knopf „Download model (2.5 GB)“." width="380">
</p>

### Einen Server einrichten (optional)

Einen davon auswählen — das Plugin spricht mit allen auf dieselbe Weise:

**Draw Things** (macOS, der einfachste Einstieg — keine Kommandozeile):
1. Draw Things aus dem Mac App Store installieren.
2. In den Einstellungen von Draw Things den **API-Server** aktivieren. Die Standardadresse ist `http://127.0.0.1:7860`.
3. Diese Adresse als **Server-Endpoint** des Plugins eintragen.

**AUTOMATIC1111** (`stable-diffusion-webui`): Mit dem Schalter `--api` starten (z.B. `--api` zu `COMMANDLINE_ARGS` hinzufügen). Die API liegt standardmäßig ebenfalls auf `http://127.0.0.1:7860`.

**Forge** (`stable-diffusion-webui-forge`): Dieselbe A1111-kompatible API — mit `--api` starten, gleiche Standardadresse.

**SD.Next**: Dieselbe A1111-kompatible API-Familie — falls die API nicht standardmäßig an ist, den passenden Startschalter in der dortigen Doku nachsehen.

In allen vier Fällen gilt: sobald der Server läuft und seine API erreichbar ist, die URL in den Plugin-Einstellungen eintragen und **Verbindung testen** klicken. Statuszeile und Einstellungen zeigen danach den Namen des aktiven Modells.

<p align="center">
  <img src="https://raw.githubusercontent.com/johannes-kaindl/local-image-generator/main/docs/images/settings-server.png" alt="Der Engine-Abschnitt der Einstellungen im Server-Modus: die Engine-Auswahl mit „Server (Draw Things / A1111)“ und das Feld für den Server-Endpunkt samt Knopf „Test connection“." width="380">
</p>

### ComfyUI einrichten (optional)

1. ComfyUI starten. Es hört standardmäßig auf `http://127.0.0.1:8188`, die ComfyUI-Desktop-App auf `http://127.0.0.1:8000`.
2. In ComfyUI jeden Workflow, den du nutzen willst, im API-Format exportieren (**Save (API format)**, nicht das normale Speichern) und die `.json`-Dateien in einen Ordner deines Vaults legen.
3. In den Plugin-Einstellungen **Engine** auf *ComfyUI (dein Workflow)* stellen, die Adresse unter **ComfyUI-Endpoint** eintragen, unter **Workflow-Ordner** den Ordner wählen und **Verbindung testen** klicken. Die Einstellungen nennen zu jeder Datei ihre Aufgabe oder den Grund, warum sie nicht nutzbar ist.

### Image Playground (mobil) einrichten

Braucht **iOS/macOS 26+ und Apple Intelligence**. Das Plugin spricht Image Playground über einen einmalig installierten Kurzbefehl an — auf iOS gibt es für eine Drittanbieter-App keinen anderen Weg dorthin.

1. Den Kurzbefehl **`Generate Image (Obsidian)`** besorgen — entweder Johannes Kaindls geteilte Fassung importieren (Link und Einrichtungsanleitung: [jkaindl.de/uplink/apple-shortcuts](https://jkaindl.de/uplink/apple-shortcuts/)) oder selbst bauen: ein Kurzbefehl, der den übergebenen Text als Prompt nimmt, damit eine **Image Playground**-Aktion ausführt und das Ergebnis per **Datei sichern** in den Vault schreibt.
2. In den Plugin-Einstellungen **Engine** auf *Image Playground (Apple-Kurzbefehl, mobil)* umstellen.
3. Den exakten Kurzbefehl-Namen bei **Name des Kurzbefehls** eintragen — Vorgabe ist `Generate Image (Obsidian)`, passend zum geteilten Kurzbefehl oben; bei einem umbenannten eigenen Kurzbefehl muss das Feld genau übereinstimmen.
4. Wie gewohnt generieren. Der Lauf wechselt kurz in die Kurzbefehle-App und zurück — dieser Wechsel ist normal (aktiviertes „Bewegung reduzieren“ in den Bedienungshilfen von iOS macht ihn spürbar kürzer).

Der zentrale Guide — die Import-Fragen des Kurzbefehls, die vollständige Fehlertabelle (Guardrail-Ablehnungen, ein fehlender Kurzbefehl, Timeouts) und alle Voraussetzungen im Detail — steht unter [jkaindl.de/uplink/apple-shortcuts](https://jkaindl.de/uplink/apple-shortcuts/).

## Verwendung

1. Eingebaute Engine: sicherstellen, dass das Modell geladen ist (das Panel bietet den Knopf an, wenn nicht). Server-Modus: sicherstellen, dass dein Bild-Server (Draw Things, AUTOMATIC1111, Forge oder SD.Next) läuft und seine API erreichbar ist — das Panel sagt dir, wenn nicht.
2. Den Generator öffnen (Ribbon-Icon oder Befehl **Seitenleiste öffnen**).
3. Einen Prompt eingeben, Schritte / Seed (und im Server-Modus Negativ-Prompt / Größe / CFG) einstellen und **Generieren** drücken. Das erste Bild nach einem Obsidian-Start dauert mit der eingebauten Engine ein paar Sekunden länger — das Modell wird in die GPU geladen; die Statuszeile zählt mit.
4. **Erstellen** speichert das Bild als neuen Anhang und öffnet es, **Einfügen** speichert es und bettet es an der Cursorposition ein. Wenn zusätzlich eine Notiz mit den Daten der Erzeugung im Frontmatter entstehen soll, vorher die Auswahl **Erstellen-Knopf** in den Einstellungen auf **Bild + Notiz** stellen.
5. Frühere Erzeugungen findest du jederzeit im Reiter **Verlauf**.

<p align="center">
  <img src="https://raw.githubusercontent.com/johannes-kaindl/local-image-generator/main/docs/images/history.png" alt="Der History-Reiter mit zwei Läufen, jeder mit Prompt, Seed, Schrittzahl und Uhrzeit, nach Aktualität sortiert, mit den Umschaltern Recent und By prompt und einem Knopf Clear all." width="456">
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/johannes-kaindl/local-image-generator/main/docs/images/result-note.png" alt="Eine Ergebnis-Notiz: das Rezept im Frontmatter — Prompt, Seed, Schritte, CFG, Modell, Größe und Bilddatei — darunter das eingebettete Bild." width="496">
</p>

## Kommandozeile

Das Plugin meldet Befehle an der Kommandozeilen-Schnittstelle von Obsidian an (sie muss in den allgemeinen Einstellungen von Obsidian eingeschaltet sein). Sie laufen als `obsidian <befehl>`, arbeiten gegen die laufende Desktop-App und antworten auf Englisch. Kein Befehl erzeugt ein Bild, lädt ein Modell herunter oder in den Speicher oder schreibt in den Vault. Alle lesen nur, außer `history-clear`: Der leert den Verlauf, den das Plugin selbst führt. Für Skripte `format=json` anhängen und in dieser Antwort an `ok` ablesen, ob der Aufruf gelungen ist.

Ein Plugin-Befehl in einem Vault, der nicht der Standard-Vault ist, wird nur mit `vault=<Name>` an **erster** Stelle erreicht; ohne antwortet das CLI `Error: Command … not found`. Der Exit-Code des CLI ist auch bei Fehlern 0; `obsidian-shell run` macht daraus 20.

| Befehl | Parameter | Was er tut |
|---|---|---|
| `local-image-generator:status` | | Nennt die Befehle und den Zustand: Engine, Bereitschaft, Server- oder Modellzustand, Ausgabe-Einstellungen, Zahl der Verlaufseinträge; im ComfyUI-Modus auch den Workflow je Aufgabe und ob die Modelle nach einem Lauf entladen werden |
| `local-image-generator:history` | `limit=<n>` (1 bis 20, Vorgabe 10) | Die Rezepte des Reiters **Verlauf**, neueste zuerst, mit Prompts und dem Vault-Pfad einer Vorlage |
| `local-image-generator:workflows` | | Liest den ComfyUI-Workflow-Ordner aus den Einstellungen und nennt je Datei die Rolle (`txt2img` für Erzeugen, `edit` für Bearbeiten, `img2img` für Variante, `controlnet-canny` für Skizze, `inpaint` für Maske, `references`, `upscale`) oder warum sie nicht nutzbar ist |
| `local-image-generator:check-server` | | Fragt den eingestellten Bildserver oder ComfyUI-Server, ob er antwortet, wie **Verbindung testen** |
| `local-image-generator:history-clear` | `delete` (Pflicht), `dry-run` | Löscht alle Einträge des Reiters **Verlauf**, wie **Alles löschen**; Bilder und Notizen im Vault bleiben. Das lässt sich nicht rückgängig machen. `dry-run` nennt nur, wie viele Einträge es wären |

`check-server` wartet höchstens 3 Sekunden auf die Antwort des Servers; danach gelingt der Aufruf trotzdem, mit `"reachable":false`. Ist der LLM Endpoint Manager installiert und *automatisch (erster erreichbarer)* gewählt, werden zuerst seine Bild-Endpunkte nacheinander gefragt; der ganze Aufruf dauert höchstens 240 Sekunden und endet dann mit dem Fehler `failed`. Ist keiner der eingeschalteten Bild-Endpunkte nutzbar, lautet die Antwort `"reachable":false` und sagt das; ein Manager ohne Bild-Endpunkt oder mit lauter ausgeschalteten wird mit diesem Grund abgelehnt (`refused`). Hast du einen bestimmten Endpunkt gewählt, der nicht nutzbar ist, auch weil der Manager aus ist, lautet die Antwort `"reachable":false` und sagt, dass nichts gesendet würde und warum; `reason` enthält die Kurzkennung des Managers, wenn er eine geliefert hat. Diese Grenzen stammen aus dem Code und seinen Tests; die Dauer an einem echten Server ist nicht gemessen.

`status` zeigt keine Serveradresse und keinen Prompt. `workflows` wird abgelehnt, solange kein Workflow-Ordner gesetzt ist. `check-server` wird in den Engines Eingebaut und Image Playground und solange weder eine Adresse eingetragen noch ein Endpunkt gewählt ist abgelehnt; ein Server, der nicht antwortet, ist ein gelungener Aufruf mit `"reachable":false`.

```text
$ obsidian local-image-generator:history limit=2
2 of 3 history entries, newest first.
1. 2026-01-03T10:00:00 seed 3, 512x512, invented: a lighthouse at dusk
2. 2026-01-02T10:00:00 seed 2, 512x512, invented: a paper boat

$ obsidian local-image-generator:workflows
3 workflow files in Flows, 2 usable.
bigger.api.json: upscale (in use)
broken.json: not usable (json)
paint.api.json: txt2img (in use)

$ obsidian local-image-generator:check-server format=json
{"contract":1,"ok":true,"command":"local-image-generator:check-server","effect":"none","paths":[],"data":{"engine":"comfy","reachable":true,"model":null}}
```

## Voraussetzungen

- **Mobil wird nur Image Playground unterstützt.** Eingebaut, Server und ComfyUI brauchen alle ein Desktop-Obsidian — eine GPU oder einen erreichbaren lokalen Server. Image Playground braucht **iOS/macOS 26+ und Apple Intelligence**; ohne passendes Gerät oder OS ist dieser Modus schlicht nicht nutzbar — dann einen der drei anderen auf dem Desktop wählen.
- **Eingebaute Engine:** eine GPU, die Obsidians WebGPU mit 16-Bit-Shadern (`shader-f16`) nutzen kann — Apple-Silicon-Macs erfüllen das, ebenso die meisten aktuellen dedizierten GPUs. Plattenplatz und Speicherspitze hängen vom gewählten Modell ab: **SD-Turbo** braucht ≈ 2,6 GB Platz und rund 4 GB freien Speicher, während ein Bild entsteht; **SDXL-Turbo** braucht ≈ 7,1 GB Platz und beim ersten Sitzungsaufbau kurzzeitig etwa das *Doppelte* davon im GPU-Speicher (die Gewichte liegen bis zum Ende des Ladens sowohl im JS-Heap als auch auf der GPU) — rund 13 GB Spitze. Auf einem 16-GB-Rechner kann das knapp werden. Das Panel sagt dir, wenn die GPU gar nicht reicht; dann ist der Server-Modus der Ausweg.
- **Server-Modus:** ein beliebiger A1111-kompatibler lokaler Bild-Server, laufend und erreichbar — Draw Things, AUTOMATIC1111, Forge oder SD.Next. Die Server-App besitzt das Modell, seine Hardware-Anforderungen und seinen Speicherbedarf.
- **ComfyUI-Modus:** dein eigener ComfyUI-Server, laufend und erreichbar, mit den Modellen und Custom Nodes, die deine Workflows brauchen, und mindestens ein im API-Format exportierter Workflow.
- **Keine API-Schlüssel:** Im Server- und ComfyUI-Modus schickt das Plugin keinen API-Schlüssel mit, auch keinen, der im LLM Endpoint Manager hinterlegt ist. Ein Server, der einen Schlüssel verlangt, lässt sich nicht nutzen.

## Konfiguration

<p align="center">
  <img src="https://raw.githubusercontent.com/johannes-kaindl/local-image-generator/main/docs/images/settings.png" alt="Die Einstellungen des Plugins mit gewählter eingebauter Engine: die Engine-Auswahl, die SD-Turbo-Modellzeile mit dem Zustand Not downloaded und einem Download-Knopf, Modus des Create-Knopfes, Standard-Schrittzahl, die editierbare Liste der Stil-Chips, Bilder- und Notizordner und die Download-Quelle unter Advanced." width="515">
</p>

**Einstellungen → Local Image Generator**:

- **Engine** — *Eingebaut (auf deiner GPU)*, *Server (Draw Things / A1111)*, *ComfyUI (dein Workflow)* oder *Image Playground (Apple-Kurzbefehl, mobil)*.
  - Eingebaut zeigt eine **Modell**-Auswahl (SD-Turbo / SDXL-Turbo) und darunter dessen **Zeile**: Größe, Lizenz, Status und **Herunterladen** / **Abbrechen** / **Entfernen**. Ein Wechsel auf ein anderes Modell als SD-Turbo fragt vor dem Download nach Bestätigung. Ohne Klick auf Herunterladen wird nichts geladen. **Modellwahl im Panel anzeigen** bietet die Wahl auch im Generator an, sobald beide Modelle geladen sind.
- **Verbindung** (nicht bei der eingebauten Engine)
  - Server zeigt den **Server-Endpoint** — die URL deines lokalen Bild-Servers (z.B. `http://127.0.0.1:7860`), dazu eine Schaltfläche **Verbindung testen**, die Erreichbarkeit prüft und das aktive Modell des Servers meldet.
  - ComfyUI zeigt genauso den **ComfyUI-Endpoint**. Beide Modi teilen sich dieses eine Feld, prüf die Adresse also nach dem Umschalten.
  - Ist der [LLM Endpoint Manager](https://github.com/johannes-kaindl/llm-endpoint-manager) installiert, steht statt der Adresse die Auswahl **Endpunkt** da, je eine für Server und ComfyUI. *automatisch (erster erreichbarer)* nimmt den ersten Bild-Endpunkt, der antwortet. Wählst du einen bestimmten Endpunkt, springt kein anderer ein: Ist er abgeschaltet, gelöscht oder fehlt sein Schlüssel, wird nichts gesendet, und die Meldung nennt den Grund. Solange der Manager aus ist, nimmt *automatisch* die Adresse, die du in diesem Plugin eingetragen hast. Ein bestimmter gewählter Endpunkt bleibt gewählt: Es wird nichts gesendet, bis du den Manager wieder einschaltest oder in den Einstellungen **Wahl verwerfen** klickst.
  - Image Playground zeigt das Feld **Name des Kurzbefehls**.
- **Ablage** — der **Bilderordner** (leer lassen für Obsidians Anhang-Ordner, mit Autovervollständigung über bestehende Ordner) und der **Notizordner** für den Fall, dass Erstellen eine Notiz erzeugt (leer lassen, um die Notiz neben das Bild zu legen). Im ComfyUI-Modus auch der **Workflow-Ordner** mit der Liste seiner Dateien und **Modelle nach jedem Lauf entladen** (ab Werk aus).
- **Ausgabe** — die Auswahl **Erstellen-Knopf** (Nur Bild oder Bild + Notiz) und **Standard-Schritte**, der Startwert des Schritte-Reglers (1–50).
- **Stile** — dieselben Stil-Vorlagen, die als Chips unter dem Prompt-Feld erscheinen. Beschriftung oder Prompt-Text einer Vorlage ändern, sie löschen oder eine neue anlegen.
- **Erweitert → Download-Quelle** — die Basis-URL, von der die Modell-Dateien geholt werden. Standard ist das Modell-Repository dieses Plugins auf Hugging Face; für einen Spiegel oder einen lokalen Server änderbar. Bereits geladene Dateien bleiben gültig, egal was die URL sagt. Angenommen werden nur https-Adressen und lokale http-Adressen (127.0.0.1, localhost, [::1]); alles andere wird mit einer Meldung abgelehnt, der bisherige Wert bleibt.
- **Alte SD-Turbo-Gewichte löschen** (nur sichtbar, wenn welche gefunden werden) — wer von einer Version vor 0.5 kommt, die eine andere Konversion des Modells in der Cache-API des Browsers ablegte, löscht diese ~2,5 GB hier mit einem Klick. Die 0.6-Engine nutzt eigene Dateien und liest die alten nie.

## Funktionsweise

Das Plugin besitzt die Oberfläche — Prompt, Stile, Verlauf, Ablageort — und eines von vier **Backends** besitzt die Erzeugung (Image Playground steht oben bei den vier Wegen):

**Eingebaute Engine.** Das gewählte Katalog-Modell (SD-Turbo oder SDXL-Turbo) läuft in Obsidian über [onnxruntime-web](https://onnxruntime.ai/docs/tutorials/web/) auf dem WebGPU-Backend. Die Modell-Dateien sind die **eigene ONNX-Konversion** dieses Plugins aus den offiziellen `stabilityai/sd-turbo`- bzw. `stabilityai/sdxl-turbo`-Gewichten (fp16-Gewichte, fp32-Ein-/Ausgänge), veröffentlicht im Modell-Repository des Plugins samt Lizenz und Hinweis; das Konversionsskript liegt in `tools/convert/`. Beim ersten Lauf nach dem Start von Obsidian (oder nach einem Modellwechsel) werden die Sessions des Modells geladen — drei bei SD-Turbo (Text-Encoder, UNet, VAE-Decoder), vier bei SDXL-Turbo (zwei Text-Encoder, UNet, VAE-Decoder) — die Statuszeile zählt die Sekunden —, danach kostet jedes Bild einen Text-Encoder-Durchlauf, 1–8 UNet-Schritte und einen VAE-Decode. SDXL-Turbos UNet allein ist ≈ 5 GB groß und sprengt sowohl die Einzeldatei-Grenze von ONNX als auch die des JS-Heaps im Browser — die Konversion stückelt es deshalb in External-Data-Buckets, die die Engine beim Laden wieder zusammensetzt. Die Pipeline (CLIP-Tokenizer, Euler-Ancestral-Scheduler, geseedetes Rauschen) ist reines TypeScript und gegen Fake-Sessions getestet.

**Server.** Eine Erzeugung ist ein `POST /sdapi/v1/txt2img` gegen den eingetragenen Endpunkt, mit nichts als den generischen Parametern des Panels (Prompt, Negativ-Prompt, Größe, Schritte, CFG, Seed). Mit einer Vorlage ist es stattdessen ein `POST /sdapi/v1/img2img`, das auch das Bild und die Änderungsstärke trägt. Währenddessen fragt das Panel einmal pro Sekunde `GET /sdapi/v1/progress` nach einem Prozentwert — ein Server ohne diesen Endpunkt (Draw Things antwortet 404) zeigt stattdessen einen Sekundenzähler, und das Plugin fragt nach dem ersten 404 nicht mehr. Verbindungstest und Modellname in der Statuszeile kommen aus `GET /sdapi/v1/options`. Alle diese Aufrufe gehen über Obsidians eigenes `requestUrl`, das keinen Browser-CORS-Regeln unterliegt. Es kennt weder Abbruch noch Timeout, das Plugin setzt deshalb eigene Grenzen: 3 Sekunden für den Verbindungstest, 1 Sekunde für eine Fortschrittsabfrage, 30 Minuten für eine Erzeugung. Ohne sie hinge das Panel an einem unerreichbaren Server ewig, statt ihn als unerreichbar zu melden.

**ComfyUI.** Das Plugin lädt die Bilder hoch, die eine Aufgabe braucht (`POST /upload/image`), schickt den ausgefüllten Workflow (`POST /prompt`), fragt einmal pro Sekunde mit `GET /history/<id>`, ob der Auftrag fertig ist, und holt dann das Bild mit `GET /view`. Der Prozentwert kommt über eine WebSocket-Verbindung (`/ws`), falls der Server eine annimmt. `GET /system_stats` dient dem Verbindungstest und der Speicherzeile, und `POST /free` geht nach einem Lauf nur dann raus, wenn **Modelle nach jedem Lauf entladen** an ist.

So oder so landet das Bild als gewöhnlicher Anhang im Vault. Das Rezept dahinter (Prompt, Seed, Schritte, Größe, CFG, Modell, Zeit) wandert in die lokale Datendatei des Plugins, aus der der Verlaufs-Tab liest — die Bilddatei selbst hängt nicht vom Plugin ab.

## Wie Netzwerk und Speicher genutzt werden

**Ab Werk lädt das Plugin nichts herunter.** Die eingebaute Engine braucht Modell-Dateien und holt sie **je Modell einmal, nur wenn du auf Herunterladen klickst** (im Generator-Panel oder in den Einstellungen) — welches der beiden Katalog-Modelle geladen wird, entscheidest du; nichts anderes wird automatisch geholt. Beide kommen aus dem Modell-Repository dieses Plugins auf Hugging Face, das die Downloads an eigene Auslieferungsserver weiterleitet (Adressen unter `hf.co`):

**SD-Turbo** (Vorgabe, ≈ 2,6 GB gesamt):

| Datei | Größe | Was es ist | Lizenz |
|---|---|---|---|
| `sd-turbo/text_encoder/model.onnx` | ≈ 681 MB | CLIP-Text-Encoder (fp16) | Stability AI Community License |
| `sd-turbo/unet/model.onnx` | ≈ 1,7 GB | UNet (fp16) | Stability AI Community License |
| `sd-turbo/vae_decoder/model.onnx` | ≈ 99 MB | VAE-Decoder (fp16) | Stability AI Community License |
| `sd-turbo/vae_encoder/model.onnx` | ≈ 68 MB | VAE-Encoder (fp16) — für img2img | Stability AI Community License |
| `sd-turbo/tokenizer/vocab.json`, `merges.txt` | ≈ 1,6 MB | CLIP-BPE-Tokenizer-Daten | (Teil des Modell-Releases) |

**SDXL-Turbo** (optionales zweites Modell, ≈ 7,1 GB gesamt):

| Datei | Größe | Was es ist | Lizenz |
|---|---|---|---|
| `sdxl-turbo/text_encoder/model.onnx` | ≈ 246 MB | CLIP-L-Text-Encoder (fp16) | Stability AI Community License |
| `sdxl-turbo/text_encoder_2/model.onnx` | ≈ 1,4 GB | OpenCLIP-bigG-Text-Encoder (fp16) | Stability AI Community License |
| `sdxl-turbo/unet/model.onnx` + 13 External-Data-Buckets | ≈ 5,1 GB | UNet (fp16, auf mehrere Dateien gestückelt — keine Einzeldatei über 2 GB) | Stability AI Community License |
| `sdxl-turbo/vae_decoder/model.onnx` | ≈ 198 MB | VAE-Decoder (fp32 — siehe Hinweis unten) | Stability AI Community License |
| `sdxl-turbo/vae_encoder/model.onnx` | ≈ 137 MB | VAE-Encoder (fp32 — dieselbe gemessene fp16-Bereichsgrenze wie beim Decoder) — für img2img | Stability AI Community License |
| `sdxl-turbo/tokenizer{,_2}/vocab.json`, `merges.txt` | ≈ 3,2 MB | CLIP-BPE-Tokenizer-Daten, beide Encoder | (Teil des Modell-Releases) |

SDXL-Turbos VAE-Decoder **und** VAE-Encoder bleiben beide **fp32** — beide gemessenen Aktivierungen überschreiten unter der WebGPU-Ausführung den fp16-Wertebereich (der Encoder-Peak liegt bei rund 300.000–500.000), und beim Decoder erzeugte das ein stilles, fehlerfreies rein schwarzes Bild ohne jedes andere Symptom. Alles andere in beiden Modellen bleibt fp16.

Gemeinsam für beide Modelle:

| Datei | Größe | Was es ist | Lizenz |
|---|---|---|---|
| `runtime/ort-<version>/ort-wasm-simd-threaded.asyncify.wasm` | ≈ 24 MB | ONNX Runtime Web (dieselbe Version, gegen die das Plugin gebaut ist) | MIT |

Jede Datei wird vor der Verwendung gegen eine im Plugin hinterlegte SHA-256 geprüft; bei Abweichung wird sie verworfen und gemeldet. Vor dem Download jedes anderen Modells als der Vorgabe (derzeit nur SDXL-Turbo) zeigt das Plugin einen Bestätigungsdialog mit dessen Größe und dem Hinweis zur Speicherspitze oben — Abbrechen lädt nichts. Die Dateien liegen in der Cache-API des Browsers im Obsidian-Profil — **außerhalb deines Vaults**, werden also nie gesynct — und **Entfernen** in den Einstellungen löscht sie wieder. Ein Download lässt sich jederzeit abbrechen; fertige Dateien bleiben.

**Wo liegen die Modelle?** Einmal je Obsidian-Profil, nicht je Vault: Die Modelle und die ONNX-Laufzeit liegen in der Cache-API des Browsers im Obsidian-Profil, jeder Vault, den du in diesem Profil öffnest, nutzt also dieselbe Kopie (SD-Turbo ≈ 2,6 GB, SDXL-Turbo ≈ 7,1 GB; die Laufzeit teilen sich beide). Sie liegen nicht im Vault-Ordner, Obsidian Sync nimmt sie deshalb nicht auf deine anderen Geräte mit — jedes Gerät lädt einmal. **Entfernen** in den Einstellungen löscht die Dateien des gewählten Modells wieder (die Rückfrage nennt ihre Größe) und lässt die geteilte Laufzeit stehen. Der Speicherort lässt sich nicht auf einen Ordner deiner Wahl verlegen, weil die Cache-API auf keinen Ordner zeigen kann. Im Server-Modus lädt das Plugin nichts und nutzt die Modelle, die dein Draw Things, AUTOMATIC1111, Forge, SD.Next oder ComfyUI schon hat.

Das sind alle Verbindungen, die das Plugin aufbaut. Im Server- und im ComfyUI-Modus gehen sie an den Bildserver, den du gewählt hast: an die Adresse aus den Einstellungen oder an die Bild-Endpunkte des LLM Endpoint Managers, falls er installiert ist.

| Engine | Anfrage | Wozu | Wann |
|---|---|---|---|
| Eingebaut | `GET` von der Download-Quelle | die oben genannten Dateien | nur nach Klick auf **Herunterladen** |
| Server | `GET /sdapi/v1/options` | antwortet der Server, welches Modell ist aktiv | Server-Prüfung (siehe unten) |
| Server | `POST /sdapi/v1/txt2img` oder, mit einer Vorlage, `/sdapi/v1/img2img` | schickt Prompt, Einstellungen und Vorlage, liefert das Ergebnis | beim Generieren |
| Server | `GET /sdapi/v1/progress` | Prozentwert | einmal pro Sekunde während eines Laufs |
| ComfyUI | `GET /system_stats` | antwortet der Server, wie viel Speicher ist frei | Server-Prüfung (siehe unten) und nach jedem Lauf |
| ComfyUI | WebSocket `/ws` | Prozentwert | während eines Laufs |
| ComfyUI | `POST /upload/image` | schickt das Ausgangsbild, die Maske und weitere Referenzbilder | zu Beginn eines Laufs, der Bilder braucht |
| ComfyUI | `POST /prompt` | schickt den Workflow mit deinem Prompt und deinen Einstellungen | zu Beginn eines Laufs |
| ComfyUI | `GET /history/<id>`, dann `GET /view` | ist der Auftrag fertig, danach das fertige Bild | einmal pro Sekunde während eines Laufs, dann einmal |
| ComfyUI | `POST /free` | bittet den Server, seine Modelle zu entladen | nach einem Lauf, nur mit **Modelle nach jedem Lauf entladen** |
| Image Playground | keine durch das Plugin | der Prompt geht über einen `shortcuts://`-Link an die Kurzbefehle-App | beim Generieren |

- **Die Server-Prüfung** läuft beim Laden des Plugins, nach einem Wechsel von Engine oder Adresse (auch wenn er über Sync ankommt), wenn der LLM Endpoint Manager ein- oder ausgeschaltet wird oder einen seiner Endpunkte ändert (während eines Laufs: wenn er endet), nach einem fehlgeschlagenen Lauf und beim Klick auf **Verbindung testen** oder **Erneut versuchen**. Auch ein anderes Plugin kann sie über `recheck()` auslösen, ebenso der Befehl `check-server`.
- **Mit dem LLM Endpoint Manager** schlägt das Plugin den Endpunkt außerdem vor jedem Lauf neu nach. Bei *automatisch (erster erreichbarer)* fragt es die Bild-Endpunkte nacheinander, bis einer antwortet. Bevor ein Lauf an eine noch nicht geprüfte Adresse geht, fragt es den Server nach seinem Status (`/sdapi/v1/options` oder `/system_stats`), ohne Prompt und Bild, und sendet nichts, wenn es kein Server des gewählten Modus ist.
- **ComfyUI behält die Bilder, die es bekommt:** Hochgeladenes landet in seinem Eingabe-Ordner, und das Plugin löscht es dort nicht.
- Links im Panel und in den Einstellungen öffnen sich in deinem Browser, wenn du sie anklickst. Keine Telemetrie.

- Mit der eingebauten Engine verlassen Prompts und erzeugte Bilder deinen Rechner nie; für die anderen Modi siehe den Anfang dieser Seite.
- Erzeugte Bilder werden als normale Anhänge in deinem Vault gespeichert, genau wie ein Bild, das du selbst hinzufügst. Der Verlauf (Prompts, Seeds, Einstellungen) liegt in der lokalen Datendatei des Plugins, ebenfalls auf deinem Rechner.
- **Upgrade von einer Version vor 0.5?** Diese Fassungen legten eine andere Modell-Konversion (~2,5 GB) in der Cache-API ab. Die 0.6-Engine nutzt sie nicht; das Plugin zeigt einmalig einen Hinweis, wenn es sie findet, und **Einstellungen → Alte SD-Turbo-Gewichte löschen** entfernt sie.

## Datenschutz

- **Keine Telemetrie.** Das Plugin erhebt, überträgt und meldet keinerlei Nutzungsdaten, Prompts oder Bilder.
- **Kein Netzzugriff** außer (a) dem Modell-Download, den du selbst anstößt, von der in den Einstellungen gezeigten Download-Quelle, und (b) im Server- und ComfyUI-Modus dem Bildserver, den du gewählt hast, samt einer Prüfung beim Laden des Plugins. [Wie Netzwerk und Speicher genutzt werden](#wie-netzwerk-und-speicher-genutzt-werden) führt jede Anfrage auf. Image Playground läuft über Apples Kurzbefehle-App, siehe oben auf dieser Seite.

## Modell & Lizenzen

- **Plugin-Code:** AGPL-3.0-or-later (siehe [`LICENSE`](https://github.com/johannes-kaindl/local-image-generator/blob/main/LICENSE)).
- **Eingebaute Modelle:** zwei Katalog-Einträge, beide von Stability AI, beide weiterverteilt als eigene ONNX-Konversion dieses Plugins (fp16-Gewichte, fp32-Ein-/Ausgänge) unter der [Stability AI Community License](https://huggingface.co/stabilityai/sd-turbo/blob/main/LICENSE.md) — frei für Forschung, nicht-kommerzielle und begrenzt kommerzielle Nutzung; lies die Lizenz, bevor du erzeugte Bilder kommerziell verwendest. *Powered by Stability AI.* Konversionen sind aus den offiziellen Gewichten mit `tools/convert-model.sh <sd-turbo|sdxl-turbo>` reproduzierbar; keine Drittkonversion ist beteiligt.
  - [SD-Turbo](https://huggingface.co/stabilityai/sd-turbo) — die Vorgabe.
  - [SDXL-Turbo](https://huggingface.co/stabilityai/sdxl-turbo) — das optionale zweite Modell, schärfere Bilder bis 1024×1024, ≈ 7,1 GB.
- **Server- und ComfyUI-Modus:** das Modell ist, was deine Server-App geladen hat — seine Lizenz gilt für die Bilder, die es erzeugt. Prüfe seine Modellkarte, bevor du erzeugte Bilder verwendest, besonders kommerziell.

## Ausblick

Die Trennung von Oberfläche und Backends hält beide Hälften austauschbar — img2img, die Anbieter-API für andere Obsidian-Plugins und SDXL-Turbo als zweites eingebautes Modell standen hier einmal als Ideen und sind seither erschienen. Weitere eingebaute Katalogeinträge bleiben eine Option, sobald sich das Format bewährt hat.

## Dokumentation

- [Dokumentations-Index](https://github.com/johannes-kaindl/local-image-generator/blob/main/docs/README.md) — alle Anleitungen an einem Ort (englisch).
- [Getting started](https://github.com/johannes-kaindl/local-image-generator/blob/main/docs/getting-started.md) — von der Installation zum ersten Bild.
- [Troubleshooting](https://github.com/johannes-kaindl/local-image-generator/blob/main/docs/troubleshooting.md) — die genaue Meldung, ihre Ursache und die Abhilfe.

## Lizenz

AGPL-3.0-or-later — siehe [LICENSE](https://github.com/johannes-kaindl/local-image-generator/blob/main/LICENSE). Die Lizenzierung der Modelle ist eine eigene Sache — siehe [Modell & Lizenzen](#modell--lizenzen) oben.
