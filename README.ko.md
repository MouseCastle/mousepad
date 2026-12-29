# MousePad

[![CI](https://github.com/MouseCastle/mousepad/actions/workflows/ci.yml/badge.svg)](https://github.com/MouseCastle/mousepad/actions/workflows/ci.yml)

**복잡한 개념을 그림과 실험으로 풀어내는 도구**

[English](./README.md) | 한국어

몬티 홀 문제에서 처음 고른 문을 바꾸면 당첨 확률이 높아진다고 합니다.

설명을 읽어도 선뜻 납득이 가지 않는다면,

직접 여러 번 선택해 보면 어떨까?

처음 고른 문을 그대로 두는 경우와 다른 문으로 바꾸는 경우를 나란히 그려 볼 수 있습니다. 같은 조건에서 두 전략을 여러 번 시험해 보면, 처음에 어떤 문을 골랐을 때 결과가 달라지는지도 살펴볼 수 있습니다.

MousePad는 이런 설명을 AI 에이전트와 함께 작성할 때 쓰는 도구입니다. 글과 그림을 한 문서에 담고, 직접 조건을 바꿔 볼 수 있는 예제도 함께 만들 수 있습니다.

<p align="center">
  <img src="https://raw.githubusercontent.com/MouseCastle/MouseCastle/main/assets/mousepad-demo.gif?v=828eb44" alt="MousePad 오프라인 핸드북, 다크 모드 연동 인터랙티브 SVG, Ctrl/Cmd+K 검색, 예측 카드 및 Canvas 시뮬레이터 데모" width="840"/>
</p>

> 위 화면은 MousePad로 만든 GPU 추론 학습서입니다. 그림으로 살펴본 내용을 브라우저에서 직접 실험해 볼 수 있습니다.

---

## 한 줄로 체험해 보기 (Hello World)

Skill을 설치하거나 `AGENTS.md`를 불러온 뒤 아래 예시 요청으로 동작을 확인해 볼 수 있습니다.

```text
몬티 홀 문제에서 진행자는 정답을 알고 항상 염소가 있는 다른 문을 열어 준 뒤 선택을 바꿀 기회를 준다고 가정해 줘. 처음 선택을 유지할 때와 바꿀 때를 그림으로 비교하고, 두 전략을 반복해서 시험할 수 있는 시뮬레이터도 만들어 줘.
```

*(아직 주제를 정하지 않은 상태에서 MousePad를 처음 불러왔을 때도 에이전트가 동작 확인을 겸해 이 예시 실행을 먼저 제안합니다.)*

---

## 빠른 시작

**Node.js 18+** 내장 기능만으로 동작합니다. 별도 `npm install`, 소스 저장소, 컴파일러, Git 이력이 필요하지 않습니다.

```bash
git clone https://github.com/MouseCastle/mousepad.git
cd mousepad

# 단일 Markdown 문서를 독립 오프라인 HTML로 변환
node tools/render/md-to-html.mjs path/to/topic-slug.md --strict

# 여러 챕터가 모인 폴더를 오프라인 학습서로 변환
# (demos/*.demo.js 자동 컴파일, 공유 nav.js, search-index.js, llms.txt 생성)
node tools/render/md-to-html.mjs path/to/handbook-dir --strict

# 단일 챕터(+ 연결 데모) 또는 전체 학습서를 1개의 오프라인 HTML 파일로 번들링
node tools/render/md-to-html.mjs path/to/topic-slug.md --bundle=page --strict
node tools/render/md-to-html.mjs path/to/handbook-dir --bundle=book --preload 1 --strict

# 필요 시 UI 언어 직접 지정 (`ko` / `en`) 또는 교육 완성도 점검 (`--pedagogy`)
node tools/render/md-to-html.mjs path/to/topic-slug.md --lang en --pedagogy
```

### 에이전트에 연결하기

- **Skill / Plugin으로 설치 (권장)**: `npm run export:skill`, `npm run export:antigravity`, `npm run export:claude`로 패키징하면 문서나 시각화 저작 요청이 들어왔을 때만 온디맨드로 로드됩니다. 설치 경로와 옵션은 [`export/README.md`](./export/README.md)에 정리되어 있습니다.
- **워크스페이스에서 바로 사용**: 에이전트가 [`AGENTS.md`](./AGENTS.md)(Codex), [`CLAUDE.md`](./CLAUDE.md)(Claude Code), [`GEMINI.md`](./GEMINI.md)(Antigravity / Gemini CLI)를 참조하도록 연결합니다.
- **회귀 테스트 (기여자용)**: `npm test`로 50개 테스트(수식·메타데이터 의미 보존, SVG/Canvas/3D 헬퍼, Demo Compiler, `--bundle=page|book` + `--preload`, `--strict`/`--pedagogy` 검증, `llms.txt` 분기 핸드오프, 3종 SSOT 익스포터)를 실행합니다.

---

## 설명이 다음 문서로 이어지는 방식

제동 거리를 주제로 학습서를 쓴다고 가정해 보겠습니다.

첫 장에서는 자전거의 속력이 두 배가 되면 제동 거리가 왜 네 배가 되는지 살펴봤습니다. 감속도는 일정하고, 거리는 브레이크를 잡는 순간부터 잰다고 가정했습니다.

그런데 위험을 알아차린 순간부터 거리를 잰다면 어떨까?

브레이크를 잡기 전까지 달린 거리도 더해야 합니다. 반응 시간이 같다면 이 구간의 거리는 속력에 비례하므로, 전체 정지 거리는 앞에서 구한 제동 거리와 다른 비율로 늘어납니다.

이 질문에서 다음 장을 시작할 수 있습니다.

앞 장에는 당시의 가정과 결론을 그대로 남겨 둡니다. 책 폴더를 HTML로 렌더링할 때 함께 생성되는 `llms.txt`에서 앞서 사용한 그림과 용어, 관련 절을 찾고, 필요한 유도 과정은 원문을 열어 확인할 수 있습니다.

---

## 조합해서 만들 수 있는 것

- **정적 SVG 다이어그램** (`tools/visual/svg-primitives.mjs`): 좌표축·함수 그래프·벡터·각도·영역 음영·비례 흐름 리본(`massFlow`)·순수 수학 3D 투영(`scene3D`)·다중 비교 패널·인과선이 연결된 타임라인·트리 등을 조합합니다. 다크 모드 CSS 변수 동기화와 자동 겹침 린터가 포함됩니다.
- **제로 보일러플레이트 인터랙티브 Canvas 데모** (`tools/render/demo-compiler.mjs` + `tools/visual/canvas-primitives.js`): 얇은 `demos/<slug>.demo.js` 시뮬레이터(2D 그래프, 3D 오빗 메시, 슬라이더, 재생 컨트롤)를 작성하면 100% 오프라인 `demos/<slug>.html`로 자동 컴파일됩니다.
- **독립 오프라인 학습서 및 단일 파일 번들** (`tools/render/md-to-html.mjs`): 한/영 UI 자동 전환, 오프라인 TeX 수식, 구문 강조, `Ctrl/Cmd+K` 전체 검색, 모바일 슬라이드 드로어, 원클릭 `다음 학습 이어가기`(`mousepad-handoff/1`) 프롬프트, `--bundle=page|book` 단일 파일 패키징을 제공합니다.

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
