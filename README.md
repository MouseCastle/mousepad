# deck-rules

어떤 개발·학습 환경에서든 GitHub에서 clone하여 **동일한 품질, 논리적 빌드업, 어투, 시각화 수준**의 기술 문서를 생성할 수 있도록 설계된 에이전트 기반 문서 작성 룰셋(Toolset)입니다.

## 지원 에이전트 플랫폼

| 플랫폼 | 진입점 파일 | 역할 |
| :--- | :--- | :--- |
| **Codex / 표준 에이전트** | [`AGENTS.md`](./AGENTS.md) | 단일 진실 공급원(SSOT) · 실행 프로토콜 및 분류 라우터 |
| **Claude Code** | [`CLAUDE.md`](./CLAUDE.md) | Claude Code 전용 진입점 (`@AGENTS.md` 참조) |
| **Antigravity / Gemini CLI** | [`GEMINI.md`](./GEMINI.md) | Antigravity·Gemini CLI 전용 진입점 (중복 로딩 방지 어댑터) |

## 저장소 구조

```text
deck-rules/
├── AGENTS.md                        # 공통 진입점 및 분류 라우터 (SSOT)
├── CLAUDE.md                        # Claude Code 진입점
├── GEMINI.md                        # Antigravity / Gemini CLI 진입점
├── rules/
│   ├── 00-core.md                   # 공통 정성적 원칙 (논리 빌드업, 능동적 검증, 포맷 선택)
│   ├── categories/                  # 문서 분류별 규칙
│   │   ├── code-analysis.md         # 코드 분석 규칙
│   │   ├── library-study.md         # 라이브러리 학습 규칙
│   │   ├── engineering.md           # 공학적 학습 및 설명 규칙
│   │   └── visualization.md         # 설명 중심 시각화 · 색약 배려 · 인터랙티브 UX 규칙
│   └── language/                    # 언어별 윤문 규칙
│       ├── ko.md                    # 한국어 기술 문서 윤문 규칙
│       └── en.md                    # 영문 기술 문서 윤문 규칙
├── tools/
│   └── visual/                      # 시각화·드로잉 공용 모듈
│       ├── canvas-primitives.js     # HTML HiDPI Canvas · 색약 배려 팔레트 · 직교 화살표 · 툴팁
│       └── svg-primitives.mjs       # Markdown 설명형 SVG · 확대/축소 리본 · 자동 레이아웃 린터
├── templates/                       # 분류별 선택 참고 골격 (고정 틀 아님)
│   ├── code-analysis.md
│   ├── library-study.md
│   ├── engineering.md
│   └── visualization.md
└── checklists/
    └── quality-gate.md              # 작성 완료 전 정성적 자가 검증 체크리스트
```

## 설계 원칙

1. **정성적 원칙 중심**: 고정 탭 수나 경직된 틀을 강제하지 않고, 개념 의존성·가독성·시각적 호흡 같은 범용 품질 원칙을 정의합니다.
2. **단일 진실 공급원 (SSOT) + 점진적 공개**: `AGENTS.md`를 중심으로 필요한 분류 규칙과 도구만 선택 로드합니다.
3. **크로스 플랫폼 시각화 일관성**: `rules/categories/visualization.md`와 `tools/visual/`(`canvas-primitives.js`, `svg-primitives.mjs`)를 통해 플랫폼이 달라져도 동일한 오프라인 인터랙티브 HTML·설명형 SVG 품질을 재현합니다.
4. **깨끗한 저장소 유지**: 룰셋·도구·체크리스트만 버전 관리하며 테스트 산출물이나 임시 파일로 오염시키지 않습니다.

## 사용 방법

```bash
git clone <repository-url> deck-rules
```

- **단독 사용**: `deck-rules` 디렉터리에서 에이전트를 실행하고 문서 작성을 지시합니다.
- **외부 프로젝트 적용**: 대상 프로젝트에 필요한 진입점 또는 `deck-rules`를 서브모듈/참조 경로로 연결하여 동일한 규칙을 적용합니다.
