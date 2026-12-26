import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import JSZip from "jszip";
import { chromium } from "playwright";

const root = resolve(import.meta.dirname, "../..");
const readJSON = async (path) => JSON.parse(await readFile(path, "utf8"));
const catalog = await readJSON(resolve(root, "apps.json"));
const packagePattern = /^(?!dev\.)(?:[A-Za-z0-9_]+\.)+[A-Za-z0-9_]+$/;
const storagePlugins = new Set(["sharex.starter.plugin", "sharex.notes.plugin", "sharex.dropboard.plugin"]);
const archivePath = (id) => id + "/sharex_dist/" + id + ".zip";
const routeFor = (id) => "/SharexApp/" + id.replaceAll(".", "-") + "/";
const assetTypes = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const assetReference = /(?:src|href)="([^"]+\.(?:m?js|css)(?:[?#][^"]*)?)"/gi;

async function loadArchive(entry) {
  const id = entry.package;
  const archive = await JSZip.loadAsync(await readFile(resolve(root, archivePath(id))), { checkCRC32: true });
  assert.ok(archive.file("config.json"), id + ": archive is missing root config.json");
  assert.ok(archive.file("index.html"), id + ": archive is missing root index.html");
  assert.deepEqual(JSON.parse(await archive.file("config.json").async("string")), entry, id + ": archive metadata differs");
  for (const file of Object.values(archive.files)) {
    assert.ok(!file.unsafeOriginalName || file.unsafeOriginalName === file.name, id + ": unsafe ZIP path");
    if (file.dir || !/\.(?:html|js|mjs|css|json|map|txt)$/i.test(file.name)) continue;
    const content = await file.async("string");
    assert.ok(!/sharex-dev-token\s*=\s*[a-f0-9]{64}/i.test(content), id + ": development credential found in " + file.name);
  }
  const html = await archive.file("index.html").async("string");
  const page = new URL(routeFor(id), "https://sharex-ci.test");
  const assets = [...html.matchAll(assetReference)];
  assert.ok(assets.length > 0, id + ": no JS/CSS entry points");
  for (const [, url] of assets) {
    const asset = new URL(url, page);
    assert.equal(asset.origin, page.origin, id + ": external runtime asset " + url);
    assert.ok(asset.pathname.startsWith(page.pathname), id + ": incorrect installed asset path " + url);
    assert.ok(archive.file(asset.pathname.slice(page.pathname.length)), id + ": missing asset " + url);
  }
  return archive;
}

async function checkCatalog() {
  assert.ok(Array.isArray(catalog));
  const ids = new Set();
  for (const entry of catalog) {
    const id = entry.package;
    assert.match(id, packagePattern);
    assert.ok(!ids.has(id), "Duplicate package " + id);
    ids.add(id);
    assert.ok(Number.isInteger(entry.versionCode) && entry.versionCode > 0, id + ": invalid versionCode");
    assert.deepEqual(await readJSON(resolve(root, id, "config.json")), entry, id + ": catalog metadata differs");
    await loadArchive(entry);
    console.log("Verified catalog and archive for", id);
  }
}

function changedPackages(base) {
  if (!base || /^0+$/.test(base)) return catalog;
  const paths = execFileSync("git", ["diff", "--name-only", "-z", base, "HEAD"], { cwd: root, encoding: "utf8" }).split("\0");
  const previousCatalog = JSON.parse(execFileSync("git", ["show", base + ":apps.json"], { cwd: root, encoding: "utf8" }));
  const previousEntries = new Map(previousCatalog.map((entry) => [entry.package, entry]));
  return catalog.filter((entry) => !isDeepStrictEqual(previousEntries.get(entry.package), entry) ||
    paths.some((path) => path.startsWith(entry.package + "/")));
}

async function smoke(browser, entry, protocol) {
  const id = entry.package;
  const archive = await loadArchive(entry);
  const host = "sharex-ci.test";
  const origin = protocol + "://" + host + ":6060";
  const route = routeFor(id);
  const expectedSocket = (protocol === "https" ? "wss" : "ws") + "://" + host + ":6061/";
  const page = await browser.newPage();
  const problems = [];
  const actions = new Set();
  let storageRoundTrip = false;
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && /hydrat/i.test(message.text())) problems.push("Hydration error");
  });
  try {
    await page.route("**/*", async (request) => {
      const url = new URL(request.request().url());
      if (url.origin !== origin || !url.pathname.startsWith(route)) {
        await request.abort();
        return;
      }
      const name = decodeURIComponent(url.pathname.slice(route.length)) || "index.html";
      const file = archive.file(name);
      if (!file) {
        problems.push("Missing runtime asset " + name);
        await request.fulfill({ status: 404 });
        return;
      }
      const extension = name.slice(name.lastIndexOf("."));
      await request.fulfill({ body: await file.async("nodebuffer"), contentType: assetTypes[extension] ?? "application/octet-stream" });
    });
    await page.routeWebSocket(/.*/, (socket) => {
      if (socket.url() !== expectedSocket) {
        const actual = new URL(socket.url());
        problems.push("Unexpected WebSocket destination " + actual.origin + actual.pathname);
        socket.close();
        return;
      }
      const send = (message) => socket.send(JSON.stringify(message));
      socket.onMessage((message) => {
        try {
          const wire = JSON.parse(message);
          actions.add(wire.action);
          if (wire.action === "init_user") {
            assert.equal(wire.package_name, id, "Wrong installed package");
          } else if (wire.action === "get_all_users") {
            send({ action: "return_all_users", all_users: [] });
          } else if (wire.action === "db_action_init_db") {
            send({ action: "db_action_init_db_result", data: "success" });
          } else if (wire.action === "db_action_get_all_data") {
            send({ action: "db_action_get_all_data_result", data: JSON.stringify({ status: "success", data: [] }) });
            storageRoundTrip = true;
          } else if (wire.action === "db_action_get_data") {
            send({ action: "db_action_get_data_result", data: JSON.stringify({ status: "success", data: "[]" }) });
            storageRoundTrip = true;
          }
        } catch (error) {
          problems.push(error.message);
        }
      });
    });
    await page.goto(origin + route, { waitUntil: "domcontentloaded" });
    const deadline = Date.now() + 10000;
    while (!problems.length && Date.now() < deadline &&
           (!actions.has("init_user") || (storagePlugins.has(id) && !storageRoundTrip))) {
      if (await page.getByRole("button", { name: "ShareX development", exact: true }).count()) {
        problems.push("Development pairing bubble appeared in the installed plugin");
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.deepEqual(problems, [], id + ": browser smoke errors");
    assert.ok(actions.has("init_user"), id + ": installed plugin never connected to " + expectedSocket);
    if (storagePlugins.has(id)) assert.ok(storageRoundTrip, id + ": storage initialization/read failed");
    assert.equal(await page.getByRole("button", { name: "ShareX development", exact: true }).count(), 0, id + ": development pairing bubble appeared");
    console.log("Verified installed connection for", id, "over", protocol);
  } finally {
    await page.close();
  }
}

const [command, ...args] = process.argv.slice(2);
if (command === "catalog") {
  await checkCatalog();
} else if (command === "changed") {
  for (const entry of changedPackages(args[0])) console.log(entry.package);
} else if (command === "smoke") {
  const entries = args.length ? args.map((id) => {
    const entry = catalog.find((item) => item.package === id);
    assert.ok(entry, "Unknown package " + id);
    return entry;
  }) : catalog;
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE });
  try {
    for (const entry of entries) {
      await smoke(browser, entry, "http");
      await smoke(browser, entry, "https");
    }
  } finally {
    await browser.close();
  }
} else if (command === "download") {
  const [repository, ref] = args;
  assert.match(repository, /^[\w.-]+\/[\w.-]+$/);
  assert.ok(ref);
  for (const entry of catalog) {
    const path = archivePath(entry.package);
    const url = new URL("https://api.github.com/repos/" + repository + "/contents/" + path);
    url.searchParams.set("ref", ref);
    const headers = { Accept: "application/vnd.github.raw+json" };
    if (process.env.GITHUB_TOKEN) headers.Authorization = "Bearer " + process.env.GITHUB_TOKEN;
    const response = await fetch(url, { headers });
    assert.ok(response.ok, path + ": GitHub returned " + response.status);
    assert.ok(Buffer.from(await response.arrayBuffer()).equals(await readFile(resolve(root, path))), path + ": hosted ZIP differs");
    console.log("Verified hosted archive for", entry.package);
  }
} else {
  throw new Error("Expected catalog, changed, smoke, or download");
}
