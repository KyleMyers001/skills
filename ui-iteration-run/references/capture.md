# Capture script contract

Read this when writing `<run>/tools/capture.mjs` during setup. The script is
specific to the app. Every iteration and the orchestrator use the same frozen
script, so screenshots stay comparable across the run.

## Interface

`node capture.mjs --repo <path> --out <dir> [--video]`

- Build and serve the repo's own app on a free port, against throwaway data
  seeded with fixed content, file names and timestamps. Freeze the clock if
  the UI shows relative times.
- Never touch real data, real config, `dist/`, or servers and ports Kyle is
  running. Use the repo's own Playwright and dependencies; add none.
- Write `<out>/shots.json`, which `record.mjs` reads:

  ```json
  {
    "results": { "home-light": "home-light.png", "walkthrough": "walkthrough.webm" },
    "missing": ["search-dark"],
    "consoleErrors": ["..."]
  }
  ```

  Record a screen the script can't reach in `missing`; don't crash. `--video`
  adds `walkthrough.webm`, a short pass through the main flow.

## Shot list

- Cover every surface Kyle named at kickoff, not only the first screen: key
  screens, long content and its end, empty, error and in-progress states,
  dialogs, and menus.
- Shoot every theme at desktop (1440×900), tablet (900×1000) and phone
  (390×844) widths, unless the app has fewer.
- Name shots `<screen>-<theme>`, using the theme names in `run.json` `themes`.
  The gallery groups shots by that suffix. Put `phone` in the names of phone
  screens so the gallery shows them at phone width.
- Reach screens through accessible names (`getByRole`, labels). List them in
  the brief's capture contract so iterations keep them reachable.

## Traps from earlier runs

- Playwright's Chromium can't launch inside the command sandbox. Run the
  capture script and E2E suites with the sandbox disabled, after Kyle approves
  that for the run.
- Sandboxed and unsandboxed commands get different `$TMPDIR`s. Write output
  under `~/tmp/` or the run directory.
- `animations: 'disabled'` freezes infinite CSS animations at frame 0, so
  staggered pulses can look stacked in stills.
- On macOS, headless Chromium can stall while the display idles. Run
  `caffeinate -diu -w <pid>` alongside the script.
- Playwright role names match as case-insensitive substrings by default. A new
  label containing "Home" or "Settings" can break selectors; use `exact: true`.
- Wait for `document.fonts.ready` and settled network before each shot.
- Some apps refuse temp paths that go through a symlink (macOS `/tmp` and
  `/var`). Use a real directory under `~/tmp/`.

Run the script twice at baseline and compare the results. Fix anything that
isn't deterministic before iteration 01 starts.
