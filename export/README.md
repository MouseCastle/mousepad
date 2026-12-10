# mousepad Export (Skill & Plugin Packaging)

`mousepad` keeps `AGENTS.md`, `rules/`, `tools/`, `templates/`, and `checklists/` as the Single Source of Truth (SSOT). These scripts package the SSOT into platform-ready **Skill** or **Plugin** bundles and run automated integrity checks.

> Generated outputs under `dist/` are git-ignored.

## 1. Export as Agent Skill (Antigravity · Claude Code · Codex)

Exports a standard `SKILL.md` + `references/` + `scripts/` bundle loaded on demand only for documentation tasks.

```bash
# Default output: dist/skill/mousepad/
npm run export:skill

# Export directly into a target skills directory
node export/export-skill.mjs --out /path/to/skills --force
```

- **Antigravity (global)**: `~/.gemini/config/skills/`
- **Antigravity / Codex (project)**: `<project>/.agents/skills/`
- **Claude Code**: `~/.claude/skills/` or `<project>/.claude/skills/`

## 2. Export as Plugin (Antigravity · Claude Code)

Exports a toggleable plugin bundle (on-demand Skill by default; add `--with-rule` only if you want an always-on router rule).

```bash
npm run export:antigravity
npm run export:claude

# Antigravity plugin with always-on rule
node export/export-plugin.mjs --target antigravity --with-rule
```

## 3. Automated Integrity Verification

After every export, [`_lib.mjs`](./_lib.mjs) verifies and exits non-zero on any failure:
1. Valid `SKILL.md` YAML frontmatter (`name`, `description`).
2. Zero broken or escaping relative Markdown links across all exported `.md` files.
3. Full SSOT coverage of `rules/categories/`, `rules/patterns/`, and `rules/language/`.
4. `node --check` syntax validation on every `.js` / `.mjs` module under `scripts/`.
5. Valid `plugin.json` manifest (including Antigravity field whitelist & `suggestedPrompts` cap).
