#!/usr/bin/env node
// @ts-check
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  MANAGED_BY,
  MANAGED_MARKER,
  REPO_ROOT,
  discoverSkills,
  expandHome,
  isInsideNodeModules,
  loadPackageMeta,
  loadTargetsConfig,
  ROUTER_SKILL,
} from './lib/skills.mjs';

/**
 * @typedef {{
 *   tools: string[] | 'all',
 *   skills: string[] | 'all',
 *   projectDir: string | null,
 *   homeDir: string,
 *   unlink: boolean,
 *   copy: boolean,
 *   forceSymlink: boolean,
 *   force: boolean,
 *   dryRun: boolean,
 *   list: boolean,
 *   help: boolean,
 * }} CliOptions
 */

const INVOKED_CWD = process.env.INIT_CWD || process.cwd();

/**
 * @param {string[]} argv
 * @returns {CliOptions}
 */
function parseArgs(argv) {
  /** @type {CliOptions} */
  const options = {
    tools: 'all',
    skills: 'all',
    projectDir: null,
    homeDir: os.homedir(),
    unlink: false,
    copy: false,
    forceSymlink: false,
    force: false,
    dryRun: false,
    list: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === 'install' || arg === 'link') {
      continue;
    } else if (arg === 'uninstall' || arg === 'unlink' || arg === 'remove') {
      options.unlink = true;
    } else if (arg === 'list') {
      options.list = true;
    } else if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg === '--unlink' || arg === '--uninstall') {
      options.unlink = true;
    } else if (arg === '--copy') {
      options.copy = true;
    } else if (arg === '--symlink') {
      options.forceSymlink = true;
    } else if (arg === '--force') {
      options.force = true;
    } else if (arg === '--dry-run') {
      options.dryRun = true;
    } else if (arg === '--list') {
      options.list = true;
    } else if (arg === '--tools' && argv[i + 1]) {
      const val = argv[++i];
      options.tools =
        val === 'all'
          ? 'all'
          : val
              .split(',')
              .map((s) => s.trim().toLowerCase())
              .filter(Boolean);
    } else if (arg === '--skills' && argv[i + 1]) {
      const val = argv[++i];
      options.skills =
        val === 'all'
          ? 'all'
          : val
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean);
    } else if (arg === '--project' && argv[i + 1]) {
      options.projectDir = path.resolve(INVOKED_CWD, argv[++i]);
    } else if (arg === '--home' && argv[i + 1]) {
      options.homeDir = path.resolve(INVOKED_CWD, argv[++i]);
    } else {
      console.error(`Unknown argument: ${arg}`);
      console.error('Run with --help to see available options.');
      process.exit(1);
    }
  }

  return options;
}

/** @param {string[]} availableTools */
function printHelp(availableTools) {
  console.log(`Usage: awf [command] [options]
       node scripts/link.mjs [options]

Install (symlink or copy) skills from this repository into coding-agent skill directories.
Works on macOS, Linux, and Windows (uses directory junctions on Windows, or copies automatically
when run directly via npx / node_modules).

Commands:
  install, link        Install skills (default)
  uninstall, unlink    Remove skills installed by this repository
  list                 List available skills

Options:
  --tools <list|all>   Comma-separated tools: ${availableTools.join(', ')} (default: all)
  --skills <list|all>  Comma-separated skill names to install/remove (default: all;
                       install always includes the using-awf router)
  --project <path>     Install into a single project directory (e.g. --project .)
  --copy               Copy skill folders instead of creating symlinks/junctions
  --symlink            Force symlinks/junctions even when running from node_modules
  --force              Overwrite an existing unmanaged skill directory (with --copy)
  --unlink             Remove symlinks/junctions and managed copies created by this repo
  --dry-run            Print planned actions without modifying the filesystem
  --list               List available skills and exit
  --home <path>        Override home directory (useful for testing)
  -h, --help           Show this help message

Examples:
  # Install globally for all tools
  awf

  # Install only into the current backend project for Claude Code
  awf --project . --tools claude

  # Install a single skill into a specific project
  awf --project /path/to/repo --tools claude,cursor --skills awf-bug-fix

  # Remove only skills installed by agentic-workflows from the current project
  awf uninstall --project . --tools claude
`);
}

/**
 * Safe lstat that returns null instead of throwing when the entry does not exist.
 * Unlike fs.existsSync, this detects broken symlinks too.
 * @param {string} targetPath
 * @returns {fs.Stats | null}
 */
