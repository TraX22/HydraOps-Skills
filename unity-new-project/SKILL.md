---
name: unity-new-project
description: Use when the user asks to create or start a new Unity project inside a HydraOps project whose folder already exists - with Unity's own CLI (`unity projects create`), which only creates in a new folder. Creates it in a temporary folder, brings Assets, Packages and ProjectSettings into the project as a change the user accepts, and leaves nothing behind - no extra entry in Unity Hub, no temporary copy on the disk. Not for a folder that already is a Unity project, nor for work inside the editor (scenes, prefabs).
metadata:
  author: HydraOps
  version: 1.0.0
  tools: [project_run]
---

# A new Unity project inside a HydraOps project

The user has a HydraOps project and wants it to be a Unity project. Two facts shape the
work, and neither is a fault to work around:

- **Unity creates a project only in a folder that does not exist yet.** The HydraOps
  project's folder exists and has files (its instructions, its memory, its Git data), so
  Unity cannot create there.
- **Your commands run in your working copy of the project, not in the user's folder.**
  What you bring into the copy is a pending change; it reaches the user's folder when
  they accept it in the project's tab.

So the project is created somewhere temporary, its three source folders are brought into
your copy, and everything temporary is removed in the same command.

## Before you run anything

1. **Look first.** `project_read` with `tree`: if `ProjectSettings/ProjectVersion.txt`
   exists, the folder is a Unity project already. Say so and stop; do not create another
   over it.
2. **Check the CLI and the editors** with one command: `unity --version && unity editors --installed`.
   No `unity` command: tell the user that Unity Hub installs it and stop. No editor
   installed: tell them, and do not install one unless they ask (it is several gigabytes).
3. **Settle what you need and no more**: the project's name (the HydraOps project's name
   unless the user gave another), 2D or 3D (ask only if the request does not say), and
   the editor version (the newest one installed unless the user named one).

## Create, bring in, clean up: one command

Every command waits for the user's approval, so do the whole thing in one. Replace the
name, the version and the template:

```bash
set -u
NAME="MyGame"; VERSION="6000.0.0f1"; TEMPLATE="2d"
T=$(mktemp -d); TW="$T"; command -v cygpath >/dev/null 2>&1 && TW=$(cygpath -m "$T")
unity projects create "$NAME" --output-dir "$TW" --editor-version "$VERSION" \
  --template "$TEMPLATE" --no-cloud --format json > "$T/create.json" 2>&1
echo "create: exit $?"; tail -c 600 "$T/create.json"; echo
P="$T/$NAME"
if [ -f "$P/ProjectSettings/ProjectVersion.txt" ]; then
  cp -r "$P/Assets" "$P/Packages" "$P/ProjectSettings" . && echo "BROUGHT IN"
  [ -f "$P/.gitignore" ] && [ ! -f .gitignore ] && cp "$P/.gitignore" . && echo "gitignore: Unity's"
else
  echo "CREATE FAILED: nothing was brought in"
fi
unity projects remove --force "$TW/$NAME" > /dev/null 2>&1
echo "hub entries left for the temporary folder: $(unity projects --all --format tsv 2>/dev/null | grep -cF "$TW")"
rm -rf "$T"; [ -d "$T" ] && echo "TEMPORARY FOLDER STILL THERE: $T" || echo "temporary folder removed"
ls -a; head -12 Packages/manifest.json 2>/dev/null
```

What each part is for, so you can adapt it without losing one:

- `--no-cloud`: without it, a signed-in CLI creates a Unity Cloud project in the user's
  account. Leave the cloud out unless the user asked for it.
- No `--vcs` and no `--open`: Git on a HydraOps project belongs to its tab, and the
  editor must not open on the temporary folder.
- Only `Assets`, `Packages` and `ProjectSettings` are brought in. `Library`, `Logs`,
  `Temp` and `UserSettings` are caches Unity rebuilds; they are large (a fresh project is
  close to 2 GB) and never belong in the repository.
- `unity projects remove` takes the temporary folder out of Unity Hub's list: creating
  always registers it there, and a Hub entry that points at a deleted folder confuses
  the user. It does not delete files; `rm -rf` does. On a computer where the Hub never
  listed the new project the removal has nothing to remove and fails, which is fine: what
  counts is the line after it, which must say `0`.
- The last lines are your evidence. Read them: do not report success without
  `BROUGHT IN`, `hub entries left for the temporary folder: 0`, `temporary folder removed`
  and the three folders in the listing.

The shell is bash on every system (on Windows, the one that comes with Git; `cygpath`
gives Unity a path it understands). If the command's header says PowerShell, write the
same steps in PowerShell instead of pasting this.

Creation takes a minute or two; pass `minutes` if the default is not enough.

## The .gitignore

A Unity project without one commits its caches, thousands of files. After the command:

- If it printed `gitignore: Unity's`, you are done.
- If the project already had a `.gitignore`, read it and add what is missing.
- Otherwise write one with `project_write`, at least:

```
/[Ll]ibrary/
/[Tt]emp/
/[Oo]bj/
/[Bb]uild/
/[Bb]uilds/
/[Ll]ogs/
/[Uu]ser[Ss]ettings/
/[Mm]emoryCaptures/
*.csproj
*.sln
*.pidb.meta
*.pdb.meta
*.mdb.meta
sysinfo.txt
*.apk
*.aab
*.unitypackage
```

## What you tell the user

Say plainly what exists and where, and what is theirs to do:

1. The Unity project is a **pending change** in the HydraOps project: they review it and
   accept it in the project's tab, which is what puts it in their folder.
2. After accepting, they open **their folder** in Unity Hub (Add → Add project from disk)
   and open it once: Unity builds `Library` there, which takes a few minutes the first
   time.
3. If the editor's terms for that version were never accepted on this computer, Unity
   asks on that first opening. That is theirs to read and accept, not yours.
4. Work inside the editor (scenes, prefabs, packages) goes through the Unity connection,
   with the editor open on their folder.

## When it fails

- `CREATE FAILED`: read the end of `create.json` that the command printed. The usual
  causes are an editor version that is not installed (`unity editors --installed` lists them) and no
  active licence (`unity license status`). Report the cause in the CLI's own words; do
  not retry with guessed options.
- `hub entries left` is not 0: tell the user that Unity Hub still lists a project at that
  temporary path and that they can remove it from the Hub's list; nothing else depends
  on it.
- `TEMPORARY FOLDER STILL THERE`: a program holds a file in it. Tell the user the path
  so they can delete it; do not leave it unmentioned.
- The command was answered without running (a Git command in it, the project not ready):
  the answer says why. Fix that; the user was not asked.

## What you do not do

- Do not run `git init`, `git add` or any Git write: the user commits from the tab.
- Do not create the project in the user's folder, in their Unity projects folder or
  anywhere that is not temporary.
- Do not install an editor, a module or a package the user did not ask for.
- Do not link Unity Cloud, a GitHub repository or an organisation on your own.
