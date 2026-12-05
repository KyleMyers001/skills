#!/usr/bin/env node
// Builds <run>/index.html from <run>/manifest.json and run.json. Images stay as
// sibling files (shots/NN/*.png). Screens come from shot names: "<screen>-<theme>"
// for each theme in run.json `themes` (default light, dark); other names are
// single-variant screens. Screens whose name contains phone, mobile or narrow
// render at phone width.
// Usage: node gallery.mjs --run <dir>
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const args = process.argv.slice(2);
const i = args.indexOf("--run");
if (i === -1) {
  console.error("--run <dir> is required");
  process.exit(1);
}
const run = resolve(args[i + 1]);
const cfg = JSON.parse(readFileSync(join(run, "run.json"), "utf8"));
const manifestPath = join(run, "manifest.json");
if (!existsSync(manifestPath)) {
  console.error(`No manifest.json in ${run}; record an iteration first`);
  process.exit(1);
}
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const data = JSON.stringify({
  themes: cfg.themes ?? ["light", "dark"],
  iterations: manifest.iterations,
}).replace(/</g, "\\u003c");

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(cfg.app)} UI iterations</title>
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; padding: 16px; font-family: system-ui, sans-serif; font-size: 14px; }
  h1 { font-size: 18px; margin: 0; }
  .wrap { display: grid; gap: 12px; max-width: 1480px; margin: 0 auto; }
  .meta { color: #888; font-size: 12px; }
  .row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .seg { display: inline-flex; flex-wrap: wrap; border: 1px solid #8886; border-radius: 8px; overflow: hidden; }
  .seg button { border: 0; background: transparent; color: inherit; font: inherit; font-size: 12px; padding: 5px 9px; cursor: pointer; }
  .seg button + button { border-left: 1px solid #8886; }
  .seg button[aria-pressed="true"] { background: #333; color: #fff; }
  .seg button:disabled { opacity: .4; cursor: default; }
  .strip { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 4px; }
  .chip { flex: 0 0 104px; border: 1px solid #8886; border-radius: 8px; background: transparent; color: inherit; padding: 4px; cursor: pointer; text-align: left; font: inherit; }
  .chip[aria-current="true"] { outline: 2px solid #4a8; outline-offset: 1px; }
  .chip img, .chip .ph { display: block; width: 100%; aspect-ratio: 16 / 10; object-fit: cover; object-position: top; border-radius: 5px; background: #8882; }
  .chip .n { font-weight: 600; font-size: 12px; margin-top: 4px; }
  .chip .m { font-weight: 400; font-size: 10px; color: #888; }
  .chip .t { font-size: 11px; color: #888; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .chip.blocked .n::after { content: " · blocked"; color: #c33; font-weight: 400; }
  .chip.reverted { opacity: .55; }
  .chip.reverted .n::after { content: " · reverted"; color: #c33; font-weight: 400; }
  .stage { position: relative; border: 1px solid #8886; border-radius: 8px; overflow: hidden; background: #8882; }
  .stage img { display: block; width: 100%; height: auto; }
  .stage .missing { padding: 48px 16px; text-align: center; color: #888; }
  .stage .over { position: absolute; inset: 0; overflow: hidden; }
  .stage .over img { position: absolute; top: 0; left: 0; }
  .stage .handle { position: absolute; top: 0; bottom: 0; width: 2px; background: #4a8; pointer-events: none; }
  .stage .tag { position: absolute; top: 8px; padding: 2px 6px; font-size: 11px; border-radius: 4px; background: rgba(0,0,0,.6); color: #fff; }
  .phone .stage { max-width: 420px; margin: 0 auto; width: 100%; }
  .slider { width: 100%; }
  .info h2 { margin: 0 0 4px; font-size: 15px; }
  .info p { margin: 4px 0; line-height: 1.45; }
  .info code { font-family: ui-monospace, monospace; font-size: 12px; background: #8882; padding: 1px 5px; border-radius: 4px; user-select: all; }
  select, .btn { font: inherit; font-size: 12px; color: inherit; background: transparent; border: 1px solid #8886; border-radius: 6px; padding: 4px 8px; }
  .btn { cursor: pointer; }
  video { width: 100%; border-radius: 8px; border: 1px solid #8886; }
</style>
</head>
<body>
<div class="wrap"><h1>${esc(cfg.app)} UI iterations</h1><div class="wrap" id="app"></div></div>
<script>
const DATA = ${data};
const THEMES = DATA.themes;
const its = DATA.iterations;
const pad = (n) => String(n).padStart(2, '0');
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const parse = (k) => { for (const t of THEMES) if (k.endsWith('-' + t)) return [k.slice(0, -t.length - 1), t]; return [k, '']; };
const SCREENS = [];
its.slice().reverse().forEach((it) => Object.keys(it.shots || {}).forEach((k) => { const sc = parse(k)[0]; if (!SCREENS.includes(sc)) SCREENS.push(sc); }));
const hasKey = (k) => its.some((it) => it.shots && it.shots[k]);
const variants = (sc) => THEMES.filter((t) => hasKey(sc + '-' + t));
const last = Math.max(0, its.map((it) => Object.keys(it.shots || {}).length > 0).lastIndexOf(true));
const s = { i: last, screen: SCREENS[0] || '', theme: THEMES[0], mode: 'view', a: 0, b: last, split: 50, playing: null, video: false };
const key = () => { const v = variants(s.screen); return v.length ? s.screen + '-' + (v.includes(s.theme) ? s.theme : v[0]) : s.screen; };
const dir = (it) => 'shots/' + (it.shotsDir || pad(it.n)) + '/';
const src = (it) => it.shots && it.shots[key()] ? dir(it) + it.shots[key()] : null;

function seg(name, options, value, disabled = () => false) {
  return '<div class="seg" role="group" aria-label="' + name + '">' + options.map(([v, label]) =>
    '<button data-set="' + name + '" data-v="' + esc(v) + '" aria-pressed="' + (v === value) + '"' + (disabled(v) ? ' disabled' : '') + '>' + esc(label) + '</button>').join('') + '</div>';
}
function iterSelect(name, value) {
  return '<select data-sel="' + name + '" aria-label="Compare ' + name + '">' + its.map((it, idx) => '<option value="' + idx + '"' + (idx === value ? ' selected' : '') + '>#' + pad(it.n) + ' ' + esc(it.title) + '</option>').join('') + '</select>';
}
function stage() {
  if (s.mode === 'compare') {
    const A = src(its[s.a]), B = src(its[s.b]);
    if (!A || !B) return '<div class="stage"><div class="missing">Shot missing for one side</div></div>';
    return '<div class="stage"><img src="' + B + '" alt="#' + pad(its[s.b].n) + '">' +
      '<div class="over" style="clip-path: inset(0 ' + (100 - s.split) + '% 0 0)"><img src="' + A + '" alt="#' + pad(its[s.a].n) + '" style="width:100%"></div>' +
      '<div class="handle" style="left:' + s.split + '%"></div>' +
      '<span class="tag" style="left:8px">#' + pad(its[s.a].n) + '</span><span class="tag" style="right:8px">#' + pad(its[s.b].n) + '</span></div>' +
      '<input class="slider" type="range" min="0" max="100" value="' + s.split + '" data-split aria-label="Compare split">';
  }
  const it = its[s.i];
  if (s.video) return it.video ? '<video controls autoplay muted src="' + dir(it) + it.video + '"></video>' : '<div class="stage"><div class="missing">No walkthrough for this iteration</div></div>';
  const u = src(it);
  return '<div class="stage">' + (u ? '<img src="' + u + '" alt="Iteration ' + pad(it.n) + ' ' + key() + '">' : '<div class="missing">Not captured' + (it.missing && it.missing.includes(key()) ? ' (screen unreachable)' : '') + '</div>') + '</div>';
}
function info() {
  const it = its[s.i];
  return '<div class="info"><h2>#' + pad(it.n) + ' · ' + esc(it.title) + '</h2>' +
    '<div class="meta">' + (it.commit ? '<code>' + esc(it.commit.slice(0, 10)) + '</code>' : '') + (it.tag ? ' <code>' + esc(it.tag) + '</code>' : '') +
    (it.model ? ' · ' + esc(it.model) : '') + (it.thread ? ' · ' + esc(it.thread) : '') + (it.status && it.status !== 'SHIPPED' ? ' · ' + esc(it.status) : '') + '</div>' +
    (it.note ? '<p><strong>Note:</strong> ' + esc(it.note) + '</p>' : '') +
    (it.summary ? '<p>' + esc(it.summary) + '</p>' : '') +
    (it.surfaces ? '<p class="meta">Surfaces: ' + esc(it.surfaces) + '</p>' : '') +
    (it.files && it.files.length ? '<p class="meta">Files: ' + it.files.map((f) => esc(f.file) + ' +' + f.add + ' \\u2212' + f.del).join(' · ') + '</p>' : '') +
    (it.consoleErrors && it.consoleErrors.length ? '<p class="meta">Console errors: ' + it.consoleErrors.length + '</p>' : '') +
    (it.next ? '<p class="meta">Next idea: ' + esc(it.next) + '</p>' : '') + '</div>';
}
function render() {
  const app = document.getElementById('app');
  const strip = '<div class="strip">' + its.map((it, idx) => {
    const u = src(it);
    return '<button class="chip' + (it.status === 'BLOCKED' ? ' blocked' : it.status === 'REVERTED' ? ' reverted' : '') + '" data-i="' + idx + '" aria-current="' + (idx === s.i) + '">' +
      (u ? '<img loading="lazy" src="' + u + '" alt="">' : '<div class="ph"></div>') +
      '<div class="n">#' + pad(it.n) + (it.model ? ' <span class="m">' + esc(it.model) + '</span>' : '') + '</div><div class="t">' + esc(it.title) + '</div></button>';
  }).join('') + '</div>';
  const v = variants(s.screen);
  const controls = '<div class="row">' + seg('screen', SCREENS.map((sc) => [sc, sc]), s.screen) + '</div>' +
    '<div class="row">' + (v.length ? seg('theme', THEMES.map((t) => [t, t]), v.includes(s.theme) ? s.theme : v[0], (t) => !v.includes(t)) : '') +
    seg('mode', [['view', 'View'], ['compare', 'Compare']], s.mode) +
    (s.mode === 'view'
      ? '<button class="btn" data-play>' + (s.playing ? 'Pause' : 'Play timelapse') + '</button><button class="btn" data-video aria-pressed="' + s.video + '">' + (s.video ? 'Screenshots' : 'Walkthrough video') + '</button>'
      : iterSelect('a', s.a) + ' vs ' + iterSelect('b', s.b)) +
    '<span class="meta">' + its.length + ' iterations · ← → to step</span></div>';
  app.className = 'wrap' + (/phone|mobile|narrow/.test(s.screen) ? ' phone' : '');
  app.innerHTML = controls + strip + stage() + (s.mode === 'view' ? info() : '');
  const cur = app.querySelector('.chip[aria-current="true"]');
  if (cur) cur.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
document.addEventListener('click', (e) => {
  const t = e.target.closest('button');
  if (!t) return;
  if (t.dataset.set) s[t.dataset.set] = t.dataset.v;
  else if (t.dataset.i) { s.i = Number(t.dataset.i); s.b = s.i; }
  else if ('play' in t.dataset) {
    if (s.playing) { clearInterval(s.playing); s.playing = null; }
    else { s.video = false; s.i = 0; s.playing = setInterval(() => { s.i = (s.i + 1) % its.length; render(); }, 1300); }
  } else if ('video' in t.dataset) s.video = !s.video;
  render();
});
document.addEventListener('input', (e) => {
  if (!('split' in e.target.dataset)) return;
  s.split = Number(e.target.value);
  const st = document.querySelector('.stage');
  st.querySelector('.over').style.clipPath = 'inset(0 ' + (100 - s.split) + '% 0 0)';
  st.querySelector('.handle').style.left = s.split + '%';
});
document.addEventListener('change', (e) => { if (e.target.dataset.sel) { s[e.target.dataset.sel] = Number(e.target.value); render(); } });
document.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') return;
  if (e.key === 'ArrowRight') { s.i = Math.min(its.length - 1, s.i + 1); render(); }
  if (e.key === 'ArrowLeft') { s.i = Math.max(0, s.i - 1); render(); }
});
render();
</script>
</body>
</html>
`;

writeFileSync(join(run, "index.html"), html);
console.log(`Wrote ${join(run, "index.html")} with ${manifest.iterations.length} iterations`);
