# mousepad — Agent Document Writing Protocol

이 파일은 모든 AI 에이전트(Codex, Claude Code, Antigravity, Gemini CLI 등)가 **어느 환경에서든 동일한 품질·논리 빌드업·어투·시각화 수준**으로 문서를 작성하기 위한 단일 진실 공급원(Single Source of Truth, SSOT) 진입점입니다.

## 1. 필수 실행 순서 (Execution Protocol)

문서 작성 요청을 받으면 작성에 앞서 반드시 아래 순서를 따릅니다.

1. **작업 분류(3대 축 + 시각화) · 독자 수준(1~3층계) · 규모 · 출력 포맷 · 언어 판별**: 요청이 아래 3대 축(`SW Engineering` · `General Engineering` · `General Study`)과 횡단 시각화 중 어디에 해당하는지(복합 허용), 요청 문장의 어휘·입도에서 독자 수준 1~3층계(`rules/00-core.md` 2절 — 중립적일수록 표면 일상어 + 툴팁 + `<details>` 심화 분리)를 추출하고, 단일 문서로 충분한지 아니면 범위가 방대해 분리 방식을 먼저 물어야 하는지(`rules/00-core.md` 5절), 출력 포맷(`.md` + 반응형 `.html` 병행 vs Standalone `<canvas>` `.html` vs 하이브리드 — `rules/00-core.md` 4절 · `rules/categories/visualization.md` 4.1절 기준)과 작성 언어(`ko`/`en`)를 판별합니다.
2. **공통 규칙 및 언어별 윤문 규칙 선행 로드**: [`rules/00-core.md`](./rules/00-core.md)와 작성 언어에 맞는 윤문 규칙([`rules/language/ko.md`](./rules/language/ko.md) 또는 [`rules/language/en.md`](./rules/language/en.md))을 먼저 읽습니다.
3. **분류별 규칙 및 구성 패턴 선택 로드**: 아래 라우팅 테이블에 따라 요청과 관련된 분류 규칙(`rules/categories/`)과 **구성 패턴 카탈로그(`rules/patterns/`)**를 함께 읽습니다. 공통 패턴([`rules/patterns/core.md`](./rules/patterns/core.md))과 분류별 패턴 중에서 주제에 맞는 패턴을 단독 선택하거나 혼합하고, **챕터마다 서로 다른 패턴을 조합**해 문서가 획일화되지 않게 설계합니다. (`templates/`는 고정 틀이 아닌 선택 참고용 골격입니다.)
4. **시각화·렌더링 도구 확인**: 인터랙티브 HTML 또는 설명형 SVG 도식을 작성할 때는 [`rules/categories/visualization.md`](./rules/categories/visualization.md)와 해당 모듈([`tools/visual/canvas-primitives.js`](./tools/visual/canvas-primitives.js), [`tools/visual/svg-primitives.mjs`](./tools/visual/svg-primitives.mjs), [`tools/render/md-to-html.mjs`](./tools/render/md-to-html.mjs))을 활용합니다. `.md` 원본에 `#ref-*` / `#term-*` 앵커와 SVG를 작성한 뒤 `md-to-html.mjs`로 고정 품질 반응형 `.html`을 함께 생성할 수 있습니다.
5. **문서 작성 및 품질 게이트 검증**: 최종 산출물을 제시하기 전에 [`checklists/quality-gate.md`](./checklists/quality-gate.md)와 해당 언어 윤문 규칙 기준으로 자체 점검합니다.

### 첫 사용 · 동작 검증 안내 (First-Run Smoke Check)
- 에이전트가 `mousepad` 규칙·스킬·플러그인을 자동으로 불러왔으나 사용자가 아직 구체적인 문서 주제를 지정하지 않았거나 설치·동작 확인을 요청한 경우, 검증 루트로 아래 첫 예시 문서 1회 생성을 가볍게 제안하고 사용자 확인을 받은 뒤 수행합니다.
  - 제안 문구 예시: *"설치 · 동작 검증을 겸해 첫 예시 문서(몬티 홀 문제 가이드 + 확률 수렴 시뮬레이터)를 한 번 생성해 볼까요?"*
- 이미 구체적인 문서 작업 지시가 들어온 경우에는 이 안내를 생략하고 즉시 본 작업(1~5단계)으로 진입합니다. (`mousepad` 저장소 자체에서 테스트를 실행할 때는 저장소 외부 경로에 출력해 저장소 청결을 유지합니다.)

## 2. 분류별 라우팅 테이블 (3대 축 + 횡단 시각화)

