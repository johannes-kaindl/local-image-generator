# Security Policy

## Supported Versions

Security updates are provided for the most recently released version of Local Image Generator. Older versions do not receive backported fixes; please update to the latest release.

## Reporting a Vulnerability

Please do **not** report security vulnerabilities through public issues. Report them privately by email to **code@jkaindl.de** (PGP-encrypted mail is welcome). You will receive a prompt acknowledgement and updates as the fix progresses.

## Data Handling / Scope

Where your prompts and images go depends on the mode you choose. The README lists every request in [How network and storage are used](https://github.com/johannes-kaindl/local-image-generator/blob/main/README.md#how-network-and-storage-are-used).

- **Built-in engine:** prompts and images stay on your computer. The model files are downloaded only after you start the download. A file whose SHA-256 does not match the value built into the plugin is discarded. Another download source has to use `https` or run on your own computer.
- **Server and ComfyUI mode:** the server gets the prompt, the negative prompt, the settings and the images you use as a starting point, reference or mask. If that server is another computer, they leave yours. A check without a prompt or image also runs when the plugin loads.
- **Choice of the server:** without the LLM Endpoint Manager it is the address you enter. An endpoint you chose from the manager is never replaced, also not by the address you entered while the manager is off; nothing is sent then. On "automatic" the first image endpoint that answers is used while the manager is on. Before a run goes to an address that has not been checked, the plugin asks that server for its status, without a prompt or an image, and sends nothing if it is not a server of the chosen mode. If another service has taken over an address that was checked before, the next run still goes there.
- **Unencrypted connections:** the plugin accepts a plain `http` address, also for another computer. Prompts and images then cross the network unencrypted; use `https` or a network you trust.
- **No keys:** the plugin has no field for an API key and sends none, not even when the LLM Endpoint Manager holds one for the endpoint.
- **ComfyUI** keeps uploaded images and masks in its input folder; the plugin does not delete them there. A workflow file from the folder you set runs on your ComfyUI with every node it contains, so put only files there that you trust.
- **Image Playground:** the prompt is handed to Apple's Shortcuts app. Apple decides where the image is computed, which can be outside your device.
- **Writes to the vault:** images, sketches used as a starting point and, if you turn it on, notes with the prompt and settings. A mask you paint is not saved in the vault. Images are stored as the server returned them; many image servers write the prompt or the whole workflow into the file, so check that before you share one.
- **History:** the last 20 recipes (prompt, negative prompt, settings, paths of the images used) are stored in plain text in the plugin's `data.json`. If you sync plugin settings, they go along. You can delete single entries or clear the list.
- **Other plugins** can start a run through the plugin's API and save the result in a folder they name. The plugin does not ask you first; the run uses the mode and server you set, and it does not download a model. The command line can read the history and, with the switch `delete`, clear it.

If you have questions about the plugin's data handling beyond what is described here, the same private contact applies.
