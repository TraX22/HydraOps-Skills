#!/usr/bin/env node
// Builds index.json for the catalog: the skills (every top-level folder with a SKILL.md),
// the connection presets (presets/<name>/preset.json), the add-ons (addons/<name>/) and the
// services (services/<id>/service.json). Parses, validates, hashes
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
const IGNORED_DIRS = new Set(["scripts", "img", "node_modules", "presets", "addons", "services"]);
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
// not a plain string; a toolRisk value is not neutral | read | acts | both | approve; toolRisk
// classifies more tools than every HydraOps that reads this catalog accepts; or the
// folder holds anything other than preset.json and README.md.
/**
 * The rules of a connection (an MCP server entry), for a preset and for the connection an
 * add-on brings: how it is started or where it is, the keys it names, what its tools do.
 * `where` is what the errors are reported under; `c` holds `server`, `secrets` and `toolRisk`.
 */
// HydraOps up to 0.1.125 refuses a connection that classifies more than 300 tools (later
// versions take 1000), and installs nothing. Raising this leaves those versions without the
// connection: do it on purpose, and say so in the connection's README.
const MAX_TOOL_RISK = 300;

function checkConnection(where, c) {
  const server = c.server ?? {};
  let launcher = "none";
  if (typeof server.command === "string") {
    launcher = server.command;
    if (!PRESET_LAUNCHERS.has(server.command)) errors.push(`${where}: launcher "${server.command}" is not allowed`);
    if (!Array.isArray(server.args) || !server.args.length || !server.args.every((a) => typeof a === "string")) {
      errors.push(`${where}: server.args must be a list of strings`);
    }
  } else if (typeof server.url !== "string" || !server.url.startsWith("https://")) {
    errors.push(`${where}: server needs a command or an https url`);
  }
  // A key is never part of a catalog entry. The entry names it, as {{secret:NAME}}: in a header
  // (a connection reached by a URL) or in an argument or a variable (a program started on the
  // computer); the user types the key in the connection's card and HydraOps keeps it in its
  // key store. Fails when: a name used is not declared in `secrets`, a declared one is not
  // used, a header that authenticates carries anything but a secret, or headers are given to
  // a program.
  const SECRET_REF = /\{\{secret:([A-Z][A-Z0-9_]{0,63})\}\}/g;
  const refsIn = (v) => (typeof v === "string" ? [...v.matchAll(SECRET_REF)].map((m) => m[1]) : []);
  const declared = Array.isArray(c.secrets) ? c.secrets : [];
  if (c.secrets !== undefined && !Array.isArray(c.secrets)) errors.push(`${where}: secrets must be a list`);
  const secretNames = [];
  for (const sec of declared) {
    if (!sec || typeof sec.name !== "string" || !/^[A-Z][A-Z0-9_]{0,63}$/.test(sec.name)) { errors.push(`${where}: a secret has no valid name`); continue; }
    if (secretNames.includes(sec.name)) errors.push(`${where}: secret ${sec.name} is declared twice`);
    if (sec.helpUrl !== undefined && !(typeof sec.helpUrl === "string" && sec.helpUrl.startsWith("https://"))) errors.push(`${where}: secrets.${sec.name}.helpUrl must be https`);
    secretNames.push(sec.name);
  }
  const headers = server.headers && typeof server.headers === "object" ? server.headers : {};
  if (server.headers !== undefined && typeof server.command === "string") errors.push(`${where}: server.headers need a server.url`);
  const carriers = typeof server.command === "string"
    ? [...(Array.isArray(server.args) ? server.args : []), ...Object.values(server.env && typeof server.env === "object" ? server.env : {})]
    : Object.values(headers);
  for (const [h, v] of Object.entries(headers)) {
    if (/^(authorization|proxy-authorization|cookie)$/i.test(h) && !refsIn(v).length) errors.push(`${where}: server.headers.${h} must take its value from a secret`);
  }
  const used = new Set(carriers.flatMap(refsIn));
  for (const name of used) if (!secretNames.includes(name)) errors.push(`${where}: {{secret:${name}}} is used and not declared in secrets`);
  for (const name of secretNames) if (!used.has(name)) errors.push(`${where}: secret ${name} is declared and not used`);

  const toolRisk = c.toolRisk && typeof c.toolRisk === "object" ? c.toolRisk : {};
  for (const [tool, cls] of Object.entries(toolRisk)) {
    if (!TOOL_CLASSES.has(cls)) errors.push(`${where}: toolRisk.${tool} is "${cls}"`);
  }
  const classified = Object.keys(toolRisk).length;
  if (classified > MAX_TOOL_RISK) errors.push(`${where}: toolRisk classifies ${classified} tools, ${classified - MAX_TOOL_RISK} more than the ${MAX_TOOL_RISK} that HydraOps up to 0.1.125 accepts; those versions would refuse the whole connection (drop names the server no longer offers)`);
  return { launcher, toolRisk };
}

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
  const { launcher, toolRisk } = checkConnection(`presets/${folder}`, preset);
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
// An add-on is a folder in addons/<name>/ with an addon.json: what it is and what it brings.
// That can be tools in its own code (an index.ts or index.js that exports them, each named in
// the file with what it does), services that code calls with a key, a connection (an MCP
// server, by the rules of a preset) and skills (folders under skills/, each with a SKILL.md).
// An add-on can bring only a connection or skills, with no code. HydraOps shows all of it to
// the user before installing, installs it switched off, and holds the code to the file.
// Fails when: addon.json is missing, not JSON, or lacks a field; `name` differs from the
// folder; it brings nothing; a tool has no valid name or class; it names tools and has no
// index; a service, the connection or a skill breaks its rules; a file is not .ts / .js /
// .mjs / .json / .md or sits more than three folders deep; the add-on is too large; or its
// code imports anything other than zod, what Node.js brings, and its own files.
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

