/**
 * mousepad · Shared SSOT Exporter & Integrity Verifier
 *
 * Keeps AGENTS.md / rules / templates / checklists / tools as the Single Source of Truth,
 * exports self-contained Agent Skill or Plugin bundles, rewrites relative links mathematically,
 * and runs strict post-export integrity checks so exports never drift from the source repo.
 */
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const REPO_ROOT = path.resolve(__dirname, '..');
const PKG_VERSION = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8')).version;

export const SKILL_META = {
  name: 'mousepad',
  description:
    'Create clear explanations, illustrated learning materials, educational guides, and interconnected documents ' +
    'on any subject. Use when developing first-principles explanations, step-by-step tutorials, visual explanations ' +
    'of mathematical or scientific relationships, SVG diagrams, interactive Canvas simulations, or follow-up learning ' +
    'materials that extend existing documents. Supports Korean and English authoring, Markdown, and standalone offline HTML.'
};

export const PLUGIN_META = {
  name: 'mousepad',
  displayName: 'mousepad',
  version: PKG_VERSION,
  description:
    'General-purpose knowledge authoring and visualization for AI agents. Create illustrated explanations, ' +
    'connected learning materials, SVG diagrams, and interactive offline HTML simulations across diverse subjects.',
  author: {
    name: 'MouseCastle',
    url: 'https://github.com/MouseCastle'
  },
  repository: 'https://github.com/MouseCastle/mousepad',
  suggestedPrompts: [
    'Explain the counterintuitive Monty Hall Problem with visual diagrams and an offline interactive probability simulator',
    'Write a structured Korean Markdown guide with derivations, trade-offs, and explanatory SVGs from first principles',
    'Expand this incremental learning handbook with a new chapter that builds on earlier glossary terms without repeating basics'
  ]
};

const ANTIGRAVITY_PLUGIN_KEYS = new Set([
  'name',
  'displayName',
  'description',
  'version',
  'author',
  'homepage',
  'repository',
  'logo',
  'suggestedPrompts',
  'disabled'
]);

export function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        args[key] = true;
      } else {
        args[key] = next;
        i++;
      }
    } else {
      args._.push(a);
    }
  }
  return args;
}

function walkFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else {
      results.push(full);
    }
  }
  return results.sort();
}

function toPosixRel(fromDir, toPath) {
  let rel = path.relative(fromDir, toPath).replace(/\\/g, '/');
  if (!rel.startsWith('.')) rel = `./${rel}`;
  return rel;
}

