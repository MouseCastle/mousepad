#!/usr/bin/env node
/**
 * mousepad · Project UI & Clearance Spec Generator
 *
 * Generates (or overwrites with the latest upstream spec) a Git-untracked
 * `.mousepad/ui-spec.json` inside the target workspace/document directory.
 *
 * Usage:
 *   node tools/visual/generate-ui-spec.mjs [targetDir] [--out <path>]
 */
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

export function deepMergeSpec(base, overrides) {
  if (!isPlainObject(base)) return isPlainObject(overrides) ? { ...overrides } : base;
  const out = {};
  for (const [k, v] of Object.entries(base)) {
    out[k] = isPlainObject(v) ? deepMergeSpec(v, {}) : v;
  }
  if (!isPlainObject(overrides)) return out;
  for (const [k, v] of Object.entries(overrides)) {
    if (isPlainObject(v) && isPlainObject(out[k])) {
      out[k] = deepMergeSpec(out[k], v);
    } else if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

/**
 * Build the authoritative MousePad UI/clearance spec object (`mousepad-ui-spec/1`).
 */
export function buildProjectUiSpec(overrides = {}) {
  const base = {
    schemaVersion: 'mousepad-ui-spec/1',
    book: {
      proseMaxWidthPx: 980,
      proseMeasureCh: 74,
      figureVerticalMarginPx: 28
    },
    typography: {
      minFontPx: 11
    },
    clearance: {
      canvasOuterPaddingPx: 12,
      minTextToTextGapPx: 3,
      minTextToBoxBorderGapPx: 5,
      minBoxInnerPaddingX: 6,
      minBoxInnerPaddingY: 4,
      minLineToTextClearancePx: 4,
      maxTextBoxOverflowPx: 2,
      maxViewBoxAspectDriftRatio: 0.02
    },
    palette: {
      light: {
        bg: '#FFFFFF',
        ink: '#0F172A',
        sub: '#475569',
        muted: '#64748B',
        border: '#CBD5E1',
        hair: '#E2E8F0',
        navy: '#13294B',
        blue: '#0B6E99',
        teal: '#0F766E',
        plum: '#5B4B8A',
        orange: '#C2590A'
      },
      dark: {
        bg: '#0B1120',
        ink: '#F1F5F9',
        sub: '#CBD5E1',
        muted: '#94A3B8',
        border: '#334155',
        hair: '#1E293B',
        navy: '#7DD3FC',
        blue: '#56B4E9',
        teal: '#34D399',
        plum: '#C4B5FD',
        orange: '#F59E0B'
      }
    }
  };
  return deepMergeSpec(base, overrides);
}

/**
 * Generate (always overwrite) `.mousepad/ui-spec.json` in `targetDir` (or explicit `outPath`).
 */
export function generateUiSpecFile(targetDir = process.cwd(), { outPath = null, overrides = {} } = {}) {
  const absDir = path.resolve(targetDir || process.cwd());
  const resolvedOut = outPath
    ? path.resolve(outPath)
    : path.join(absDir, '.mousepad', 'ui-spec.json');
  const spec = buildProjectUiSpec(overrides);
  fs.mkdirSync(path.dirname(resolvedOut), { recursive: true });
  fs.writeFileSync(resolvedOut, `${JSON.stringify(spec, null, 2)}\n`, 'utf8');
  return { specPath: resolvedOut, spec };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  let targetDir = process.cwd();
  let outPath = null;
  let positionalSeen = false;
  try {
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (a === '--out' && args[i + 1]) {
        outPath = args[++i];
      } else if (a.startsWith('--out=')) {
        outPath = a.slice('--out='.length);
      } else if (a.startsWith('--')) {
        throw new Error(`Unknown option: ${a}`);
      } else if (!positionalSeen) {
        targetDir = a;
        positionalSeen = true;
      }
    }
    const { specPath } = generateUiSpecFile(targetDir, { outPath });
    console.log(`Generated UI spec -> ${specPath}`);
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
