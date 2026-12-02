# deck-rules — Agent Document Writing Protocol

이 파일은 모든 AI 에이전트(Codex, Claude Code, Antigravity, Gemini CLI 등)가 **어느 환경에서든 동일한 품질과 어투의 문서를 작성**하기 위한 단일 진실 공급원(Single Source of Truth, SSOT) 진입점입니다.

## 1. 필수 실행 순서 (Execution Protocol)

문서 작성 요청을 받으면 작성에 앞서 반드시 아래 순서를 따릅니다.

1. **작업 분류 판별**: 요청이 아래 4개 분류 중 어디에 해당하는지 판별합니다. 복합 작업이면 해당하는 규칙을 모두 선택합니다.
2. **공통 규칙 선행 로드**: [`rules/00-core.md`](./rules/00-core.md)를 먼저 읽고 공통 품질 기준, 사실 검증 원칙, 문서 어투를 숙지합니다.
3. **분류별 규칙 및 템플릿 로드**: 아래 라우팅 테이블에 따라 해당 분류의 규칙 파일과 템플릿을 읽습니다. (불필요한 다른 분류 규칙은 컨텍스트 절약을 위해 로드하지 않습니다.)
4. **문서 작성**: 로드한 규칙과 템플릿 구조를 준수하여 문서를 작성합니다.
5. **품질 게이트 검증**: 최종 산출물을 제시하기 전에 [`checklists/quality-gate.md`](./checklists/quality-gate.md)의 항목을 자체 점검합니다.

## 2. 분류별 라우팅 테이블 (Category Routing)

| 분류 | 주 용도 | 규칙 파일 | 기본 템플릿 |
| :--- | :--- | :--- | :--- |
| **코드 분석** | 소스코드 구조, 실행 흐름, 모듈 책임, 의존성, 변경 영향 분석 | [`rules/01-code-analysis.md`](./rules/01-code-analysis.md) | [`templates/code-analysis.md`](./templates/code-analysis.md) |
| **라이브러리 학습** | 프레임워크·SDK·패키지 핵심 개념, API, 실전 패턴, 주의사항 정리 | [`rules/02-library-study.md`](./rules/02-library-study.md) | [`templates/library-study.md`](./templates/library-study.md) |
| **공학적 학습 및 설명** | 이론·알고리즘·시스템 원리·수식·트레이드오프·설계 근거 해설 | [`rules/03-engineering.md`](./rules/03-engineering.md) | [`templates/engineering.md`](./templates/engineering.md) |
| **시각화 자료 작성** | 아키텍처·흐름도·상태도·비교 차트·개념 다이어그램 및 시각 자료 구성 | [`rules/04-visualization.md`](./rules/04-visualization.md) | [`templates/visualization.md`](./templates/visualization.md) |

### 복합 분류 적용 원칙
- 예: 코드베이스를 분석하면서 아키텍처 다이어그램을 함께 작성하는 경우 → `00-core.md` + `01-code-analysis.md` + `04-visualization.md`를 함께 적용합니다.
- 규칙 간 우선순위: **분류별 세부 규칙 > `00-core.md` 공통 규칙** (단, 사실 검증 및 근거 표기 원칙은 어떠한 경우에도 예외 없이 적용합니다.)

## 3. 저장소 청결 원칙 (Repository Hygiene)

- 이 저장소(`deck-rules`)는 **문서 작성 룰셋 본체만**을 버전 관리합니다.
- 테스트용 입력 자료, 실험용 생성 문서, 임시 스크립트, 로그 등은 이 저장소 내부에 생성하거나 커밋하지 않습니다.