/** Plain http is only for this computer or the local network: a key does not cross the internet in the clear. */
function isLocalHost(hostname) {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".lan") || h.endsWith(".home.arpa") || /^[a-z0-9-]+$/.test(h)) return true;
  const v4 = /^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(h);
  if (!v4) return h === "::1";
  const [a, b] = [Number(v4[1]), Number(v4[2])];
  return a === 127 || a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
}

/**
 * The services an add-on's code calls with a key (`services`): each one's address and the
 * headers that carry the key, named as {{secret:NAME}}. Fails when: a name is not valid; the
 * address is not https (or http to the local network), or has a query, a "#" or a user in it;
 * a header that authenticates carries anything but a secret; a key is used and not declared,
 * or declared and not used.
 */
function checkServices(where, services) {
  if (services === undefined) return;
  if (!services || typeof services !== "object" || Array.isArray(services)) { errors.push(`${where}: services must be a map`); return; }
  const entries = Object.entries(services);
  if (entries.length > 6) errors.push(`${where}: more than 6 services`);
  const refsIn = (v) => (typeof v === "string" ? [...v.matchAll(/\{\{secret:([A-Z][A-Z0-9_]{0,63})\}\}/g)].map((m) => m[1]) : []);
  for (const [name, svc] of entries) {
    const at = `${where}: services.${name}`;
    if (!/^[a-z][a-z0-9_-]{0,31}$/.test(name)) errors.push(`${at}: the name is not valid`);
    if (!svc || typeof svc !== "object" || Array.isArray(svc)) { errors.push(`${at} must be an object`); continue; }
    let url = null;
    try { url = new URL(String(svc.url)); } catch { /* reported below */ }
    if (!url || (url.protocol !== "https:" && !(url.protocol === "http:" && isLocalHost(url.hostname)))) errors.push(`${at}.url must be https (plain http only for this computer or the local network)`);
    else if (url.search || url.hash || url.username || url.password) errors.push(`${at}.url must be an address alone: no query, no "#", no user`);
    const secrets = svc.secrets === undefined ? {} : svc.secrets;
    if (!secrets || typeof secrets !== "object" || Array.isArray(secrets)) { errors.push(`${at}.secrets must be a map`); continue; }
    for (const [sec, info] of Object.entries(secrets)) {
      if (!/^[A-Z][A-Z0-9_]{0,63}$/.test(sec)) errors.push(`${at}.secrets: "${sec}" is not a valid name`);
      if (info && info.helpUrl !== undefined && !(typeof info.helpUrl === "string" && info.helpUrl.startsWith("https://"))) errors.push(`${at}.secrets.${sec}.helpUrl must be https`);
    }
    const headers = svc.headers === undefined ? {} : svc.headers;
    if (!headers || typeof headers !== "object" || Array.isArray(headers)) { errors.push(`${at}.headers must be a map`); continue; }
    for (const [h, v] of Object.entries(headers)) {
      if (typeof v !== "string" || !v) errors.push(`${at}.headers.${h} must be text`);
      if (/^(authorization|proxy-authorization|cookie)$/i.test(h) && !refsIn(v).length) errors.push(`${at}.headers.${h} must take its value from a secret`);
    }
    const used = new Set(Object.values(headers).flatMap(refsIn));
    for (const sec of used) if (!(sec in secrets)) errors.push(`${at}: {{secret:${sec}}} is used and not declared in secrets`);
    for (const sec of Object.keys(secrets)) if (!used.has(sec)) errors.push(`${at}: secret ${sec} is declared and no header uses it`);
  }
}

