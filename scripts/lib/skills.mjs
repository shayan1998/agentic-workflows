// @ts-check
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * @typedef {{ label: string, globalDir: string, projectDir: string }} TargetConfig
 * @typedef {{ prefix: string, targets: Record<string, TargetConfig> }} TargetsFile
 * @typedef {Record<string, string | undefined>} SkillFrontmatter
 * @typedef {{ dirName: string, dirPath: string, skillFilePath: string, frontmatter: SkillFrontmatter, body: string }} SkillEntry
 */

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const REPO_ROOT = path.resolve(__dirname, '..', '..');
export const SKILLS_ROOT = path.join(REPO_ROOT, 'skills');
export const TARGETS_FILE = path.join(REPO_ROOT, 'config', 'targets.json');
export const PACKAGE_FILE = path.join(REPO_ROOT, 'package.json');
export const MANAGED_MARKER = '.awf-managed.json';
export const MANAGED_BY = 'agentic-workflows';
/** The master router skill: exempt from the prefix rule and always installed. */
export const ROUTER_SKILL = 'using-awf';

/** @returns {TargetsFile} */
export function loadTargetsConfig() {
  const raw = fs.readFileSync(TARGETS_FILE, 'utf8');
  return JSON.parse(raw);
}

/** @returns {{ name: string, version: string }} */
export function loadPackageMeta() {
  const raw = fs.readFileSync(PACKAGE_FILE, 'utf8');
  const parsed = JSON.parse(raw);
  return {
    name: parsed.name ?? MANAGED_BY,
    version: parsed.version ?? '0.0.0',
  };
}

/**
 * Expand a leading `~` to the given home directory (cross-platform).
 * @param {string} inputPath
 * @param {string} [homeDir]
 * @returns {string}
 */
export function expandHome(inputPath, homeDir = os.homedir()) {
  if (inputPath === '~') {
    return homeDir;
  }
  if (inputPath.startsWith('~/') || inputPath.startsWith('~\\')) {
    return path.join(homeDir, inputPath.slice(2));
  }
  return inputPath;
}

/**
 * Returns true when running from inside a `node_modules` directory (e.g. via `npx github:...`).
 * @param {string} dir
 * @returns {boolean}
 */
export function isInsideNodeModules(dir) {
  return path.resolve(dir).split(path.sep).includes('node_modules');
}

/**
 * Minimal YAML frontmatter parser supporting single-line scalars and folded/literal blocks (>-, >, |-, |).
 * Keeps the repository zero-dependency.
 * @param {string} content
 * @returns {{ frontmatter: SkillFrontmatter | null, body: string }}
 */
export function parseFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return { frontmatter: null, body: content };
  }

  const rawYaml = match[1];
  const body = match[2];
  const lines = rawYaml.split(/\r?\n/);
  /** @type {SkillFrontmatter} */
  const result = {};

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith('#')) {
      i += 1;
      continue;
    }

    const keyMatch = line.match(/^([a-zA-Z0-9_-]+):\s*(.*)$/);
    if (!keyMatch) {
      i += 1;
      continue;
    }

    const key = keyMatch[1];
    let value = keyMatch[2].trim();

    if (value === '>-' || value === '>' || value === '|-' || value === '|') {
      const isFolded = value.startsWith('>');
      /** @type {string[]} */
      const blockLines = [];
      i += 1;
      while (i < lines.length && (/^\s+/.test(lines[i]) || lines[i].trim() === '')) {
        blockLines.push(lines[i].trim());
        i += 1;
      }
      result[key] = isFolded
        ? blockLines.filter(Boolean).join(' ').trim()
        : blockLines.join('\n').trim();
      continue;
    }

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    result[key] = value;
    i += 1;
  }

  return { frontmatter: result, body };
}

/** @returns {SkillEntry[]} */
export function discoverSkills() {
  if (!fs.existsSync(SKILLS_ROOT)) {
    return [];
  }

  const entries = fs.readdirSync(SKILLS_ROOT, { withFileTypes: true });
  /** @type {SkillEntry[]} */
  const skills = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) {
      continue;
    }
    const dirPath = path.join(SKILLS_ROOT, entry.name);
    const skillFilePath = path.join(dirPath, 'SKILL.md');
    if (!fs.existsSync(skillFilePath)) {
      continue;
    }
    const content = fs.readFileSync(skillFilePath, 'utf8');
    const { frontmatter, body } = parseFrontmatter(content);
    skills.push({
      dirName: entry.name,
      dirPath,
      skillFilePath,
      frontmatter: frontmatter ?? {},
      body,
    });
  }

  return skills.sort((a, b) => a.dirName.localeCompare(b.dirName));
}