function safeLstat(targetPath) {
  try {
    return fs.lstatSync(targetPath);
  } catch {
    return null;
  }
}

/**
 * @param {string} targetPath
 * @param {string} expectedSource
 * @returns {boolean}
 */
function isSymlinkTo(targetPath, expectedSource) {
  const stat = safeLstat(targetPath);
  if (!stat || !stat.isSymbolicLink()) {
    return false;
  }
  const resolvedLink = path.resolve(path.dirname(targetPath), fs.readlinkSync(targetPath));
  return resolvedLink === path.resolve(expectedSource);
}

/**
 * @param {string} targetPath
 * @returns {boolean}
 */
function isSymlinkInsideRepo(targetPath) {
  const stat = safeLstat(targetPath);
  if (!stat || !stat.isSymbolicLink()) {
    return false;
  }
  const resolvedLink = path.resolve(path.dirname(targetPath), fs.readlinkSync(targetPath));
  return resolvedLink.startsWith(REPO_ROOT + path.sep);
}

/**
 * @param {string} targetPath
 * @returns {boolean}
 */
function isManagedCopy(targetPath) {
  const markerPath = path.join(targetPath, MANAGED_MARKER);
  if (!fs.existsSync(markerPath)) {
    return false;
  }
  try {
    const data = JSON.parse(fs.readFileSync(markerPath, 'utf8'));
    return data && data.managedBy === MANAGED_BY;
  } catch {
    return false;
  }
}

/**
 * @param {string} srcDir
 * @param {string} destDir
 * @param {string} skillName
 * @param {string} version
 */
function copySkillWithMarker(srcDir, destDir, skillName, version) {
  fs.cpSync(srcDir, destDir, { recursive: true });
  const marker = {
    managedBy: MANAGED_BY,
    skill: skillName,
    version,
  };
  fs.writeFileSync(path.join(destDir, MANAGED_MARKER), JSON.stringify(marker, null, 2) + '\n', 'utf8');
}

