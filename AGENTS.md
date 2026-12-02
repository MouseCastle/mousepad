# deck-rules — Agent Document Writing Protocol

이 파일은 모든 AI 에이전트(Codex, Claude Code, Antigravity, Gemini CLI 등)가 **어느 환경에서든 동일한 품질·논리 빌드업·어투·시각화 수준**으로 문서를 작성하기 위한 단일 진실 공급원(Single Source of Truth, SSOT) 진입점입니다.

## 1. 필수 실행 순서 (Execution Protocol)

문서 작성 요청을 받으면 작성에 앞서 반드시 아래 순서를 따릅니다.

1. **작업 분류 · 출력 포맷 · 언어 판별**: 요청이 아래 4개 분류 중 어디에 해당하는지(복합 허용), 출력이 `Markdown(.md)`과 `Standalone Interactive HTML(.html)` 중 어느 쪽이 적합한지, 작성 언어가 한국어인지 영어인지 판별합니다.
2. **공통 규칙 및 언어별 윤문 규칙 선행 로드**: [`rules/00-core.md`](./rules/00-core.md)와 작성 언어에 맞는 윤문 규칙([`rules/language/ko.md`](./rules/language/ko.md) 또는 [`rules/language/en.md`](./rules/language/en.md))을 먼저 읽습니다.
3. **분류별 규칙 선택 로드**: 아래 라우팅 테이블에 따라 요청과 관련된 분류 규칙(`rules/categories/`)만 선택적으로 읽습니다. (`templates/`는 고정 틀이 아닌 선택 참고용 골격이며, 단원·탭 개수는 주제의 개념 흐름에 따라 자유롭게 설계합니다.)
4. **시각화·애니메이션 도구 확인 (시각 자료·HTML 작성 시)**: 인터랙티브 HTML 또는 설명형 SVG 도식을 작성할 때는 [`rules/categories/visualization.md`](./rules/categories/visualization.md)와 해당 드로잉 모듈([`tools/visual/canvas-primitives.js`](./tools/visual/canvas-primitives.js) 또는 [`tools/visual/svg-primitives.mjs`](./tools/visual/svg-primitives.mjs))을 읽고, 네모 친 줄글 배제 · Shape/축의 기하학적 시각화 · 색약 배려 팔레트(파랑↔주황 축) · 자동 레이아웃 점검 기준을 적용합니다.
5. **문서 작성 및 품질 게이트 검증**: 최종 산출물을 제시하기 전에 [`checklists/quality-gate.md`](./checklists/quality-gate.md)와 해당 언어 윤문 규칙 기준으로 자체 점검합니다.

## 2. 분류별 라우팅 테이블 (Category Routing)

| 분류 | 주 용도 | 규칙 파일 | 참고 골격(선택) |
| :--- | :--- | :--- | :--- |
| **코드 분석** | 소스코드 구조, 실행 흐름, 모듈 책임, 의존성, 변경 영향 분석 | [`rules/categories/code-analysis.md`](./rules/categories/code-analysis.md) | [`templates/code-analysis.md`](./templates/code-analysis.md) |
| **라이브러리 학습** | 프레임워크·SDK·패키지 핵심 개념, API, 실전 패턴, 주의사항 정리 | [`rules/categories/library-study.md`](./rules/categories/library-study.md) | [`templates/library-study.md`](./templates/library-study.md) |
| **공학적 학습 및 설명** | 구조·원리·알고리즘·수식·최적화·트레이드오프 해설 | [`rules/categories/engineering.md`](./rules/categories/engineering.md) | [`templates/engineering.md`](./templates/engineering.md) |
| **시각화 자료 작성** | 설명형 SVG 도식, 인터랙티브 HTML 애니메이션, 다이어그램, 화면 UX | [`rules/categories/visualization.md`](./rules/categories/visualization.md) | [`templates/visualization.md`](./templates/visualization.md) |

### 언어별 윤문 규칙 (`rules/language/`)
- **한국어**: [`rules/language/ko.md`](./rules/language/ko.md)
- **영어**: [`rules/language/en.md`](./rules/language/en.md)

### 복합 분류 및 우선순위 원칙
- 예: 공학 구조·최적화를 한국어 인터랙티브 HTML로 설명하는 경우 → `rules/00-core.md` + `rules/language/ko.md` + `rules/categories/engineering.md` + `rules/categories/visualization.md` + `tools/visual/canvas-primitives.js`를 함께 적용합니다.
- 규칙 간 우선순위: **분류별 세부 규칙 > `rules/00-core.md` 공통 규칙** (단, 능동적 검증 및 논리적 빌드업 원칙은 예외 없이 적용합니다.)

## 3. 저장소 청결 원칙 (Repository Hygiene)

- 이 저장소(`deck-rules`)는 **문서 작성 룰셋과 승인된 공용 모듈(`tools/`)만** 버전 관리합니다.
- 테스트용 입력 자료, 실험용 생성 문서, 임시 스크립트, 로그 등은 이 저장소 내부에 생성하거나 커밋하지 않습니다.
