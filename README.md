<p align="center">
  <a href="https://hydraops.org"><img src="img/banner.png" alt="HydraOps Skills — the official skills catalog for HydraOps agents" width="100%"></a>
</p>

# HydraOps Skills

The official skills catalog for [HydraOps](https://github.com/TraX22/HydraOps), the
open-source multi-agent desktop app. Skills give HydraOps agents reusable procedures:
how to research properly, audit a page for SEO, review a pull request, write for a given
social network, and so on.

You can install these skills from inside the app (**Tools → Skills**) or copy them by hand.

## Skills

| Skill | What it does |
|---|---|
| [deep-research](deep-research/) | Multi-step research with verified sources and confidence levels |
| [exa-search](exa-search/) | Searching the web and reading pages with Exa: queries that describe the page, passages or the whole page, sources cited (needs the Exa connection) |
| [seo](seo/) | On-page SEO audit with a prioritized fix list |
| [github](github/) | Reading repos, triaging issues, reviewing PRs and writing on GitHub |
| [human-writing](human-writing/) | Natural, human-sounding prose in any language |
| [skill-creator](skill-creator/) | How to write a new skill for HydraOps |
| [blender-modeling](blender-modeling/) | Building and editing 3D models in Blender, in small verified steps (needs the BlenderLab connection) |
| [blender-materials-render](blender-materials-render/) | Materials that actually render, lighting, camera and a final image in Blender |
| [blender-low-poly](blender-low-poly/) | Stylized low-poly models and dioramas: facets, palette materials, chunky proportions, sun-and-sky light |
| [blender-game-export](blender-game-export/) | Preparing a Blender model and exporting GLB or FBX for Unity, Godot, Unreal or the web |
| [comfyui-image-to-3d](comfyui-image-to-3d/) | An image turned into a 3D model with your local ComfyUI: which saved workflow to use, lighter models, an honest report (needs the ComfyUI connection) |
| [unity-new-project](unity-new-project/) | Creating a Unity project inside a HydraOps project whose folder already exists: made in a temporary folder with Unity's CLI, brought in as a change to accept, nothing left in Unity Hub or on the disk |
| [unity-scene-assembly](unity-scene-assembly/) | Assembling scenes in Unity from the prefabs the project already has: measured placement, tidy roots, a review camera and a capture in the chat (needs the Unity connection) |
| [unity-prefab-edit](unity-prefab-edit/) | Changing what a prefab is in Unity: a variant of a pack's piece, a default scale, a collider or component, a material, and swapping the copies in a scene (needs the Unity connection) |
| [social-x](social-x/) | Posts, threads and replies for X; reading, engaging, messages, lists and trends on the connected accounts |
| [social-youtube](social-youtube/) | Titles, descriptions, chapters, thumbnails, scripts and Shorts |
| [social-tiktok](social-tiktok/) | Short-video scripts, captions and hashtags for TikTok |
| [social-instagram](social-instagram/) | Reels, carousels, captions and Stories |
| [social-linkedin](social-linkedin/) | Professional posts and document carousels |
| [product-marketing](product-marketing/) | The product marketing context: what the product is, who it is for, competition, objections, customer language and voice, which the other marketing skills read first |
| [customer-research](customer-research/) | Analyzing transcripts, surveys and reviews, mining forums for what customers say, interviews, ranked themes and personas |
| [content-strategy](content-strategy/) | What content to create: pillars and topic clusters, keywords by buyer stage, a scored priority list and distribution |
| [competitors](competitors/) | Comparison and alternative pages: honest, sourced, with one data file per competitor |
| [directory-submissions](directory-submissions/) | Submitting a product to startup, AI, agent, MCP and review directories: tiers, a description per directory type, Product Hunt, verifying each backlink |
| [community-marketing](community-marketing/) | Designing, launching and growing a community: playbooks, platform choice and health metrics |
| [public-relations](public-relations/) | Earned media: story angles, finding and pitching journalists, newsjacking, press page, podcast prep, crisis statements |
| [emails](emails/) | Email sequences and lifecycle email: welcome, nurture, onboarding, re-engagement, win-back |
| [marketing-ideas](marketing-ideas/) | 139 marketing ideas for a software product, picked by stage, budget and timeline |

`exa-search` is an adaptation of the `search` skill of
[exa-mcp-server](https://github.com/exa-labs/exa-mcp-server) by Exa Labs, under the MIT License; it carries its `LICENSE.md`.

The nine marketing skills (from `product-marketing` to `marketing-ideas`) are adaptations of skills from
[marketingskills](https://github.com/coreyhaines31/marketingskills) by Corey Haines, under the MIT License; each carries its
`LICENSE.md`. The adaptation makes them work with what a HydraOps agent has: the product context is a file of a project (or a
reply the agent finds again), the web and email go through HydraOps' tools, and nothing needs a terminal. The rest of that
pack installs from GitHub in **Tools → Skills**.

## Connections

The catalog also carries **connection presets**: ready-made configuration for MCP servers
that other people publish, so an agent can drive an application or a service. They show
up in the app under **Tools → Connections** (HydraOps 0.1.45 or newer).

| Connection | What it gives the agent | Started with |
|---|---|---|
| [blenderlab](presets/blenderlab/) | The official Blender Lab server: code, scene and file summaries, API and manual search, captures, renders | `uvx` (from git) |
| [comfyui](presets/comfyui/) | The official Comfy server for your local ComfyUI: validate and run workflows, follow the job (images, video, audio, 3D) | `uvx` |
| [context7](presets/context7/) | Up-to-date documentation and code examples of libraries, through Context7's server; a key is optional | a URL (nothing to install) |
| [documents](presets/documents/) | Web pages, PDFs and Office files as Markdown | `uvx` |
| [meshy](presets/meshy/) | 3D models made by Meshy from a text or a picture, left in the chat; you sign in with your Meshy account | a URL (nothing to install) |
| [microsoft-learn](presets/microsoft-learn/) | Microsoft's official documentation through Microsoft Learn's server: search, code samples and whole pages; no key | a URL (nothing to install) |
| [playwright](presets/playwright/) | A real browser: pages with JavaScript, clicks, forms, screenshots | `npx` |
| [tavily](presets/tavily/) | Web search, page reading and site crawling through Tavily's server; needs a Tavily API key | a URL (nothing to install) |
| [tripo](presets/tripo/) | 3D models made by Tripo from a text or a picture, exported and left in the chat; you sign in with your Tripo account | a URL (nothing to install) |
| [unity](presets/unity/) | Unity's own server for a Unity 6 editor: scenes, objects, materials, packages, captures, tests, builds; C# in the editor always asks | `unity` (the Unity CLI) |

A preset is **configuration, not code**. `presets/<name>/preset.json` says how the server
is started (only through `uvx`, `npx`, `docker` or `unity`, or an `https` URL), with the program's
version pinned, what it needs on the computer, and what each of its tools does
(`toolRisk`: `neutral`, `read`, `acts`, `both`, or `approve` for a tool whose every call
waits for the user, such as code run inside the application; at most 300 tools, the most
that every version of HydraOps accepts). That classification is what lets
HydraOps run read-only tools freely and hold the ones that act for approval only when
they should be. A preset never carries a key: it names the ones the connection takes
(`secrets`, each used as `{{secret:NAME}}` in a header, an argument or a variable), the user
types the key in the connection's card and HydraOps keeps it in its encrypted key store.
`README.md` next to it explains the choices. See
[the HydraOps manual](https://github.com/TraX22/HydraOps/blob/main/docs/en/09-tools.md#connections-ready-made-mcp-servers).

## Add-ons

The catalog carries **add-ons** too: tools written in code that HydraOps loads.

| Add-on | What it adds | Tools |
|---|---|---|
| [current-time](addons/current-time/) | The current date and time, in the computer's timezone or one you name | `current_time` |

An add-on is **code that runs on the user's computer**. `addons/<name>/addon.json` says what
it is and what each of its tools does (`neutral`, `read`, `acts`, `both` or `approve`), and
`index.ts` exports the tools. HydraOps shows the user all of it before installing, installs
it switched off, and holds the code to the file: a tool that `addon.json` does not name is
not loaded, and an update that brings a new tool, or one that does something else, switches
the add-on off until the user switches it on again. The code may import `zod`, what Node.js
brings and its own files, nothing else. It must be TypeScript that only needs its types removed (no
`enum`, no constructor that declares fields): the installed app runs it as plain Node.

An add-on can bring more than its own tools, and can be only that, with no code:

- **Services its code calls with a key** (`services`): the address and the headers that carry
  the key, named as `{{secret:NAME}}`. The user types the key on the add-on's card and
  HydraOps puts it in the request; the code never holds it.
- **A connection** (`connection`): an MCP server, written and checked as a preset is.
- **Skills** (`skills`): folders under `skills/` in the add-on, each with its `SKILL.md`. A
  skill here cannot have the name of a skill of this catalog.

HydraOps puts the connection and the skills where connections and skills always are, marked
with the add-on, and they are switched, updated and removed with it. See
[the HydraOps manual](https://github.com/TraX22/HydraOps/blob/main/docs/en/08-addons.md).

## Services

The catalog can carry **services** too: programs HydraOps installs and runs in Docker for the
agents.

| Service | What it is | Goes out to the web |
|---|---|---|
| [searxng](services/searxng/) | A search engine of your own: once installed, `web_search` looks here, with no limit on searches in a row | yes, through HydraOps' filter |
| [crawl4ai](services/crawl4ai/) | A browser of their own for the agents: reads a page and gives back Markdown, a screenshot or a PDF. Installing it adds a connection (HydraOps 0.1.127 or later) | yes, through HydraOps' filter |

A service is **a recipe, not code of ours**. `services/<id>/service.json` names the image,
pinned by its digest, and how to run it: its port, its volumes, the files HydraOps writes in
them (each one a file of the folder), whether it goes out to the web, its limits. HydraOps runs
every service on a network of its own that reaches neither the user's computer nor the local
network, as a user other than root, with every capability dropped and a read-only system. A
recipe says so when it asks for less than that (a writable system, a capability back), HydraOps
shows it before installing, and the index refuses a field it does not know. A recipe can also
offer its service as a connection (`connection`): HydraOps adds it to the user's connections
when the service is installed, with the class of each of its tools. The user installs a
service from **Tools → Docker**, or approves one an agent proposes. See
[the HydraOps manual](https://github.com/TraX22/HydraOps/blob/main/docs/en/09-tools.md).

## Format

Each skill is a folder following the open [Agent Skills](https://agentskills.io) format:

```
skill-name/
  SKILL.md          required: YAML frontmatter + Markdown instructions
  references/*.md   optional: detail the agent opens only when needed
  templates/*.md    optional: output templates
```

Frontmatter used in this catalog:

```yaml
---
name: skill-name            # must match the folder name
description: What the skill does and when to use it.
metadata:
  author: HydraOps
  version: 1.0.0
  tools: [web_search, fetch_url]   # HydraOps tools the skill relies on
---
```

A skill adapted from someone else's work says so in `author`, with the original author after
it: `author: Adapted for HydraOps; <original author>`.

Agents only see each skill's name and description until they need it, then read
`SKILL.md`, then individual reference files. That keeps the context small.

Skills in this catalog are **Markdown only**: no scripts or executables.

Some skills contain platform facts (character limits, formats) that change over time.
They are marked "as of <month year>" and tell the agent to re-check when it matters.

## Manual installation

Copy a skill folder (for example `deep-research/`) into the `skills` folder inside your
HydraOps data folder:

| Setup | Folder |
|---|---|
| Windows (installed app) | `%APPDATA%\HydraOps\data\skills\` |
| macOS | `~/Library/Application Support/HydraOps/data/skills/` |
| Linux | `~/.config/HydraOps/data/skills/` |
| From source | `skills/` at the repository root |

The exact path is shown at the bottom of the Skills card in the app. See
[the HydraOps manual](https://github.com/TraX22/HydraOps/blob/main/docs/en/09-tools.md#skills-know-how-for-the-agents)
for permissions and how agent-created skills are approved.

## Contributing

Contributions are welcome through pull requests.

- One folder per skill; the folder name must equal the `name` in the frontmatter
  (lowercase letters, digits and hyphens).
- Markdown files only.
- The description must say what the skill does and when to use it.
- Keep `SKILL.md` short (ideally under 250 lines) and move long material to
  `references/`.
- No secrets, personal data, URLs with tokens, or instructions that bypass safety
  controls or tell an agent to ignore its user.
- Write in English.
- A connection preset is a folder in `presets/` with `preset.json` and `README.md` only.
  Pin the server's version, classify **every** tool the server publishes, and say in the
  README why a tool got its class.
- An add-on is a folder in `addons/` with `addon.json` and a `README.md`, plus `index.ts` (or
  `index.js`) when it brings tools of its own. Declare **every** tool it exports with the class
  that says what it does, import nothing but `zod` and Node.js, keep it small enough to read
  in one sitting, and raise `version` with every change. A connection it brings follows the
  rules of a preset (version pinned, every tool classified); a key is always named, never
  written.
- A service is a folder in `services/` with `service.json`, a `README.md` and the files the
  recipe writes, with no subfolders. Pin the image by its digest, run it as a user other than
  root, add back only the capabilities it cannot start without, and say in the README where
  the image comes from and why it needs the web, when it does.
- Run `node scripts/build-index.mjs` to regenerate `index.json`; it fails if a skill, a
  preset, an add-on or a service breaks the rules above. Every pull request runs it with `--check`,
  which also fails when `index.json` is not the one the files produce.

Every pull request is reviewed before merge.

## License

Apache License 2.0.
