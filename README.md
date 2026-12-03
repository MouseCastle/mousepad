# mousepad

Codex, Claude Code, Antigravity, Gemini CLI에서 일관된 기준과 시각화 품질로 구조화된 학습 · 기술 문서를 작성하기 위한 툴셋입니다.  
문서 분류별 작성 원칙, 조합형 구성 패턴, 한/영 윤문 규칙, 무의존성 HTML Canvas · SVG 프리미티브를 한 저장소에 모아 어느 환경에서든 그대로 가져다 쓸 수 있게 정리했습니다.

## Hello World

> [!TIP]
> 처음 설치했다면 아래 한 줄을 에이전트에 바로 입력해 보세요.  
> 직관적인 그림과 직접 조작해 볼 수 있는 시뮬레이터가 담긴 웹 문서로, `mousepad`가 어떤 결과물을 만들어 주는지 한 번에 체험할 수 있습니다.

```text
직관에 반하는 '몬티 홀 문제(Monty Hall Problem)'를 3초 만에 납득할 수 있게 그림과 시뮬레이터로 정리해 줘
```

*(에이전트가 `mousepad`를 처음 불러왔는데 아직 요청할 주제가 정해지지 않았을 때도, 동작 확인을 겸해 이 예시 실행을 먼저 제안합니다.)*

## 빠른 시작

```bash
git clone https://github.com/MouseCastle/mousepad.git
```

### 사용 방식
- **단독 사용**: 클론한 `mousepad` 디렉터리에서 사용하는 AI 에이전트를 실행하면 각 플랫폼 진입점이 자동으로 로드됩니다.
- **외부 프로젝트 적용**: 대상 저장소에서 `mousepad`를 서브모듈이나 로컬 참조 경로로 연결하고, 작업 시 `mousepad/AGENTS.md` 규칙을 따르도록 지시합니다.
- **Skill / Plugin으로 설치**: `node export/export-skill.mjs` 또는 `node export/export-plugin.mjs --target antigravity|claude`로 패키징해 원하는 플랫폼에 바로 설치할 수 있습니다. 자세한 옵션은 [`export/README.md`](./export/README.md)를 참고하세요.

### 영역별 프롬프트 예시

```text
# [General Engineering] 공학적 학습 · 설명형 Markdown + 도식
B-Tree와 LSM-Tree 스토리지 엔진의 쓰기 증폭과 읽기 경로 트레이드오프를 기초부터 정리한 한국어 가이드를 작성해 줘.

# [SW Engineering] 코드 분석
src/engine/ 디렉터리의 실행 진입점부터 상태 전이, 모듈 책임 경계, 리스크를 근거 파일과 함께 분석해 줘.

# [General Study] 일반 개념 · 설계 학습
게임 스토리 구상의 핵심 원리와 분기 구조, 페이싱 설계를 실존 작품 사례와 함께 정리해 줘.

# [Visualization] 인터랙티브 시뮬레이터 (오프라인 HTML)
Token Bucket과 Sliding Window Rate Limiter가 버스트 트래픽을 처리하는 차이를 단계별로 조작하며 볼 수 있는 단일 오프라인 HTML 문서를 작성해 줘.
```

## 구성 요소

| 영역 | 구성 파일 | 역할 |
| :--- | :--- | :--- |
| **문서 분류 규칙** | [`rules/categories/`](./rules/categories/) | 3대 축(SW: 코드 분석·라이브러리 / 공학: 원리·최적화 / 일반: 개념·인문·창작) + 횡단 시각화 기준 |
| **문서 · 챕터 구성 패턴** | [`rules/patterns/`](./rules/patterns/) | 공통 전개 아크 · 검증 블록 · 시각 아키타입([`core.md`](./rules/patterns/core.md)) 및 축별 조합 패턴 |
| **언어별 윤문** | [`rules/language/`](./rules/language/) | 한국어([`ko.md`](./rules/language/ko.md)) · 영문([`en.md`](./rules/language/en.md)) 번역투 제거, 실무 용어 보존, 어투 통일 |
| **시각화 · 렌더링 도구** | [`tools/`](./tools/) | 오프라인 HiDPI HTML Canvas([`canvas-primitives.js`](./tools/visual/canvas-primitives.js)), 설명형 SVG + 자동 린터([`svg-primitives.mjs`](./tools/visual/svg-primitives.mjs)), `.md` → 반응형 HTML 렌더러([`md-to-html.mjs`](./tools/render/md-to-html.mjs)) |
| **품질 검증** | [`checklists/quality-gate.md`](./checklists/quality-gate.md) | 논리적 빌드업, 능동 검증, 색약 배려 대비, 레이아웃 겹침 제출 전 점검 |
| **패키징 · 배포** | [`export/`](./export/README.md) | SSOT 원본을 Skill(`SKILL.md`) 또는 Plugin(`plugin.json`) 번들로 자동 변환 및 무결성 검증 |

- **설명 중심 시각화**: 단순한 텍스트 박스 나열을 피하고, 좌표·면적·곡선·구조 아이콘처럼 그림 자체가 설명을 담는 시각화를 지향합니다.
- **접근성과 UX 기준**: 적록 색약을 배려한 조화로운 강조 팔레트와 Light/Dark 모드 전환을 기본으로 제공합니다.
- **외부 의존성 0개**: HTML 문서와 SVG 생성 스크립트 모두 외부 CDN이나 서드파티 패키지 없이 오프라인으로 동작합니다.

## 지원 에이전트 플랫폼

