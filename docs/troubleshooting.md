---
plugin: local-image-generator
bereich: how-to
summary: "Each entry starts with what you see — the wording is the plugin's own English text — then the cause and what to do."
---

# Troubleshooting

Each entry starts with what you see — the wording is the plugin's own English text — then the cause and what to do. If yours is not here, see [Getting help](#getting-help).

## The model is not downloaded

> The built-in model (SD-Turbo, …) is not downloaded yet. Nothing is downloaded before you click.

**Cause:** the built-in engine needs its model files, and the plugin never fetches them on its own.

**Fix:** click **Download model** in the panel, or use the model row under **Settings → Local Image Generator → Engine**. If the panel says the model is *partly downloaded*, the button reads **Download the missing …** and fetches only what is left.

## Checksum mismatch

> Checksum mismatch for … — the file was discarded. Try the download again.

**Cause:** a downloaded file did not match the checksum pinned in the plugin, so it was thrown away. Usually a broken connection or a mirror that serves a different file.

**Fix:** click the download button again; finished, valid files are kept. If you changed **Download source** under **Advanced**, set it back to the default and try again.

## The built-in engine is unavailable

> WebGPU is not available in this Obsidian — use a server (settings)

> The GPU has no shader-f16 — use a server (settings)

**Cause:** the built-in engine needs WebGPU with 16-bit shaders. Apple Silicon Macs and most current discrete GPUs have it; older or virtualised GPUs do not.

**Fix:** switch **Engine** to **Server (Draw Things / A1111)** or **ComfyUI (your workflow)** under **Settings → Local Image Generator**.

## Not enough memory

> Not enough memory for this model — free up GPU memory or switch to a server backend.

**Cause:** the model does not fit. SDXL-Turbo needs roughly 13 GB at its peak while the session is built; SD-Turbo about 4 GB.

**Fix:** close other GPU-heavy apps, or choose the smaller model (SD-Turbo) under **Model**, or use a server.

## Loading the model takes forever

> Loading the model into the GPU is taking unusually long or got stuck silently. Click Generate to try again.

**Cause:** the plugin stops waiting after five minutes, because the runtime offers no way to cancel a stuck load.

**Fix:** click **Generate** again. If it keeps happening, restart Obsidian and retry.

## Server unreachable

> Server unreachable — is the API enabled?

**Cause:** in server mode nothing answered at the **Server endpoint**. The server app is not running, its API is off, or the address is wrong. It also appears when another kind of server answers there, for example a chat server that replies to every path with an error message.

**Fix:** start the server and enable its API (Draw Things: switch on the API server in its settings; AUTOMATIC1111 and Forge: launch with `--api`). Then press **Test connection** in the settings, or **Retry** in the panel. A server that is up shows "Server OK — model: …".

A server that requires an API key also looks unreachable: the plugin sends no key, not even one stored in the LLM Endpoint Manager.

## The chosen endpoint is not used

> The chosen endpoint is switched off in the LLM Endpoint Manager. Switch it on there, or pick another one in this plugin's settings.

> The endpoint chosen in this plugin no longer exists in the LLM Endpoint Manager. Pick another one in this plugin's settings.

> The endpoint chosen in the LLM Endpoint Manager needs an API key that isn't stored yet. Enter it in the manager's settings, not in this plugin.

> The chosen endpoint belongs to the LLM Endpoint Manager, which is not active. Nothing is sent until you enable it or remove the choice.

**Cause:** you picked a particular endpoint, and the LLM Endpoint Manager cannot offer it right now. The plugin does not switch to another one, so your prompt goes nowhere else.

**Fix:** do what the message says, or set **Endpoint** in this plugin's settings to *automatic (first reachable)*. While the manager is not active, the settings offer **Remove choice** instead; after that the address you entered in this plugin applies.

## No ComfyUI at this address

> No ComfyUI at this address (default port 8188, or 8000 in the ComfyUI desktop app) — is it running?

> No ComfyUI answered at this address, so nothing was sent. Start ComfyUI, or choose its endpoint in the settings.

**Cause:** the endpoint is shared between Server and ComfyUI mode. An address left over from Draw Things or AUTOMATIC1111 answers, but not with ComfyUI's API.

**Fix:** enter the address of your ComfyUI server under **ComfyUI endpoint**: `http://127.0.0.1:8188`, or `http://127.0.0.1:8000` in the ComfyUI desktop app.

## The workflow is not accepted

