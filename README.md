# deck-rules

어떤 개발·학습 환경에서든 GitHub에서 clone하여 **동일한 품질, 구조, 어투의 기술 문서**를 생성할 수 있도록 설계된 에이전트 기반 문서 작성 룰셋(Toolset)입니다.

## 지원 에이전트 플랫폼

| 플랫폼 | 진입점 파일 | 역할 |
| :--- | :--- | :--- |
| **Codex / 표준 에이전트** | [`AGENTS.md`](./AGENTS.md) | 단일 진실 공급원(SSOT) · 실행 프로토콜 및 분류 라우터 |
| **Claude Code** | [`CLAUDE.md`](./CLAUDE.md) | Claude Code 전용 진입점 (`@AGENTS.md` 참조) |
| **Antigravity / Gemini CLI** | [`GEMINI.md`](./GEMINI.md) | Antigravity·Gemini CLI 전용 진입점 (중복 로딩 방지 어댑터) |

## 저장소 구조

```text
deck-rules/
├── AGENTS.md                   # 공통 진입점 및 분류 라우터 (SSOT)
├── CLAUDE.md                   # Claude Code 진입점
├── GEMINI.md                   # Antigravity / Gemini CLI 진입점
├── rules/
│   ├── 00-core.md              # 공통 핵심 원칙 (어투, 사실 검증, 구조, 표기법)
│   ├── 01-code-analysis.md     # [분류 1] 코드 분석 규칙
│   ├── 02-library-study.md     # [분류 2] 라이브러리 학습 규칙
│   ├── 03-engineering.md       # [분류 3] 공학적 학습 및 설명 규칙
│   └── 04-visualization.md     # [분류 4] 시각화 자료 작성 규칙
├── templates/
│   ├── code-analysis.md        # 코드 분석 문서 템플릿
│   ├── library-study.md        # 라이브러리 학습 문서 템플릿
│   ├── engineering.md          # 공학적 학습·설명 문서 템플릿
│   └── visualization.md        # 시각화 자료 문서 템플릿
└── checklists/
    └── quality-gate.md         # 작성 완료 전 자가 검증 체크리스트
```

## 설계 원칙

1. **단일 진실 공급원 (SSOT)**: 핵심 지침을 `AGENTS.md`와 `rules/`에 집중하여 플랫폼 간 규칙 불일치를 방지합니다.
2. **점진적 공개 (Progressive Disclosure)**: 모든 규칙을 한 번에 주입하지 않고, `00-core.md` + 작업에 해당하는 분류 규칙만 선택적으로 로드합니다.
3. **깨끗한 저장소 유지**: 이 저장소는 오직 룰셋·템플릿·체크리스트만 포함하며, 테스트 데이터나 생성된 결과 문서로 오염시키지 않습니다.

## 사용 방법

```bash
git clone <repository-url> deck-rules
```

- **단독 사용**: `deck-rules` 디렉터리에서 에이전트를 실행하고 문서 작성을 지시합니다.
- **외부 프로젝트 적용**: 대상 프로젝트에 필요한 진입점 또는 `deck-rules`를 서브모듈/참조 경로로 연결하여 동일한 규칙을 적용합니다.
