// vendored from obsidian-kit@0.161.1, src/apps/local-image-generator/strings.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Plugin-eigene UI-Chrome-Strings (Buttons, Settings, Notices). registerI18n() wird EINMALIG
// im onload aufgerufen (vor addCommand/addSettingTab/addRibbonIcon/registerView), siehe
// Vault-Cockpit `_SDD/2026-07-17-i18n-design.md` §2.
//
// Key-Namespaces: cmd.* (Commands) · view.* (View-Titel/Tabs) · generate.* (Generate-Panel) ·
// status.* (Statuszeile) · empty.* (Leerzustände) · notice.* (new Notice(...)) ·
// settings.<gruppe>.* (Settings-Tab) · history.* (History-Panel) · modal.* (confirmAction) ·
// picker.* (Vorlagenbild-Auswahl) · confirm.* (Bestaetigungsdialoge ausserhalb von modal.*,
// z. B. vor einem grossen Modell-Download).
import { defineStrings } from "../../kit/i18n";

export const LOCAL_IMAGE_GENERATOR_STRINGS_EN: Record<string, string> = {
  "cmd.open": "Open image generator",

  "view.title": "Image generator",
  "view.tabGenerate": "Generate",
  "view.tabHistory": "History",

  "generate.promptPlaceholder": "Describe the image…",
  "generate.button.generate": "Generate",
  "generate.button.reroll": "Reroll",
  "generate.button.create": "Create",
  "generate.button.insert": "Insert",
  "generate.modelInfo": "Model: {0}",
  "generate.modelInApp": "Model: (chosen in the server app)",
  "generate.negativePrompt": "Negative prompt",
  "generate.negativePromptPlaceholder": "What to avoid…",
  "generate.size": "Size",
  "generate.model": "Model",
  "generate.steps": "Steps",
  "generate.cfg": "Guidance (CFG)",
  "generate.seed": "Seed",
  "generate.randomSeed": "Randomize seed",
  "generate.presetsLabel": "Styles",
  "generate.insertNeedsEditor": "Open a note to insert the image",
  "settings.gap.endpoint": "No server address",
  "settings.gap.model": "Model not downloaded",
  "generate.initImage": "Reference",
  "generate.initImagePick": "Choose…",
  "generate.initSketch": "Sketch…",
  "generate.initImageClear": "Remove",
  "generate.initImageNone": "No reference image",
  "generate.initImageFromResult": "Save & use as reference",
  "generate.initCrop": "Crop…",
  "generate.initPathCrop": "{0} (crop chosen)",
  "crop.title": "Choose the part of the image",
  "crop.frameLabel": "Crop frame: drag or use the arrow keys to move",
  "crop.handleLabel": "Drag or use the arrow keys to resize the crop frame",
  "crop.info": "Crop: {0} × {1} px of {2} × {3} px",
  "crop.whole": "Whole image",
  "crop.cancel": "Cancel",
  "crop.ok": "OK",
  "generate.denoising": "Change strength",
  "picker.title": "Choose a reference image",
  "menu.edit": "Edit image with ComfyUI",
  "menu.upscale": "Upscale image with ComfyUI",

  "status.ready": "Ready",
  "status.error": "Error: {0}",
  "status.noEndpoint": "No image server configured",
  "status.serverChecking": "Checking server…",
  "status.serverUnreachable": "Server unreachable — is the API enabled?",
  "status.contacting": "Contacting server…",
  "status.generatingPct": "Generating… {0}%",
  "status.generatingElapsed": "Generating… ({0})",
  "status.externalRun": "Another plugin is generating an image…",
  "status.externalRunPct": "Another plugin is generating an image… {0}%",

  "status.noWorkflow": "No workflow selected",
  "status.workflowMissing": "Workflow file not found: {0}",
  // Eigene Texte statt der Server-Fassung: der Endpunkt ist zwischen beiden Modi GETEILT, wer
  // aus dem Server-Modus umstellt, behaelt also seinen A1111-Endpunkt. „Is the API enabled?"
  // fuehrt dann in die Irre — der Server ist erreichbar, er ist nur der falsche.
  "status.noComfyEndpoint": "No ComfyUI server configured",
  "status.comfyUnreachable": "No ComfyUI at this address (default port 8188, or 8000 in the ComfyUI desktop app) — is it running?",
  "workflow.err.json": "The file is not valid JSON.",
  "workflow.err.notAnObject":
    "Not a workflow: expected an object of nodes. Export from ComfyUI with 'Save (API format)', not the normal save.",
  "workflow.err.noSampler": "No sampler found — no node takes positive, negative and latent_image together.",
  "workflow.err.ambiguous":
    "Several samplers found ({0}). Refiner chains aren't supported — the plugin can't tell which one to fill in.",
  "workflow.err.dangling": "The sampler's {0} input points to node {1}, which doesn't exist.",
  "workflow.err.noSteps":
    "This sampler has no steps field (SamplerCustom and similar take their step count from a sigmas node). Not supported yet.",
  "workflow.err.noSize":
    "The latent node carries no width/height, so the plugin can't set the size. Use EmptyLatentImage as the sampler's latent_image.",

  "empty.noImage": "Enter a prompt and press Generate.",
  "empty.noServer":
    "Connect a local image server such as Draw Things (enable its API server) or AUTOMATIC1111 (--api), then enter the endpoint in the settings.",
  "empty.noServerCta": "Open settings",
  "empty.unreachable": "The server did not respond. Is it running and the API enabled?",
  "empty.unreachableCta": "Retry",
  "workflow.err.ambiguousImage": "Several image inputs found ({0}). The plugin fills exactly one LoadImage with the init image.",
  "workflow.err.img2img":
    "The image reaches the sampler through VAEEncode (img2img with denoise). Not supported in ComfyUI mode yet; use an edit workflow.",
  "workflow.err.controlnet": "ControlNet workflows aren't supported yet.",
  "workflow.err.imageNotInLatent": "The image input doesn't reach the sampler's latent_image, so the plugin can't tell what it is for.",
  "workflow.err.noPrompt": "No text node feeds the sampler's positive input — the plugin has nowhere to put the instruction.",
  "workflow.err.ambiguousPrompt":
    "Several text nodes feed the sampler's positive input ({0}). Edit workflows with their own negative prompt aren't supported.",
  "workflow.err.noUpscaler": "An image input without a sampler or an upscale model — neither an edit nor an upscale workflow.",
  "workflow.role.txt2img": "generate",
  "workflow.role.edit": "edit",
  "workflow.role.upscale": "upscale",
  "workflow.noPrescale": "no ImageScale before the upscaler — on Apple GPUs the result comes out as stripes",
  "comfy.task.txt2img": "Generate",
  "comfy.task.edit": "Edit",
  "comfy.task.upscale": "Upscale",
  "comfy.task.none": "No valid {0} workflow in the workflow folder",
  "comfy.workflow": "Workflow",
  "comfy.taskGroup": "ComfyUI task",
  "comfy.selectionFallback": "Workflow {0} is missing or not usable — running {1} instead",
  "generate.button.edit": "Edit",
  "generate.button.upscale": "Upscale",
  "generate.instructionPlaceholder": "Describe the change, e.g. “turn it into a rainy evening, keep the shop unchanged”",
  "status.workflowFolderMissing": "Workflow folder not found: {0}",
  "empty.noWorkflow": "Pick a ComfyUI workflow to get started",
  "empty.noWorkflowCta": "Open settings",
  "empty.noComfyServer":
    "Start ComfyUI on this machine and enter its address in the settings — by default that is http://127.0.0.1:8188 (http://127.0.0.1:8000 in the ComfyUI desktop app).",
  "empty.comfyUnreachable":
    "Nothing that looks like ComfyUI answered at that address. ComfyUI listens on port 8188 by default (8000 in the desktop app) — and an endpoint left over from Draw Things or AUTOMATIC1111 will answer, but not to ComfyUI's API.",

  "generate.modelBuiltin": "Model: {0} (built-in)",
  "status.gpuChecking": "Checking GPU…",
  "status.starting": "Starting…",
  "status.gpuMissing.noWebgpu": "WebGPU is not available in this Obsidian — use a server (settings)",
  "status.gpuMissing.noF16": "The GPU has no shader-f16 — use a server (settings)",
  "status.notDownloaded": "Model not downloaded",
  "status.downloading": "Downloading {0} · {1} / {2} (file {3} of {4})",
  "status.verifying": "Verifying {0}…",
  "status.loadingModel": "Loading model into GPU… ({0})",
  "status.outOfMemory": "Not enough memory for this model — free up GPU memory or switch to a server backend.",
  "status.sessionTimeout": "Loading the model into the GPU is taking unusually long or got stuck silently. Click Generate to try again.",
  "empty.gpuMissing": "The built-in engine needs WebGPU with shader-f16. This Obsidian does not offer it — switch to a local image server in the settings.",
  "empty.notDownloaded": "The built-in model ({0}, {1}) is not downloaded yet. Nothing is downloaded before you click.",
  "empty.downloadCta": "Download model ({0})",
  "empty.notDownloadedPartial": "The built-in model ({0}) is partly downloaded — {1} of {2} are still missing. Nothing is downloaded before you click.",
  "empty.downloadCtaPartial": "Download the missing {0}",
  "empty.downloading": "Downloading the model. You can cancel; finished files are kept.",
  "empty.cancelCta": "Cancel download",
  "notice.modelReady": "Model downloaded and verified — ready to generate.",
  "notice.busy": "Not possible while an image is being generated — wait for it to finish.",
  "engine.integrityError": "Checksum mismatch for {0} — the file was discarded. Try the download again.",

  "notice.saveFailed": "Save failed: {0}",
  "notice.saved": "Saved: {0}",
  "notice.noteFailed": "Image saved to {0}, but the note failed: {1}",

  "settings.output.heading": "Output",
  "settings.output.folder": "Image folder",
  "settings.output.folderDesc":
    "Where generated images are saved. Leave empty to use Obsidian's attachment folder.",

  "settings.noteFolder": "Note folder",
  "settings.noteFolderDesc": "Where result notes are saved. Leave empty to put them next to the image.",

  "settings.createMode": "Create button",
  "settings.createModeDesc":
    "Whether Create saves just the image, or also a note with the settings in its frontmatter and the image embedded.",
  "settings.createModeImage": "Image only",
  "settings.createModeNote": "Image + note",

  "settings.defaultSteps": "Default steps",
  "settings.defaultStepsDesc": "Starting value of the steps slider (1–50). More steps trade speed for detail.",

  "settings.engine.heading": "Engine",
  "settings.engine.name": "Engine",
  "settings.engine.desc": "Built-in: an image model runs on your GPU inside Obsidian (downloaded once on request — see the model row below for which one and its size). Server: a local Draw Things / A1111-compatible server with its own models and full controls. ComfyUI: your own workflow file on a running ComfyUI server (default port 8188) — the plugin fills in prompt, seed, steps and size and leaves the rest of the graph alone. Image Playground: the only backend that works on mobile — Built-in, Server and ComfyUI need a desktop Obsidian install with a GPU or a reachable local server.",
  "settings.engine.builtin": "Built-in (on your GPU)",
  "settings.engine.playground": "Image Playground (Apple shortcut, mobile)",
  "settings.engine.server": "Server (Draw Things / A1111)",
  "settings.engine.comfy": "ComfyUI (your workflow)",
  "settings.model.name": "{0} model ({1})",
  "settings.model.desc": "{0} · {1}. Downloaded only when you click, verified by checksum, stored outside your vault. Applies to all vaults of this Obsidian profile.",
  "settings.model.download": "Download",
  "settings.model.cancel": "Cancel",
  "settings.model.remove": "Remove",
  "settings.model.removeConfirm": "Remove the downloaded model ({0}) from this device? You can download it again any time.",
  "settings.model.removed": "Model removed.",
  "settings.model.checking": "Checking",
  // Unter dem Statuswort der Modellzeile, darum ohne eigenes Verb.
  "settings.model.progress": "{0} · {1} / {2} (file {3} of {4})",
  "settings.builtinModel.name": "Model",
  "settings.builtinModel.desc": "Which built-in model this engine uses. Switching downloads nothing by itself — the download/remove row below follows the choice.",
  "settings.showModelPicker.name": "Show model picker in the panel",
  "settings.showModelPicker.desc": "Let the model also be switched from the Generate panel. Only shown once more than one built-in model is downloaded.",
  "confirm.bigModel.title": "Download {0}?",
  "confirm.bigModel.body": "Download {0}. Loading it onto the GPU for the first image briefly needs roughly double that — about 13 GB. On devices with 16 GB of memory that can get tight. Cancel downloads nothing.",
  "confirm.bigModel.bodyPartial": "{0} of {1} are missing and will be downloaded — the rest is already in the cache. Loading the full model onto the GPU for the first image still briefly needs roughly double its size — about 13 GB. On devices with 16 GB of memory that can get tight. Cancel downloads nothing.",
  "confirm.bigModel.cta": "Download",
  "settings.assetBaseUrl.name": "Download source",
  "settings.assetBaseUrl.desc": "Base URL of the model files. Default is the plugin's model repository; change it for a mirror or a local server. Only https addresses and local http addresses (127.0.0.1, localhost) are accepted. Downloaded files stay valid regardless of the URL.",
  "settings.assetBaseUrl.rejected": "Download source not accepted: only https or a local http address (127.0.0.1, localhost). The previous value stays.",
  "settings.server.name": "Server endpoint",
  "settings.server.desc":
    "A1111-compatible local image server — Draw Things (enable API server), AUTOMATIC1111 (--api), Forge, SD.Next.",
  // Dasselbe Feld, andere Software: der Endpunkt ist zwischen Server- und comfy-Modus
  // geteilt, und ein uebernommener A1111-Endpunkt ist hier der wahrscheinlichste Fehler.
  "settings.comfyServer.name": "ComfyUI endpoint",
  "settings.comfyServer.desc":
    "Address of your running ComfyUI server — by default http://127.0.0.1:8188 (8000 in the ComfyUI desktop app). This is the same field as the server endpoint above: an address left over from Draw Things or AUTOMATIC1111 stays here when you switch, and it will not serve ComfyUI's API.",
  "settings.server.test": "Test connection",
  // Kit-Baustein buildEndpointSourceSection() (Endpoint Manager, seit 0.15.0): zwei
  // UNABHAENGIGE Rollen am selben Manager statt zwei Settings-Felder (Entscheidung Johannes
  // 2026-09-17) — je eine Zeile in Server- und Comfy-Modus, mit rollen-eigenem Hinweistext.
  "settings.endpointSource.managed": "Endpoints come from the LLM Endpoint Manager",
  "settings.endpointSource.managedDescServer":
    "This plugin uses an endpoint configured in the LLM Endpoint Manager plugin (A1111-compatible: Draw Things, AUTOMATIC1111, Forge, SD.Next). Your previously entered endpoint stays saved and is used again if you disable the manager.",
  "settings.endpointSource.managedDescComfy":
    "This plugin uses an endpoint configured in the LLM Endpoint Manager plugin (a running ComfyUI server). Your previously entered endpoint stays saved and is used again if you disable the manager.",
  "settings.endpointSource.openManager": "Open manager settings",
  "settings.endpointSource.pickEndpoint": "Endpoint",
  "settings.endpointSource.automatic": "automatic (first reachable)",
  "settings.endpointSource.importLocal": "Copy your previously entered endpoint into the manager",
  "settings.endpointSource.imported": "Copied: {0} new, {1} merged.",
  "settings.endpointSource.importFailed": "Copying failed.",
  "settings.endpointSource.saveFailed": "Could not save the choice.",
  "settings.workflow.name": "Workflow folder",
  "settings.workflow.desc":
    "A vault folder with workflows exported from ComfyUI in API format (.json). The plugin recognizes each file's role from its graph — generate, edit or upscale — and fills in prompt, seed, steps and, when generating, negative prompt and size. Sampler, scheduler, CFG, LoRAs and upscalers stay as you built them.",
  "settings.workflow.placeholder": "Folder, e.g. Resources/ComfyUI",
  "settings.workflow.empty": "The folder holds no .json files.",
  "settings.workflow.rejected": "not usable: {0}",

  // Image Playground (Apple shortcut, Spec Baustein 5): honest about its limits right here,
  // not only in the docs — stylized output only, no negative prompts, no size control, no
  // img2img. Requires iOS/macOS 26+ and Apple Intelligence.
  "settings.playground.desc":
    "Exact name of the Apple Shortcut that runs Image Playground (see the setup guide, linked above). Requires iOS/macOS 26+ and Apple Intelligence. Image Playground only produces stylized output (animation, illustration, sketch) — never photorealistic images — and takes no negative prompt, no size, no CFG and no starting image. The generated file goes into your attachment folder, same as the other backends.",
  "status.noShortcut": "No Image Playground shortcut configured",
  "empty.noShortcut": "Set the exact Shortcut name in the plugin settings to use Image Playground.",
  "empty.noShortcutCta": "Open settings",
  "generate.modelPlayground": "Model: Image Playground (on-device, Apple Shortcut)",

  "notice.serverOk": "Server OK — model: {0}",
  "notice.serverFail": "Server not reachable. Check that it is running and the API is enabled.",

  "settings.legacy.delete": "Delete old SD-Turbo weights (~2.5 GB)",
  "settings.legacy.done": "Old weights deleted.",
  "notice.legacyHint": "Old in-process model weights found (~2.5 GB). You can delete them in the settings.",

  "settings.presets.heading": "Styles",
  "settings.areaEngineDesc": "Where images are made",
  "settings.areaOutputDesc": "What the generate button creates",
  "settings.areaPresetsDesc": "Style chips under the prompt",
  "settings.presets.desc": "Style chips shown under the prompt. Clicking a chip appends its text to the prompt.",
  "settings.presets.label": "Label",
  "settings.presets.suffix": "Prompt text",

  "history.empty": "No history yet. Generate an image to start.",
  "history.viewRecent": "Recent",
  "history.viewGrouped": "By prompt",
  "history.clear": "Clear all",
  "history.clearConfirm": "Clear the entire generation history? This cannot be undone.",
  "history.delete": "Delete entry",
  "history.recipe": "seed {0} · {1} steps · {2}",
  "history.variations.one": "1 variation",
  "history.variations.other": "{0} variations",

  "modal.cancel": "Cancel",
};

