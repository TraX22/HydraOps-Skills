#!/usr/bin/env node
// Builds index.json for the catalog: the skills (every top-level folder with a SKILL.md)
// and the connection presets (presets/<name>/preset.json). Parses, validates, hashes
// every file and writes a sorted index. No dependencies.
//
// Fails (exit 1) when:
//   - a folder has no SKILL.md or no frontmatter
//   - the frontmatter `name` differs from the folder name, or is not a valid skill name
//   - the description is missing
//   - a file inside a skill folder is not a .md file

import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "index.json");
// Top-level folders that are not skills.
const IGNORED_DIRS = new Set(["scripts", "img", "node_modules", "presets"]);
// Connection presets live in presets/<name>/ (preset.json + README.md).
const PRESETS_DIR = join(ROOT, "presets");
const PRESET_FILES = new Set(["preset.json", "README.md"]);
// `unity` is Unity's own CLI (a native binary Unity publishes; it has no uvx/npx form).
const PRESET_LAUNCHERS = new Set(["uvx", "npx", "docker", "unity"]);
// `approve`: every call of the tool waits for the user (code run inside an application).
const TOOL_CLASSES = new Set(["neutral", "read", "acts", "both", "approve"]);
const NAME_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const errors = [];

function listFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(full));
    else if (entry.isFile()) out.push(full);
    else errors.push(`${relative(ROOT, full)}: not a regular file`);
  }
  return out;
}

function unquote(s) {
  const t = s.trim();
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
    return t.slice(1, -1);
  }
  return t;
}

function parseValue(raw) {
  const v = raw.trim();
  if (v.startsWith("[") && v.endsWith("]")) {
    const inner = v.slice(1, -1).trim();
    return inner ? inner.split(",").map((x) => unquote(x)).filter(Boolean) : [];
  }
  return unquote(v);
}

// Minimal YAML subset: top-level `key: value`, one nested map level (two-space indent),
// inline lists `[a, b]`, and folded continuation lines for long scalars.
function parseFrontmatter(text) {
  const normalized = text.replace(/^﻿/, "").replace(/\r\n/g, "\n");
  const m = normalized.match(/^---\n([\s\S]*?)\n---(\n|$)/);
  if (!m) return null;
  const data = {};
  let parent = null;
  let lastKey = null; // [container, key] for continuation lines
  for (const line of m[1].split("\n")) {
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const top = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    const nested = line.match(/^ {2}([A-Za-z0-9_-]+):\s*(.*)$/);
    if (top) {
      const [, key, value] = top;
      if (value === "") {
        data[key] = {};
        parent = data[key];
        lastKey = null;
      } else {
        data[key] = parseValue(value);
        parent = null;
        lastKey = [data, key];
      }
    } else if (nested && parent) {
      const [, key, value] = nested;
      parent[key] = parseValue(value);
      lastKey = [parent, key];
    } else if (/^\s+\S/.test(line) && lastKey && typeof lastKey[0][lastKey[1]] === "string") {
      lastKey[0][lastKey[1]] += " " + line.trim();
    } else {
      return { __error: `cannot parse frontmatter line: ${JSON.stringify(line)}` };
    }
  }
  return data;
}

const skills = [];

const topDirs = readdirSync(ROOT, { withFileTypes: true })
  .filter((d) => d.isDirectory() && !d.name.startsWith(".") && !IGNORED_DIRS.has(d.name))
  .map((d) => d.name)
  .sort();

for (const folder of topDirs) {
  const dir = join(ROOT, folder);
  const skillPath = join(dir, "SKILL.md");
  let text;
  try {
    text = readFileSync(skillPath, "utf8");
  } catch {
    errors.push(`${folder}: missing SKILL.md`);
    continue;
  }

  const fm = parseFrontmatter(text);
  if (!fm) {
    errors.push(`${folder}/SKILL.md: missing YAML frontmatter`);
    continue;
  }
  if (fm.__error) {
    errors.push(`${folder}/SKILL.md: ${fm.__error}`);
    continue;
  }

  const name = typeof fm.name === "string" ? fm.name : "";
  if (name !== folder) errors.push(`${folder}: frontmatter name "${name}" does not match folder name`);
  if (!NAME_RE.test(folder) || folder.length > 64) errors.push(`${folder}: invalid skill name`);

  const description = typeof fm.description === "string" ? fm.description.trim() : "";
  if (!description) errors.push(`${folder}: description is missing`);
  else if (description.length > 1024) errors.push(`${folder}: description longer than 1024 characters`);

  const meta = fm.metadata && typeof fm.metadata === "object" ? fm.metadata : {};
  const tools = Array.isArray(meta.tools) ? meta.tools : [];

  const files = [];
  for (const full of listFiles(dir)) {
    const rel = relative(dir, full).split(sep).join("/");
    if (!rel.toLowerCase().endsWith(".md")) {
      errors.push(`${folder}/${rel}: only .md files are allowed`);
      continue;
    }
    const buf = readFileSync(full);
    files.push({
      path: rel,
      sha256: createHash("sha256").update(buf).digest("hex"),
      size: statSync(full).size,
    });
  }
  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));

  skills.push({
    name,
    description,
    author: typeof meta.author === "string" ? meta.author : "",
    version: typeof meta.version === "string" ? meta.version : "",
    tools,
    files,
  });
}

