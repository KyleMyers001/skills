#!/usr/bin/env node
// Renders <run>/prompts/NN.md from <run>/brief-template.md plus the brief
// (<run>/briefs/NN.md if present, else <run>/briefs/open.md), then prints the
// spawn fields for iteration NN as one JSON line. Fails on any unrendered
// {{PLACEHOLDER}} or [[FILL: ...]] marker.
// Usage: node render-brief.mjs --run <dir> --n <number> [--prev-shots <dir name under shots/>]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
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
const n = Number(opt("n"));
if (!Number.isInteger(n) || n < 1) fail("--n must be a positive integer");

const cfg = JSON.parse(readFileSync(join(run, "run.json"), "utf8"));
for (const key of ["app", "worktree", "branch", "total", "models"]) {
  if (cfg[key] === undefined) fail(`run.json is missing "${key}"`);
}
if (!Array.isArray(cfg.models) || !cfg.models.length) fail("run.json models must be a non-empty array");

const pad = (x) => String(x).padStart(2, "0");
const tag = cfg.tagPrefix ?? "ui-iter-";
const NN = pad(n);
const PP = pad(n - 1);
const model = cfg.models[(n - 1) % cfg.models.length];

const briefPath = [join(run, "briefs", `${NN}.md`), join(run, "briefs", "open.md")].find((p) => existsSync(p));
if (!briefPath) fail(`No briefs/${NN}.md or briefs/open.md in ${run}`);
const shotsPrev = join(run, "shots", opt("prev-shots") ?? PP) + "/";
if (!existsSync(shotsPrev)) console.error(`Warning: ${shotsPrev} does not exist`);

const vars = {
  NN,
  TOTAL: String(cfg.total),
  APP: cfg.app,
  MODEL: model.label,
  PREV: n === 1 ? `the baseline \`${tag}00\`` : `iteration ${PP}'s commit (\`${tag}${PP}\`)`,
  WT: cfg.worktree,
  BRANCH: cfg.branch,
  TAG: tag,
  RUN: run,
  SHOTS_PREV: shotsPrev,
  TRAILER: model.trailer ? ` End the body with the trailer \`${model.trailer}\`.` : "",
};

const brief = readFileSync(briefPath, "utf8").trim();
const text = readFileSync(join(run, "brief-template.md"), "utf8")
  .replace(/^\{\{BRIEF\}\}$/m, () => brief)
  .replace(/\{\{([A-Z_]+)\}\}/g, (m, key) => vars[key] ?? m);

const left = text.match(/\{\{[A-Z_]+\}\}|\[\[FILL[^\]]*\]\]/g);
if (left) fail(`Unrendered placeholders in the template or brief:\n${[...new Set(left)].join("\n")}`);

mkdirSync(join(run, "prompts"), { recursive: true });
const prompt = join(run, "prompts", `${NN}.md`);
writeFileSync(prompt, text);
console.log(
  JSON.stringify({
    n,
    prompt,
    brief: briefPath,
    provider: model.provider,
    model: model.model,
    reasoning: model.reasoning ?? "xhigh",
    title: `${cfg.app} UI iteration ${NN}/${pad(cfg.total)} · ${model.short ?? model.label}`,
  }),
);
