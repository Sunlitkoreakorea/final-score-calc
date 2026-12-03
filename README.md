# 기말 점수 계산기

원점수 80(목표는 바꿀 수 있음)을 넘기려면 기말고사에서 몇 점이 필요한지 계산하는 정적 페이지.

**[바로 열기](https://sunlitkoreakorea.github.io/final-score-calc/)**

- 수업 검색(이름, 영문명, 선생님, 강좌번호, 블록, 초성) → 눌러서 내 수업에 추가
- 수업마다 중간고사 점수, 수행평가 항목별 점수(또는 `수행평가 만점` 스위치), 목표 원점수
- 기말 필요 점수 = (목표 − 중간 반영점 − 수행평가 합) ÷ 기말 반영비율 × 100, 0.1점 단위 올림
- 같은 이름의 수업이 여러 반이면 상세 화면에서 선생님(반)을 바꿀 수 있음
- 입력값은 이 브라우저의 localStorage(`final-score-calc:v1`)에만 저장

## 다른 KMLA 도구와 연동

모두 sunlitkoreakorea.github.io에 있어 같은 브라우저라면 저장값을 같이 읽는다.

| 가져오는 곳 | 저장 키 | 쓰는 것 |
|---|---|---|
| [졸업 학점](https://sunlitkoreakorea.github.io/grad-credits/) | `grad-credits/v1` | 이번 학기 수강신청 현황(CA 제외), 모듈로 반 고르기 |
| [시간표 생성기](https://sunlitkoreakorea.github.io/kmla-timetable/) | `timetable_app_state_v1` | 넣은 과목과 선생님 (졸업 학점이 없을 때, 또는 같은 이름의 반 고르기) |
| [기말고사 시간표](https://sunlitkoreakorea.github.io/final-exam-2026-2/) | `final-exam-2026-2/v1`, `data.js` | 고른 과목(위 둘이 없을 때), 시험 날짜와 교시 |

처음 열 때와 가져오는 곳의 과목이 바뀌었을 때 새로 생긴 과목만 넣는다. 직접 뺀 과목은 다시 넣지 않고, 목록 위 버튼으로 다시 가져올 수 있다. 이름 맞추기와 반 고르기는 `core.js`의 `gather`, 시험 찾기는 `examFor`.

## 수업 데이터 갱신

강의계획서 내보내기 파일(`courses_YYYY_N.xls`, 실제로는 HTML 표)을 받아서:

```
python tools/build_data.py "C:/Users/user/Downloads/courses_2026_2(3).xls"
```

`data.js`가 다시 만들어진다. 동아리(Non-credit) 강좌는 빠지고, 공동강의교사 칸의 이메일은 지워진다.
배포한 뒤 `data.js` 를 바꾸면 index.html 의 `data.js?v=N` 숫자도 올릴 것 (Pages 캐시 10분).
새 학기가 되면 시험 날짜를 읽는 `../final-exam-2026-2/data.js` 주소도 그 학기 시험표로 바꾼다.

## 확인

```
node test/core.test.js
```
