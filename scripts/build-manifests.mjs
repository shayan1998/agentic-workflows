#!/usr/bin/env node
// @ts-check
// Generate (or, with --check, verify) every agent's plugin manifest from
// package.json + config/plugin.json.
import { REPO_ROOT } from './lib/skills.mjs';
import {
  buildManifests,
  checkManifests,
  loadPluginSources,
  validateManifests,
  writeManifests,
} from './lib/manifests.mjs';

const check = process.argv.includes('--check');
const files = buildManifests(loadPluginSources());

const errors = validateManifests(files);
if (errors.length > 0) {
  console.error(`Invalid plugin metadata:\n${errors.map((e) => `- ${e}`).join('\n')}`);
  process.exit(1);
}

if (check) {
  const problems = checkManifests(REPO_ROOT, files);
  for (const p of problems) {
    console.error(`${p.path} is ${p.problem} — run npm run build:manifests`);
  }
  if (problems.length > 0) process.exit(1);
  console.log(`All ${files.length} plugin manifests are up to date.`);
} else {
  for (const written of writeManifests(REPO_ROOT, files)) console.log(`wrote ${written}`);
}
