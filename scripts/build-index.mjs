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
import { builtinModules } from "node:module";
import { dirname, join, posix, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "index.json");
// Top-level folders that are not skills.
const IGNORED_DIRS = new Set(["scripts", "img", "node_modules", "presets", "addons"]);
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

// ── Add-ons ──
// An add-on is CODE: a folder in addons/<name>/ with an addon.json (what it is and what each
// of its tools does) and an index.ts or index.js that exports the tools. HydraOps shows all of
// it to the user before installing, installs it switched off, and holds the code to the file.
// Fails when: addon.json is missing, not JSON, or lacks a field; `name` differs from the
// folder; a tool has no valid name or class; a file is not .ts / .js / .mjs / .json / .md or
// sits more than three folders deep; the add-on is too large; or its code imports anything
// other than zod, what Node.js brings, and its own files.
const ADDONS_DIR = join(ROOT, "addons");
const ADDON_NAME_RE = /^[a-z0-9]+(?:[_-][a-z0-9]+)*$/;
const ADDON_TOOL_RE = /^[a-z][a-z0-9_]{1,63}$/;
const ADDON_SEGMENT_RE = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,63}$/;
const ADDON_EXTENSIONS = new Set([".ts", ".js", ".mjs", ".json", ".md"]);
const ADDON_LIMITS = { maxFiles: 40, maxFileBytes: 256 * 1024, maxTotalBytes: 1024 * 1024 };
const NODE_BUILTINS = new Set(builtinModules.filter((m) => !m.startsWith("_")));

function withoutComments(src) {
  let out = "";
  let i = 0;
  while (i < src.length) {
    const c = src[i], n = src[i + 1];
    if (c === "/" && n === "/") { while (i < src.length && src[i] !== "\n") i++; continue; }
    if (c === "/" && n === "*") { i += 2; while (i < src.length && !(src[i] === "*" && src[i + 1] === "/")) i++; i += 2; continue; }
    if (c === '"' || c === "'") {
      const q = c; out += c; i++;
      while (i < src.length && src[i] !== q && src[i] !== "\n") { if (src[i] === "\\") out += src[i++]; out += src[i++] ?? ""; }
      out += src[i++] ?? "";
      continue;
    }
    out += c; i++;
  }
  return out;
}

/**
 * TypeScript that has to be rewritten to run: an enum, a constructor that declares fields.
 * The installed app runs an add-on by taking its types out and nothing else, so code like
 * this loads in an installation from source and fails there. (`declare enum` is only a type.)
 */
