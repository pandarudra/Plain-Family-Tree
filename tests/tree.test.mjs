// Runs index.html in a real browser. `npm test`, or `BROWSER_CHANNEL=chrome npm test` to use an installed Chrome.
import {test, before, after} from "node:test";
import assert from "node:assert/strict";
import {chromium} from "playwright";

const URL_ = new URL("../index.html", import.meta.url).href;
const KEY = "family-tree";
const p = (id, name, own = {}, ...children) => ({id, name, ...own, children});
const SIZES = ["16", "24", "8", "0.75", "#222288", "10", "#cc6600", "#660099", "12"];
// Ids are used by the tests: 1 > (2 > 3), (4 > (5 > 6, 7), 8, 9)
const TREE = () => [p(1, "Root", {},
  p(2, "Left", {}, p(3, "Leaf", {note: "(D-1)", noteSize: 14})),
  p(4, "Right", {drop: 270}, p(5, "Wide", {}, p(6, "ଲକ୍ଷ୍ମୀ"), p(7, "Seven")), p(8, "Eight"), p(9, "Nine", {color: "#b3261e"})))];

let browser;
before(async () => { browser = await chromium.launch({channel: process.env.BROWSER_CHANNEL}); });
after(() => browser.close());

async function open(roots = TREE(), sizes = SIZES) {
  const context = await browser.newContext({viewport: {width: 1280, height: 860}, acceptDownloads: true});
  const page = await context.newPage();
  page.errors = [];
  page.dialogs = 0;
  page.on("pageerror", e => page.errors.push(e.message));
  page.on("dialog", d => { page.dialogs++; d.accept(); });
  await page.goto(URL_);
  if (roots) {
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify({roots, sizes})]);
    await page.reload();
  }
  return page;
}
const stored = page => page.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);
const names = async page => { const walk = n => n.children.length ? {[n.name]: n.children.map(walk)} : n.name; return (await stored(page)).roots.map(walk); };
const name = (page, id) => page.locator(`[data-id="${id}"] input`);
const menu = async (page, item) => { await page.locator(`.menu:has(${item}) summary`).click(); await page.click(item); };
const toast = (page, re) => page.waitForFunction(r => !document.getElementById("toast").hidden && new RegExp(r).test(document.getElementById("toastText").textContent), re);
const done = async page => { assert.deepEqual(page.errors, []); await page.context().close(); };
const it = (title, fn) => test(title, {timeout: 30000}, fn);

it("a new visitor gets the example, which is then saved", async () => {
  const page = await open(null);
  await toast(page, "example");
  assert.equal((await stored(page)).roots[0].name, "Rose");
  await done(page);
});

it("a branch on a long line slides in under its shorter neighbour", async () => {
  const page = await open();
  const width = () => page.evaluate(() => layout().width);
  const long = await width();
  await page.evaluate(() => { delete where(4).n.drop; render(); });
  assert.ok(long < await width());
  await done(page);
});

it("random trees: nothing overlaps, no line crosses a box, siblings keep their order", async () => {
  const page = await open();
  const bad = await page.evaluate(() => {
    const R = n => Math.floor(Math.random() * n), bad = [];
    for (let t = 0; t < 300; t++) {
      let id = 1;
      const make = depth => {
        const n = {id: id++, name: "x".repeat(1 + R(14)), children: []};
        if (!R(3)) n.drop = 12 + R(300);
        if (!R(4)) n.stem = 12 + R(150);
        if (!R(5)) n.gap = 6 + R(80);
        if (!R(4)) n.note = "note";
        if (depth && !R(3)) { n.line = "side text"; n.linePos = R(101); }
        if (depth < 4) for (let i = R(4); i > 0; i--) n.children.push(make(depth + 1));
        return n;
      };
      roots = [make(0), make(0)];
      const {parts} = layout(), x = {};
      if (checkLayout().length) bad.push("overlap");
      for (const b of parts) if (b.kind === "box") x[b.n.id] = b.l + b.r;
      const order = n => n.children.forEach((c, i) => { if (i && x[c.id] <= x[n.children[i - 1].id]) bad.push("order"); order(c); });
      roots.forEach(order);
      // A line may tuck 1px under the box it leaves
      for (const l of parts.filter(q => q.kind === "line")) for (const b of parts.filter(q => q.n))
        if (Math.min(l.r, b.r) - Math.max(l.l, b.l) > 1.01 && Math.min(l.b, b.b) - Math.max(l.t, b.t) > 1.01) bad.push("line");
    }
    return bad;
  });
  assert.deepEqual(bad, []);
  await done(page);
});

