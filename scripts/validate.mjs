#!/usr/bin/env node
// @ts-check
import fs from 'node:fs';
import path from 'node:path';
import {
  buildManifests,
  checkManifests,
  loadPluginSources,
  validateManifests,
} from './lib/manifests.mjs';
import {
  REPO_ROOT,
  SKILLS_ROOT,
  loadTargetsConfig,
  parseFrontmatter,
  ROUTER_SKILL,
} from './lib/skills.mjs';

/** @type {Array<{ skill: string, message: string }>} */
const errors = [];
const config = loadTargetsConfig();
const { prefix } = config;

if (!fs.existsSync(SKILLS_ROOT)) {
  console.error(`Missing skills directory: ${SKILLS_ROOT}`);
  process.exit(1);
}

const dirs = fs
  .readdirSync(SKILLS_ROOT, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

if (dirs.length === 0) {
  console.error('No skills found under skills/.');
  process.exit(1);
}

/** @type {Set<string>} */
const seenNames = new Set();

for (const dirName of dirs) {
  const dirPath = path.join(SKILLS_ROOT, dirName);
  const skillFilePath = path.join(dirPath, 'SKILL.md');

  if (!dirName.startsWith(prefix) && dirName !== ROUTER_SKILL) {
    errors.push({
      skill: dirName,
      message: `Directory name must start with prefix "${prefix}" (got "${dirName}").`,
    });
  }

  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(dirName)) {
    errors.push({
      skill: dirName,
      message: 'Directory name must be lowercase kebab-case.',
    });
  }

  if (!fs.existsSync(skillFilePath)) {
    errors.push({
      skill: dirName,
      message: 'Missing required SKILL.md file.',
    });
    continue;
  }

  const readmePath = path.join(dirPath, 'README.md');
  if (!fs.existsSync(readmePath)) {
    errors.push({
      skill: dirName,
      message: 'Missing required README.md overview (concise summary + flow diagram).',
    });
  }

  const raw = fs.readFileSync(skillFilePath, 'utf8');
  const { frontmatter, body } = parseFrontmatter(raw);

  if (!frontmatter) {
    errors.push({
      skill: dirName,
      message: 'SKILL.md must begin with YAML frontmatter (--- ... ---).',
    });
    continue;
  }

  const name = frontmatter.name?.trim();
  const description = frontmatter.description?.trim();

  if (!name) {
    errors.push({ skill: dirName, message: 'Frontmatter is missing "name".' });
  } else {
    if (name !== dirName) {
      errors.push({
        skill: dirName,
        message: `Frontmatter name "${name}" must match directory name "${dirName}".`,
      });
    }
    if (seenNames.has(name)) {
      errors.push({
        skill: dirName,
        message: `Duplicate skill name "${name}".`,
      });
    }
    seenNames.add(name);
  }

  if (!description || description.length < 20) {
    errors.push({
      skill: dirName,
      message: 'Frontmatter "description" must be at least 20 characters.',
    });
  }

  // Verify relative markdown links resolve inside the skill directory (self-contained).
  const linkRegex = /\[[^\]]+\]\((\.\/[^)#]+|\.\.\/[^)#]+)\)/g;
  for (const match of body.matchAll(linkRegex)) {
    const relTarget = match[1];
    const resolved = path.resolve(dirPath, relTarget);
    if (!resolved.startsWith(dirPath + path.sep) && resolved !== dirPath) {
      errors.push({
        skill: dirName,
        message: `Relative link escapes skill directory: ${relTarget}`,
      });
    } else if (!fs.existsSync(resolved)) {
      errors.push({
        skill: dirName,
        message: `Broken relative link in SKILL.md: ${relTarget}`,
      });
    }
  }
}

// Drift check: the router's routing table must name every workflow skill, and only real ones.
const routerSkillFile = path.join(SKILLS_ROOT, ROUTER_SKILL, 'SKILL.md');
if (fs.existsSync(routerSkillFile)) {
  const routerBody = parseFrontmatter(fs.readFileSync(routerSkillFile, 'utf8')).body;
  const escapedPrefix = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const mentionRegex = new RegExp(`\`(${escapedPrefix}[a-z0-9]+(?:-[a-z0-9]+)*)\``, 'g');
  const mentioned = new Set([...routerBody.matchAll(mentionRegex)].map((m) => m[1]));
  const workflowDirs = dirs.filter((d) => d.startsWith(prefix));

  // A skill counts as routed only when it appears in the "Route to" column (2nd cell) of a
  // row in the "## Routing Table" section; prose mentions elsewhere don't count.
  const tableSection = routerBody.split(/^## Routing Table[ \t]*\r?$/m)[1]?.split(/^#{1,3} /m)[0] ?? '';
  const routed = new Set(
    tableSection
      .split(/\r?\n/)
      .filter((line) => line.trim().startsWith('|'))
      .flatMap((line) => [...(line.split('|')[2] ?? '').matchAll(mentionRegex)].map((m) => m[1])),
  );

  for (const dirName of workflowDirs) {
    if (!routed.has(dirName)) {
      errors.push({
        skill: ROUTER_SKILL,
        message: `Routing table missing skill: ${dirName}`,
      });
    }
  }
  for (const name of [...mentioned].sort()) {
    if (!workflowDirs.includes(name)) {
      errors.push({
        skill: ROUTER_SKILL,
        message: `Routing table references unknown skill: ${name}`,
      });
    }
  }
}

// Plugin manifests must be valid and match what the generator produces.
const manifests = buildManifests(loadPluginSources());
for (const message of validateManifests(manifests)) {
  errors.push({ skill: 'manifests', message });
}
for (const { path: manifestPath, problem } of checkManifests(REPO_ROOT, manifests)) {
  errors.push({
    skill: 'manifests',
    message: `${manifestPath} is ${problem} — run npm run build:manifests`,
  });
}

if (errors.length > 0) {
  console.error(`Validation failed with ${errors.length} error(s):\n`);
  for (const err of errors) {
    console.error(`- [${err.skill}] ${err.message}`);
  }
  process.exit(1);
}

console.log(
  `Validated ${dirs.length} skill(s): ${dirs.join(', ')} and ${manifests.length} plugin manifest(s)`,
);