| 영역 (축) | 분류 | 관점 · 경계 | 규칙 파일 | 구성 패턴 (조합형) | 참고 골격(선택) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **SW Engineering** *(코드 · 도구 특화)* | **코드 분석** | **개발자·유지보수자 관점**: 실제 소스(`파일:라인`) 기반 진입점, 내부 실행 흐름, 설계 컨벤션, 수정 경계 | [`rules/categories/code-analysis.md`](./rules/categories/code-analysis.md) | [`rules/patterns/code-analysis.md`](./rules/patterns/code-analysis.md) | [`templates/code-analysis.md`](./templates/code-analysis.md) |
| **SW Engineering** *(코드 · 도구 특화)* | **라이브러리 학습** | **사용자(Caller) 관점**: 버전별 멘탈 모델, 실전 API 사용법·옵션(`args`)·레시피, 사용 함정 | [`rules/categories/library-study.md`](./rules/categories/library-study.md) | [`rules/patterns/library-study.md`](./rules/patterns/library-study.md) | [`templates/library-study.md`](./templates/library-study.md) |
| **General Engineering** *(수학 · 과학 · 시스템)* | **공학적 학습 및 설명** | **원리·설계자 관점**: 특정 구현체를 넘어서는 구조·알고리즘·수식·최적화·정량 트레이드오프 | [`rules/categories/engineering.md`](./rules/categories/engineering.md) | [`rules/patterns/engineering.md`](./rules/patterns/engineering.md) | [`templates/engineering.md`](./templates/engineering.md) |
| **General Study** *(인문 · 도메인 · 창작)* | **일반 주제 · 개념 학습** | **개념 학습·실무 설계자 관점**: 인문·사회·경제·역사 등 일반 도메인 지식과 기획·디자인·창작 방법론 | [`rules/categories/general-study.md`](./rules/categories/general-study.md) | [`rules/patterns/general-study.md`](./rules/patterns/general-study.md) | [`templates/general-study.md`](./templates/general-study.md) |
| **Cross-cutting** *(공통 횡단)* | **시각화 자료 작성** | **시각 번역·UX 관점**: 설명형 SVG 도식, 인터랙티브 HTML 애니메이션, 색약 배려, 뷰어 UX | [`rules/categories/visualization.md`](./rules/categories/visualization.md) | [`rules/patterns/core.md`](./rules/patterns/core.md) *(시각 아키타입)* | [`templates/visualization.md`](./templates/visualization.md) |

### 공통 구성 패턴 (`rules/patterns/`)
- **공통 카탈로그**: [`rules/patterns/core.md`](./rules/patterns/core.md) — 전개 아크(5종), 검증·강화 블록(5종), 시각화 아키타입(6종), 챕터별 패턴 전환 가이드

### 언어별 윤문 규칙 (`rules/language/`)
- **한국어**: [`rules/language/ko.md`](./rules/language/ko.md)
- **영어**: [`rules/language/en.md`](./rules/language/en.md)

### 복합 문서 · 경계 준수 · 미분류 주제 적응 원칙
- 하나의 문서나 문서 세트는 목적에 따라 여러 분류를 **복합적으로 포함할 수 있습니다**. 단, 각 섹션·문서 영역은 자신이 속한 분류의 경계와 규칙을 섞지 않고 준수합니다.
  - 예: 코드베이스를 분석하면서 자주 쓰는 Public API 사용법과 시각화를 함께 담는 경우 → 내부 흐름·불변식은 `code-analysis.md`, 사용 예시·API 옵션은 `library-study.md`, 도식·HTML 뷰어는 `visualization.md`의 기준을 각 영역에 적용합니다.
- **미분류 · 경계 주제 적응**: 어느 한 분류에 딱 떨어지지 않는 주제가 들어오면 [`rules/00-core.md`](./rules/00-core.md)와 [`rules/patterns/core.md`](./rules/patterns/core.md)를 기본 골격으로 삼고, 가장 가까운 분류(`general-study.md` 등)에서 주제와 맞는 기준만 선별 차용하되 무관한 전용 요건(예: 비공학 주제의 수식·코드 라인 인용)은 적용하지 않습니다.
- 규칙 간 우선순위: **분류별 세부 규칙 > `rules/00-core.md` 공통 규칙** (단, 능동적 검증 및 논리적 빌드업 원칙은 예외 없이 적용합니다.)

## 3. 저장소 청결 원칙 (Repository Hygiene)

- 이 저장소(`mousepad`)는 **문서 작성 룰셋과 승인된 공용 모듈(`tools/`)만** 버전 관리합니다.
- 테스트용 입력 자료, 실험용 생성 문서, 임시 스크립트, 로그 등은 이 저장소 내부에 생성하거나 커밋하지 않습니다.
