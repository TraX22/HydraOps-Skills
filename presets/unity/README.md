# Unity

Unity's own MCP server: the [Unity CLI](https://docs.unity.com/en-us/unity-cli/use-unity-cli) started as `unity mcp`, talking to a Unity 6 editor that has the **Unity Pipeline** package (`com.unity.pipeline`) in its project. 199 tools with Pipeline 1.0: scenes, GameObjects, components, prefabs, materials, animation, timeline, lighting, NavMesh and occlusion bakes, packages, project settings, play mode, tests, builds, console, the Profiler and memory snapshots, multiplayer roles, captures of the Scene and Game views and of any editor window, and C# run inside the editor.

- Server: the `unity` program itself (no `uvx`/`npx`: it is a native binary Unity publishes). Unity Hub installs it; otherwise `winget install Unity.CLI`, `brew install --cask unity-cli` or Unity's install script, see the docs. It must be on the `PATH` (`unity --version` answers).
- **It updates itself.** Unlike the other connections, this one cannot pin the server's version: the CLI is a beta that upgrades on its own (`unity self-update`), and the tools live in the Pipeline package of each project. This preset was classified with CLI `1.0.1` and Pipeline `1.0.1`. Pipeline 1.0 renamed nearly every tool by group (`create_gameobject` became `gameobject_create`, `eval` became `script_eval`); For a project that still has Pipeline `0.8.0-exp.1`, the preset keeps the tools that run or write code (`approve`) and the ones that only read (`neutral`); its building tools show as *unclassified* (worst case), as does any tool a newer version publishes that is not listed here. `unity pipeline upgrade` brings a project to the current package.
- The editor must be **open on the project** while the agent works. The server starts fine without it but publishes no tools; HydraOps retries a connection with no tools and picks them up once the editor is open.
- Needs **HydraOps 0.1.63 or newer**: the `unity` launcher, the `{{UNITY_PROJECT}}` placeholder, the `approve` class and the project folder as a source of captures are new there.
- Licensed by Unity under its own terms; HydraOps starts it as a separate program and ships none of its code.

## The project (`UNITY_PROJECT`)

The server is started as `unity mcp --project-path <UNITY_PROJECT>`. The value comes from the connection's environment variable `UNITY_PROJECT` (Add-ons → MCP servers, after installing):

- **Empty** (the default): the `--project-path` pair is left out and the server attaches to whichever editor with the Pipeline package is open. Enough when you work on one project at a time.
- **A project folder** (`D:\Games\MyGame`, `/home/me/MyGame`): the server finds that project's editor, and HydraOps treats the folder as a place where this connection's tools leave their output, so a capture saved inside it reaches the chat (see below).

Updating the connection keeps the value.

## In the chat of a HydraOps project

From HydraOps 0.1.152, in the chat of a [project](https://github.com/TraX22/HydraOps/blob/main/docs/en/16-projects.md) whose folder is a Unity project (it has `ProjectSettings/ProjectVersion.txt` in its root), the connection is started for **that folder**, whatever `UNITY_PROJECT` says. The agent talks to the editor open on the project of the chat, and two projects with their two editors open work at the same time, each chat with its own. The project's settings list the connection under *Connections on this project*.

- The Unity project must be the root of the HydraOps project's folder, not a subfolder of it.
- What the Unity tools do is done at once in your folder, where the editor is open: it does not wait for you to accept it, and discarding does not undo it. What the agent writes with the project's tools (a script, for instance) stays in its copy, so the editor does not see it until you accept.
- Outside a project's chat, and in a project whose folder is not a Unity project, `UNITY_PROJECT` decides, as above.
- An older HydraOps installs this connection the same and ignores this part.

## Giving it to an agent

One line in the agent's tools gives it the whole connection:

```
unity
```

A scene-building agent does not need code execution. To leave out the tools that run or write code, list what it needs by name instead (`unity_gameobject_create`, `unity_gameobject_set_transform`, `unity_capture_scene_view`, …).

## What the tools do, and why each got its class

The names below are those of Pipeline 1.0.

- **Reading the project and the editor** is `neutral`: every `…_get…`, `…_list…`, `…_find`, `…_status`, `console_get`, `editor_search`, `asset_read_text` (a file under the project's authoring root), `pipeline_list_commands`, `pipeline_progress`, `job_status` and `job_wait`, the diagnostics that only read (`diagnostics_get_performance`, `diagnostics_profiler_targets`, `diagnostics_recent_analytics`, `diagnostics_report_evals`) and `package_list` (what the project has). What they return is your own project. `unity-cli-status`, the one tool the server offers while no editor is open, is `neutral` too.
- **Captures** (`capture_scene_view`, `capture_game_view`, `capture_editor_window`) are `neutral` too: a picture of your editor, nothing changed.
- **Building and editing** is `acts`: creating, placing, renaming, deleting and reparenting objects; components, materials, prefabs, animation and timeline edits; opening, saving and creating scenes; assets (`asset_create`, `asset_import`, `asset_copy`, `asset_move`, `asset_delete`, `asset_create_folder`); every `settings_…_set` and the authoring root; multiplayer roles; bakes and their cancellation; play mode, focus, auto tick, recompile, tests, builds and build profiles; Profiler recordings, sessions and memory snapshots; `console_write`, `console_clear`, `job_cancel`, `editor_quit`, and `package_remove` / `package_resolve`. These wait for your approval only after the task has read outside content.
- **The registry** is content from the internet: `package_search` is `read` (it marks the task), and `package_add` is `both`: it downloads a package from the registry, a git URL or a local path and the package's code runs in the editor, so it waits for your approval.
- **Code in the editor is `approve`**: every call waits for your approval, whether or not the task read outside content and whatever the security mode. `script_eval` compiles and runs arbitrary C# in the editor process; `script_run` compiles a project file and runs an entry point; the three `script_methodreload_reload…` apply code edits in place; `asset_write_text` and `script_create` write files that the editor compiles next; `editor_invoke_menu` executes any Editor menu item by path (Build, Quit, Delete…). The editor runs with your user account: C# in it reads and writes any file you can, starts programs and reaches the network. The approval card shows the code before it runs.
- **Starting a command of the caller's choice is `approve` as well.** `job_start` runs any of the server's tools as a detached job, the code tools included. `job_batch` runs several commands in one request: it refuses `script eval`, `script run` and `editor invoke_menu`, but with `transactional=false` it accepts `asset write_text` and `script create`, which write code the editor compiles. Left as `acts`, either would be a way around the approval above.

## Captures in the chat

A capture returned inline (`capture_scene_view` without `save_path`) is handed to the agent's model when it sees images, and the agent describes what it saw. A capture saved as a file is brought under the reply when it lands where this connection leaves its output: the project folder named in `UNITY_PROJECT`. With `UNITY_PROJECT` empty, a file saved in the project stays there and the reply only names its path.

## When the editor is closed

`unity mcp` starts and answers with no tools. The connection shows *Connected · 0 tools*; open the project in the editor and HydraOps reconnects within a minute (or press **Reconnect** in Tools → Connections). The same happens when you close and reopen the editor during a task: the next call fails with "not connected", the server is restarted, and the agent tries again.

## Known limits

- Outside the chat of a project, one editor per connection: with several projects open and `UNITY_PROJECT` empty, the CLI picks one. Set the folder, or work in a HydraOps project on each.
- A wait longer than the connection's tool timeout (5 minutes) is cut off; the editor keeps waiting. For long work, start it with `job_start` and read it with `job_wait` or `job_status`.
