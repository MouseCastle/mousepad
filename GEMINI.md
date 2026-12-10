# GEMINI.md — Antigravity / Gemini CLI Entrypoint

Thin adapter pointing to [`AGENTS.md`](./AGENTS.md) (SSOT). Antigravity auto-loads `AGENTS.md` alongside this file, so keep this adapter minimal to avoid context duplication.

1. If [`AGENTS.md`](./AGENTS.md) is not yet in context (e.g., standalone Gemini CLI), read it first.
2. Follow `AGENTS.md` progressively: load [`rules/00-core.md`](./rules/00-core.md), the matching `rules/language/` file, and only the category/pattern/tool files needed for the task.
3. Run [`checklists/quality-gate.md`](./checklists/quality-gate.md) before delivering output.
