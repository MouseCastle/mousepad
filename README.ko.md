# mousepad

**AI 코딩 에이전트를 위한 구조화 문서 · 증분형 탐구 서적 · 무의존성 시각화 툴셋.**

[English](./README.md) | 한국어

Codex, Claude Code, Antigravity, Gemini CLI에서 일관된 논리 빌드업과 시각화 품질로 학습·기술 문서를 작성하기 위한 툴셋입니다.  
3대 축 작성 규칙, 조합형 챕터 패턴, 한/영 윤문 규칙, 비-박스 설명형 SVG 프리미티브, 오프라인 HTML/증분 서적 렌더러를 외부 의존성 0개로 제공합니다. [`mousepeek`](https://github.com/MouseCastle/mousepeek)(코드 탐색 툴셋)와 같은 영문 SSOT · 점진적 공개 · Skill/Plugin 패키징 구조를 따릅니다.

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
# 단일 문서 -> 독립 오프라인 HTML (다언어 구문 강조 · 코드 복사 · 오프라인 수식 · 확대 SVG · 원문 MD 복사)
node tools/render/md-to-html.mjs path/to/overview.md

# 증분 서적 폴더 -> 독립 HTML + 공유 nav.js (최대 5계층 드래그 트리 · 읽음 추적 · 문서 성격 배지) + llms.txt
node tools/render/md-to-html.mjs path/to/handbook-dir
```

## 구성 요소

| 영역 | 경로 | 역할 |
| :--- | :--- | :--- |
| **핵심 프로토콜** | [`AGENTS.md`](./AGENTS.md), [`rules/00-core.md`](./rules/00-core.md) | 독자 수준 3층계 자동 추정, 논리적 빌드업, 정보 밀도 하한선, 증분형 서적 구성 규약 |
| **분류별 규칙** | [`rules/categories/`](./rules/categories/) | 3대 축(SW: 코드 분석·라이브러리/언어 / 공학 / 일반 개념·창작) + 횡단 시각화 규칙 |
| **조합형 구성 패턴** | [`rules/patterns/`](./rules/patterns/) | 전개 아크(`A1–A5`), 강화 블록(`R1–R5`), 시각 아키타입(`V1–V6`) 및 분류별 패턴(`C1–C5`, `L1–L6`, `E1–E5`, `G1–G5`) |
| **언어별 윤문** | [`rules/language/`](./rules/language/) | 한국어([`ko.md`](./rules/language/ko.md)) · 영문([`en.md`](./rules/language/en.md)) 기술 문서 윤문 기준 |
| **시각화 · 렌더링 도구** | [`tools/`](./tools/) | 비-박스 SVG + 자동 린터(`tools/visual/svg-primitives.mjs`), HiDPI Canvas(`tools/visual/canvas-primitives.js`), 모듈형 오프라인 HTML·서적 트리 렌더러(`tools/render/`) |
| **품질 게이트 · 회귀 테스트** | [`checklists/quality-gate.md`](./checklists/quality-gate.md), [`test/`](./test/) | 제출 전 자가 검증 체크리스트 및 무의존성 `npm test` 회귀 테스트 |
| **패키징 · 배포** | [`export/`](./export/README.md) | Skill(`SKILL.md`) · Plugin(`plugin.json`) 변환 및 링크·SSOT·구문 자동 검증 |

## 지원 에이전트 플랫폼

| 플랫폼 | 진입점 파일 | 역할 |
| :--- | :--- | :--- |
| **Codex / 표준 에이전트** | [`AGENTS.md`](./AGENTS.md) | 영문 단일 진실 공급원(SSOT) · 실행 프로토콜 및 분류 라우터 |
| **Claude Code** | [`CLAUDE.md`](./CLAUDE.md) | Claude Code 전용 진입점 (`@AGENTS.md` 참조) |
| **Antigravity / Gemini CLI** | [`GEMINI.md`](./GEMINI.md) | 중복 로딩 방지를 위한 경량 어댑터 |

## 라이선스

이 프로젝트는 [MIT License](./LICENSE)를 따릅니다.