it("names and side text: typing keeps the cursor, saves, and drops empty side text", async () => {
  const page = await open();
  await name(page, 8).click();
  await page.keyboard.press("Home");
  await page.keyboard.type("AB");
  await page.click('[data-id="8"] .addline');
  await page.keyboard.type("married 1984");
  await name(page, 6).click();
  await page.click('[data-id="6"] .addline');
  await name(page, 7).click();
  const [, right] = (await stored(page)).roots[0].children;
  assert.equal(right.children[1].name, "ABEight");
  assert.equal(right.children[1].line, "married 1984");
  assert.ok(!("line" in right.children[0].children[0]));
  assert.deepEqual(await page.evaluate(() => checkLayout()), []);
  await done(page);
});

it("keyboard: add sibling, add child, move", async () => {
  const page = await open([p(1, "A", {}, p(2, "B"), p(3, "C"))]);
  await name(page, 2).click();
  await page.keyboard.press("Enter");
  await page.keyboard.type("New");
  await page.keyboard.press("Control+Enter");
  await page.keyboard.type("Kid");
  assert.deepEqual(await names(page), [{A: ["B", {New: ["Kid"]}, "C"]}]);
  await name(page, 3).click();
  await page.keyboard.press("Alt+ArrowLeft");
  await page.keyboard.press("Alt+ArrowLeft");
  await page.keyboard.press("Alt+ArrowLeft"); // already first: nothing happens
  assert.deepEqual(await names(page), [{A: ["C", "B", {New: ["Kid"]}]}]);
  await done(page);
});

it("a person can move to another parent, but not below themselves", async () => {
  const page = await open();
  await name(page, 5).click();
  const choices = await page.locator("#parent option").evaluateAll(o => o.map(x => x.value));
  assert.deepEqual(choices, ["", "1", "2", "3", "4", "8", "9"]);
  assert.equal(await page.inputValue("#parent"), "4");
  await page.selectOption("#parent", "3");
  assert.deepEqual(await names(page), [{Root: [{Left: [{Leaf: [{Wide: ["ଲକ୍ଷ୍ମୀ", "Seven"]}]}]}, {Right: ["Eight", "Nine"]}]}]);
  await page.selectOption("#parent", "");
  assert.equal((await stored(page)).roots.length, 2);
  await done(page);
});

it("undo and redo", async () => {
  const page = await open([p(1, "A", {}, p(2, "B"), p(3, "C"))]);
  assert.ok(await page.isDisabled("#undoEdit"));
  await name(page, 2).click();
  await page.keyboard.press("End");
  await page.keyboard.type("ob");         // one step
  await page.keyboard.press("Enter");     // another, even right after typing
  assert.equal((await names(page))[0].A.length, 3);
  await page.keyboard.press("Control+z");
  assert.deepEqual(await names(page), [{A: ["Bob", "C"]}]);
  await page.click("#undoEdit");
  assert.deepEqual(await names(page), [{A: ["B", "C"]}]);
  assert.ok(await page.isDisabled("#undoEdit"));
  await page.keyboard.press("Control+y");
  await page.keyboard.press("Control+Shift+z");
  assert.equal((await names(page))[0].A.length, 3);
  assert.ok(await page.isDisabled("#redoEdit"));
  await page.keyboard.press("Control+z");
  await name(page, 3).click();
  await page.keyboard.type("x");          // a new change ends the redo list
  assert.ok(await page.isDisabled("#redoEdit"));
  await page.click("#undoEdit");          // the restored boxes still edit the restored tree
  await name(page, 3).click();
  await page.keyboard.press("End");
  await page.keyboard.type("!");
  assert.deepEqual(await names(page), [{A: ["Bob", "C!"]}]);
  await done(page);
});

it("deleting and clearing can be undone from the message, keeping later edits", async () => {
  const page = await open();
  await name(page, 5).click();
  await page.click('[data-id="5"] .del');
  assert.equal(page.dialogs, 1);          // asks first: this person has children
  await name(page, 9).click();
  await page.keyboard.press("End");
  await page.keyboard.type("Z");
  await page.click("#undo");
  assert.deepEqual((await names(page))[0].Root[1], {Right: [{Wide: ["ଲକ୍ଷ୍ମୀ", "Seven"]}, "Eight", "NineZ"]});
  await page.click("[data-tab=all]");
  await page.click("#reset");
  assert.equal((await stored(page)).roots.length, 0);
  await page.click("#undo");
  assert.equal((await stored(page)).roots.length, 1);
  await done(page);
});

const look = (page, id) => page.evaluate(id => {
  const css = (e, k) => getComputedStyle(e)[k], pt = e => +(parseFloat(css(e, "fontSize")) * .75).toFixed(2);
  const box = document.querySelector(`[data-id="${id}"]`), note = box.querySelector(".note"), side = els.get("label" + id);
  return [css(box.querySelector("input"), "color"), css(note, "color"), css(side, "color"), pt(note), pt(side)];
}, id);
const rgb = h => `rgb(${[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(", ")})`;

