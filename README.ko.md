# mousepad

[![CI](https://github.com/MouseCastle/mousepad/actions/workflows/ci.yml/badge.svg)](https://github.com/MouseCastle/mousepad/actions/workflows/ci.yml)

**AI 코딩 에이전트를 위한 구조화 문서 · 증분형 탐구 서적 · 무의존성 시각화 툴셋.**

[English](./README.md) | 한국어

Codex, Claude Code, Antigravity, Gemini CLI에서 일관된 논리 빌드업과 시각화 품질로 학습·기술 문서를 작성하기 위한 툴셋입니다.  
3대 축 작성 규칙, 조합형 챕터 패턴, 한/영 윤문 규칙, 의미 인코딩 SVG 프리미티브, HiDPI `<canvas>` 헬퍼, 오프라인 HTML/증분 서적 렌더러를 외부 의존성 0개로 제공합니다. [`mousepeek`](https://github.com/MouseCastle/mousepeek)(코드 탐색 툴셋)와 같은 영문 SSOT · 점진적 공개 · Skill/Plugin 패키징 구조를 따릅니다.

<p align="center">
  <img src="https://raw.githubusercontent.com/MouseCastle/MouseCastle/main/assets/mousepad-demo.gif?v=828eb44" alt="mousepad v0.3.0 Live Doc 핸드북, SVG-소스 연동, Ctrl/Cmd+K 검색, 인터랙티브 데이터플로우 시뮬레이터 데모" width="840"/>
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

- **Skill / Plugin으로 설치 (권장)**: `npm run export:skill`, `npm run export:antigravity`, `npm run export:claude`로 패키징해 설치하면 문서 작성 요청 시에만 온디맨드로 로드됩니다. 자세한 옵션은 [`export/README.md`](./export/README.md)를 참고하세요.
- **무의존성 즉시 실행**: 별도 `npm install` 없이 Node.js 18+ 내장 기능만으로 모든 렌더러·SVG 린터·테스트·익스포터가 동작합니다.

### Markdown → 오프라인 HTML / 증분 서적 변환

```bash
# 단일 문서 -> 독립 오프라인 HTML (한/영 UI 자동 감지 · 다언어 구문 강조 · 오프라인 수식 · 다크 동기화 SVG · 원문 MD 복사)
node tools/render/md-to-html.mjs path/to/overview.md --strict

# 증분 서적 폴더 -> 독립 HTML + 공유 nav.js (5계층 드래그 트리 · 읽음/헷갈림 필터) + llms.txt
node tools/render/md-to-html.mjs path/to/handbook-dir --strict

# UI 로케일 수동 지정 (기본값은 문서 언어 자동 감지)
node tools/render/md-to-html.mjs path/to/overview.md --lang en

# 코드 분석 문서: 원본 레포 대조 드리프트 검증(읽기 전용) 또는 빈 #ref-* 자동 발췌·줄번호 시프트 동기화
node tools/render/md-to-html.mjs path/to/handbook-dir --repo path/to/target-repo --strict
node tools/render/md-to-html.mjs path/to/handbook-dir --repo path/to/target-repo --sync-refs --strict
```

## 주요 기능

- **무의존성 오프라인 HTML & 증분 서적**: `ko`/`en` UI 자동 전환, 다언어 구문 강조(Python, JS/TS, C/C++, CUDA, Rust, Go, C#, GDScript, Bash, SQL), 오프라인 TeX 수식, 2단계 중첩 리스트, 원문 MD 복사, 공유 5계층 `nav.js`, `file:///` 오프라인 `search-index.js`(`Ctrl/⌘+K` 검색), 책 전체 `#term-*` 용어 상속, `demos/*.html` `[인터랙티브]` 자동 트리 인덱싱 및 `llms.txt` v2(`Dev-Loop`·`Contrast`·`Covers`·소스 역색인·통합 용어집).
- **기계적 품질 게이트 & 심볼 안전 `#ref-*` Sync (`v0.3.3`)**: `--strict`로 깨진 `#ref-*`/`#term-*`/SVG `data-ref`/상대 `.md` 링크, 미참조 정의, 다중 `flowPulse()`, `demos/*.html` CDN/테마/컨트롤 누락을 차단합니다. `--repo` + `--sync-refs`는 `#symbol`/유사도 기반 안전 재배치 시 유한 범위 멀티라인 선언 헤더까지 정규화해 정의 경계와 시그니처 호환성을 검증하며, 삭제된 오버로드의 오재배치와 유한 스캔 내 미확정 선언(`INCOMPLETE_DECLARATION`)의 불안전 재배치를 차단합니다(부분 코드 발췌의 슬라이딩 윈도우 추적은 유지). 또한 빈 인용·다중 일치 모호 심볼(`AMBIGUOUS_SYMBOL`)과 전면 재작성(`SEMANTIC_REWRITE_REQUIRED`)의 자동 덮어쓰기를 차단하고, `--changed`/`--git-diff`는 NUL 구분 `git diff -z`로 한글 및 앞뒤 공백 경로까지 동일하게 영향 챕터를 집계합니다.
- **능동 각인 레이어 (차분한 교과서 UX 유지)**: 순수 마크다운 `<details><summary>예측: ...</summary>` 블록을 예측 카드로 승격(`이해함`/`헷갈림` + 타임스탬프 `localStorage` 저장), 하단 3트랙 프롬프트 카드, 서적 탐색 모달 내 `복습 큐`(`헷갈림` → `미답변` → `7일+ 재확인`), 책 전체 `헷갈림 프롬프트 복사`, `진도 내보내기/가져오기 (.json)`를 제공합니다.
- **Live 시맨틱 SVG · Canvas 헬퍼 & 린터**: `svg-primitives.mjs`가 아키타입별 도형(`stageFrame`, `tensorSlab`, `tensorGrid`, `opNode`, `curvedFlow`, DAG 인과 파동 `flowWave`, `flowPulse`, `timelineTrack`, `memoryStrip`, 선형/로그 `axisFrame`, `braceSpan`, `treeDiagram`, `hatchFill`/`dotGridBg`)과 인라인 스텝·호버·`#ref-*` 코드 연동(`focusGroup({ step, tip, ref, highlight })`)을 CSS 변수 다크 동기화 및 자동 충돌 린터와 함께 제공합니다. `canvas-primitives.js`는 `bindMousepadTheme()`, `drawProbabilityBars()`, `drawVectorStrip()`을 내장합니다.

## 구성 요소

| 영역 | 경로 | 역할 |
| :--- | :--- | :--- |
| **핵심 프로토콜** | [`AGENTS.md`](./AGENTS.md), [`rules/00-core.md`](./rules/00-core.md) | 독자 수준 3층계 자동 추정, 논리적 빌드업, 정보 밀도 하한선, 예측/대조 각인, 증분형 서적 규약 |
| **분류별 규칙** | [`rules/categories/`](./rules/categories/) | 3대 축(SW: 코드 분석·라이브러리/언어 / 공학 / 일반 개념·창작) + 횡단 시각화 규칙 |
| **조합형 구성 패턴** | [`rules/patterns/`](./rules/patterns/) | 전개 아크(`A1–A5`), 강화 블록(`R1–R5`), 시각 아키타입(`V1–V6`) 및 분류별 패턴(`C1–C6`, `L1–L6`, `E1–E5`, `G1–G5`) |
| **언어별 윤문** | [`rules/language/`](./rules/language/) | 한국어([`ko.md`](./rules/language/ko.md)) · 영문([`en.md`](./rules/language/en.md)) 기술 문서 윤문 기준 |
| **시각화 · 렌더링 도구** | [`tools/`](./tools/) | 다크 동기화 비-박스 SVG + 린터(`tools/visual/svg-primitives.mjs`), HiDPI Canvas(`tools/visual/canvas-primitives.js`), 오프라인 HTML·서적 트리·`#ref-*` 동기화(`tools/render/`) |
| **품질 게이트 · 회귀 테스트** | [`checklists/quality-gate.md`](./checklists/quality-gate.md), [`test/`](./test/) | 제출 전 자가 검증 체크리스트, `--strict` 자동 검증 및 무의존성 `npm test` 회귀 테스트 |
| **패키징 · 배포** | [`export/`](./export/README.md) | Skill(`SKILL.md`) · Plugin(`plugin.json`) 변환 및 링크·SSOT·구문 자동 검증 |

## 지원 에이전트 플랫폼

| 플랫폼 | 진입점 파일 | 역할 |
| :--- | :--- | :--- |
| **Codex / 표준 에이전트** | [`AGENTS.md`](./AGENTS.md) | 영문 단일 진실 공급원(SSOT) · 실행 프로토콜 및 분류 라우터 |
| **Claude Code** | [`CLAUDE.md`](./CLAUDE.md) | Claude Code 전용 진입점 (`@AGENTS.md` 참조) |
| **Antigravity / Gemini CLI** | [`GEMINI.md`](./GEMINI.md) | 중복 로딩 방지를 위한 경량 어댑터 |

## 라이선스

이 프로젝트는 [MIT License](./LICENSE)를 따릅니다.
