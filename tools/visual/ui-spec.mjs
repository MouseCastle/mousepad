/**
 * mousepad · UI & Clearance Spec Resolver
 *
 * Resolves `.mousepad/ui-spec.json` (or explicit `--ui-spec <path>`),
 * lazily generating it via `generateUiSpecFile()` when `ensureFile: true`,
 * and deep-merging any custom values with `buildProjectUiSpec()` so newly
 * added upstream keys are always safely populated.
 */
import fs from 'fs';
import path from 'path';
import { buildProjectUiSpec, deepMergeSpec, generateUiSpecFile } from './generate-ui-spec.mjs';

function findExistingSpecUpwards(startDir) {
  let cur = path.resolve(startDir || process.cwd());
  const cwd = path.resolve(process.cwd());
  const stopAt = cur.startsWith(cwd) ? cwd : path.parse(cur).root;
  while (true) {
    const candidate = path.join(cur, '.mousepad', 'ui-spec.json');
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
    if (cur === stopAt) break;
    const parent = path.dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
  return null;
}

/**
 * Resolve effective MousePad UI/clearance spec.
 * Returns `{ spec, specPath, created }`.
 */
export function resolveUiSpec({ targetDir = process.cwd(), specPath = null, ensureFile = false } = {}) {
  const base = buildProjectUiSpec();

  if (specPath) {
    const absSpec = path.resolve(specPath);
    if (!fs.existsSync(absSpec)) {
      throw new Error(`UI spec file not found: ${absSpec}`);
    }
    const raw = JSON.parse(fs.readFileSync(absSpec, 'utf8'));
    return { spec: deepMergeSpec(base, raw), specPath: absSpec, created: false };
  }

  const absTarget = path.resolve(targetDir || process.cwd());
  const dir = fs.existsSync(absTarget) && fs.statSync(absTarget).isFile()
    ? path.dirname(absTarget)
    : absTarget;

  const found = findExistingSpecUpwards(dir);
  if (found) {
    try {
      const raw = JSON.parse(fs.readFileSync(found, 'utf8'));
      return { spec: deepMergeSpec(base, raw), specPath: found, created: false };
    } catch (err) {
      throw new Error(`Failed to parse UI spec ${found}: ${err.message}`);
    }
  }

  if (ensureFile) {
    const { specPath: createdPath, spec } = generateUiSpecFile(dir);
    return { spec, specPath: createdPath, created: true };
  }

  return { spec: base, specPath: null, created: false };
}

export { buildProjectUiSpec, generateUiSpecFile };