it("name, small text and side text have their own colours and sizes", async () => {
  const page = await open([p(1, "A", {}, p(2, "B", {note: "n", line: "s"}), p(3, "C", {note: "n", line: "s"}))]);
  await name(page, 2).click();
  await page.fill("[data-own=color]", "#aa0000");
  await page.fill("[data-own=noteColor]", "#0000cc");
  await page.fill("[data-own=sideColor]", "#007700");
  await page.selectOption("[data-own=noteSize]", "9");
  await page.selectOption("[data-own=sideSize]", "24");
  const mine = [rgb("#aa0000"), rgb("#0000cc"), rgb("#007700"), 9, 24], all = [rgb("#222288"), rgb("#cc6600"), rgb("#660099"), 10, 12];
  assert.deepEqual(await look(page, 2), mine);
  assert.deepEqual(await look(page, 3), all);
  await page.reload();
  assert.deepEqual(await look(page, 2), mine);
  await name(page, 2).click();
  await page.click("#oneReset");
  assert.deepEqual(await look(page, 2), all);
  await done(page);
});

it("trees saved by older versions look the same", async () => {
  const old = () => [p(1, "A", {}, p(2, "B", {note: "n", line: "s", color: "#b3261e", noteSize: 14}), p(3, "C", {note: "n", line: "s"}))];
  const page = await open(old(), SIZES.slice(0, 6)); // one colour and one size for everything
  const red = rgb("#b3261e"), blue = rgb("#222288");
  assert.deepEqual(await look(page, 2), [red, red, red, 14, 14]);
  assert.deepEqual(await look(page, 3), [blue, blue, blue, 10, 10]);
  await done(page);
  const later = await open(old(), SIZES.slice(0, 8)); // own colours, one size
  assert.deepEqual(await look(later, 3), [blue, rgb("#cc6600"), rgb("#660099"), 10, 10]);
  await done(later);
});

it("two tabs follow each other", async () => {
  const page = await open(), other = await page.context().newPage();
  await other.goto(URL_);
  await name(other, 1).click();
  await other.keyboard.press("End");
  await other.keyboard.type("Q");
  await page.waitForFunction(() => where(1).n.name === "RootQ");
  await done(page);
});

it("backup: save, open elsewhere, refuse files that are not a tree", async () => {
  const page = await open();
  const [file] = await Promise.all([page.waitForEvent("download"), menu(page, "#saveBackup")]);
  assert.match(file.suggestedFilename(), /^family-tree-\d{4}-\d\d-\d\d\.json$/);
  const other = await open([p(1, "Mine")]), mine = await stored(other);
  const upload = (name, text) => other.setInputFiles("#backupFile", {name, mimeType: "application/json", buffer: Buffer.from(text)});
  for (const [i, text] of ["not json", "", "null", "[]", '{"a":1}', '{"roots":[null]}', '{"roots":[{"name":5,"children":[]}]}', '{"roots":[{"name":"a"}]}'].entries()) {
    await upload(`bad${i}.json`, text);
    await toast(other, `^bad${i}.json is not`);
    assert.deepEqual(await stored(other), mine);
  }
  assert.equal(other.dialogs, 0);
  await other.setInputFiles("#backupFile", await file.path());
  await toast(other, "^Opened");
  assert.deepEqual(await names(other), await names(page));
  assert.deepEqual((await stored(other)).sizes, (await stored(page)).sizes);
  await other.click("#undo");
  assert.deepEqual(await names(other), ["Mine"]);
  // Odd values are dropped or limited, and nothing in a file runs as HTML
  await upload("odd.json", JSON.stringify({roots: [p(1, "<img src=x onerror=alert(1)>", {drop: 1e9, color: 'red"/><script>', noteSize: "x"}, p(1, "same id"))], sizes: ["999"]}));
  await toast(other, "^Opened odd");
  const [root] = (await stored(other)).roots;
  assert.equal(root.drop, 400);
  assert.ok(!("color" in root) && !("noteSize" in root) && root.id !== root.children[0].id);
  assert.equal(await other.locator("#tree img").count(), 0);
  await done(page);
  await done(other);
});