function unportableTypeScript(text) {
  const found = [];
  const src = withoutComments(text);
  const enums = /(?:^|[\n;{}])[ \t]*(?:export[ \t]+)?(?:const[ \t]+)?enum[ \t]+([A-Za-z_$][\w$]*)/g;
  for (let m = enums.exec(src); m; m = enums.exec(src)) found.push(`enum ${m[1]}`);
  if (/\bconstructor\s*\(\s*(?:public|private|protected|readonly)\s+[A-Za-z_$]/.test(src)) found.push("a constructor that declares fields");
  return found;
}

/** The imports an add-on cannot have: a package other than zod, or a path outside its folder. */
function badImports(rel, text) {
  const bad = [];
  const src = withoutComments(text);
  const literal = /(?:\bfrom\s*|\bimport\s*|\bimport\s*\(\s*|\brequire\s*\(\s*)(["'])([^"'\n]{1,300})\1/g;
  for (let m = literal.exec(src); m; m = literal.exec(src)) {
    const spec = m[2];
    if (spec.startsWith(".")) {
      const target = posix.normalize(posix.join(posix.dirname(rel), spec));
      if (target.startsWith("..") || posix.isAbsolute(target)) bad.push(spec);
      continue;
    }
    if (spec.startsWith("/") || /^[A-Za-z]:/.test(spec) || spec.startsWith("file:")) { bad.push(spec); continue; }
    if (spec.startsWith("node:") || NODE_BUILTINS.has(spec) || NODE_BUILTINS.has(spec.split("/")[0])) continue;
    if (spec === "zod" || spec.startsWith("zod/")) continue;
    bad.push(spec);
  }
  if (/\b(import|require)\s*\(\s*(?!["'])/.test(src)) bad.push("a module whose name is computed");
  return bad;
}

const addons = [];
let addonDirs = [];
try {
  addonDirs = readdirSync(ADDONS_DIR, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
} catch {
  // no addons folder
}
for (const folder of addonDirs) {
  const dir = join(ADDONS_DIR, folder);
  const where = `addons/${folder}`;
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(join(dir, "addon.json"), "utf8"));
  } catch {
    errors.push(`${where}: missing or invalid addon.json`);
    continue;
  }
  if (manifest.schema !== 1) errors.push(`${where}: schema must be 1`);
  if (manifest.name !== folder) errors.push(`${where}: name "${manifest.name}" does not match the folder`);
  if (!ADDON_NAME_RE.test(folder) || folder.length > 64) errors.push(`${where}: invalid name`);
  for (const key of ["title", "description", "author", "license"]) {
    if (typeof manifest[key] !== "string" || !manifest[key].trim()) errors.push(`${where}: ${key} is missing`);
  }
  if (typeof manifest.version !== "string" || !/^\d+\.\d+\.\d+$/.test(manifest.version)) errors.push(`${where}: version must look like 1.0.0`);
  if (manifest.homepage !== undefined && !(typeof manifest.homepage === "string" && manifest.homepage.startsWith("https://"))) errors.push(`${where}: homepage must be https`);
  const tools = manifest.tools && typeof manifest.tools === "object" && !Array.isArray(manifest.tools) ? manifest.tools : {};
  if (!Object.keys(tools).length) errors.push(`${where}: tools names no tool`);
  if (Object.keys(tools).length > 40) errors.push(`${where}: more than 40 tools`);
  for (const [tool, cls] of Object.entries(tools)) {
    if (!ADDON_TOOL_RE.test(tool)) errors.push(`${where}: the tool name "${tool}" is not valid`);
    if (!TOOL_CLASSES.has(cls)) errors.push(`${where}: tools.${tool} is "${cls}"`);
  }
  const files = [];
  let total = 0;
  for (const full of listFiles(dir)) {
    const rel = relative(dir, full).split(sep).join("/");
    const parts = rel.split("/");
    const ext = posix.extname(rel).toLowerCase();
    if (parts.length > 4 || parts.some((p) => !ADDON_SEGMENT_RE.test(p) || p.includes("..") || p === "node_modules") || !ADDON_EXTENSIONS.has(ext)) {
      errors.push(`${where}/${rel}: not a file an add-on may bring (.ts, .js, .mjs, .json or .md, three folders deep at most)`);
      continue;
    }
    const buf = readFileSync(full);
    if (buf.length > ADDON_LIMITS.maxFileBytes) errors.push(`${where}/${rel}: larger than ${ADDON_LIMITS.maxFileBytes / 1024} KB`);
    total += buf.length;
    if ([".ts", ".js", ".mjs"].includes(ext)) {
      for (const spec of badImports(rel, buf.toString("utf8"))) errors.push(`${where}/${rel}: imports ${spec} (an add-on has only zod, what Node.js brings and its own files)`);
      if (ext === ".ts") for (const what of unportableTypeScript(buf.toString("utf8"))) errors.push(`${where}/${rel}: ${what} (TypeScript that must be rewritten to run does not load in the installed app: use a const object or a union, and declare fields in the class)`);
    }
    files.push({ path: rel, sha256: createHash("sha256").update(buf).digest("hex"), size: buf.length });
  }
  if (files.length > ADDON_LIMITS.maxFiles) errors.push(`${where}: more than ${ADDON_LIMITS.maxFiles} files`);
  if (total > ADDON_LIMITS.maxTotalBytes) errors.push(`${where}: larger than ${ADDON_LIMITS.maxTotalBytes / 1024} KB in all`);
  if (!files.some((f) => f.path === "index.ts" || f.path === "index.js")) errors.push(`${where}: no index.ts nor index.js`);
  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  addons.push({
    name: folder,
    title: String(manifest.title ?? folder),
    description: String(manifest.description ?? "").trim(),
    version: String(manifest.version ?? ""),
    author: String(manifest.author ?? ""),
    license: String(manifest.license ?? ""),
    tools,
    files,
  });
}

if (errors.length) {
  console.error("build-index: validation failed:");
  for (const e of errors) console.error("  - " + e);
  process.exit(1);
}

skills.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

// --check: writes nothing. Fails when the index.json in the repository is not the one these
// files produce (the time it was generated aside), so a change cannot be merged with a stale
// index: HydraOps checks every download against it.
if (process.argv.includes("--check")) {
  let current;
  try {
    current = JSON.parse(readFileSync(OUT, "utf8"));
  } catch {
    console.error("build-index: index.json is missing or not JSON. Run: node scripts/build-index.mjs");
    process.exit(1);
  }
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const stale = [];
  for (const [key, list] of Object.entries({ skills, presets, addons })) {
    const have = new Map((Array.isArray(current[key]) ? current[key] : []).map((e) => [e?.name, e]));
    for (const e of list) if (!same(have.get(e.name), e)) stale.push(`${key}: ${e.name} ${have.has(e.name) ? "differs from its files" : "is not in the index"}`);
    for (const name of have.keys()) if (!list.some((e) => e.name === name)) stale.push(`${key}: ${name} is in the index and not in the repository`);
  }
  if (current.schema !== 1) stale.push("schema is not 1");
  if (stale.length) {
    console.error("build-index: index.json is out of date:");
    for (const s of stale) console.error("  - " + s);
    console.error("Run: node scripts/build-index.mjs, and commit index.json");
    process.exit(1);
  }
  console.log(`build-index: index.json is up to date (${skills.length} skills, ${presets.length} presets, ${addons.length} add-ons)`);
  process.exit(0);
}

const index = { schema: 1, generatedAt: new Date().toISOString(), skills, presets, addons };
writeFileSync(OUT, JSON.stringify(index, null, 2) + "\n");
console.log(`build-index: wrote ${relative(ROOT, OUT)} with ${skills.length} skills, ${presets.length} presets and ${addons.length} add-ons`);
