// @ts-check
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from './skills.mjs';

/**
 * @typedef {{ name: string, version: string, description: string, license: string,
 *   homepage?: string, repository: { url: string } | string }} PackageMeta
 * @typedef {{ pluginName: string, displayName: string, author: { name: string, url?: string },
 *   keywords: string[], category: string, marketplace: { name: string, ownerName: string },
 *   suggestedPrompts: string[] }} PluginMeta
 * @typedef {{ path: string, content: string }} ManifestFile
 */

/** Keys allowed by Cursor's plugin JSON Schema (additionalProperties: false). */
export const CURSOR_ALLOWED_KEYS = new Set([
  'name', 'displayName', 'description', 'version', 'author', 'homepage', 'repository',
  'license', 'keywords', 'logo', 'rules', 'agents', 'skills', 'commands', 'hooks',
  'mcpServers', 'variables', 'publisher', 'minClientVersions', 'category', 'tags',
]);

/** Keys allowed by Antigravity's plugin schema (unknown top-level keys are rejected). */
export const ANTIGRAVITY_ALLOWED_KEYS = new Set([
  '$schema', 'name', 'displayName', 'description', 'version', 'logo', 'author',
  'suggestedPrompts', 'homepage', 'license', 'keywords', 'repository', 'skills', 'disabled',
]);

/** Required top-level keys per generated file. */
const REQUIRED = {
  '.claude-plugin/plugin.json': ['name', 'version', 'description', 'author', 'homepage', 'repository', 'license', 'keywords'],
  '.claude-plugin/marketplace.json': ['name', 'description', 'owner', 'plugins'],
  '.codex-plugin/plugin.json': ['name', 'version', 'description', 'author', 'homepage', 'repository', 'license', 'keywords', 'skills'],
  '.agents/plugins/marketplace.json': ['name', 'interface', 'plugins'],
  '.cursor-plugin/plugin.json': ['name', 'displayName', 'version', 'description', 'author', 'homepage', 'repository', 'license', 'keywords', 'skills'],
  '.antigravity-plugin/plugin.json': ['name', 'displayName', 'description', 'version', 'author', 'homepage', 'repository', 'license', 'keywords', 'suggestedPrompts'],
  'gemini-extension.json': ['name', 'version', 'description'],
};

/**
 * Normalize a GitHub repository URL (git+https, https, ssh) to web and clone URLs.
 * @param {string} repositoryUrl
 * @returns {{ web: string, git: string }}
 */
