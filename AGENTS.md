# mousepad — Agent Document Writing Protocol

이 파일은 모든 AI 에이전트(Codex, Claude Code, Antigravity, Gemini CLI 등)가 **어느 환경에서든 동일한 품질·논리 빌드업·어투·시각화 수준**으로 문서를 작성하기 위한 단일 진실 공급원(Single Source of Truth, SSOT) 진입점입니다.

## 1. 필수 실행 순서 (Execution Protocol)

문서 작성 요청을 받으면 작성에 앞서 반드시 아래 순서를 따릅니다.

1. **작업 분류 · 규모 · 출력 포맷 · 언어 판별**: 요청이 아래 4개 분류 중 어디에 해당하는지(복합 허용), 단일 문서로 충분한지 아니면 범위가 방대해 분리 방식을 먼저 물어야 하는지(`rules/00-core.md` 5절), 출력 포맷(`.md` + 반응형 `.html` 병행 vs Standalone `<canvas>` `.html` vs 하이브리드 — `rules/00-core.md` 4절 · `rules/categories/visualization.md` 4.1절 기준)과 작성 언어(`ko`/`en`)를 판별합니다.
2. **공통 규칙 및 언어별 윤문 규칙 선행 로드**: [`rules/00-core.md`](./rules/00-core.md)와 작성 언어에 맞는 윤문 규칙([`rules/language/ko.md`](./rules/language/ko.md) 또는 [`rules/language/en.md`](./rules/language/en.md))을 먼저 읽습니다.
3. **분류별 규칙 선택 로드**: 아래 라우팅 테이블에 따라 요청과 관련된 분류 규칙(`rules/categories/`)만 선택적으로 읽습니다. (`templates/`는 고정 틀이 아닌 선택 참고용 골격이며, 단원·탭 개수는 주제의 개념 흐름에 따라 자유롭게 설계합니다.)
4. **시각화·렌더링 도구 확인**: 인터랙티브 HTML 또는 설명형 SVG 도식을 작성할 때는 [`rules/categories/visualization.md`](./rules/categories/visualization.md)와 해당 모듈([`tools/visual/canvas-primitives.js`](./tools/visual/canvas-primitives.js), [`tools/visual/svg-primitives.mjs`](./tools/visual/svg-primitives.mjs), [`tools/render/md-to-html.mjs`](./tools/render/md-to-html.mjs))을 활용합니다. `.md` 원본에 `#ref-*` / `#term-*` 앵커와 SVG를 작성한 뒤 `md-to-html.mjs`로 고정 품질 반응형 `.html`을 함께 생성할 수 있습니다.
5. **문서 작성 및 품질 게이트 검증**: 최종 산출물을 제시하기 전에 [`checklists/quality-gate.md`](./checklists/quality-gate.md)와 해당 언어 윤문 규칙 기준으로 자체 점검합니다.

## 2. 분류별 라우팅 테이블 (Category Routing)

| 분류 | 관점 · 경계 | 규칙 파일 | 참고 골격(선택) |
| :--- | :--- | :--- | :--- |
| **코드 분석** | **개발자·유지보수자 관점**: 실제 소스(`파일:라인`) 기반 진입점, 내부 실행 흐름, 설계 컨벤션, 수정 경계 | [`rules/categories/code-analysis.md`](./rules/categories/code-analysis.md) | [`templates/code-analysis.md`](./templates/code-analysis.md) |
| **라이브러리 학습** | **사용자(Caller) 관점**: 버전별 멘탈 모델, 실전 API 사용법·옵션(`args`)·레시피, 사용 함정 | [`rules/categories/library-study.md`](./rules/categories/library-study.md) | [`templates/library-study.md`](./templates/library-study.md) |
| **공학적 학습 및 설명** | **원리·설계자 관점**: 특정 구현체를 넘어서는 구조·알고리즘·수식·최적화·트레이드오프 | [`rules/categories/engineering.md`](./rules/categories/engineering.md) | [`templates/engineering.md`](./templates/engineering.md) |
| **시각화 자료 작성** | **시각 번역·UX 관점**: 설명형 SVG 도식, 인터랙티브 HTML 애니메이션, 색약 배려, 뷰어 UX | [`rules/categories/visualization.md`](./rules/categories/visualization.md) | [`templates/visualization.md`](./templates/visualization.md) |

### 언어별 윤문 규칙 (`rules/language/`)
- **한국어**: [`rules/language/ko.md`](./rules/language/ko.md)
- **영어**: [`rules/language/en.md`](./rules/language/en.md)

### 복합 문서와 경계 준수 원칙
- 하나의 문서나 문서 세트는 목적에 따라 여러 분류를 **복합적으로 포함할 수 있습니다**. 단, 각 섹션·문서 영역은 자신이 속한 분류의 경계와 규칙을 섞지 않고 준수합니다.
  - 예: 코드베이스를 분석하면서 자주 쓰는 Public API 사용법과 시각화를 함께 담는 경우 → 내부 흐름·불변식은 `code-analysis.md`, 사용 예시·API 옵션은 `library-study.md`, 도식·HTML 뷰어는 `visualization.md`의 기준을 각 영역에 적용합니다.
- 규칙 간 우선순위: **분류별 세부 규칙 > `rules/00-core.md` 공통 규칙** (단, 능동적 검증 및 논리적 빌드업 원칙은 예외 없이 적용합니다.)

## 3. 저장소 청결 원칙 (Repository Hygiene)

- 이 저장소(`mousepad`)는 **문서 작성 룰셋과 승인된 공용 모듈(`tools/`)만** 버전 관리합니다.
- 테스트용 입력 자료, 실험용 생성 문서, 임시 스크립트, 로그 등은 이 저장소 내부에 생성하거나 커밋하지 않습니다.
