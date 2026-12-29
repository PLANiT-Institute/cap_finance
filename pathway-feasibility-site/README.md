# 고로 철강사 전환 가능량 평가: 웹사이트

`pathway-feasibility/`의 계산 도구를 브라우저에서 쓰는 정적 사이트다. 네 회사(P·N·Q·R)의 결과를 보여 주고, 가정을 바꾸거나 회사 값을 직접 넣어 다시 계산한다. 설치나 빌드가 필요 없다. `index.html`을 브라우저로 열면 된다.

영어 사이트는 `pathway-feasibility/site/`에 있다. 도구 폴더에는 회사 이름이 들어가지 않도록 한글을 막는 검사가 있어서, 한국어 사이트는 옆 폴더에 따로 두었다.

## 파일

| 경로 | 내용 |
|---|---|
| `index.html` | 본문 |
| `assets/data.js` | 입력값. `../pathway-feasibility/data/`에서 만든다. 직접 고치지 않는다 |
| `assets/engine.js` | 계산식. `pfr/core.py`와 `pfr/report.py`를 옮겼다 |
| `assets/charts.js`, `assets/app.js`, `assets/style.css` | 그림, 화면 동작, 모양 |
| `assets/fonts/`, `build_font.py` | 글꼴과 그것을 만드는 코드 |
| `build_data.py` | `assets/data.js`를 만든다. `--check`를 붙이면 최신인지만 확인한다 |
| `tests/parity.mjs` | 네 회사 32,400조합 전부에서 Python 결과와 같은지 확인한다 |
| `tests/page.mjs` | 화면의 숫자가 계산과 같은지, 너비 320–1600픽셀에서 글자가 넘치거나 겹치지 않는지 확인한다 |
| `LOOPS.md` | 평가와 설명을 고친 20회 점검 기록 |

## 입력값이 바뀌었을 때

영어 사이트와 이 사이트는 입력값을 각자 담고 있으므로 함께 갱신한다.

    python build_data.py
    node tests/parity.mjs
    node tests/page.mjs
    cd ../pathway-feasibility
    python tools/build_site_data.py
    python -m unittest discover -s tests

`tests/page.mjs`에는 `playwright` 패키지와 Chromium이 필요하다. 나머지는 Python 3.8 이상과 Node.js 18 이상이면 된다.

`index.html`에 직접 적은 숫자는 첫 문단의 합계와 한계 항목의 두 값(다른 투자 16억, 82억 달러)이다. 입력값이 바뀌면 함께 고쳐야 하고, `tests/page.mjs`가 계산과 같은지 확인한다. 나머지 숫자는 화면을 열 때 계산한다.

## 이 사이트에서만 하는 계산

`engine.js`의 `relief`(조건을 하나 없앴을 때), `shortfall`(모자라는 돈), 그리고 TPI의 합친 벤치마크로 계산한 비교는 Python 도구와 논문에 없다. 화면에도 그렇게 적었다.

## 글꼴

`assets/fonts/PathwaySansKR.woff2`는 Pretendard에서 이 페이지에 쓰는 글자만 남긴 것이다. 문구에 새 글자가 들어가면 원본 가변 글꼴로 다시 만든다. 다른 서버에서 불러오는 파일은 없다.

    python build_font.py PretendardVariable.woff2
    python build_font.py --check

## 라이선스

저장소와 같은 GPL-3.0.
