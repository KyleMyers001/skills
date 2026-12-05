#!/usr/bin/env node
// Builds <run>/<name>.html and <run>/<name>-key.json for a blind ranking. Each
// chosen iteration's shots (and walkthrough) are copied to neutral paths under
// <run>/<name>-assets/<letter>/ and shuffled with a seed, so the page reveals no
// iteration number, title, model or commit. The key stays out of the HTML.
// Refuses to reuse an existing <name>-assets folder; pick a new --name instead.
// Usage: node blind.mjs --run <dir> [--name blind] [--only 0,4,7,10] [--exclude-reverted]
//   [--screens home-light,note-dark] [--seed <any string>]
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import { join, resolve } from "node:path";

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? undefined : args[i + 1];
};
const fail = (msg) => {
  console.error(msg);
  process.exit(1);
};

if (!opt("run")) fail("--run <dir> is required");
const run = resolve(opt("run"));
const name = opt("name") ?? "blind";
if (!/^[a-z0-9-]+$/.test(name)) fail("--name must be lowercase letters, digits or hyphens");
const assets = join(run, `${name}-assets`);
if (existsSync(assets)) fail(`${assets} already exists; choose a new --name`);

const cfg = JSON.parse(readFileSync(join(run, "run.json"), "utf8"));
const only = opt("only")?.split(",").map(Number);
const iterations = JSON.parse(readFileSync(join(run, "manifest.json"), "utf8"))
  .iterations.filter((it) => it.shots && Object.keys(it.shots).length)
  .filter((it) => !(args.includes("--exclude-reverted") && it.status === "REVERTED"))
  .filter((it) => !only || only.includes(it.n));
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
if (iterations.length < 2) fail("Need at least two iterations with screenshots");
if (iterations.length > LETTERS.length) fail("Too many iterations; narrow them with --only");

const screens =
  opt("screens")?.split(",") ??
  Object.keys(iterations.at(-1).shots).filter((k) => iterations.every((it) => it.shots[k]));
if (!screens.length) fail("No screens shared by every chosen iteration; pass --screens");

