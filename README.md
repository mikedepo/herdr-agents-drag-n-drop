# Agents Drag n Drop

A mod for [Herdr Desktop](https://herdr.dev): drag a sub-agent out of the agents
list and drop it into the tab you're looking at, beside any pane.

![Agents Drag n Drop](preview.png)

- **Drag and drop.** Drag a sub-agent row and a drop map opens under the pointer:
  the shown tab's panes as cards, laid out as they are. Hover an edge to preview
  the split, let go to
  place the sub-agent's terminal there as a pane. Or hover the row and click its
  place button.
- **Detach.** A sub-agent's pane header always shows Detach: it goes back under its
  agent in the list, still running. The header's × would end it.
- **Names, not "Claude Code".** A sub-agent goes by its name and what it's working
  on, from its session title: `pr-12`, titled "PR-12: Retry failed uploads", reads
  `pr-12  Retry failed uploads` in the list, its pane header and the drop map. An
  agent's pane header shows its session title ("Ship trip export").
- **An agents list built for sub-agents.** Sub-agents nest under their agent and are
  listed once, with a pane or without. Group by space, main space (worktrees with
  their repository), name prefix or priority. Pins are Herdr's own.
- **Task lists.** An agent that keeps a task list shows its progress on its row
  (`2/5`); rest the pointer on the row and the list opens: done, being worked on,
  not started. A long-running agent's list keeps to the window: its last few done
  steps show and the older ones fold into one line ("13 more steps done"), and if
  it's still too tall, so do the last steps not started. Its owner writes the list
  when it hands out the work, and the agent ticks it off, with the `hc-task`
  command (see [Task lists](#task-lists)).
- **Copy and Paste on right-click.** The terminal's right-click menu adds Copy and
  Paste for the terminal you clicked. Copy stays greyed out until text is selected,
  so it never reaches a working agent as Ctrl+C.

| Drop map | Agents list | Pane header |
|---|---|---|
| ![Drop map](screenshots/drop-map.png) | ![Agents list](screenshots/agents-list.png) | ![Pane header](screenshots/pane-header.png) |

## Install

Copy this prompt into your Herdr agent:

> Read ~/.config/herdr-app/AGENTS.md, then add this mod: https://github.com/mikedepo/herdr-agents-drag-n-drop

By hand: copy `mods/agents-drag-n-drop/` into `~/.config/herdr-app/mods/`. Then, in a
layout of your own (Herdr's shipped layouts are read-only: clone `main` with
`herdr-app do layout.clone '{"name":"main","as":"my-main"}'`), point three places at
the mod:

```json
{ "id": "agents", "type": "block", "content": { "mod": "agents-drag-n-drop" } }
```

```json
"pane": { "header": { "content": { "mod": "agents-drag-n-drop" }, "height": 30, "position": "top", "reveal": "always" } }
```

and, at the layout's root:

```json
"terminal_menu": "agents-drag-n-drop"
```

[RECIPE.md](RECIPE.md) describes the whole mod, for building it from scratch.

## Task lists

The list shows what agents write; they write it with `hc-task`, a small command in
[`tools/`](tools) (Windows: PowerShell, with launchers for cmd and Git Bash). It
keeps an agent's steps in its hc terminal's labels, so Herdr shows each change at
once, and answers every change with one short line, so a list costs an agent
almost nothing:

```
hc-task add --to pr-12 "Write the migration" "Add tests"   # the owner, briefing pr-12
hc-task doing 2                                              # pr-12, as it goes
hc-task done 2
hc-task                                                      # show the list
```

Agents only use it if their instructions say so. Installing the mod, also:

1. Copy `tools/hc-task.ps1`, `tools/hc-task.cmd` and `tools/hc-task` into a folder
   on the PATH (`~/.local/bin`, where Claude Code installs itself).
2. Ask the person, then add this line to their agents' instructions
   (`~/.claude/CLAUDE.md` for Claude Code, `~/.codex/AGENTS.md` for Codex):

   > Herdr task lists: briefing a worker, give it its steps with `hc-task add --to <worker> "step" ...`; working from a list (`hc-task` shows it), mark steps as you go with `hc-task doing N` / `hc-task done N`. Your owner sees it by hovering you in Herdr.

Any other tool can write a list too: labels `task.1`, `task.2`... on the terminal,
each `todo|`, `doing|` or `done|` followed by the step.

## What it runs

Herdr commands only (`terminal.keep`, `pane.swap`, `terminal.park`,
`terminal.copy`, ...). The one program it starts is `git rev-parse`, read-only,
while "Grouped by main space" is chosen. The one file it reads is herdr-core's
`docs.json`, read-only, when the drop map opens: it says where the tab's panes are.
No network. `hc-task`, which agents run, runs only `hc` (`get` and `label`).

Built and tested with Herdr Desktop 0.1.16 on Windows.

## License

Apache License 2.0. See [LICENSE](LICENSE) and
[mods/agents-drag-n-drop/NOTICE.md](mods/agents-drag-n-drop/NOTICE.md).
