# mousepad

[![CI](https://github.com/MouseCastle/mousepad/actions/workflows/ci.yml/badge.svg)](https://github.com/MouseCastle/mousepad/actions/workflows/ci.yml)

**복잡한 개념을 직관적인 설명으로 바꾸세요.**

[English](./README.md) | 한국어

MousePad는 사람과 AI 에이전트(**Codex, Claude Code, Antigravity, Gemini CLI**)를 위한 범용 지식 저작 툴셋입니다. 수학·과학·역사·공학 및 다양한 주제에 걸쳐 독립 완결형 지식 스냅샷(Authored Knowledge Snapshot), 서로 연결된 학습 자료, 조합형 SVG 다이어그램, 인터랙티브 Canvas 시뮬레이션을 작성하고, 설명 방식을 스스로 통제하면서 외부 의존성 없이 Markdown과 독립 실행형 오프라인 HTML을 생성할 수 있습니다.  
[`mousepeek`](https://github.com/MouseCastle/mousepeek)과 같은 영문 SSOT · 점진적 공개 · Skill/Plugin 패키징 구조를 따릅니다.

<p align="center">
  <img src="https://raw.githubusercontent.com/MouseCastle/MouseCastle/main/assets/mousepad-demo.gif?v=828eb44" alt="mousepad 오프라인 핸드북, 인터랙티브 SVG 연동, Ctrl/Cmd+K 검색, 시뮬레이터 데모" width="840"/>
</p>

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
cd mousepad
npm test
```

- **Skill / Plugin으로 설치 (권장)**: `npm run export:skill`, `npm run export:antigravity`, `npm run export:claude`로 패키징해 설치하면 문서 저작 요청 시에만 온디맨드로 로드됩니다. 자세한 옵션은 [`export/README.md`](./export/README.md)를 참고하세요.
- **무의존성 오프라인 즉시 실행**: 별도 `npm install`, 소스 저장소, 컴파일러, Git 이력 없이 Node.js 18+ 내장 기능만으로 모든 렌더러·SVG 린터·테스트·익스포터가 동작합니다.

### Markdown → 오프라인 HTML / 증분 서적 변환

```bash
# 단일 문서 -> 독립 오프라인 HTML (한/영 UI 자동 감지 · 오프라인 수식 · 다언어 구문 강조 · 다크 동기화 SVG · 원문 MD 복사)
node tools/render/md-to-html.mjs path/to/overview.md --strict

# 증분 서적 폴더 -> 독립 HTML + 공유 nav.js (5계층 드래그 트리 · 읽음/헷갈림 필터) + search-index.js + llms.txt
node tools/render/md-to-html.mjs path/to/handbook-dir --strict

# UI 로케일 수동 지정 (기본값은 문서 언어 자동 감지)
node tools/render/md-to-html.mjs path/to/overview.md --lang en
```

## 주요 기능

- **지식 스냅샷 & 증분 서적**: 작성된 문서는 특정 시점의 이해·논리·가정·예시를 담은 독립 완결형 스냅샷으로, 외부 저장소 없이도 오프라인에서 읽히며 외부 자료 변경이 기존 문서를 자동으로 변형하거나 무효화하지 않습니다. 여러 챕터가 쌓이면 공유 5계층 `nav.js`, `file:///` 오프라인 `search-index.js`(`Ctrl/⌘+K` 검색), 책 전체 `#term-*` 용어 상속, `demos/*.html` `[인터랙티브]` 트리 인덱싱, 그리고 클릭 가능한 절 앵커(`Sections`), 임베드 도식(`Figures`), 교차 문서(`Related`), 수식 원문을 보존하는 선택적 `Notation`/`Assumptions`/`Conclusion`/`Open Question`과 통합 용어집이 담긴 `llms.txt`를 자동 생성합니다.
- **무의존성 오프라인 HTML & 내부 무결성 게이트 (`--strict`)**: `ko`/`en` UI 자동 전환, 오프라인 TeX 수식, 다언어 구문 강조(Python, JS/TS, C/C++, CUDA, Rust, Go, C#, GDScript, Bash, SQL), 2단계 중첩 리스트, 원문 MD 복사, 문서 내부 `#ref-*` 발췌 드로어를 지원합니다. `--strict`는 깨진 `#ref-*`/`#term-*`/SVG `data-ref`/상대 `.md` 링크, 미참조 로컬 정의, 미완성 표식, 다중 `flowPulse()`, `demos/*.html` 오프라인 CDN·테마·컨트롤 위반 등 **문서 자체의 내부 무결성**만 검증합니다.
- **능동 각인 레이어 (차분한 교과서 UX 유지)**: 순수 마크다운 `<details><summary>예측: ...</summary>` 블록을 예측 카드로 승격(`이해함`/`헷갈림` + 타임스탬프 `localStorage` 저장), 하단 3트랙 프롬프트 카드, 서적 탐색 모달 내 `복습 큐`(`헷갈림` → `미답변` → `7일+ 재확인`), 책 전체 `헷갈림 프롬프트 복사`, `진도 내보내기/가져오기 (.json)`를 제공합니다.
- **Live 시맨틱 SVG · Canvas 헬퍼 & 린터**: `svg-primitives.mjs`가 조합형 기하·범용 도형(`axisFrame`의 `originAxes`/`showXTicks`/`showYTicks`/`plotFn`/`plotParametric`/`shadeBetween`/`dropGuides`/`transformedGrid`/`vector`, `angleMark`, `layoutRow`, `layoutCol`, `linkValue`, `linkZoom`, `clipRect`, Catmull-Rom `smoothCurve`, 임의 구간 `timelineTrack` + 시차 인과선, `braceSpan`, `treeDiagram`, `stageFrame`, `tensorSlab`, `tensorGrid`, `opNode`, `curvedFlow`, DAG 인과 파동 `flowWave`, `memoryStrip`)과 인라인 스텝·호버·로컬 `#ref-*` 연동(`focusGroup`)을 CSS 변수 다크 동기화 및 자동 충돌 린터와 함께 제공합니다. `canvas-primitives.js`는 `createPlotFrame()`(`shadeBetween` 포함), `bindControls()`, `createPlayback()`, `bindMousepadTheme()`, `drawProbabilityBars()`, `drawVectorStrip()`을 내장합니다.

## 구성 요소

| 영역 | 경로 | 역할 |
| :--- | :--- | :--- |
| **핵심 프로토콜** | [`AGENTS.md`](./AGENTS.md), [`rules/00-core.md`](./rules/00-core.md) | 지식 스냅샷 모델, 독자 수준 3층계 자동 추정, 논리적 빌드업, 정보 밀도 하한선, 예측/대조 각인, 증분형 서적 규약 |
| **분류별 규칙** | [`rules/categories/`](./rules/categories/) | 3대 축(일반 개념·교양 / 공학·과학·수학 / 선택적 SW: 라이브러리·코드 분석) + 횡단 시각화 규칙 |
| **조합형 구성 패턴** | [`rules/patterns/`](./rules/patterns/) | 전개 아크(`A1–A5`), 강화 블록(`R1–R5`), 시각 아키타입(`V1–V6`) 및 분류별 패턴(`G1–G5`, `E1–E5`, `L1–L6`, `C1–C6`) |
| **언어별 윤문** | [`rules/language/`](./rules/language/) | 한국어([`ko.md`](./rules/language/ko.md)) · 영문([`en.md`](./rules/language/en.md)) 문서 윤문 기준 |
| **시각화 · 렌더링 도구** | [`tools/`](./tools/) | 다크 동기화 비-박스 SVG + 린터(`tools/visual/svg-primitives.mjs`), HiDPI Canvas(`tools/visual/canvas-primitives.js`), 오프라인 HTML·증분 서적 렌더러(`tools/render/`) |
| **품질 게이트 · 회귀 테스트** | [`checklists/quality-gate.md`](./checklists/quality-gate.md), [`test/`](./test/) | 제출 전 자가 검증 체크리스트, `--strict` 내부 무결성 검증 및 무의존성 `npm test` 회귀 테스트 |
| **패키징 · 배포** | [`export/`](./export/README.md) | Skill(`SKILL.md`) · Plugin(`plugin.json`) 변환 및 링크·SSOT·구문 자동 검증 |

## 지원 에이전트 플랫폼

| 플랫폼 | 진입점 파일 | 역할 |
| :--- | :--- | :--- |
| **Codex / 표준 에이전트** | [`AGENTS.md`](./AGENTS.md) | 영문 단일 진실 공급원(SSOT) · 실행 프로토콜 및 분류 라우터 |
| **Claude Code** | [`CLAUDE.md`](./CLAUDE.md) | Claude Code 전용 진입점 (`@AGENTS.md` 참조) |
| **Antigravity / Gemini CLI** | [`GEMINI.md`](./GEMINI.md) | 중복 로딩 방지를 위한 경량 어댑터 |

## 관련 프로젝트

- [`mousepeek`](https://github.com/MouseCastle/mousepeek) — Tree-sitter AST 기반 경량 코드 인텔리전스 및 탐색 도구 (CLI + MCP)
- [`mouselens`](https://github.com/MouseCastle/mouselens) — C/C++, CUDA, Python 대상 IDE 인라인 CPU/GPU 성능 시각화 렌즈 (VS Code / Cursor + CLI)
- [`mousetrap`](https://github.com/MouseCastle/mousetrap) — 컴파일러·어셈블리·PTX·Roofline·프로파일러 증거 기반 CPU/GPU 병목 진단 및 최적화 검증 엔진 (CLI + MCP)

## 라이선스

이 프로젝트는 [MIT License](./LICENSE)를 따릅니다.