/**
 * The skills an add-on brings (`skills`): names of folders under skills/ in the add-on, each
 * with a SKILL.md whose frontmatter has that name and a description. Fails also when a name
 * is one a skill of this catalog has: whoever has that skill would not get the add-on's.
 */
function checkAddonSkills(where, dir, list) {
  if (list === undefined) return [];
  if (!Array.isArray(list)) { errors.push(`${where}: skills must be a list of names`); return []; }
  if (list.length > 10) errors.push(`${where}: more than 10 skills`);
  const names = [];
  for (const name of list) {
    if (typeof name !== "string" || !NAME_RE.test(name) || name.length > 64) { errors.push(`${where}: the skill name "${name}" is not valid`); continue; }
    if (names.includes(name)) { errors.push(`${where}: the skill "${name}" is named twice`); continue; }
    names.push(name);
    if (skills.some((s) => s.name === name)) errors.push(`${where}: the skill "${name}" has the name of a skill of this catalog`);
    let fm = null;
    try { fm = parseFrontmatter(readFileSync(join(dir, "skills", name, "SKILL.md"), "utf8")); } catch { errors.push(`${where}: skills/${name}/SKILL.md is missing`); continue; }
    if (!fm || fm.__error) { errors.push(`${where}: skills/${name}/SKILL.md has no valid frontmatter`); continue; }
    if (fm.name !== name) errors.push(`${where}: skills/${name}/SKILL.md says its name is "${fm.name}"`);
    if (typeof fm.description !== "string" || !fm.description.trim()) errors.push(`${where}: skills/${name}/SKILL.md has no description`);
  }
  return names;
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
  checkServices(where, manifest.services);
  // The connection it brings: a preset's rules, under a name of its own (the add-on's title when it gives none).
  let hasConnection = false;
  if (manifest.connection !== undefined) {
    const c = manifest.connection;
    if (!c || typeof c !== "object" || Array.isArray(c)) errors.push(`${where}: connection must be an object`);
    else {
      hasConnection = true;
      const title = c.title ?? manifest.title;
      if (typeof title !== "string" || !/^[A-Za-z0-9][A-Za-z0-9 ._-]{0,39}$/.test(title)) errors.push(`${where}: connection.title is not valid (letters, digits, spaces, ".", "_" and "-", 40 at most)`);
      checkConnection(`${where}: connection`, c);
    }
  }
  const addonSkills = checkAddonSkills(where, dir, manifest.skills);
  if (!Object.keys(tools).length && !hasConnection && !addonSkills.length) errors.push(`${where}: it brings nothing (no tools, no connection, no skills)`);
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
  if (Object.keys(tools).length && !files.some((f) => f.path === "index.ts" || f.path === "index.js")) errors.push(`${where}: it names tools and has no index.ts nor index.js`);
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

// ── Services ──
// A service is a folder in services/<id>/: a service.json (the recipe HydraOps installs in
// Docker), the files it writes into the service's volumes, and a README.md. HydraOps runs it
// on a network of its own with no privileges, and refuses any recipe that asks for more; these
// are the same rules, checked here so a recipe that HydraOps would refuse cannot be merged.
// Fails when: service.json is missing, not JSON, or has a field HydraOps does not know; `id`
// differs from the folder; a field is missing or out of range; the image is not pinned by its
// digest; the user is root; a capability is not one a service may ask back; a volume or tmpfs
// path is not absolute; `files` names a file the folder does not have or a volume it does not
// declare; the folder holds a file that is not service.json, README.md or named in `files`, or
// a subfolder; `provides` names a setting HydraOps does not take from a service; `requires`
// names a feature that is not one, or does not match what the recipe uses; or `connection`
// breaks the rules of a connection (a path, headers that name declared secrets, a class per tool).
const SERVICES_DIR = join(ROOT, "services");
const SERVICE_ID_RE = /^[a-z0-9][a-z0-9-]{1,39}$/;
const SERVICE_FIELDS = new Set(["id", "name", "description", "version", "license", "source", "image", "sizeMB", "port", "health", "internet", "user", "args", "env", "volumes", "tmpfs", "writableRoot", "capAdd", "files", "secrets", "limits", "provides", "requires", "gpu", "connection"]);
const SERVICE_IMAGE_RE = /^[a-z0-9][a-z0-9._\/-]{0,200}(:[\w.-]{1,128})?@sha256:[0-9a-f]{64}$/;
const SERVICE_ENV_RE = /^[A-Z_][A-Z0-9_]{0,63}$/;
const SERVICE_CAPS = new Set(["CHOWN", "SETUID", "SETGID", "DAC_OVERRIDE", "FOWNER", "NET_BIND_SERVICE", "KILL"]);
/**
 * The settings HydraOps takes from an installed service (`provides`).
 *  - web_search.searxng_url: the address of a SearXNG the web_search tool looks in.
 */
const SERVICE_PROVIDES = new Set(["web_search.searxng_url"]);
/**
 * What a recipe may ask for beyond the base format (`requires`). A HydraOps that does not know
 * a name refuses the recipe and tells the user to update, so a feature is safe to use here as
 * soon as a published version has it.
 *  - gpu: the container is given the graphics cards (`"gpu": true`).
 *  - connection: the service is added to the user's connections when it is installed.
 */
const SERVICE_FEATURES = new Set(["gpu", "connection"]);
const SERVICE_TOOL_CLASSES = new Set(["neutral", "read", "acts", "both", "approve"]);
// Headers a connection may not set: they belong to the transport or to the browser's session.
const SERVICE_FORBIDDEN_HEADERS = new Set(["host", "content-length", "transfer-encoding", "connection", "cookie", "set-cookie", "upgrade", "te", "trailer", "keep-alive", "proxy-authorization"]);
const SERVICE_LIMITS = { maxFiles: 20, maxFileBytes: 256 * 1024 };
const isServicePath = (p) => typeof p === "string" && p.length <= 200 && p.startsWith("/") && p !== "/"
  && p.slice(1).replace(/\/$/, "").split("/").every((x) => /^[\w.-]+$/.test(x) && x !== "." && x !== "..");

function checkServiceRecipe(where, folder, m, present) {
  if (!m || typeof m !== "object" || Array.isArray(m)) { errors.push(`${where}: service.json is not an object`); return; }
  const extra = Object.keys(m).filter((k) => !SERVICE_FIELDS.has(k));
  if (extra.length) errors.push(`${where}: unknown field(s): ${extra.join(", ")}`);
  if (m.id !== folder) errors.push(`${where}: id "${m.id}" does not match the folder`);
  if (!SERVICE_ID_RE.test(folder)) errors.push(`${where}: the folder name is not a valid id (lower case letters, digits and -)`);
  for (const [k, max] of [["name", 60], ["description", 400], ["version", 30], ["license", 60], ["source", 300], ["image", 300]]) {
    if (typeof m[k] !== "string" || !m[k].trim() || m[k].length > max) errors.push(`${where}: ${k} is missing or longer than ${max}`);
  }
  if (typeof m.version === "string" && !/^\d+\.\d+\.\d+$/.test(m.version)) errors.push(`${where}: version must look like 1.0.0`);
  if (typeof m.source === "string" && !/^https:\/\/\S+$/.test(m.source)) errors.push(`${where}: source must be an https address`);
  if (typeof m.image === "string" && !SERVICE_IMAGE_RE.test(m.image)) errors.push(`${where}: image must be pinned by its digest (name@sha256:<64 hex>)`);
  if (!Number.isInteger(m.sizeMB) || m.sizeMB < 1 || m.sizeMB > 50000) errors.push(`${where}: sizeMB must be the image's size in MB`);
  if (m.port !== undefined && (!Number.isInteger(m.port) || m.port < 1 || m.port > 65535)) errors.push(`${where}: port must be a port number`);
  if (m.health !== undefined && (typeof m.health !== "string" || !/^\/[\w\/.?=&-]{0,200}$/.test(m.health) || m.port === undefined)) errors.push(`${where}: health must be a path like /healthz, on a service with a port`);
  if (m.internet !== "web" && m.internet !== "none") errors.push(`${where}: internet must be "web" or "none"`);
  if (m.user !== undefined && (typeof m.user !== "string" || !/^[1-9]\d{0,9}(:\d{1,10})?$/.test(m.user))) errors.push(`${where}: user must be a numeric uid (not 0), optionally :gid`);
  const args = m.args ?? [];
  if (!Array.isArray(args) || args.length > 40 || args.some((a) => typeof a !== "string" || a.length > 500)) errors.push(`${where}: args must be a list of strings`);
  const env = m.env ?? {};
  if (!env || typeof env !== "object" || Array.isArray(env) || Object.keys(env).length > 60 || Object.entries(env).some(([k, v]) => !SERVICE_ENV_RE.test(k) || typeof v !== "string" || v.length > 2000)) errors.push(`${where}: env must map NAMES to strings`);
  else if (Object.keys(env).some((k) => /^(HTTPS?_PROXY|NO_PROXY)$/i.test(k))) errors.push(`${where}: env cannot set the proxy (HydraOps sets it)`);
  const volumes = m.volumes ?? {};
  if (!volumes || typeof volumes !== "object" || Array.isArray(volumes) || Object.keys(volumes).length > 8) errors.push(`${where}: volumes must map names to paths`);
  else for (const [k, v] of Object.entries(volumes)) if (!/^[a-z0-9][a-z0-9-]{0,30}$/.test(k) || !isServicePath(v)) errors.push(`${where}: volume ${k} needs a name and an absolute path inside the container`);
  const tmpfs = m.tmpfs ?? [];
  if (!Array.isArray(tmpfs) || tmpfs.length > 8 || tmpfs.some((p) => !isServicePath(p))) errors.push(`${where}: tmpfs must be absolute paths`);
  if (m.writableRoot !== undefined && typeof m.writableRoot !== "boolean") errors.push(`${where}: writableRoot must be true or false`);
  const capAdd = m.capAdd ?? [];
  if (!Array.isArray(capAdd) || capAdd.some((c) => !SERVICE_CAPS.has(c))) errors.push(`${where}: capAdd may only name ${[...SERVICE_CAPS].join(", ")}`);
  const files = m.files ?? {};
  const named = new Set();
  if (!files || typeof files !== "object" || Array.isArray(files) || Object.keys(files).length > 20) errors.push(`${where}: files must map <volume>/<path> to a file of the folder`);
  else for (const [dest, src] of Object.entries(files)) {
    const [vol, ...rest] = dest.split("/");
    if (!volumes || !(vol in volumes) || !rest.length || rest.some((p) => !p || p === "." || p === "..") || !/^[\w.\/-]{1,200}$/.test(dest)) errors.push(`${where}: files: "${dest}" must be <volume>/<path> of a declared volume`);
    if (typeof src !== "string" || !/^[\w.-]{1,100}$/.test(src) || src === "service.json" || src === "README.md") errors.push(`${where}: files: "${dest}" must name a file of the folder`);
    else if (!present.has(src)) errors.push(`${where}: files: "${dest}" names ${src}, which the folder does not have`);
    else named.add(src);
  }
  for (const p of present) if (p !== "service.json" && p !== "README.md" && !named.has(p)) errors.push(`${where}/${p}: not service.json, README.md or a file the recipe writes`);
  const secrets = m.secrets ?? [];
  if (!Array.isArray(secrets) || secrets.length > 10 || secrets.some((s) => typeof s !== "string" || !SERVICE_ENV_RE.test(s))) errors.push(`${where}: secrets must be a list of NAMES`);
  const limits = m.limits ?? {};
  const memoryMB = limits.memoryMB ?? 512, cpus = limits.cpus ?? 1;
  if (!Number.isInteger(memoryMB) || memoryMB < 32 || memoryMB > 32768 || typeof cpus !== "number" || cpus <= 0 || cpus > 16) errors.push(`${where}: limits: memoryMB 32 to 32768, cpus up to 16`);
  const requires = m.requires ?? [];
  if (!Array.isArray(requires) || requires.some((r) => !SERVICE_FEATURES.has(r))) errors.push(`${where}: requires may only name ${[...SERVICE_FEATURES].join(", ")}`);
  const asks = (f) => Array.isArray(requires) && requires.includes(f);
  if (m.gpu !== undefined && typeof m.gpu !== "boolean") errors.push(`${where}: gpu must be true or false`);
  if ((m.gpu === true) !== asks("gpu")) errors.push(`${where}: "gpu": true and "gpu" in requires go together`);
  if ((m.connection !== undefined) !== asks("connection")) errors.push(`${where}: connection and "connection" in requires go together`);
  if (m.connection !== undefined) {
    const c = m.connection;
    if (!c || typeof c !== "object" || Array.isArray(c) || Object.keys(c).some((k) => !["path", "headers", "toolRisk", "transport"].includes(k))) errors.push(`${where}: connection takes path, headers, toolRisk and transport`);
    else {
      if (m.port === undefined) errors.push(`${where}: connection: the service needs a port`);
      if (c.transport !== undefined && c.transport !== "sse" && c.transport !== "http") errors.push(`${where}: connection.transport is "http" (the default) or "sse"`);
      if (typeof c.path !== "string" || c.path.length > 200 || !/^\/[A-Za-z0-9._~\/-]*$/.test(c.path) || c.path.includes("..") || c.path.includes("//")) errors.push(`${where}: connection.path must be a path on the service's port, like /mcp`);
      const headers = c.headers ?? {};
      if (typeof headers !== "object" || Array.isArray(headers) || Object.keys(headers).length > 5
        || Object.entries(headers).some(([k, v]) => !/^[A-Za-z0-9-]{1,64}$/.test(k) || SERVICE_FORBIDDEN_HEADERS.has(k.toLowerCase()) || typeof v !== "string" || !v || v.length > 500 || /[\u0000-\u001f\u007f]/.test(v))) errors.push(`${where}: connection.headers must map header names to one-line values`);
      else {
        const named = Object.values(headers).flatMap((v) => [...v.matchAll(/\{\{secret:([A-Z_][A-Z0-9_]{0,63})\}\}/g)].map((x) => x[1]));
        if (named.some((n) => !Array.isArray(secrets) || !secrets.includes(n))) errors.push(`${where}: connection.headers names a secret the recipe does not list in secrets`);
      }
      // Every tool is classified here: a tool with no class is treated as the worst case by the app.
      const toolRisk = c.toolRisk;
      if (!toolRisk || typeof toolRisk !== "object" || Array.isArray(toolRisk) || !Object.keys(toolRisk).length || Object.keys(toolRisk).length > 300
        || Object.entries(toolRisk).some(([k, v]) => !/^[A-Za-z0-9_.-]{1,80}$/.test(k) || !SERVICE_TOOL_CLASSES.has(v))) errors.push(`${where}: connection.toolRisk must give each tool one of: ${[...SERVICE_TOOL_CLASSES].join(", ")} (1 to 300 tools)`);
    }
  }
  const provides = m.provides ?? {};
  if (!provides || typeof provides !== "object" || Array.isArray(provides)) errors.push(`${where}: provides must map settings to values`);
  else for (const [k, v] of Object.entries(provides)) if (!SERVICE_PROVIDES.has(k) || typeof v !== "string" || v.length > 300) errors.push(`${where}: provides: ${k} is not a setting HydraOps takes from a service (${[...SERVICE_PROVIDES].join(", ") || "none yet"})`);
}

const services = [];
let serviceDirs = [];
try {
  serviceDirs = readdirSync(SERVICES_DIR, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
} catch {
  // no services folder
}
for (const folder of serviceDirs) {
  const dir = join(SERVICES_DIR, folder);
  const where = `services/${folder}`;
  const files = [];
  for (const full of listFiles(dir)) {
    const rel = relative(dir, full).split(sep).join("/");
    if (rel.includes("/") || !/^[\w.-]{1,100}$/.test(rel)) { errors.push(`${where}/${rel}: a service's files sit in its folder, with no subfolders`); continue; }
    const buf = readFileSync(full);
    if (buf.length > SERVICE_LIMITS.maxFileBytes) errors.push(`${where}/${rel}: larger than ${SERVICE_LIMITS.maxFileBytes / 1024} KB`);
    files.push({ path: rel, sha256: createHash("sha256").update(buf).digest("hex"), size: buf.length });
  }
  if (files.length > SERVICE_LIMITS.maxFiles) errors.push(`${where}: more than ${SERVICE_LIMITS.maxFiles} files`);
  let m;
  try {
    m = JSON.parse(readFileSync(join(dir, "service.json"), "utf8"));
  } catch {
    errors.push(`${where}: missing or invalid service.json`);
    continue;
  }
  checkServiceRecipe(where, folder, m, new Set(files.map((f) => f.path)));
  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  services.push({
    id: folder,
    name: String(m.name ?? folder),
    description: String(m.description ?? "").trim(),
    version: String(m.version ?? ""),
    license: String(m.license ?? ""),
    sizeMB: m.sizeMB,
    internet: m.internet,
    ...(Number.isInteger(m.port) ? { port: m.port } : {}),
    ...(Array.isArray(m.requires) && m.requires.length ? { requires: [...m.requires] } : {}),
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
  // Skills, presets and add-ons are named by `name`; services by `id`.
  for (const [key, list] of Object.entries({ skills, presets, addons, services })) {
    const keyOf = (e) => (key === "services" ? e?.id : e?.name);
    const have = new Map((Array.isArray(current[key]) ? current[key] : []).map((e) => [keyOf(e), e]));
    for (const e of list) if (!same(have.get(keyOf(e)), e)) stale.push(`${key}: ${keyOf(e)} ${have.has(keyOf(e)) ? "differs from its files" : "is not in the index"}`);
    for (const name of have.keys()) if (!list.some((e) => keyOf(e) === name)) stale.push(`${key}: ${name} is in the index and not in the repository`);
  }
  if (current.schema !== 1) stale.push("schema is not 1");
  if (stale.length) {
    console.error("build-index: index.json is out of date:");
    for (const s of stale) console.error("  - " + s);
    console.error("Run: node scripts/build-index.mjs, and commit index.json");
    process.exit(1);
  }
  console.log(`build-index: index.json is up to date (${skills.length} skills, ${presets.length} presets, ${addons.length} add-ons, ${services.length} services)`);
  process.exit(0);
}

const index = { schema: 1, generatedAt: new Date().toISOString(), skills, presets, addons, services };
writeFileSync(OUT, JSON.stringify(index, null, 2) + "\n");
console.log(`build-index: wrote ${relative(ROOT, OUT)} with ${skills.length} skills, ${presets.length} presets, ${addons.length} add-ons and ${services.length} services`);