// ── Connection presets ──
// Fails when: preset.json is missing or not JSON; `name` differs from the folder; the
// server is not started with uvx / npx / docker / unity (or is not an https url); an argument is
// not a plain string; a toolRisk value is not neutral | read | acts | both | approve; or the
// folder holds anything other than preset.json and README.md.
const presets = [];
let presetDirs = [];
try {
  presetDirs = readdirSync(PRESETS_DIR, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
} catch {
  // no presets folder
}
for (const folder of presetDirs) {
  const dir = join(PRESETS_DIR, folder);
  let preset;
  try {
    preset = JSON.parse(readFileSync(join(dir, "preset.json"), "utf8"));
  } catch {
    errors.push(`presets/${folder}: missing or invalid preset.json`);
    continue;
  }
  if (preset.name !== folder) errors.push(`presets/${folder}: name "${preset.name}" does not match the folder`);
  if (!NAME_RE.test(folder) || folder.length > 64) errors.push(`presets/${folder}: invalid name`);
  for (const key of ["title", "description", "version"]) {
    if (typeof preset[key] !== "string" || !preset[key].trim()) errors.push(`presets/${folder}: ${key} is missing`);
  }
  const server = preset.server ?? {};
  let launcher = "none";
  if (typeof server.command === "string") {
    launcher = server.command;
    if (!PRESET_LAUNCHERS.has(server.command)) errors.push(`presets/${folder}: launcher "${server.command}" is not allowed`);
    if (!Array.isArray(server.args) || !server.args.length || !server.args.every((a) => typeof a === "string")) {
      errors.push(`presets/${folder}: server.args must be a list of strings`);
    }
  } else if (typeof server.url !== "string" || !server.url.startsWith("https://")) {
    errors.push(`presets/${folder}: server needs a command or an https url`);
  }
  // A key is never part of a catalog entry. The entry names it, as {{secret:NAME}}: in a header
  // (a connection reached by a URL) or in an argument or a variable (a program started on the
  // computer); the user types the key in the connection's card and HydraOps keeps it in its
  // key store. Fails when: a name used is not declared in `secrets`, a declared one is not
  // used, a header that authenticates carries anything but a secret, or headers are given to
  // a program.
  const SECRET_REF = /\{\{secret:([A-Z][A-Z0-9_]{0,63})\}\}/g;
  const refsIn = (v) => (typeof v === "string" ? [...v.matchAll(SECRET_REF)].map((m) => m[1]) : []);
  const declared = Array.isArray(preset.secrets) ? preset.secrets : [];
  if (preset.secrets !== undefined && !Array.isArray(preset.secrets)) errors.push(`presets/${folder}: secrets must be a list`);
  const secretNames = [];
  for (const sec of declared) {
    if (!sec || typeof sec.name !== "string" || !/^[A-Z][A-Z0-9_]{0,63}$/.test(sec.name)) { errors.push(`presets/${folder}: a secret has no valid name`); continue; }
    if (secretNames.includes(sec.name)) errors.push(`presets/${folder}: secret ${sec.name} is declared twice`);
    if (sec.helpUrl !== undefined && !(typeof sec.helpUrl === "string" && sec.helpUrl.startsWith("https://"))) errors.push(`presets/${folder}: secrets.${sec.name}.helpUrl must be https`);
    secretNames.push(sec.name);
  }
  const headers = server.headers && typeof server.headers === "object" ? server.headers : {};
  if (server.headers !== undefined && typeof server.command === "string") errors.push(`presets/${folder}: server.headers need a server.url`);
  const carriers = typeof server.command === "string"
    ? [...(Array.isArray(server.args) ? server.args : []), ...Object.values(server.env && typeof server.env === "object" ? server.env : {})]
    : Object.values(headers);
  for (const [h, v] of Object.entries(headers)) {
    if (/^(authorization|proxy-authorization|cookie)$/i.test(h) && !refsIn(v).length) errors.push(`presets/${folder}: server.headers.${h} must take its value from a secret`);
  }
  const used = new Set(carriers.flatMap(refsIn));
  for (const name of used) if (!secretNames.includes(name)) errors.push(`presets/${folder}: {{secret:${name}}} is used and not declared in secrets`);
  for (const name of secretNames) if (!used.has(name)) errors.push(`presets/${folder}: secret ${name} is declared and not used`);

  const toolRisk = preset.toolRisk && typeof preset.toolRisk === "object" ? preset.toolRisk : {};
  for (const [tool, cls] of Object.entries(toolRisk)) {
    if (!TOOL_CLASSES.has(cls)) errors.push(`presets/${folder}: toolRisk.${tool} is "${cls}"`);
  }
  const files = [];
  for (const full of listFiles(dir)) {
    const rel = relative(dir, full).split(sep).join("/");
    if (!PRESET_FILES.has(rel)) {
      errors.push(`presets/${folder}/${rel}: only preset.json and README.md are allowed`);
      continue;
    }
    const buf = readFileSync(full);
    files.push({ path: rel, sha256: createHash("sha256").update(buf).digest("hex"), size: statSync(full).size });
  }
  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  presets.push({
    name: folder,
    title: String(preset.title ?? folder),
    description: String(preset.description ?? "").trim(),
    version: String(preset.version ?? ""),
    launcher,
    toolCount: Object.keys(toolRisk).length,
    files,
  });
}

if (errors.length) {
  console.error("build-index: validation failed:");
  for (const e of errors) console.error("  - " + e);
  process.exit(1);
}

skills.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

const index = { schema: 1, generatedAt: new Date().toISOString(), skills, presets };
writeFileSync(OUT, JSON.stringify(index, null, 2) + "\n");
console.log(`build-index: wrote ${relative(ROOT, OUT)} with ${skills.length} skills and ${presets.length} presets`);
