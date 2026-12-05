#!/usr/bin/env node
// Adds or updates one iteration in <run>/manifest.json.
// Reads <run>/shots/<shots>/shots.json when it exists, and per-file line counts
// for --commit from the worktree in run.json. Omitted fields keep their recorded
// values, so `--n 5 --status REVERTED --note "why"` marks a revert.
// Usage: node record.mjs --run <dir> --n <number> [--commit <hash>] [--tag <tag>]
//   [--status BASELINE|SHIPPED|BLOCKED|REVERTED] [--title ..] [--summary ..]
//   [--surfaces ..] [--next ..] [--thread thr_..] [--model ..] [--note ..] [--shots <dir name>]
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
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
if (!Number.isInteger(n) || n < 0) fail("--n must be a non-negative integer");

const cfg = JSON.parse(readFileSync(join(run, "run.json"), "utf8"));
const id = String(n).padStart(2, "0");
const manifestPath = join(run, "manifest.json");
const manifest = existsSync(manifestPath)
  ? JSON.parse(readFileSync(manifestPath, "utf8"))
  : { iterations: [] };
const entry = { ...(manifest.iterations.find((it) => it.n === n) ?? {}), n };

for (const key of ["commit", "tag", "status", "title", "summary", "surfaces", "next", "thread", "model", "note"]) {
  if (opt(key) !== undefined) entry[key] = opt(key);
}
entry.status ??= n === 0 ? "BASELINE" : "SHIPPED";
entry.title ??= `Iteration ${id}`;
entry.shotsDir = opt("shots") ?? entry.shotsDir ?? id;
if (entry.commit && !entry.tag) entry.tag = `${cfg.tagPrefix ?? "ui-iter-"}${id}`;

if (opt("commit") && n > 0) {
  try {
    entry.files = execFileSync("git", ["-C", cfg.worktree, "diff", "--numstat", `${entry.commit}^`, entry.commit], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    })
      .trim()
      .split("\n")
      .filter(Boolean)
      .map((line) => {
        const [add, del, file] = line.split("\t");
        return { file, add: Number(add) || 0, del: Number(del) || 0 };
      });
  } catch {
    console.error("Warning: could not read numstat for the commit");
  }
}

const shotsPath = join(run, "shots", entry.shotsDir, "shots.json");
if (existsSync(shotsPath)) {
  const shots = JSON.parse(readFileSync(shotsPath, "utf8"));
  const results = shots.results ?? {};
  entry.shots = Object.fromEntries(
    Object.entries(results).filter(([, file]) => typeof file === "string" && file.endsWith(".png")),
  );
  entry.missing = shots.missing ?? [];
  entry.consoleErrors = shots.consoleErrors ?? [];
  entry.video = typeof results.walkthrough === "string" ? results.walkthrough : null;
} else if (!entry.shots) {
  console.error(`Warning: ${shotsPath} not found; recorded without screenshots`);
}
entry.recordedAt = new Date().toISOString();

manifest.iterations = manifest.iterations
  .filter((it) => it.n !== n)
  .concat(entry)
  .sort((a, b) => a.n - b.n);
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
console.log(
  `Recorded iteration ${id} (${entry.status}) with ${Object.keys(entry.shots ?? {}).length} shots, ${entry.files?.length ?? 0} files changed`,
);
