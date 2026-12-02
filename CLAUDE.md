# CLAUDE.md — Claude Code Entrypoint

이 저장소는 3개 에이전트 플랫폼(`AGENTS.md`, `CLAUDE.md`, `GEMINI.md`) 호환 문서 작성 툴셋(`mousepad`)입니다.
모든 핵심 지침과 라우팅 규칙은 `AGENTS.md`를 단일 진실 공급원(SSOT)으로 유지합니다.

@AGENTS.md

## Claude Code 실행 지침

- 문서 작성 작업을 시작하기 전에 위 `AGENTS.md`의 실행 순서를 따릅니다.
- 반드시 `rules/00-core.md`, 작성 언어 윤문 규칙(`rules/language/`), 요청 분류 규칙(`rules/categories/`)을 직접 읽은 뒤 작성합니다.
- 설명형 SVG 도식과 반응형 HTML 변환은 `tools/visual/svg-primitives.mjs` · `tools/render/md-to-html.mjs`를, 시간축 상태 누적·파라미터 조작 등 동적 애니메이션이 핵심인 HTML 문서는 `rules/categories/visualization.md`와 `tools/visual/canvas-primitives.js`의 HiDPI Canvas·테마 동기화·스텝 제어 방식을 따릅니다.
- 제출 전 `checklists/quality-gate.md` 기준으로 자가 점검을 수행합니다.