The **Workflow folder** holds workflows exported from ComfyUI in API format (`.json`). The settings list every file with its role (generate, edit, variation, sketch, inpaint, references or upscale) or with the reason it is not usable. The README describes [the shape each task needs](https://github.com/johannes-kaindl/local-image-generator/blob/main/README.md#comfyui-tasks).

| Message | Cause and fix |
|---|---|
| The file is not valid JSON. | The file is damaged or not a workflow. Export it again. |
| Not a workflow: expected an object of nodes. Export from ComfyUI with 'Save (API format)', not the normal save. | Use **Save (API format)** in ComfyUI. |
| No sampler found — no node takes positive, negative and latent_image together. | The plugin looks for one sampler node; without it there is nothing to fill in. |
| Several samplers found (…). Refiner chains aren't supported — the plugin can't tell which one to fill in. | Reduce the workflow to a single sampler. |
| The sampler's … input points to node …, which doesn't exist. | The file is incomplete. Export it again. |
| This sampler has no steps field … | Use a sampler with a `steps` field (for example KSampler). |
| The latent node carries no width/height … Use EmptyLatentImage as the sampler's latent_image. | Feed the sampler from an **EmptyLatentImage** node. |
| Several image inputs found (…). Editing fills one LoadImage. Several reference images work if all of them reach the sampler and exactly one text node holds the prompt. Inpainting needs one LoadImage and one LoadImageMask. | The plugin cannot tell what the images are for. Use one **Load Image** node to edit, vary, sketch or upscale. For References, all of them must lead to the sampler, and only one prompt node may feed its positive input; the images do not have to pass through that prompt node. For Inpaint, use one **Load Image** and one **Load Image (as Mask)**. |
| LoadImageMask must read the red, green or blue channel (not alpha). | Set the **channel** of the mask node to red, green or blue. The plugin uploads the mask as a black and white image without transparency. |
| The image reaches the sampler through VAEEncode, but the plugin can't run it: the sampler needs a denoise below 1 and no mask. | This is the shape of a variation. Set the sampler's `denoise` below 1; for a region of the image use an inpaint workflow with **Load Image (as Mask)**. |
| Unsupported ControlNet shape. One apply node with a Canny edge map of the image and an empty latent is needed. | Only sketches with Canny edges run in the plugin. Use one ControlNet apply node fed by a **Canny** node, and an **EmptyLatentImage**. |
| The image input doesn't reach the sampler's latent_image … | The **Load Image** node is not connected to what the sampler renders from. |
| No text node feeds the sampler's positive input … | Connect a **CLIP Text Encode** node to the sampler's positive input (through the reference node in an edit workflow). |
| Several text nodes feed the sampler's positive input (…). … | Edit workflows with their own negative prompt aren't supported; use a zeroed negative (**ConditioningZeroOut**). |
| An image input without a sampler or an upscale model … | An upscale workflow needs **Load Upscale Model** and **Upscale Image (using Model)**. |

An upscale workflow without an **Upscale Image** (`ImageScale`) node between **Load Image** and the upscaler is accepted, but the settings warn: on Apple GPUs the result comes out as horizontal stripes. Put the node in with the image's own size; the plugin sets its width and height to the template image's.

"Workflow folder not found: …" means the folder was moved or deleted; pick it again in the settings. "No valid edit workflow in the workflow folder" (or another task in place of edit) means the folder has no usable file for the task chosen in the panel. A Qwen image edit workflow belongs to **References**, not to Edit, even if it takes only one image.

## The negative prompt is locked

> This workflow has no text node of its own for the negative prompt, so it cannot be used.

**Cause:** in the chosen ComfyUI workflow the sampler's negative input has no text node, for example because it comes from **ConditioningZeroOut**. A negative prompt would have no effect.

**Fix:** choose another workflow, or connect a separate **CLIP Text Encode** node to the sampler's negative input and export the workflow again.

## The mask cannot be painted

> The template is too large for a mask (…, longest edge at most 2048 px). Choose a crop or a smaller image.

**Cause:** the image you want to repaint is larger than the plugin can handle with a mask.

**Fix:** click **Crop…** and pick the part you want, or use a smaller copy of the image.

## The image is too large for Variation or Upscale

> comfy: template too large to redraw (…, longest edge at most 2048 px) — scale it down or choose a crop first

> comfy: template too large to upscale (…, longest edge … px, at most 2048 px) — scale it down or choose a crop first

**Cause:** Variation ("redraw") and Upscale take an image whose longest edge is at most 2048 px. The plugin checks this before it sends anything. The message is in English even if Obsidian runs in another language.

**Fix:** click **Crop…** and pick the part you want, or use a smaller copy of the image.

## The Insert button is locked

> Open a note to insert the image

**Cause:** **Insert** needs a note in editing mode. Without an open note, or in reading mode, the button is locked and shows this text as its tooltip. It is also locked while an image is being generated.

**Fix:** open the note in editing mode and put the cursor where the image should go.

## The image is saved but not inserted

> The cursor is in a code block that is never closed; nothing was inserted.

> The cursor is in a code block inside a quote, callout or list. Nothing was written; move the cursor outside it and try again.

**Cause:** the image would break the code block, so the plugin leaves the note as it is. The image itself has been saved; a second message names the file.

> Saved …. The active note changed meanwhile; no link was inserted.

> Saved …. The note is in reading view; no link was inserted.

> Saved …. No note is open, so no link was inserted.

**Cause:** while the image was being saved, you switched to another note, closed the note or turned on the reading view. The link belongs to the note that was open when you clicked **Insert**, so the plugin does not put it anywhere else.

**Fix:** put the cursor where the image should go, outside a code block, and embed the saved image yourself, or press **Insert** again (this saves the image a second time).

## Nothing happens when I press Generate

> Not possible while an image is being generated — wait for it to finish.

**Cause:** only one image is made at a time — by this panel or by another plugin using the generator (the status line then reads "Another plugin is generating an image…").

**Fix:** wait for the running image to finish.

## Getting help

Still stuck? [Open an issue](https://github.com/johannes-kaindl/local-image-generator/issues) with your Obsidian version, the plugin version (Settings → Community plugins) and what you expected to happen.
