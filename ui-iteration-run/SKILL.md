---
name: ui-iteration-run
description: >-
  Orchestrate a sequential "one bold UI change" run. A chain of BB child
  threads each looks at the app and ships one bold look-and-feel commit on a
  shared branch. Each commit is tagged, screenshotted and added to a gallery so
  Kyle can pick the best iteration. Use only when Kyle asks for UI iterations
  or a "make it better" run, or invokes this skill. Not for a single redesign
  (frontend-design) or ordinary UI fixes.
metadata:
  argument-hint: <app or repo, iteration count, models>
---

# UI Iteration Run

You orchestrate; the child threads design and build. Don't edit app source
yourself, apart from `ui-run: ...` fix or revert commits. Run from a BB thread;
the scripts need Node.js 18+. `<skill>` below means this skill's directory.

## 1. Align with Kyle

Restate the plan in your own words. Get Kyle's go-ahead in one message on:

- The app, repo, baseline ref, and who uses it for what.
- The iteration count (default 10, run straight through) and the models.
  Earlier runs used Opus 5.5 at xhigh, or alternated it with a GPT model to
  spread usage. Check current model IDs with `bb provider models`.
- The surfaces that must all get attention, the in-scope paths, product truths
  the UI must keep telling, and the gate commands.
- Approvals the unattended run needs: Playwright commands with the sandbox
  disabled, and discarding a BLOCKED iteration's uncommitted work once it's
  saved as a patch.
- Delivery: keep the branch local unless Kyle asks for a push or draft PR.

## 2. Set up

1. Create a worktree on `exp/ui-iterations` from the baseline, following
   [git-worktree](../git-worktree/SKILL.md) (for example
   `~/Worktrees/<app>/ui-iterations`). Tag the baseline `ui-iter-00`.
2. Create the run directory `$BB_THREAD_STORAGE/ui-iterations/`. It holds `run.json`,
   `brief-template.md`, `briefs/`, `prompts/`, `tools/capture.mjs`, `shots/NN/`,
   `GOTCHAS.md`, `LOG.md`, `manifest.json` and `index.html`.
3. Write `run.json`. Iteration `n` uses `models[(n-1) % models.length]`.

   ```json
   { "app": "Folio", "worktree": "/abs/path", "branch": "exp/ui-iterations",
     "tagPrefix": "ui-iter-", "total": 10, "themes": ["light", "dark"],
     "models": [{ "label": "Claude Opus 5.5", "short": "Opus",
       "provider": "claude-code", "model": "claude-opus-5-5", "reasoning": "xhigh",
       "trailer": "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" }] }
   ```

4. Copy [brief-template.md](assets/brief-template.md) to the run directory and
   [brief-open.md](assets/brief-open.md) to `briefs/open.md`. Replace every
   `[[FILL: ...]]` with facts from the repo: its docs, scripts, tests and
   routes. Don't guess commands. For a marketing site, the brief should also
   ask for higher conversion and a stated conversion hypothesis.
5. Write `tools/capture.mjs` per [capture.md](references/capture.md).
6. Run the gates and the capture script at baseline. Put known failures and
   traps in `GOTCHAS.md`. Record iteration 0 (`record.mjs --n 0`), build the
   gallery, and start `LOG.md`.

## 3. Loop, one iteration at a time

The children share one worktree, so never run two at once.

1. Render the prompt: `node <skill>/scripts/render-brief.mjs --run <run> --n <n>`.
   It writes `prompts/NN.md` and prints the spawn fields.
2. Spawn the child:
   `bb thread spawn --json --project <id> --parent-self --environment <env-id-or-worktree-path> --provider <p> --model <m> --reasoning-level <r> --title "<title>" --prompt-file <prompt>`.
   Passing the worktree path on the first spawn creates an environment; reuse
   its ID after that. End your turn. The child's final report comes back to
   you; if it doesn't, run `bb thread output <id>`. Answer child questions
   with `bb thread tell`.
3. Check the repo, not just the report. Confirm the block parses, exactly one
   new commit sits on the previous HEAD with the `ui-iter-NN:` subject, the
   tree is clean, and `git diff --stat` stays in scope.
4. **SHIPPED:** Tag it `ui-iter-NN`. Then:
   - Capture to `<run>/shots/NN --video` with the sandbox disabled.
   - Run `record.mjs` with the report fields, then `gallery.mjs --run <run>`.
   - Add a LOG entry with the title, commit, thread, model, summary, next
     idea, checks and nav changes. Copy the GOTCHAS items into `GOTCHAS.md`,
     labelled with the iteration.
   - If a screen breaks or a shot goes missing, fix the capture script or add
     a `ui-run:` fix commit, and log it.
5. **BLOCKED:** Save `git diff` plus the untracked file list to
   `<run>/shots/NN/blocked.patch`, and record the iteration as BLOCKED. Clean
   the tree only if Kyle approved that at kickoff; otherwise stop and ask.
   Retry the same number once: copy `briefs/open.md` to `briefs/NN.md`, which
   replaces it for that iteration, and add the failure.
6. Stop and ask Kyle if a retry blocks again, a child breaks a guardrail, the
   gates fail at HEAD for reasons unrelated to the change, or usage runs low.

## 4. Hand off and run the next batch

- Report with a link to `index.html` and a table of iterations (number,
  title, model, short commit, status). Say which iterations made the app
  better to use and which only changed it.
- Offer a blind ranking with
  `node <skill>/scripts/blind.mjs --run <run> --name blind-<batch>`, and reveal
  the key only after Kyle ranks.
- Apply Kyle's review:
  - Revert rejected iterations with `git revert`, as
    `ui-run: revert ui-iter-NN (<reason>)`.
  - Mark them with `record.mjs --n NN --status REVERTED --note "<reason>"`.
  - Freeze surfaces Kyle has picked.
  - Add lasting feedback to `briefs/open.md` as short bold-led paragraphs.
- The next batch continues the numbering (for example 11–20). Raise `total`
  in `run.json`.
- Never push, open or merge a PR unless Kyle asks for it.