| 플랫폼 | 진입점 파일 | 역할 |
| :--- | :--- | :--- |
| **Codex / 표준 에이전트** | [`AGENTS.md`](./AGENTS.md) | 단일 진실 공급원(SSOT) · 실행 프로토콜 및 분류 라우터 |
| **Claude Code** | [`CLAUDE.md`](./CLAUDE.md) | Claude Code 전용 진입점 (`@AGENTS.md` 참조) |
| **Antigravity / Gemini CLI** | [`GEMINI.md`](./GEMINI.md) | Antigravity · Gemini CLI 전용 진입점 (중복 로딩 방지 어댑터) |

## 저장소 구조

```text
mousepad/
├── AGENTS.md                        # 공통 진입점 및 분류 라우터 (SSOT)
├── CLAUDE.md                        # Claude Code 진입점
├── GEMINI.md                        # Antigravity / Gemini CLI 진입점
├── LICENSE                          # MIT License
├── rules/
│   ├── 00-core.md                   # 공통 정성적 원칙 (논리 빌드업, 능동적 검증, 포맷 선택)
│   ├── categories/                  # 문서 분류별 규칙 (3대 축 + 시각화)
│   │   ├── code-analysis.md         # [SW] 코드 분석 규칙
│   │   ├── library-study.md         # [SW] 라이브러리 학습 규칙
│   │   ├── engineering.md           # [공학] 공학적 학습 및 설명 규칙
│   │   ├── general-study.md         # [일반] 일반 주제 · 개념 학습 규칙 (인문 · 도메인 · 창작)
│   │   └── visualization.md         # [횡단] 설명 중심 시각화 · 색약 배려 · 인터랙티브 UX 규칙
│   ├── patterns/                    # 조합형 문서 · 챕터 구성 패턴 카탈로그
│   │   ├── core.md                  # 공통 전개 아크 · 강화 블록 · 시각 아키타입 · 챕터 혼합 가이드
│   │   ├── code-analysis.md         # 코드 분석 전용 구성 패턴
│   │   ├── library-study.md         # 라이브러리 학습 전용 구성 패턴
│   │   ├── engineering.md           # 공학적 설명 전용 구성 패턴
│   │   └── general-study.md         # 일반 주제 · 개념 학습 전용 구성 패턴
│   └── language/                    # 언어별 윤문 규칙
│       ├── ko.md                    # 한국어 기술 문서 윤문 규칙
│       └── en.md                    # 영문 기술 문서 윤문 규칙
├── tools/
│   ├── visual/                      # 시각화 · 드로잉 공용 모듈
│   │   ├── canvas-primitives.js     # HTML HiDPI Canvas · 색약 배려 팔레트 · 직교 화살표 · 툴팁
│   │   └── svg-primitives.mjs       # Markdown 설명형 SVG · 확대/축소 리본 · 자동 레이아웃 린터
│   └── render/                      # 문서 변환 · 고정 품질 뷰어 렌더러
│       └── md-to-html.mjs           # .md + SVG → 독립 HTML · nav.js 동적 트리 · 수식 · Floating Code Window · 확대 SVG
├── templates/                       # 분류별 선택 참고 골격 (고정 틀 아님)
│   ├── code-analysis.md
│   ├── library-study.md
│   ├── engineering.md
│   ├── general-study.md
│   └── visualization.md
├── checklists/
│   └── quality-gate.md              # 작성 완료 전 정성적 자가 검증 체크리스트
└── export/
    ├── README.md                    # Skill · Plugin 내보내기 및 설치 가이드
    ├── export-skill.mjs             # 표준 Agent Skill 패키징 + 무결성 검증
    ├── export-plugin.mjs            # Antigravity · Claude Code Plugin 패키징 + 무결성 검증
    └── _lib.mjs                     # SSOT 수집 · 상대 링크 재작성 · 자동 검증 모듈
```

## 설계 원칙

1. **정성적 원칙 중심**: 고정 탭 수나 경직된 틀을 강제하지 않고, 개념 의존성·가독성·시각적 호흡 같은 범용 품질 원칙을 정의합니다.
2. **단일 진실 공급원(SSOT) + 점진적 공개**: `AGENTS.md`를 중심으로 요청에 필요한 분류 규칙과 모듈만 선택 로드합니다.
3. **크로스 플랫폼 시각화 일관성**: `rules/categories/visualization.md`와 `tools/visual/`을 통해 플랫폼이 달라져도 동일한 오프라인 HTML · 설명형 SVG 품질을 유지합니다.
4. **깨끗한 저장소 유지**: 툴셋 규칙·모듈·체크리스트만 버전 관리하며 테스트 산출물이나 임시 파일로 저장소를 오염시키지 않습니다.

## 커스터마이징

- **용어 · 문체 조정**: 팀이나 개인의 선호 어투·도메인 용어 기준이 있다면 [`rules/language/ko.md`](./rules/language/ko.md) 또는 [`rules/language/en.md`](./rules/language/en.md)에 항목을 추가합니다.
- **새 문서 분류 추가**: `rules/categories/`에 규칙 파일을 추가하고 [`AGENTS.md`](./AGENTS.md)의 라우팅 테이블에 한 줄 연결하면 모든 플랫폼에 즉시 반영됩니다.
- **시각화 팔레트 · 린트 조정**: [`tools/visual/canvas-primitives.js`](./tools/visual/canvas-primitives.js)와 [`tools/visual/svg-primitives.mjs`](./tools/visual/svg-primitives.mjs)의 기본 팔레트·폰트 최소 크기 기준을 환경에 맞게 조정할 수 있습니다.

## 라이선스

이 프로젝트는 [MIT License](./LICENSE)를 따릅니다.
