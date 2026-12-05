# Agent skills

A collection of reusable `SKILL.md` instructions for coding agents. Each skill
defines when to use a workflow and how to carry it out. Some are general-purpose;
others assume Kyle's local tools, accounts, or directory layout. Read a skill's
requirements before using it elsewhere.

## Skills

| Skill | Purpose |
| --- | --- |
| [agent-browser](agent-browser/SKILL.md) | Automate browsers and Electron apps with the `agent-browser` CLI. |
| [airpods-say](voice/airpods-say/SKILL.md) | Speak selectively through the current AirPods output using ElevenLabs. |
| [sonos-say](voice/sonos-say/SKILL.md) | Announce to a requested Sonos room with isolation and restoration safeguards. |
| [elevenlabs-voice-policy](voice/elevenlabs-voice-policy/SKILL.md) | Shared model/stability policy for both voice consumers; not a speech command. |
| [closed-loop](closed-loop/SKILL.md) | Run an opt-in investigate → approved plan → tests-first → repair/verify workflow. |
| [code-critique](code-critique/SKILL.md) | Review code, diffs, plans, and technical documents without editing them. |
| [developer](developer/SKILL.md) | Guide straightforward implementation, bug fixes, and refactoring. |
| [frontend-design](frontend-design/SKILL.md) | Design and build distinctive web interfaces. |
| [git-worktree](git-worktree/SKILL.md) | Manage task worktrees when the workflow calls for them. |
| [handoff](handoff/SKILL.md) | Save a continuation document under `~/Workbench/Handoffs/` and return its full path. |
| [jira-acli](jira-acli/SKILL.md) | Look up Jira issues using Atlassian's `acli`. |
| [meme-generator](meme-generator/SKILL.md) | Find and render recognizable meme templates with the bundled Python tool. |
| [planning](planning/SKILL.md) | Create grounded implementation plans or standalone E2E test plans. |
| [report](report/SKILL.md) | Write an Obsidian report for substantial work or on request. |
| [skill-authoring](skill-authoring/SKILL.md) | Create and refine agent skills. |

## Using a skill

Each skill lives in its own directory with a `SKILL.md` containing a name,
description, and instructions. Some also include `references/` files used by the
workflow. Place the **whole directory** in a location your agent scans for skills;
consult your agent's documentation for its discovery and invocation rules. For
example, if your agent scans `~/.agents/skills`, you can link a skill from this
checkout:

```sh
mkdir -p ~/.agents/skills
ln -s "$PWD/developer" ~/.agents/skills/developer
```

Run the example from the repository root, and use the individual skill path
(for example, `voice/airpods-say`) for nested skills.
Don't replace an existing installed skill without checking it first.

Voice consumers resolve symlinks to find `voice/elevenlabs-voice-policy` beside
their real checkout. A symlink of the entire consumer skill needs no separate
policy symlink. If copying instead, keep the shared policy directory beside both
consumer directories. Installing or maintaining voice skills never activates
speech; consult each skill's authorization and privacy rules before use.

Tools such as `agent-browser` and `acli` must be installed
and configured separately where required. The descriptions in each `SKILL.md`
specify when a skill should activate; in particular, opt-in workflows should not
be triggered merely because their topic comes up.