function rewriteMarkdownLinks(content, srcFile, destFile, sourceToDest) {
  const srcDir = path.dirname(srcFile);
  const destDir = path.dirname(destFile);

  return content.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (full, label, rawTarget) => {
    if (/^(https?:|mailto:|#)/i.test(rawTarget)) return full;
    const [targetPath, hash = ''] = rawTarget.split('#');
    if (!targetPath) return full;

    const absSrc = path.resolve(srcDir, targetPath);
    const mappedDest = sourceToDest.get(absSrc);
    if (!mappedDest) return full;

    const newRel = toPosixRel(destDir, mappedDest);
    const suffix = hash ? `#${hash}` : '';
    return `[${label}](${newRel}${suffix})`;
  });
}

function buildSkillBodyFromAgents(repoRoot, skillMdDest, sourceToDest) {
  const agentsPath = path.join(repoRoot, 'AGENTS.md');
  const raw = fs.readFileSync(agentsPath, 'utf8').replace(/\r\n/g, '\n');

  // Drop top title and Section 3 (Repository Hygiene applies only to editing the mousepad repo itself)
  let body = raw.replace(/^# .*\n+/, '');
  body = body.replace(/\n## 3\. (?:Repository Hygiene|저장소 청결 원칙)[\s\S]*$/m, '').trim();

  // Rewrite relative links from AGENTS.md to exported skill paths
  body = rewriteMarkdownLinks(body, agentsPath, skillMdDest, sourceToDest);

  // Also normalize plain backtick path mentions in prose for exported layout clarity
  body = body
    .replace(/`rules\//g, '`references/rules/')
    .replace(/`templates\//g, '`references/templates/')
    .replace(/`checklists\//g, '`references/checklists/')
    .replace(/`tools\//g, '`scripts/');

  return [
    '---',
    `name: ${SKILL_META.name}`,
    'description: >-',
    `  ${SKILL_META.description}`,
    '---',
    '',
    '# mousepad — General-Purpose Knowledge Authoring & Visualization Skill',
    '',
    body,
    ''
  ].join('\n');
}

/**
 * Export a self-contained Agent Skill directory at `skillDir` (e.g., `<out>/mousepad`).
 * Compatible with Antigravity, Claude Code, and Codex.
 */
export function buildSkillBundle(skillDir, repoRoot = REPO_ROOT) {
  fs.rmSync(skillDir, { recursive: true, force: true });
  fs.mkdirSync(skillDir, { recursive: true });

  const mappings = [
    { srcRoot: path.join(repoRoot, 'rules'), destRoot: path.join(skillDir, 'references', 'rules') },
    { srcRoot: path.join(repoRoot, 'templates'), destRoot: path.join(skillDir, 'references', 'templates') },
    { srcRoot: path.join(repoRoot, 'checklists'), destRoot: path.join(skillDir, 'references', 'checklists') },
    { srcRoot: path.join(repoRoot, 'tools'), destRoot: path.join(skillDir, 'scripts') }
  ];

  // Build complete source -> destination map (both files and directories)
  const sourceToDest = new Map();
  const filePairs = [];

  for (const { srcRoot, destRoot } of mappings) {
    if (!fs.existsSync(srcRoot)) continue;
    sourceToDest.set(path.resolve(srcRoot), path.resolve(destRoot));
    for (const srcFile of walkFiles(srcRoot)) {
      const rel = path.relative(srcRoot, srcFile);
      const destFile = path.join(destRoot, rel);
      sourceToDest.set(path.resolve(srcFile), path.resolve(destFile));
      sourceToDest.set(path.resolve(path.dirname(srcFile)), path.resolve(path.dirname(destFile)));
      filePairs.push({ srcFile, destFile });
    }
  }

  for (const { srcFile, destFile } of filePairs) {
    fs.mkdirSync(path.dirname(destFile), { recursive: true });
    if (srcFile.endsWith('.md')) {
      const text = fs.readFileSync(srcFile, 'utf8').replace(/\r\n/g, '\n');
      const rewritten = rewriteMarkdownLinks(text, srcFile, destFile, sourceToDest);
      fs.writeFileSync(destFile, rewritten, 'utf8');
    } else {
      fs.copyFileSync(srcFile, destFile);
    }
  }

  const skillMdDest = path.join(skillDir, 'SKILL.md');
  const skillMd = buildSkillBodyFromAgents(repoRoot, skillMdDest, sourceToDest);
  fs.writeFileSync(skillMdDest, skillMd, 'utf8');

  return {
    skillDir,
    fileCount: filePairs.length + 1
  };
}

/**
 * Verify exported Skill directory integrity:
 * - Valid SKILL.md frontmatter (lowercase kebab-case name + non-empty description)
 * - Zero broken relative Markdown links across all exported .md files
 * - All exported JS/MJS scripts pass `node --check`
 * - Every category/language rule and visual primitive in source is referenced or present
 */
export function verifySkillBundle(skillDir, repoRoot = REPO_ROOT) {
  const errors = [];
  const skillMdPath = path.join(skillDir, 'SKILL.md');

  if (!fs.existsSync(skillMdPath)) {
    errors.push('Missing SKILL.md');
    return { ok: false, errors, stats: { mdFiles: 0, links: 0, scripts: 0 } };
  }

  const skillMd = fs.readFileSync(skillMdPath, 'utf8');
  const fmMatch = skillMd.match(/^---\n([\s\S]*?)\n---\n/);
  if (!fmMatch) {
    errors.push('SKILL.md is missing valid YAML frontmatter');
  } else {
    const fm = fmMatch[1];
    const nameMatch = fm.match(/^name:\s*([a-z0-9-]+)\s*$/m);
    if (!nameMatch) errors.push('SKILL.md frontmatter `name` must be lowercase kebab-case');
    if (!/^description:/m.test(fm)) errors.push('SKILL.md frontmatter is missing `description`');
  }

  // Check every relative link in every exported .md file
  const allFiles = walkFiles(skillDir);
  const mdFiles = allFiles.filter(f => f.endsWith('.md'));
  let linkCount = 0;

  for (const mdFile of mdFiles) {
    const text = fs.readFileSync(mdFile, 'utf8');
    const re = /\[[^\]]+\]\(([^)#]+)(?:#[^)]*)?\)/g;
    let m;
    while ((m = re.exec(text)) !== null) {
      const target = m[1];
      if (/^(https?:|mailto:)/i.test(target)) continue;
      linkCount++;
      const resolved = path.resolve(path.dirname(mdFile), target);
      if (!fs.existsSync(resolved)) {
        errors.push(`Broken link in ${path.relative(skillDir, mdFile)} -> ${target}`);
      }
      const relFromBundle = path.relative(skillDir, resolved);
      if (relFromBundle.startsWith('..') || path.isAbsolute(relFromBundle)) {
        errors.push(`Link escapes skill bundle in ${path.relative(skillDir, mdFile)} -> ${target}`);
      }
    }
  }

  // Syntax-check every JS / MJS module under scripts/
  const scriptFiles = allFiles.filter(f => f.endsWith('.js') || f.endsWith('.mjs'));
  for (const sf of scriptFiles) {
    try {
      execFileSync(process.execPath, ['--check', sf], { stdio: 'pipe' });
    } catch (err) {
      errors.push(`JS syntax check failed for ${path.relative(skillDir, sf)}: ${err.message}`);
    }
  }

  // SSOT sync check: ensure every category/pattern/language rule in repo was exported and linked in SKILL.md
  for (const sub of ['rules/categories', 'rules/patterns', 'rules/language']) {
    const srcSub = path.join(repoRoot, sub);
    for (const srcFile of walkFiles(srcSub).filter(f => f.endsWith('.md'))) {
      const relFromRepo = path.relative(repoRoot, srcFile).replace(/\\/g, '/');
      const expectedRef = `references/${relFromRepo}`;
      if (!fs.existsSync(path.join(skillDir, expectedRef))) {
        errors.push(`SSOT file missing in export: ${expectedRef}`);
      } else if (!skillMd.includes(expectedRef)) {
        errors.push(`SSOT file not routed in AGENTS.md / SKILL.md: ${expectedRef}`);
      }
    }
  }

  // On-demand visualization sub-guides: exported and routed from visualization.md (progressive disclosure)
  const visSubDir = path.join(repoRoot, 'rules', 'visualization');
  const visHubPath = path.join(skillDir, 'references', 'rules', 'categories', 'visualization.md');
  const visHubText = fs.existsSync(visHubPath) ? fs.readFileSync(visHubPath, 'utf8') : '';
  if (fs.existsSync(visSubDir)) {
    for (const srcFile of walkFiles(visSubDir).filter(f => f.endsWith('.md'))) {
      const relFromRepo = path.relative(repoRoot, srcFile).replace(/\\/g, '/');
      const expectedRef = `references/${relFromRepo}`;
      const baseName = path.basename(srcFile);
      if (!fs.existsSync(path.join(skillDir, expectedRef))) {
        errors.push(`Visualization sub-guide missing in export: ${expectedRef}`);
      } else if (!visHubText.includes(baseName)) {
        errors.push(`Visualization sub-guide not linked from visualization.md: ${expectedRef}`);
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    stats: { mdFiles: mdFiles.length, links: linkCount, scripts: scriptFiles.length }
  };
}

/**
 * Verify exported Plugin bundle integrity for target `antigravity` or `claude`.
 */
export function verifyPluginBundle(pluginDir, target, { withRule = false } = {}, repoRoot = REPO_ROOT) {
  const errors = [];
  const manifestPath =
    target === 'claude'
      ? path.join(pluginDir, '.claude-plugin', 'plugin.json')
      : path.join(pluginDir, 'plugin.json');

  if (!fs.existsSync(manifestPath)) {
    errors.push(`Missing manifest: ${path.relative(pluginDir, manifestPath)}`);
  } else {
    try {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      if (!manifest.name || !/^[a-z0-9-]+$/.test(manifest.name)) {
        errors.push('plugin.json `name` must be lowercase kebab-case');
      }
      if (!manifest.description) {
        errors.push('plugin.json is missing `description`');
      }
      if (target === 'antigravity') {
        for (const key of Object.keys(manifest)) {
          if (!ANTIGRAVITY_PLUGIN_KEYS.has(key)) {
            errors.push(`Unsupported top-level field in Antigravity plugin.json: "${key}"`);
          }
        }
        if (Array.isArray(manifest.suggestedPrompts) && manifest.suggestedPrompts.length > 3) {
          errors.push('Antigravity plugin.json `suggestedPrompts` must have at most 3 items');
        }
      }
    } catch (err) {
      errors.push(`Invalid JSON in ${path.relative(pluginDir, manifestPath)}: ${err.message}`);
    }
  }

  const embeddedSkillDir = path.join(pluginDir, 'skills', SKILL_META.name);
  const skillCheck = verifySkillBundle(embeddedSkillDir, repoRoot);
  errors.push(...skillCheck.errors.map(e => `[skill] ${e}`));

  if (withRule) {
    const rulePath = path.join(pluginDir, 'rules', 'AGENTS.md');
    if (!fs.existsSync(rulePath)) {
      errors.push('Missing rules/AGENTS.md despite --with-rule');
    } else {
      const ruleText = fs.readFileSync(rulePath, 'utf8');
      if (ruleText.trimStart().startsWith('---')) {
        errors.push('Plugin rules/AGENTS.md must be plain markdown without YAML frontmatter');
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    stats: skillCheck.stats
  };
}