function main() {
  const config = loadTargetsConfig();
  const pkg = loadPackageMeta();
  const availableTools = Object.keys(config.targets);
  const options = parseArgs(process.argv.slice(2));

  if (options.help) {
    printHelp(availableTools);
    return;
  }

  const allSkills = discoverSkills();
  if (allSkills.length === 0) {
    console.error('No skills found under skills/.');
    process.exit(1);
  }

  if (options.list) {
    console.log('Available skills:');
    for (const s of allSkills) {
      const desc = s.frontmatter.description ? ` — ${s.frontmatter.description}` : '';
      console.log(`  - ${s.dirName}${desc}`);
    }
    return;
  }

  const selectedTools = options.tools === 'all' ? availableTools : options.tools;
  for (const tool of selectedTools) {
    if (!config.targets[tool]) {
      console.error(`Unknown tool "${tool}". Available: ${availableTools.join(', ')}`);
      process.exit(1);
    }
  }

  const selectedSkills =
    options.skills === 'all'
      ? allSkills
      : allSkills.filter((s) => options.skills.includes(s.dirName));

  if (options.skills !== 'all') {
    const foundNames = new Set(selectedSkills.map((s) => s.dirName));
    for (const requested of options.skills) {
      if (!foundNames.has(requested)) {
        console.error(
          `Unknown skill "${requested}". Available: ${allSkills.map((s) => s.dirName).join(', ')}`,
        );
        process.exit(1);
      }
    }
  }

  // The router is useless when missing and harmless when its targets are, so always install it.
  if (!options.unlink && options.skills !== 'all' && !options.skills.includes(ROUTER_SKILL)) {
    const router = allSkills.find((s) => s.dirName === ROUTER_SKILL);
    if (router) {
      selectedSkills.push(router);
    }
  }

  // When invoked via `npx github:...`, REPO_ROOT sits inside an ephemeral npm _npx/node_modules cache.
  // Default to copying so skills keep working after npm cleans its cache.
  let useCopy = options.copy;
  if (!options.unlink && !options.copy && !options.forceSymlink && isInsideNodeModules(REPO_ROOT)) {
    useCopy = true;
    console.log(
      'Detected direct install (npx/node_modules) — using copy mode so skills stay intact after cache cleanup.',
    );
  }

  // Deduplicate identical destination roots (e.g. Antigravity & Codex share .agents/skills per project).
  /** @type {Map<string, string[]>} */
  const destMap = new Map();
  for (const tool of selectedTools) {
    const target = config.targets[tool];
    const destRoot = options.projectDir
      ? path.join(options.projectDir, target.projectDir)
      : expandHome(target.globalDir, options.homeDir);

    const existing = destMap.get(destRoot) ?? [];
    existing.push(target.label);
    destMap.set(destRoot, existing);
  }

  const prefixTag = options.dryRun ? '[dry-run] ' : '';
  const symlinkType = process.platform === 'win32' ? 'junction' : 'dir';

  for (const [destRoot, labels] of destMap.entries()) {
    console.log(`\n${labels.join(' + ')} -> ${destRoot}`);

    if (!options.unlink && !fs.existsSync(destRoot)) {
      console.log(`  ${prefixTag}mkdir -p ${destRoot}`);
      if (!options.dryRun) {
        fs.mkdirSync(destRoot, { recursive: true });
      }
    }

    for (const skill of selectedSkills) {
      const destSkillPath = path.join(destRoot, skill.dirName);
      const stat = safeLstat(destSkillPath);

      if (options.unlink) {
        if (!stat) {
          console.log(`  skip (not present): ${skill.dirName}`);
          continue;
        }
        if (stat.isSymbolicLink()) {
          if (isSymlinkInsideRepo(destSkillPath)) {
            console.log(`  ${prefixTag}unlink ${destSkillPath}`);
            if (!options.dryRun) {
              fs.unlinkSync(destSkillPath);
            }
          } else {
            console.log(`  skip (symlink points elsewhere): ${destSkillPath}`);
          }
          continue;
        }
        if (stat.isDirectory() && isManagedCopy(destSkillPath)) {
          console.log(`  ${prefixTag}remove managed copy ${destSkillPath}`);
          if (!options.dryRun) {
            fs.rmSync(destSkillPath, { recursive: true, force: true });
          }
          continue;
        }
        console.log(`  skip (not managed by ${MANAGED_BY}): ${destSkillPath}`);
        continue;
      }

      if (useCopy) {
        if (stat) {
          if (stat.isSymbolicLink() && isSymlinkInsideRepo(destSkillPath)) {
            console.log(`  ${prefixTag}replace link with copy: ${skill.dirName}`);
            if (!options.dryRun) {
              fs.unlinkSync(destSkillPath);
              copySkillWithMarker(skill.dirPath, destSkillPath, skill.dirName, pkg.version);
            }
          } else if (stat.isDirectory() && isManagedCopy(destSkillPath)) {
            console.log(`  ${prefixTag}update copy: ${skill.dirName}`);
            if (!options.dryRun) {
              fs.rmSync(destSkillPath, { recursive: true, force: true });
              copySkillWithMarker(skill.dirPath, destSkillPath, skill.dirName, pkg.version);
            }
          } else if (options.force) {
            console.log(`  ${prefixTag}force overwrite copy: ${skill.dirName}`);
            if (!options.dryRun) {
              fs.rmSync(destSkillPath, { recursive: true, force: true });
              copySkillWithMarker(skill.dirPath, destSkillPath, skill.dirName, pkg.version);
            }
          } else {
            console.log(
              `  skip (already exists and not managed by ${MANAGED_BY}; pass --force to overwrite): ${destSkillPath}`,
            );
          }
        } else {
          console.log(`  ${prefixTag}copy ${skill.dirName}`);
          if (!options.dryRun) {
            copySkillWithMarker(skill.dirPath, destSkillPath, skill.dirName, pkg.version);
          }
        }
        continue;
      }

      // Default (local clone): symlink (or directory junction on Windows)
      if (isSymlinkTo(destSkillPath, skill.dirPath)) {
        console.log(`  ok (already linked): ${skill.dirName}`);
        continue;
      }

      if (stat) {
        console.log(
          `  skip (already exists; remove manually or pass --copy --force): ${destSkillPath}`,
        );
        continue;
      }

      console.log(`  ${prefixTag}link (${symlinkType}) ${skill.dirName} -> ${skill.dirPath}`);
      if (!options.dryRun) {
        try {
          fs.symlinkSync(skill.dirPath, destSkillPath, symlinkType);
        } catch (err) {
          const code = /** @type {NodeJS.ErrnoException} */ (err).code;
          if (code === 'EPERM' || code === 'EACCES') {
            console.log(`  note: symlink denied (${code}); falling back to copy for ${skill.dirName}`);
            copySkillWithMarker(skill.dirPath, destSkillPath, skill.dirName, pkg.version);
          } else {
            throw err;
          }
        }
      }
    }
  }
}

main();
