// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  repoUrls,
  buildManifests,
  validateManifests,
  writeManifests,
  checkManifests,
  CURSOR_ALLOWED_KEYS,
  ANTIGRAVITY_ALLOWED_KEYS,
} from '../scripts/lib/manifests.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const plugin = JSON.parse(fs.readFileSync(path.join(ROOT, 'config', 'plugin.json'), 'utf8'));
const pkg = {
  name: 'agentic-workflows',
  version: '1.2.3',
  description: 'Portable workflow skills for agents.',
  license: 'MIT',
  homepage: 'https://github.com/shayan1998/agentic-workflows#readme',
  repository: { url: 'git+https://github.com/shayan1998/agentic-workflows.git' },
};

const PATHS = [
  '.claude-plugin/plugin.json',
  '.claude-plugin/marketplace.json',
  '.codex-plugin/plugin.json',
  '.agents/plugins/marketplace.json',
  '.cursor-plugin/plugin.json',
  '.antigravity-plugin/plugin.json',
  'gemini-extension.json',
];

/** @param {Array<{path: string, content: string}>} files @param {string} p */
const get = (files, p) => JSON.parse(/** @type {any} */ (files.find((f) => f.path === p)).content);

test('repoUrls normalizes git+https and ssh forms', () => {
  const expected = { web: 'https://github.com/o/r', git: 'https://github.com/o/r.git' };
  assert.deepEqual(repoUrls('git+https://github.com/o/r.git'), expected);
  assert.deepEqual(repoUrls('git@github.com:o/r.git'), expected);
  assert.throws(() => repoUrls('https://gitlab.com/o/r'));
});

test('builds the seven files in fixed order', () => {
  assert.deepEqual(buildManifests({ pkg, plugin }).map((f) => f.path), PATHS);
});

test('content is 2-space JSON with one trailing newline', () => {
  for (const f of buildManifests({ pkg, plugin })) {
    assert.equal(f.content, JSON.stringify(JSON.parse(f.content), null, 2) + '\n', f.path);
    assert.ok(!f.content.includes('\r'), f.path);
  }
});

test('deterministic', () => {
  assert.deepEqual(buildManifests({ pkg, plugin }), buildManifests({ pkg, plugin }));
});

test('name and version propagate', () => {
  const files = buildManifests({ pkg, plugin });
  for (const f of files) {
    const json = JSON.parse(f.content);
    if ('name' in json) assert.equal(json.name, 'agentic-workflows', f.path);
    if ('version' in json) assert.equal(json.version, '1.2.3', f.path);
  }
  const gemini = get(files, 'gemini-extension.json');
  assert.equal(gemini.name, 'agentic-workflows');
  assert.equal(gemini.version, '1.2.3');
  assert.equal(gemini.description, pkg.description);
});

test('claude marketplace entry', () => {
  const m = get(buildManifests({ pkg, plugin }), '.claude-plugin/marketplace.json');
  assert.equal(m.owner.name, 'Shayan Mirzaie');
  assert.deepEqual(m.plugins[0], { name: 'agentic-workflows', source: './', description: pkg.description });
});

test('codex marketplace entry', () => {
  const m = get(buildManifests({ pkg, plugin }), '.agents/plugins/marketplace.json');
  assert.deepEqual(m.plugins[0].source, {
    source: 'url',
    url: 'https://github.com/shayan1998/agentic-workflows.git',
  });
  assert.deepEqual(m.plugins[0].policy, { installation: 'AVAILABLE', authentication: 'ON_INSTALL' });
  assert.equal(m.plugins[0].category, 'Developer Tools');
});

test('cursor and antigravity use only allowed keys', () => {
  const files = buildManifests({ pkg, plugin });
  for (const k of Object.keys(get(files, '.cursor-plugin/plugin.json'))) {
    assert.ok(CURSOR_ALLOWED_KEYS.has(k), `cursor: ${k}`);
  }
  for (const k of Object.keys(get(files, '.antigravity-plugin/plugin.json'))) {
    assert.ok(ANTIGRAVITY_ALLOWED_KEYS.has(k), `antigravity: ${k}`);
  }
});

test('antigravity has three suggestedPrompts', () => {
  const a = get(buildManifests({ pkg, plugin }), '.antigravity-plugin/plugin.json');
  assert.equal(a.suggestedPrompts.length, 3);
});

test('no logo field and no root plugin.json', () => {
  for (const f of buildManifests({ pkg, plugin })) {
    assert.notEqual(f.path, 'plugin.json');
    assert.ok(!('logo' in JSON.parse(f.content)), f.path);
  }
});

test('validateManifests rejects bad plugin names', () => {
  const bad = (/** @type {string} */ name) =>
    validateManifests(buildManifests({ pkg, plugin: { ...plugin, pluginName: name } }));
  assert.ok(bad('Claude-Tools').some((e) => /kebab-case/.test(e)));
  assert.ok(bad('claude-x').some((e) => /claude-|anthropic-/.test(e)));
  assert.deepEqual(validateManifests(buildManifests({ pkg, plugin })), []);
});

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'awf-'));

test('writeManifests then checkManifests reports nothing', () => {
  const dir = tmp();
  const files = buildManifests({ pkg, plugin });
  assert.deepEqual(writeManifests(dir, files), PATHS);
  assert.deepEqual(checkManifests(dir, files), []);
});

test('checkManifests flags missing', () => {
  const problems = checkManifests(tmp(), buildManifests({ pkg, plugin }));
  assert.equal(problems.length, 7);
  assert.ok(problems.every((p) => p.problem === 'missing'));
});

test('checkManifests flags outdated after a version bump', () => {
  const dir = tmp();
  writeManifests(dir, buildManifests({ pkg, plugin }));
  const bumped = buildManifests({ pkg: { ...pkg, version: '1.2.4' }, plugin });
  const problems = checkManifests(dir, bumped);
  const versioned = bumped.filter((f) => 'version' in JSON.parse(f.content)).map((f) => f.path);
  assert.deepEqual(problems.map((p) => p.path), versioned);
  assert.ok(problems.every((p) => p.problem === 'outdated'));
  assert.ok(!problems.some((p) => p.path === '.claude-plugin/marketplace.json'));
});

test('checkManifests ignores CRLF', () => {
  const dir = tmp();
  const files = buildManifests({ pkg, plugin });
  writeManifests(dir, files);
  const target = path.join(dir, 'gemini-extension.json');
  fs.writeFileSync(target, fs.readFileSync(target, 'utf8').replace(/\n/g, '\r\n'));
  assert.deepEqual(checkManifests(dir, files), []);
});

test('claude marketplace has a description (claude plugin validate --strict)', () => {
  const m = get(buildManifests({ pkg, plugin }), '.claude-plugin/marketplace.json');
  assert.equal(m.description, pkg.description);
});
