# ShareX Office

Create and edit Word documents (`.docx`), Excel workbooks (`.xlsx`), PowerPoint decks (`.pptx`), and Visio drawings (`.vsdx`) in the browser. Save locally, download a copy, or save a copy to the plugin library on a ShareX host with the plugin file API.

Editor views fill the browser window. Each format has a direct link (`/docx`, `/xlsx`, `/pptx`, and `/vsdx`). Use the browser Back button or **Workspace home** to return to your files. Open **ShareX Menu** in the editor ribbon for file actions, collaboration, and browser fullscreen. In the phone presentation layout, those commands are available through the compact ShareX Menu.

## Screenshots

![ShareX Office desktop workspace with saved documents, spreadsheets, presentations, and diagrams](sharex_store_gallery/01-workspace.png)

## Save files

In Word, Excel, and PowerPoint, **File > Save** and **File > Save As** use the connected ShareX host. Visio offers **Save to ShareX** and **Save As to ShareX** in its File menu. Use **Save locally** or **Save As locally** for the device library, and **Export** for downloads.

## Collaborate

Open the same original file on each device. Choose **ShareX Menu > Collaborate**, enter your name, and start a session. Send the invitation to the other editors. On their devices, open the invitation, open the original file, and choose **Collaborate** to join.

- **Same ShareX host** uses the approved plugin connection to relay updates. Keep the room invitation private. The session lives in the connected browsers, so save before everyone closes the file.
- **Tabs in this browser** uses the browser's local channel.
- **Yjs WebSocket server** connects through a compatible server you run. Its authentication and persistence depend on that server.

Supported edit and merge operations vary by format. Use **Download** to keep a copy of the result.

## Credits

The Office viewers, editors, file-format implementations, and collaboration engine come from [OOXML Office](https://christophervr.github.io/ooxml/), created by **Christopher van Rooyen and contributors** and distributed under the Apache License 2.0. ShareX Office provides the plugin interface, file library, and ShareX integration. The installable archive includes OOXML license and notice files under `licenses/`.

## Development

Use Node.js 22 or newer. Run `npm ci`, then `npm run dev`. Use the ShareX SDK bubble for device pairing. To build the static ZIP, run `npm run package` followed by `npm test`. Install the resulting ZIP from **Plugins > Install from ZIP**.