export const LOCAL_IMAGE_GENERATOR_STRINGS_DE: Record<string, string> = {
  "cmd.open": "Bildgenerator öffnen",

  "view.title": "Bildgenerator",
  "view.tabGenerate": "Generieren",
  "view.tabHistory": "Verlauf",

  "generate.promptPlaceholder": "Bild beschreiben…",
  "generate.button.generate": "Generieren",
  "generate.button.reroll": "Neu würfeln",
  "generate.button.create": "Erstellen",
  "generate.button.insert": "Einfügen",
  "generate.modelInfo": "Modell: {0}",
  "generate.modelInApp": "Modell: (in der Server-App gewählt)",
  "generate.negativePrompt": "Negativ-Prompt",
  "generate.negativePromptPlaceholder": "Was vermieden werden soll…",
  "generate.size": "Größe",
  "generate.model": "Modell",
  "generate.steps": "Schritte",
  "generate.cfg": "Guidance (CFG)",
  "generate.seed": "Seed",
  "generate.randomSeed": "Seed zufällig würfeln",
  "generate.presetsLabel": "Stile",
  "generate.insertNeedsEditor": "Notiz öffnen, um das Bild einzufügen",
  "settings.gap.endpoint": "Keine Serveradresse",
  "settings.gap.model": "Modell nicht geladen",
  "generate.initImage": "Vorlage",
  "generate.initImagePick": "Wählen…",
  "generate.initSketch": "Skizzieren…",
  "generate.initImageClear": "Entfernen",
  "generate.initImageNone": "Kein Vorlagenbild",
  "generate.initImageFromResult": "Speichern & als Vorlage",
  "generate.initCrop": "Ausschnitt…",
  "generate.initPathCrop": "{0} (Ausschnitt gewählt)",
  "crop.title": "Bildausschnitt wählen",
  "crop.frameLabel": "Ausschnitt-Rahmen: ziehen oder Pfeiltasten zum Verschieben",
  "crop.handleLabel": "Ziehen oder Pfeiltasten, um den Rahmen zu skalieren",
  "crop.info": "Ausschnitt: {0} × {1} px von {2} × {3} px",
  "crop.whole": "Ganzes Bild",
  "crop.cancel": "Abbrechen",
  "crop.ok": "OK",
  "generate.denoising": "Änderungsstärke",
  "picker.title": "Vorlagenbild wählen",
  "menu.edit": "Bild mit ComfyUI bearbeiten",
  "menu.upscale": "Bild mit ComfyUI hochskalieren",

  "status.ready": "Bereit",
  "status.error": "Fehler: {0}",
  "status.noEndpoint": "Kein Bildserver konfiguriert",
  "status.serverChecking": "Server wird geprüft…",
  "status.serverUnreachable": "Server nicht erreichbar — ist die API aktiviert?",
  "status.contacting": "Server wird kontaktiert…",
  "status.generatingPct": "Generiert… {0}%",
  "status.generatingElapsed": "Generiert… ({0})",
  "status.externalRun": "Ein anderes Plugin erzeugt gerade ein Bild…",
  "status.externalRunPct": "Ein anderes Plugin erzeugt gerade ein Bild… {0}%",

  "status.noWorkflow": "Kein Workflow gewählt",
  "status.workflowMissing": "Workflow-Datei nicht gefunden: {0}",
  "status.noComfyEndpoint": "Kein ComfyUI-Server konfiguriert",
  "status.comfyUnreachable": "Kein ComfyUI unter dieser Adresse (Standard-Port 8188, in der ComfyUI-Desktop-App 8000) — läuft es?",
  "workflow.err.json": "Die Datei ist kein gültiges JSON.",
  "workflow.err.notAnObject":
    "Kein Workflow: erwartet wird ein Objekt aus Knoten. In ComfyUI mit „Save (API format)“ exportieren, nicht normal speichern.",
  "workflow.err.noSampler": "Kein Sampler gefunden — kein Knoten nimmt positive, negative und latent_image zusammen entgegen.",
  "workflow.err.ambiguous":
    "Mehrere Sampler gefunden ({0}). Refiner-Ketten werden nicht unterstützt — das Plugin kann nicht entscheiden, welchen es füllt.",
  "workflow.err.dangling": "Der {0}-Eingang des Samplers zeigt auf Knoten {1}, den es nicht gibt.",
  "workflow.err.noSteps":
    "Dieser Sampler hat kein Steps-Feld (SamplerCustom und ähnliche beziehen ihre Schrittzahl aus einem sigmas-Knoten). Noch nicht unterstützt.",
  "workflow.err.noSize":
    "Der Latent-Knoten trägt kein width/height, das Plugin kann die Größe nicht setzen. Nimm EmptyLatentImage als latent_image des Samplers.",

  "empty.noImage": "Prompt eingeben und auf Generieren klicken.",
  "workflow.err.ambiguousImage": "Mehrere Bild-Eingänge gefunden ({0}). Das Plugin füllt genau ein LoadImage mit der Vorlage.",
  "workflow.err.img2img":
    "Das Bild kommt über VAEEncode zum Sampler (img2img mit Denoise). Im ComfyUI-Modus noch nicht unterstützt; nimm einen Bearbeiten-Workflow.",
  "workflow.err.controlnet": "ControlNet-Workflows werden noch nicht unterstützt.",
  "workflow.err.imageNotInLatent": "Der Bild-Eingang erreicht das latent_image des Samplers nicht, das Plugin weiß nicht, wozu er dient.",
  "workflow.err.noPrompt": "Kein Text-Knoten speist den positive-Eingang des Samplers — das Plugin hat keinen Ort für die Anweisung.",
  "workflow.err.ambiguousPrompt":
    "Mehrere Text-Knoten speisen den positive-Eingang des Samplers ({0}). Bearbeiten-Workflows mit eigenem Negativ-Prompt werden nicht unterstützt.",
  "workflow.err.noUpscaler": "Ein Bild-Eingang ohne Sampler und ohne Upscale-Modell — weder Bearbeiten noch Hochskalieren.",
  "workflow.role.txt2img": "Erzeugen",
  "workflow.role.edit": "Bearbeiten",
  "workflow.role.upscale": "Hochskalieren",
  "workflow.noPrescale": "kein ImageScale vor dem Upscaler — auf Apple-GPUs kommen Streifen heraus",
  "comfy.task.txt2img": "Erzeugen",
  "comfy.task.edit": "Bearbeiten",
  "comfy.task.upscale": "Hochskalieren",
  "comfy.task.none": "Kein gültiger Workflow für {0} im Workflow-Ordner",
  "comfy.workflow": "Workflow",
  "comfy.taskGroup": "ComfyUI-Aufgabe",
  "comfy.selectionFallback": "Workflow {0} fehlt oder ist nicht benutzbar — es rechnet stattdessen {1}",
  "generate.button.edit": "Bearbeiten",
  "generate.button.upscale": "Hochskalieren",
  "generate.instructionPlaceholder": "Beschreibe die Änderung, z. B. „mach daraus einen regnerischen Abend, der Laden bleibt unverändert“",
  "status.workflowFolderMissing": "Workflow-Ordner nicht gefunden: {0}",
  "empty.noWorkflow": "Wähle einen ComfyUI-Workflow, um loszulegen",
  "empty.noWorkflowCta": "Einstellungen öffnen",
  "empty.noComfyServer":
    "Starte ComfyUI auf diesem Rechner und trage seine Adresse in den Einstellungen ein — standardmäßig ist das http://127.0.0.1:8188 (in der ComfyUI-Desktop-App http://127.0.0.1:8000).",
  "empty.comfyUnreachable":
    "Unter dieser Adresse hat nichts geantwortet, das nach ComfyUI aussieht. ComfyUI hört standardmäßig auf Port 8188 (in der Desktop-App 8000) — und ein Endpunkt, der noch von Draw Things oder AUTOMATIC1111 stammt, antwortet zwar, aber nicht auf ComfyUIs API.",
  "empty.noServer":
    "Verbinde einen lokalen Bildserver wie Draw Things (API-Server aktivieren) oder AUTOMATIC1111 (--api) und trage den Endpunkt in den Einstellungen ein.",
  "empty.noServerCta": "Einstellungen öffnen",
  "empty.unreachable": "Der Server hat nicht geantwortet. Läuft er, und ist die API aktiviert?",
  "empty.unreachableCta": "Erneut versuchen",

  "generate.modelBuiltin": "Modell: {0} (eingebaut)",
  "status.gpuChecking": "Prüfe GPU…",
  "status.starting": "Starte…",
  "status.gpuMissing.noWebgpu": "WebGPU ist in diesem Obsidian nicht verfügbar — Server verwenden (Einstellungen)",
  "status.gpuMissing.noF16": "Die GPU hat kein shader-f16 — Server verwenden (Einstellungen)",
  "status.notDownloaded": "Modell nicht heruntergeladen",
  "status.downloading": "Lade {0} · {1} / {2} (Datei {3} von {4})",
  "status.verifying": "Prüfe {0}…",
  "status.loadingModel": "Lade Modell in die GPU… ({0})",
  "status.outOfMemory": "Nicht genug Speicher für dieses Modell — GPU-Speicher freigeben oder auf einen Server umsteigen.",
  "status.sessionTimeout": "Das Laden des Modells auf die GPU dauert ungewöhnlich lange oder ist lautlos hängen geblieben. Klicke auf Generieren, um es erneut zu versuchen.",
  "empty.gpuMissing": "Die eingebaute Engine braucht WebGPU mit shader-f16. Dieses Obsidian bietet das nicht — in den Einstellungen auf einen lokalen Bild-Server umstellen.",
  "empty.notDownloaded": "Das eingebaute Modell ({0}, {1}) ist noch nicht heruntergeladen. Ohne Klick wird nichts geladen.",
  "empty.downloadCta": "Modell herunterladen ({0})",
  "empty.notDownloadedPartial": "Das eingebaute Modell ({0}) ist teilweise geladen — es fehlen noch {1} von {2}. Ohne Klick wird nichts geladen.",
  "empty.downloadCtaPartial": "Fehlende {0} herunterladen",
  "empty.downloading": "Das Modell wird geladen. Abbrechen ist möglich; fertige Dateien bleiben.",
  "empty.cancelCta": "Download abbrechen",
  "notice.modelReady": "Modell heruntergeladen und geprüft — bereit zum Generieren.",
  "notice.busy": "Während ein Bild entsteht nicht möglich — bitte das Ende abwarten.",
  "engine.integrityError": "Prüfsumme von {0} stimmt nicht — die Datei wurde verworfen. Download erneut versuchen.",

  "notice.saveFailed": "Speichern fehlgeschlagen: {0}",
  "notice.saved": "Gespeichert: {0}",
  "notice.noteFailed": "Bild wurde unter {0} gespeichert, aber die Notiz ist fehlgeschlagen: {1}",

  "settings.output.heading": "Ausgabe",
  "settings.output.folder": "Bilderordner",
  "settings.output.folderDesc":
    "Wo generierte Bilder gespeichert werden. Leer lassen, um Obsidians Anhang-Ordner zu verwenden.",

  "settings.noteFolder": "Notizordner",
  "settings.noteFolderDesc": "Wo Ergebnis-Notizen gespeichert werden. Leer lassen, um sie neben dem Bild abzulegen.",

  "settings.createMode": "Erstellen-Knopf",
  "settings.createModeDesc":
    "Ob „Erstellen“ nur das Bild speichert oder zusätzlich eine Notiz mit den Einstellungen im Frontmatter und eingebettetem Bild.",
  "settings.createModeImage": "Nur Bild",
  "settings.createModeNote": "Bild + Notiz",

  "settings.defaultSteps": "Standard-Schritte",
  "settings.defaultStepsDesc": "Startwert des Schritte-Reglers (1–50). Mehr Schritte tauschen Geschwindigkeit gegen Detail.",

  "settings.engine.heading": "Engine",
  "settings.engine.name": "Engine",
  "settings.engine.desc": "Eingebaut: ein Bildmodell rechnet auf deiner GPU in Obsidian (einmal auf Wunsch geladen — welches und wie groß steht in der Modell-Zeile darunter). Server: ein lokaler Draw-Things-/A1111-kompatibler Server mit eigenen Modellen und vollen Reglern. ComfyUI: dein eigener Workflow auf einem laufenden ComfyUI-Server (Standard-Port 8188) — das Plugin setzt Prompt, Seed, Steps und Größe ein und lässt den Rest des Graphen in Ruhe. Image Playground: das einzige Backend, das mobil funktioniert — Eingebaut, Server und ComfyUI brauchen ein Desktop-Obsidian mit GPU bzw. einen erreichbaren lokalen Server.",
  "settings.engine.builtin": "Eingebaut (auf deiner GPU)",
  "settings.engine.server": "Server (Draw Things / A1111)",
  "settings.engine.comfy": "ComfyUI (dein Workflow)",
  "settings.engine.playground": "Image Playground (Apple-Kurzbefehl, mobil)",
  "settings.model.name": "{0}-Modell ({1})",
  "settings.model.desc": "{0} · {1}. Wird nur nach Klick geladen, per Prüfsumme geprüft, außerhalb des Vaults abgelegt. Gilt für alle Vaults dieses Obsidian-Profils.",
  "settings.model.download": "Herunterladen",
  "settings.model.cancel": "Abbrechen",
  "settings.model.remove": "Entfernen",
  "settings.model.removeConfirm": "Das heruntergeladene Modell ({0}) von diesem Gerät entfernen? Du kannst es jederzeit erneut laden.",
  "settings.model.removed": "Modell entfernt.",
  "settings.model.checking": "Wird geprüft",
  "settings.model.progress": "{0} · {1} / {2} (Datei {3} von {4})",
  "settings.builtinModel.name": "Modell",
  "settings.builtinModel.desc": "Welches eingebaute Modell diese Engine nutzt. Der Wechsel selbst lädt nichts — die Download-/Entfernen-Zeile darunter folgt der Wahl.",
  "settings.showModelPicker.name": "Modellwahl im Panel anzeigen",
  "settings.showModelPicker.desc": "Erlaubt den Modellwechsel auch aus dem Generate-Panel. Erscheint erst, wenn mehr als ein eingebautes Modell heruntergeladen ist.",
  "confirm.bigModel.title": "{0} herunterladen?",
  "confirm.bigModel.body": "{0} herunterladen. Beim ersten Bild braucht das Laden ins GPU-Gedächtnis kurzzeitig etwa das Doppelte — rund 13 GB. Auf Geräten mit 16 GB Arbeitsspeicher kann das knapp werden. Abbrechen lädt nichts.",
  "confirm.bigModel.bodyPartial": "Es fehlen {0} von {1} — der Rest liegt schon im Zwischenspeicher. Beim ersten Bild wird trotzdem das ganze Modell ins GPU-Gedächtnis geladen, kurzzeitig etwa das Doppelte seiner Größe — rund 13 GB. Auf Geräten mit 16 GB Arbeitsspeicher kann das knapp werden. Abbrechen lädt nichts.",
  "confirm.bigModel.cta": "Herunterladen",
  "settings.assetBaseUrl.name": "Download-Quelle",
  "settings.assetBaseUrl.desc": "Basis-URL der Modell-Dateien. Standard ist das Modell-Repository des Plugins; für einen Spiegel oder lokalen Server änderbar. Angenommen werden nur https-Adressen und lokale http-Adressen (127.0.0.1, localhost). Geladene Dateien bleiben unabhängig von der URL gültig.",
  "settings.assetBaseUrl.rejected": "Download-Quelle nicht angenommen: nur https oder eine lokale http-Adresse (127.0.0.1, localhost). Der bisherige Wert bleibt.",
  "settings.server.name": "Server-Endpoint",
  "settings.server.desc":
    "A1111-kompatibler lokaler Bild-Server — Draw Things (API-Server aktivieren), AUTOMATIC1111 (--api), Forge, SD.Next.",
  "settings.comfyServer.name": "ComfyUI-Endpoint",
  "settings.comfyServer.desc":
    "Adresse deines laufenden ComfyUI-Servers — standardmäßig http://127.0.0.1:8188 (in der ComfyUI-Desktop-App 8000). Es ist dasselbe Feld wie der Server-Endpoint darüber: eine Adresse, die noch von Draw Things oder AUTOMATIC1111 stammt, bleibt beim Umschalten stehen und bedient ComfyUIs API nicht.",
  "settings.server.test": "Verbindung testen",
  "settings.endpointSource.managed": "Endpunkte kommen vom LLM Endpoint Manager",
  "settings.endpointSource.managedDescServer":
    "Dieses Plugin nutzt einen im Plugin LLM Endpoint Manager konfigurierten Endpunkt (A1111-kompatibel: Draw Things, AUTOMATIC1111, Forge, SD.Next). Dein bisher eingetragener Endpunkt bleibt gespeichert und gilt wieder, falls du den Manager deaktivierst.",
  "settings.endpointSource.managedDescComfy":
    "Dieses Plugin nutzt einen im Plugin LLM Endpoint Manager konfigurierten Endpunkt (ein laufender ComfyUI-Server). Dein bisher eingetragener Endpunkt bleibt gespeichert und gilt wieder, falls du den Manager deaktivierst.",
  "settings.endpointSource.openManager": "Manager-Einstellungen öffnen",
  "settings.endpointSource.pickEndpoint": "Endpunkt",
  "settings.endpointSource.automatic": "automatisch (erster erreichbarer)",
  "settings.endpointSource.importLocal": "Deinen bisher eingetragenen Endpunkt in den Manager übernehmen",
  "settings.endpointSource.imported": "Übernommen: {0} neu, {1} zusammengeführt.",
  "settings.endpointSource.importFailed": "Übernahme fehlgeschlagen.",
  "settings.endpointSource.saveFailed": "Die Wahl konnte nicht gespeichert werden.",
  "settings.workflow.name": "Workflow-Ordner",
  "settings.workflow.desc":
    "Ein Vault-Ordner mit aus ComfyUI im API-Format exportierten Workflows (.json). Das Plugin erkennt die Rolle jeder Datei an ihrem Graphen — Erzeugen, Bearbeiten oder Hochskalieren — und setzt Prompt, Seed, Steps und beim Erzeugen Negativ-Prompt und Größe ein. Sampler, Scheduler, CFG, LoRAs und Upscaler bleiben, wie du sie gebaut hast.",
  "settings.workflow.placeholder": "Ordner, z. B. Ressourcen/ComfyUI",
  "settings.workflow.empty": "Der Ordner enthält keine .json-Dateien.",
  "settings.workflow.rejected": "nicht benutzbar: {0}",

  "settings.playground.desc":
    "Exakter Name des Apple-Kurzbefehls, der Image Playground ausführt (siehe die verlinkte Einrichtungsanleitung oben). Braucht iOS/macOS 26+ und Apple Intelligence. Image Playground liefert nur stilisierte Ausgaben (Animation, Illustration, Sketch) — nie fotorealistische Bilder — und kennt weder Negativ-Prompt noch Größe, CFG oder ein Ausgangsbild. Die erzeugte Datei landet in deinem Anhang-Ordner, wie bei den anderen Backends.",
  "status.noShortcut": "Kein Image-Playground-Kurzbefehl konfiguriert",
  "empty.noShortcut": "Trage den exakten Kurzbefehl-Namen in den Plugin-Einstellungen ein, um Image Playground zu nutzen.",
  "empty.noShortcutCta": "Einstellungen öffnen",
  "generate.modelPlayground": "Modell: Image Playground (on-device, Apple-Kurzbefehl)",

  "notice.serverOk": "Server OK — Modell: {0}",
  "notice.serverFail": "Server nicht erreichbar. Prüfe, ob er läuft und die API aktiviert ist.",

  "settings.legacy.delete": "Alte SD-Turbo-Gewichte löschen (~2,5 GB)",
  "settings.legacy.done": "Alte Gewichte gelöscht.",
  "notice.legacyHint": "Alte In-Process-Modellgewichte gefunden (~2,5 GB). Du kannst sie in den Einstellungen löschen.",

  "settings.presets.heading": "Stile",
  "settings.areaEngineDesc": "Womit Bilder entstehen",
  "settings.areaOutputDesc": "Was der Erstellen-Knopf anlegt",
  "settings.areaPresetsDesc": "Stil-Chips unter dem Prompt",
  "settings.presets.desc": "Stil-Chips unter dem Prompt. Ein Klick auf einen Chip hängt dessen Text an den Prompt an.",
  "settings.presets.label": "Beschriftung",
  "settings.presets.suffix": "Prompt-Text",

  "history.empty": "Noch kein Verlauf. Erstelle ein Bild, um zu starten.",
  "history.viewRecent": "Zuletzt",
  "history.viewGrouped": "Nach Prompt",
  "history.clear": "Alles löschen",
  "history.clearConfirm": "Den gesamten Generierungsverlauf löschen? Das kann nicht rückgängig gemacht werden.",
  "history.delete": "Eintrag löschen",
  "history.recipe": "Seed {0} · {1} Schritte · {2}",
  "history.variations.one": "1 Variante",
  "history.variations.other": "{0} Varianten",

  "modal.cancel": "Abbrechen",
};

/** Registriert EN/DE bei der vendorten i18n-Engine. Einmalig vor dem ersten t()-Aufruf
 *  (main.ts ruft dies im onload auf, vor addCommand/addSettingTab/addRibbonIcon/registerView). */
export const LOCAL_IMAGE_GENERATOR_STRINGS = { en: LOCAL_IMAGE_GENERATOR_STRINGS_EN, de: LOCAL_IMAGE_GENERATOR_STRINGS_DE };

/** Registriert die Texte. Der Einstieg tut das über `initPluginLanguage`; Tests und Treiber ohne Obsidian rufen diese Funktion. */
export function registerI18n(): void {
  defineStrings(LOCAL_IMAGE_GENERATOR_STRINGS);
}
