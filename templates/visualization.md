# [시각화 주제] 시각 자료

- **시각화 목적**: `<이 그림·시뮬레이션이 3초 안에 증명해야 하는 핵심 논점 한 문장>`
- **매체 선택 (`rules/categories/visualization.md` 4.1절 기준)**:
  - 정적 구조·경계·Shape 변환·정량 대비 → **설명형 SVG** (`tools/visual/svg-primitives.mjs` + `tools/render/md-to-html.mjs`)
  - 시간축 상태 누적·파라미터 What-If·실시간 Before/After 대비 → **동적 `<canvas>` HTML** (`tools/visual/canvas-primitives.js`)
- **시각 기준**: White-Base, 색약 배려 대비 축(파랑↔주황 + 명도/선 패턴/라벨), Light 기본 + Dark 토글

## 1. 핵심 결론

> 시각 자료를 보기 전에 독자가 붙잡아야 할 핵심 원리·결론을 1~2문장으로 제시합니다.

## 2. 메인 시각화

> **관전 포인트 (반드시 그림 바로 위 선배치)**: 독자가 어느 축·대비 영역·상태 변화에 시선을 두면 되는지 1~2문장으로 먼저 안내합니다.

<!-- 정적 설명형 도식인 경우: `./figs/<diagram>.svg`를 Markdown 이미지로 임베드합니다. -->

<!-- 동적 <canvas> 애니메이션 HTML인 경우:
  - 외부 CDN 0개 (단일 오프라인 HTML)
  - 수동 단계 제어(◀ 이전 / 다음 ▶ 또는 슬라이더) + 재생/일시정지 제공
  - Light/Dark 테마 전환 시 Canvas 팔레트(readPalette()) 즉시 재렌더링
-->

## 3. Before / After 및 핵심 비교

| 비교 축 | 기존 방식 (Before) | 개선 방식 (After) | 시각적으로 확인되는 차이 |
| :--- | :--- | :--- | :--- |
| 핵심 병목 · 구조 | | | |
| 비용 · 한계 조건 | | | |

<details>
<summary><strong>심화 · 전제 조건 및 경계 케이스</strong></summary>

시각화의 계산 전제, 축 스케일 기준, 표현이 달라지는 경계 조건을 정리합니다.

</details>