it("Word file: a readable .docx with one editable text box per person", async () => {
  const page = await open([p(1, "A & <b>", {}, p(2, "ଲକ୍ଷ୍ମୀ", {line: "side", note: "n"}), p(3, "C\u0001"))]);
  const [file] = await Promise.all([page.waitForEvent("download"), menu(page, "#word")]);
  assert.equal(file.suggestedFilename(), "family-tree.docx");
  const {readFile} = await import("node:fs/promises"), zip = await readFile(await file.path()), parts = {};
  const crc = b => { let c = -1; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 && 0xEDB88320); } return ~c >>> 0; };
  for (let at = 0; zip.readUInt32LE(at) === 0x04034b50;) {
    const size = zip.readUInt32LE(at + 18), n = zip.readUInt16LE(at + 26), data = zip.subarray(at + 30 + n, at + 30 + n + size);
    assert.equal(crc(data), zip.readUInt32LE(at + 14));
    parts[zip.toString("utf8", at + 30, at + 30 + n)] = data.toString("utf8");
    at += 30 + n + size;
  }
  assert.deepEqual(Object.keys(parts).sort(), ["[Content_Types].xml", "_rels/.rels", "word/_rels/document.xml.rels", "word/document.xml", "word/settings.xml"]);
  const found = await page.evaluate(parts => Object.values(parts).map(x => {
    const d = new DOMParser().parseFromString(x, "application/xml");
    return {broken: d.querySelector("parsererror")?.textContent, texts: [...d.getElementsByTagName("w:t")].map(t => t.textContent)};
  }), parts);
  assert.ok(found.every(f => !f.broken), JSON.stringify(found));
  assert.deepEqual(found.flatMap(f => f.texts).sort(), ["A & <b>", "C ", "n", "side", "ଲକ୍ଷ୍ମୀ"].sort());
  await done(page);
});

it("Copy for Word: Word's shapes for Word, a picture for everything else", async () => {
  const page = await open([p(1, "A", {}, p(2, "x --> y", {line: "side"}), p(3, "C"))]);
  await name(page, 1).click(); // must copy the tree, not the selected name
  // Record what the page puts on the clipboard
  await page.evaluate(() => { const set = DataTransfer.prototype.setData; DataTransfer.prototype.setData = function (type, data) { if (type === "text/html") window.copied = data; return set.call(this, type, data); }; });
  await page.click("#copyWord");
  await toast(page, "^Copied");
  const html = await page.evaluate(() => window.copied), word = html.match(/<!--\[if gte vml 1\]>([\s\S]*?)<!\[endif\]-->/)[1];
  assert.equal(word.match(/<v:roundrect/g).length, 3);
  assert.ok(word.includes(">side<") && !word.includes("--"));
  assert.match(html, /<!\[if !vml\]><img [^>]*src="data:image\/png;base64,/);
  await done(page);
});

it("zoom and fit change the view, not the tree", async () => {
  const page = await open(), before = await stored(page);
  await page.click("#zoomIn");
  assert.equal(await page.textContent("#zoomReset"), "120%");
  await page.evaluate(() => { for (let i = 0; i < 20; i++) roots[0].children.push(makeNode("Person " + i)); render(); });
  await page.click("#zoomFit");
  assert.ok(await page.evaluate(() => { const c = document.getElementById("canvas"); return c.scrollWidth <= c.clientWidth + 1; }));
  await page.click("#undoEdit");
  assert.deepEqual(await stored(page), before);
  await done(page);
});

it("served from a web address: installable, and opens again without internet", async () => {
  const {createServer} = await import("node:http"), {readFile} = await import("node:fs/promises");
  const types = {html: "text/html", js: "text/javascript", svg: "image/svg+xml", png: "image/png", webmanifest: "application/manifest+json"};
  const server = createServer(async (q, r) => {
    const file = q.url === "/app/" ? "index.html" : q.url.replace("/app/", "");
    try { const body = await readFile(new URL("../" + file, import.meta.url)); r.writeHead(200, {"content-type": types[file.split(".").pop()]}).end(body); }
    catch { r.writeHead(404).end(); }
  });
  await new Promise(ok => server.listen(0, "127.0.0.1", ok));
  const page = await open(null);
  try {
    await page.goto(`http://127.0.0.1:${server.address().port}/app/`);
    await page.evaluate(() => navigator.serviceWorker.ready);
    const cdp = await page.context().newCDPSession(page);
    const {errors, url} = await cdp.send("Page.getAppManifest");
    assert.ok(url.endsWith("/app/manifest.webmanifest"));
    assert.deepEqual(errors, []);
    const {installabilityErrors} = await cdp.send("Page.getInstallabilityErrors");
    assert.deepEqual(installabilityErrors.map(e => e.errorId).filter(e => e !== "in-incognito"), []); // test windows are always incognito
    await name(page, 1).fill("Offline");
    await new Promise(ok => { server.close(ok); server.closeAllConnections(); });
    await page.reload();
    assert.equal(await name(page, 1).inputValue(), "Offline");
    // The button waits for the browser's offer
    assert.ok(await page.isHidden("#install"));
    await page.evaluate(() => dispatchEvent(Object.assign(new Event("beforeinstallprompt"), {prompt: async () => { window.asked = true; }})));
    await page.click("#install");
    assert.ok(await page.evaluate(() => window.asked));
  } finally { server.close(); }
  await done(page);
});
