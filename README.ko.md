# MousePad

[![CI](https://github.com/MouseCastle/mousepad/actions/workflows/ci.yml/badge.svg)](https://github.com/MouseCastle/mousepad/actions/workflows/ci.yml)

**복잡한 개념을 직관적인 설명으로 바꾸세요.**

[English](./README.md) | 한국어

MousePad는 사람과 AI 에이전트(**Codex, Claude Code, Antigravity, Gemini CLI**)를 위한 범용 지식 저작 툴셋입니다. 수학·과학·역사·공학 등 다양한 주제를 독립적으로 읽히는 설명서, 서로 이어지는 학습 자료, 조합형 SVG 다이어그램, 인터랙티브 Canvas 시뮬레이션으로 작성하고 외부 의존성 없이 Markdown과 오프라인 HTML로 렌더링합니다.

[`mousepeek`](https://github.com/MouseCastle/mousepeek)과 같은 영문 SSOT · 점진적 공개 · Skill/Plugin 패키징 구조를 따릅니다.

<p align="center">
  <img src="https://raw.githubusercontent.com/MouseCastle/MouseCastle/main/assets/mousepad-demo.gif?v=828eb44" alt="MousePad 오프라인 핸드북, 다크 모드 연동 인터랙티브 SVG, Ctrl/Cmd+K 검색, 예측 카드 및 Canvas 시뮬레이터 데모" width="840"/>
</p>

> **위 화면에서 볼 수 있는 것:** MousePad로 만든 독립 오프라인 핸드북입니다. 다크 모드와 로컬 발췌 드로어에 연동되는 SVG 다이어그램, 서버 없이 `file:///`에서 바로 동작하는 `Ctrl/Cmd+K` 전체 검색, 펼쳐 보기 전 먼저 생각해 보는 예측 카드, 브라우저에서 직접 조작하는 Canvas 시뮬레이터가 함께 들어 있습니다.

---

## 한 줄로 체험해 보기 (Hello World)

Skill을 설치하거나 `AGENTS.md`를 불러온 뒤 아래 요청 한 줄만 입력하면, 그림과 오프라인 시뮬레이터가 포함된 설명 문서를 바로 받아 볼 수 있습니다.

```text
직관에 반하는 '몬티 홀 문제(Monty Hall Problem)'를 3초 만에 납득할 수 있게 그림과 시뮬레이터로 정리해 줘
```

*(아직 주제를 정하지 않은 상태에서 MousePad를 처음 불러왔을 때도 에이전트가 동작 확인을 겸해 이 예시 실행을 먼저 제안합니다.)*

---

## 빠른 시작

**Node.js 18+** 내장 기능만으로 동작합니다. 별도 `npm install`, 소스 저장소, 컴파일러, Git 이력이 필요하지 않습니다.

```bash
git clone https://github.com/MouseCastle/mousepad.git
cd mousepad

# 단일 Markdown 문서를 독립 오프라인 HTML로 변환
node tools/render/md-to-html.mjs path/to/overview.md --strict

# 여러 챕터가 모인 폴더를 오프라인 학습서로 변환
# (공유 nav.js, file:/// 지원 search-index.js, llms.txt 자동 생성)
node tools/render/md-to-html.mjs path/to/handbook-dir --strict

# 필요 시 UI 언어 직접 지정 (기본값은 문서 언어 자동 감지)
node tools/render/md-to-html.mjs path/to/overview.md --lang en
```

### 에이전트에 연결하기

- **Skill / Plugin으로 설치 (권장)**: `npm run export:skill`, `npm run export:antigravity`, `npm run export:claude`로 패키징하면 문서나 시각화 저작 요청이 들어왔을 때만 온디맨드로 로드됩니다. 설치 경로와 옵션은 [`export/README.md`](./export/README.md)에 정리되어 있습니다.
- **워크스페이스에서 바로 사용**: 에이전트가 [`AGENTS.md`](./AGENTS.md)(Codex), [`CLAUDE.md`](./CLAUDE.md)(Claude Code), [`GEMINI.md`](./GEMINI.md)(Antigravity / Gemini CLI)를 참조하도록 연결합니다.
- **회귀 테스트 (기여자용)**: `npm test`로 34개 테스트(수식·메타데이터 의미 보존, SVG/Canvas 헬퍼, `--strict` 내부 무결성 검증, `llms.txt` 핸드오프, 3종 SSOT 익스포터)를 실행합니다.

---

## 설명이 다음 문서로 이어지는 방식

MousePad의 모든 문서는 작성 시점의 이해·가정·추론을 담은 **독립 완결형 지식 스냅샷(Authored Knowledge Snapshot)** 입니다.

예를 들어 제동 거리 설명을 써 둔 뒤 사람 반응 시간까지 다루는 후속 문서를 추가하거나 학습서에 다음 장을 덧붙이고 싶을 때, 기존 장을 기계적으로 고쳐 쓰거나 외부 파일과 동기화할 필요가 없습니다.

폴더를 렌더링하면 HTML과 함께 `llms.txt`가 자동으로 만들어집니다.

- **앞선 맥락을 잃지 않고 이어 쓰기**: 클릭 가능한 챕터별 절 링크(`Sections`), 포함된 도식(`Figures`), 관련 문서(`Related`), 책 전체 `#term-*` 용어집, 그리고 선택적으로 적은 `Notation`·`Assumptions`·`Conclusion`·`Open Question`을 수식 원문과 결론 절 링크 그대로 노출합니다.
- **저자가 설명 방식을 직접 선택**: 모든 문서에 같은 템플릿이나 고정된 그림 개수를 강요하지 않습니다. 기하 SVG가 맞는지, 슬라이더가 달린 Canvas 시뮬레이션이 맞는지, 깔끔한 글이 나은지는 저자와 에이전트가 판단합니다.
- **외부 의존 없는 내부 무결성 검증**: `--strict`는 깨진 내부 링크, 누락된 `#term-*`/`#ref-*`, SVG 레이아웃 겹침, 오프라인 위반 데모만 검사합니다. 외부 저장소가 바뀌거나 사라졌다고 기존 문서가 무효화되지 않습니다.

---

## 조합해서 만들 수 있는 것

- **정적 SVG 다이어그램** (`tools/visual/svg-primitives.mjs`): 좌표축·함수 그래프·벡터·각도·영역 음영·다중 비교 패널·인과선이 연결된 타임라인·트리 등을 조합합니다. 다크 모드 CSS 변수 동기화와 자동 겹침 린터가 포함됩니다.
- **인터랙티브 Canvas 시뮬레이션** (`tools/visual/canvas-primitives.js`): 파라미터 슬라이더, 재생/일시정지/스텝 컨트롤, HiDPI 그래프를 `file:///` 오프라인 HTML 안에서 바로 실행합니다.
- **독립 오프라인 학습서** (`tools/render/md-to-html.mjs`): 한/영 UI 자동 전환, 오프라인 TeX 수식, 구문 강조, `Ctrl/Cmd+K` 전체 검색, 로컬 `localStorage` 기반 복습 큐(`.json` 내보내기/가져오기 지원)를 제공합니다.

---

## 더 읽어 보기

- [**기능 · 시각 프리미티브 · 아키텍처 상세 (`docs/capabilities-and-architecture.md`)**](./docs/capabilities-and-architecture.md) — 전체 SVG/Canvas 헬퍼 목록, `--strict` 검사 항목, 능동 복습 기능, 구성 요소 및 플랫폼 표
- [**Skill · Plugin 패키징 가이드 (`export/README.md`)**](./export/README.md) — Skill과 Plugin 번들 생성 및 무결성 검증 절차

---

## 관련 프로젝트

- [`mouselens`](https://github.com/MouseCastle/mouselens) — C/C++, CUDA, Python 대상 IDE 인라인 CPU/GPU 성능 시각화 렌즈 (VS Code / Cursor + CLI)
- [`mousetrap`](https://github.com/MouseCastle/mousetrap) — 컴파일러·어셈블리·PTX·Roofline·프로파일러 증거 기반 CPU/GPU 병목 진단 및 최적화 검증 엔진 (CLI + MCP)
- [`mousepeek`](https://github.com/MouseCastle/mousepeek) — Tree-sitter AST 기반 경량 코드 인텔리전스 및 탐색 도구 (CLI + MCP)

## 라이선스

이 프로젝트는 [MIT License](./LICENSE)를 따릅니다.
