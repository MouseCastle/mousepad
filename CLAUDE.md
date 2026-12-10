# CLAUDE.md — Claude Code Entrypoint

All authoring rules and routing tables live in `AGENTS.md` (Single Source of Truth).

@AGENTS.md

## Claude Code Notes

- Follow the execution protocol in `AGENTS.md` before writing any document.
- Load `rules/00-core.md`, the matching language rule (`rules/language/`), and only the relevant category & pattern files (`rules/categories/`, `rules/patterns/`).
- Use `tools/visual/svg-primitives.mjs`, `tools/visual/canvas-primitives.js`, and `tools/render/md-to-html.mjs` for diagrams, interactive simulators, and offline HTML builds.
- Verify output against `checklists/quality-gate.md` before delivery.