export function repoUrls(repositoryUrl) {
  const match = repositoryUrl
    .trim()
    .match(/^(?:git\+)?(?:https?:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([^/]+)\/([^/#?]+?)(?:\.git)?\/?$/);
  if (!match) {
    throw new Error(`Unsupported repository URL (expected a GitHub URL): ${repositoryUrl}`);
  }
  const web = `https://github.com/${match[1]}/${match[2]}`;
  return { web, git: `${web}.git` };
}

/** @param {unknown} value */
const serialize = (value) => `${JSON.stringify(value, null, 2)}\n`;

/**
 * Build the exact text of every agent manifest.
 * @param {{ pkg: PackageMeta, plugin: PluginMeta }} sources
 * @returns {ManifestFile[]}
 */
export function buildManifests({ pkg, plugin }) {
  const repoUrl = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository.url;
  const { web, git } = repoUrls(repoUrl);
  const name = plugin.pluginName;
  const { version, description, license } = pkg;
  const author = { ...plugin.author };
  const common = { homepage: web, repository: web, license, keywords: [...plugin.keywords] };

  return [
    {
      path: '.claude-plugin/plugin.json',
      content: serialize({ name, displayName: plugin.displayName, version, description, author, ...common }),
    },
    {
      path: '.claude-plugin/marketplace.json',
      content: serialize({
        name: plugin.marketplace.name,
        description,
        owner: { name: plugin.marketplace.ownerName },
        plugins: [{ name, source: './', description }],
      }),
    },
    {
      path: '.codex-plugin/plugin.json',
      content: serialize({ name, version, description, author, ...common, skills: './skills/' }),
    },
    {
      path: '.agents/plugins/marketplace.json',
      content: serialize({
        name: plugin.marketplace.name,
        interface: { displayName: plugin.displayName },
        plugins: [
          {
            name,
            source: { source: 'url', url: git },
            policy: { installation: 'AVAILABLE', authentication: 'ON_INSTALL' },
            category: plugin.category,
          },
        ],
      }),
    },
    {
      path: '.cursor-plugin/plugin.json',
      content: serialize({
        name, displayName: plugin.displayName, version, description,
        author: { name: plugin.author.name }, ...common, skills: './skills/',
      }),
    },
    {
      path: '.antigravity-plugin/plugin.json',
      content: serialize({
        name, displayName: plugin.displayName, description, version, author, ...common,
        suggestedPrompts: [...plugin.suggestedPrompts],
      }),
    },
    {
      path: 'gemini-extension.json',
      content: serialize({ name, version, description }),
    },
  ];
}

/**
 * Check generated manifests for required keys, allowed keys, and plugin-name rules.
 * @param {ManifestFile[]} files
 * @returns {string[]} error messages; empty when valid
 */
export function validateManifests(files) {
  /** @type {string[]} */
  const errors = [];
  for (const file of files) {
    const json = JSON.parse(file.content);
    for (const key of REQUIRED[/** @type {keyof typeof REQUIRED} */ (file.path)] ?? []) {
      if (json[key] === undefined || json[key] === '') {
        errors.push(`${file.path}: missing required "${key}".`);
      }
    }
    const allowed = file.path === '.cursor-plugin/plugin.json' ? CURSOR_ALLOWED_KEYS
      : file.path === '.antigravity-plugin/plugin.json' ? ANTIGRAVITY_ALLOWED_KEYS : null;
    if (allowed) {
      for (const key of Object.keys(json)) {
        if (!allowed.has(key)) errors.push(`${file.path}: key "${key}" is not allowed by the schema.`);
      }
    }
  }
  const claude = files.find((f) => f.path === '.claude-plugin/plugin.json');
  const name = claude ? JSON.parse(claude.content).name : undefined;
  if (typeof name !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) {
    errors.push(`Plugin name "${name}" must be lowercase kebab-case (config/plugin.json pluginName).`);
  } else if (/^(claude|anthropic)-/.test(name)) {
    errors.push(`Plugin name "${name}" must not start with claude- or anthropic- (reserved by Claude Code).`);
  }
  return errors;
}

/**
 * Load package.json and config/plugin.json.
 * @param {string} [rootDir]
 * @returns {{ pkg: PackageMeta, plugin: PluginMeta }}
 */
export function loadPluginSources(rootDir = REPO_ROOT) {
  const read = (/** @type {string[]} */ ...parts) =>
    JSON.parse(fs.readFileSync(path.join(rootDir, ...parts), 'utf8'));
  return { pkg: read('package.json'), plugin: read('config', 'plugin.json') };
}

/** @param {string} rootDir @param {string} relPath */
const resolveIn = (rootDir, relPath) => path.join(rootDir, ...relPath.split('/'));

/**
 * Write manifests under rootDir, creating parent directories.
 * @param {string} rootDir
 * @param {ManifestFile[]} files
 * @returns {string[]} written paths
 */
export function writeManifests(rootDir, files) {
  for (const file of files) {
    const target = resolveIn(rootDir, file.path);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, file.content);
  }
  return files.map((f) => f.path);
}

/**
 * Compare committed manifests with freshly generated ones (line endings normalized).
 * @param {string} rootDir
 * @param {ManifestFile[]} files
 * @returns {Array<{ path: string, problem: 'missing' | 'outdated' }>}
 */
export function checkManifests(rootDir, files) {
  /** @type {Array<{ path: string, problem: 'missing' | 'outdated' }>} */
  const problems = [];
  for (const file of files) {
    const target = resolveIn(rootDir, file.path);
    if (!fs.existsSync(target)) {
      problems.push({ path: file.path, problem: 'missing' });
    } else if (fs.readFileSync(target, 'utf8').replace(/\r\n/g, '\n') !== file.content) {
      problems.push({ path: file.path, problem: 'outdated' });
    }
  }
  return problems;
}
