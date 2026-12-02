# CLAUDE.md — Claude Code Entrypoint

이 저장소는 3개 에이전트 플랫폼(`AGENTS.md`, `CLAUDE.md`, `GEMINI.md`) 호환 문서 작성 룰셋(`deck-rules`)입니다.
모든 핵심 지침과 라우팅 규칙은 `AGENTS.md`를 단일 진실 공급원(SSOT)으로 유지합니다.

@AGENTS.md

## Claude Code 실행 지침

- 문서 작성 작업을 시작하기 전에 위 `AGENTS.md`의 실행 순서를 따릅니다.
- 반드시 `rules/00-core.md`, 작성 언어 윤문 규칙(`rules/language/`), 요청 분류 규칙(`rules/categories/`)을 직접 읽은 뒤 작성합니다.
- 인터랙티브 HTML 시각·애니메이션 문서를 작성할 때는 ASCII나 정적 텍스트 박스로 대체하지 말고 `rules/categories/visualization.md`와 `tools/visual/canvas-primitives.js`의 HiDPI Canvas·테마 동기화·스텝 제어 방식을 따릅니다.
- 제출 전 `checklists/quality-gate.md` 기준으로 자가 점검을 수행합니다.