// Seeded shuffle (mulberry32 over a hash of the seed).
const seed = opt("seed") ?? randomBytes(4).toString("hex");
let state = createHash("sha256").update(seed).digest().readUInt32LE(0);
const rand = () => {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const order = iterations.slice();
for (let i = order.length - 1; i > 0; i--) {
  const j = Math.floor(rand() * (i + 1));
  [order[i], order[j]] = [order[j], order[i]];
}

const key = { seed, createdAt: new Date().toISOString(), labels: {} };
const entries = order.map((it, idx) => {
  const label = LETTERS[idx];
  const dir = join(assets, label);
  mkdirSync(dir, { recursive: true });
  const from = join(run, "shots", it.shotsDir ?? String(it.n).padStart(2, "0"));
  const shots = {};
  screens.forEach((screen, i) => {
    const file = it.shots[screen];
    if (!file || !existsSync(join(from, file))) return;
    copyFileSync(join(from, file), join(dir, `s${i}.png`));
    shots[screen] = `${name}-assets/${label}/s${i}.png`;
  });
  let video = null;
  if (it.video && existsSync(join(from, it.video))) {
    copyFileSync(join(from, it.video), join(dir, "walkthrough.webm"));
    video = `${name}-assets/${label}/walkthrough.webm`;
  }
  key.labels[label] = { n: it.n, title: it.title, commit: it.commit, tag: it.tag, model: it.model, status: it.status };
  return { label, shots, video };
});
writeFileSync(join(run, `${name}-key.json`), JSON.stringify(key, null, 2) + "\n");

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const data = JSON.stringify({ seed, name, screens, entries }).replace(/</g, "\\u003c");
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(cfg.app)} UI: blind ranking</title>
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; padding: 16px; font-family: system-ui, sans-serif; font-size: 14px; }
  .wrap { display: grid; gap: 14px; max-width: 1600px; margin: 0 auto; }
  h1 { font-size: 18px; margin: 0; } h2 { font-size: 15px; margin: 8px 0 0; }
  .sub { color: #888; font-size: 12px; }
  select, textarea, input, .btn { font: inherit; font-size: 13px; color: inherit; background: transparent; border: 1px solid #8886; border-radius: 6px; padding: 4px 8px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 360px), 1fr)); gap: 12px; }
  .card { border: 1px solid #8886; border-radius: 8px; padding: 6px; }
  .card b { display: block; font-size: 16px; margin-bottom: 4px; }
  .card img, .card video { display: block; width: 100%; height: auto; border-radius: 5px; }
  .rank { display: grid; grid-template-columns: 32px 110px 1fr; gap: 8px; align-items: center; margin: 4px 0; }
  textarea { width: 100%; min-height: 70px; box-sizing: border-box; }
  .btn { cursor: pointer; }
</style>
</head>
<body>
<div class="wrap">
  <h1>${esc(cfg.app)} UI: blind ranking</h1>
  <div class="sub">${entries.length} versions, shuffled and labelled. Pick a screen to compare them side by side; click a shot to open it full size.</div>
  <label>Screen <select id="screen"></select></label>
  <div class="grid" id="grid"></div>
  <h2>Rank</h2>
  <div class="sub">1 = best. Each rank once.</div>
  <div id="ranks"></div>
  <label>Overall notes<textarea id="overall" placeholder="What made the top pick better to use? Did later versions improve or just change?"></textarea></label>
  <div><button class="btn" id="copy" type="button">Copy result</button> <span class="sub" id="copied"></span></div>
</div>
<script>
const D = ${data};
const VIDEO = '__walkthrough__';
const store = 'ui-blind-' + D.name + '-' + D.seed;
const sel = document.getElementById('screen');
const opts = D.screens.slice();
if (D.entries.some((e) => e.video)) opts.push(VIDEO);
sel.innerHTML = opts.map((s) => '<option value="' + s + '">' + (s === VIDEO ? 'Walkthrough videos' : s) + '</option>').join('');
function grid() {
  const s = sel.value;
  document.getElementById('grid').innerHTML = D.entries.map((e) => {
    const body = s === VIDEO
      ? (e.video ? '<video controls muted src="' + e.video + '"></video>' : '<div class="sub">No walkthrough</div>')
      : (e.shots[s] ? '<a href="' + e.shots[s] + '" target="_blank" rel="noopener"><img loading="lazy" src="' + e.shots[s] + '" alt="Version ' + e.label + ', ' + s + '"></a>' : '<div class="sub">Not captured</div>');
    return '<div class="card"><b>' + e.label + '</b>' + body + '</div>';
  }).join('');
}
sel.onchange = grid;
grid();
const saved = JSON.parse(localStorage.getItem(store) || '{}');
const n = D.entries.length;
document.getElementById('ranks').innerHTML = D.entries.map((e) => '<div class="rank"><b>' + e.label + '</b><select data-label="' + e.label + '" aria-label="Rank for ' + e.label + '"><option value="">Rank</option>' +
  Array.from({ length: n }, (_, i) => '<option value="' + (i + 1) + '">' + (i + 1) + '</option>').join('') + '</select><input data-note="' + e.label + '" aria-label="Note for ' + e.label + '" placeholder="Note"></div>').join('');
document.querySelectorAll('select[data-label]').forEach((x) => { x.value = saved['r' + x.dataset.label] || ''; });
document.querySelectorAll('input[data-note]').forEach((x) => { x.value = saved['n' + x.dataset.note] || ''; });
document.getElementById('overall').value = saved.overall || '';
document.addEventListener('input', () => {
  const s = { overall: document.getElementById('overall').value };
  document.querySelectorAll('select[data-label]').forEach((x) => { s['r' + x.dataset.label] = x.value; });
  document.querySelectorAll('input[data-note]').forEach((x) => { s['n' + x.dataset.note] = x.value; });
  localStorage.setItem(store, JSON.stringify(s));
});
document.getElementById('copy').onclick = async () => {
  const picks = [...document.querySelectorAll('select[data-label]')].map((x) => ({ label: x.dataset.label, rank: Number(x.value), note: document.querySelector('input[data-note="' + x.dataset.label + '"]').value.trim() }));
  const unranked = picks.filter((p) => !p.rank).map((p) => p.label);
  const ranks = picks.filter((p) => p.rank).map((p) => p.rank);
  const msg = document.getElementById('copied');
  if (unranked.length || new Set(ranks).size !== ranks.length) { msg.textContent = unranked.length ? 'Rank every version (missing: ' + unranked.join(', ') + ')' : 'Each rank once'; return; }
  const lines = picks.sort((a, b) => a.rank - b.rank).map((p) => p.rank + '. ' + p.label + (p.note ? ' — ' + p.note : ''));
  const overall = document.getElementById('overall').value.trim();
  const text = 'Blind ranking ' + D.name + ' (seed ' + D.seed + ')\\n' + lines.join('\\n') + (overall ? '\\n\\nNotes: ' + overall : '');
  try { await navigator.clipboard.writeText(text); msg.textContent = 'Copied'; } catch { msg.textContent = text; }
};
</script>
</body>
</html>
`;
writeFileSync(join(run, `${name}.html`), html);
console.log(`Wrote ${join(run, `${name}.html`)} (${entries.length} versions, ${screens.length} screens, seed ${seed}); key in ${name}-key.json`);
