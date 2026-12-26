# ShareX Dropboard

Send links, text, code, and images to another browser connected to the same ShareX host. Activity history and image files live in plugin storage on that host. Device names, browser identities, and pins are stored in the browser. Use separate browsers, profiles, or devices to test a handoff. Tabs in the same profile share a device identity.

Choose **Add image** or paste an image into the composer. Preview it, choose a recipient, and send. Supported formats are PNG, JPEG, WebP, and GIF up to 5 MiB per image. Click the image filename in Activity to open it and use **Download image** to save it.

New image drops use the ShareX binary file API and retain their original filename and bytes. For new image drops, update both browsers to Dropboard 1.2.0 and use a ShareX Android build that supports the plugin file API. Dropboard 1.2.0 can still open images sent by older versions.

Choose **Clear shared history** in Activity and type `delete` to delete drop records and their linked image files for every device using the same storage. Development and installed histories are separate.

## Screenshots

The gallery shows the desktop and mobile layouts with sample devices and drops.

## Test with your ShareX app

Use Node.js 22 or newer.

```powershell
cd D:\Projects\ShareX-Plugins\sharex.dropboard.plugin
npm ci
npm run dev
```

1. Start sharing in ShareX. Enable **Plugin development** in Settings, then copy the connection with the adjacent Share button.
2. Open the dev address on two devices or in two browser profiles. Use the computer's LAN address when opening the dev page from a different device.
3. If you want a custom device name, set it before pairing. Open the ShareX bubble in each browser, paste the connection, and connect. Pair again if you rename a device during development. Keep the connection private.
4. In the first browser, select the second device and send a text, link, or code drop. Check **Activity** in both browsers. Text mode makes HTTP and HTTPS links clickable. Select **Everyone** to deliver one drop to the devices currently listed as online.
5. Copy and pin a received drop. Reload the recipient and reconnect if needed. Check that the inbox, device name, and pin are still present.

## Install a ZIP

```powershell
npm run package
npm test
```

Open **Plugins > Install from ZIP** in the ShareX Android app and select `sharex_dist/sharex.dropboard.plugin.zip`. Start sharing and open the installed Dropboard page in each browser. Approve the plugin when prompted.

Development and installed sessions have separate histories. The inbox filters shared plugin storage by browser identity. Browsers that have been granted Dropboard access can access that plugin storage through the SDK, so only grant access to browsers you trust with the drops.
