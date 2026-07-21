# gptini-extension 계획

## 목적

ChatGPT(`chatgpt.com`)를 쓰는 동안 화면 위에 gptini 채팅창을 같이 띄워서, 친구와 gptini로 대화하면서 ChatGPT도 쓸 수 있게 하는 Chrome 확장.

## 방식 요약

- Manifest V3, **content script 오버레이** 방식 (Side Panel 아님)
  - 이유: "확장이 켜져 있으면 ChatGPT를 켤 때 무조건 우리 창이 보인다" + "채팅방이 실제로 보일지 토글" 요구사항이, 페이지 위에 얹히는 플로팅 패널 쪽과 더 맞음.
- 패널 내부는 `<iframe src="https://www.gptini.org/...">`. gptini 앱 소스를 확장에 번들링하지 않고 배포된 웹앱을 그대로 iframe으로 로드 — gptini 업데이트해도 확장 재배포 불필요, MV3 원격 코드 제약도 회피.
  - 주의: apex 도메인 `gptini.org`는 DNS가 안 잡혀서 `NXDOMAIN`(서버 IP 주소를 찾을 수 없음) 남. 반드시 `www.gptini.org`로 써야 함.
- ChatGPT DOM 파싱/스크래핑 없음. 그냥 위에 얹기만 하므로 OpenAI가 페이지 구조 바꿔도 거의 안 깨짐.

## 기능 1 — 투명도 조절 슬라이더

- 오버레이 컨테이너(iframe을 감싸는 wrapper div)에 `opacity` CSS 적용.
- 슬라이더 UI는 오버레이 상단 작은 컨트롤 바에 배치.
- 값은 `chrome.storage.sync`에 저장해서 다른 기기/탭에서도 유지.
- 참고: `backdrop-filter` 블러로 ChatGPT 화면이 비쳐 보이는 유리효과는 iframe 경계 때문에 불가능. 단순 알파 블렌딩(반투명)만 가능 — 이전 대화에서 확인됨.

## 기능 2 — 채팅방 표시 토글 버튼

- 오버레이 자체를 끄는 게 아니라, "해당 채팅방이 실제로 보일지"를 켜고 끄는 토글.
- 컨트롤 바의 토글 버튼 클릭 → 패널 `display: none` ↔ 복원.
- 상태는 세션 단위로만 유지할지, `chrome.storage`로 영구 유지할지는 구현 단계에서 결정 (기본은 영구 유지 쪽으로 시작).

## 기능 3 — 익스텐션에 맞는 로그인 방식

- gptini 프론트엔드(`frontend/src/stores/authStore.ts`) 확인 결과, 이미 **쿠키가 아니라 JWT(accessToken/refreshToken)를 localStorage에 저장**하는 방식 — 확장 연동에 유리한 구조.
- 문제: iframe이 `chatgpt.com` 안에 3rd-party로 임베드되면 Chrome의 storage partitioning 때문에, 사용자가 `gptini.org`를 직접 방문해서 로그인해둔 localStorage 토큰이 iframe 안에서는 안 보일 수 있음(파티션이 분리됨).
- 해결: **chrome.storage를 토큰 브리지로 사용**
  1. iframe 안에서 로그인 성공 → gptini가 `postMessage`로 content script에 accessToken/refreshToken 전달.
  2. content script가 이를 `chrome.storage.local`에 저장 (확장 전역 저장소라 파티셔닝 영향 없음, 모든 ChatGPT 탭에서 공유됨).
  3. 이후 새 탭에서 오버레이 iframe이 로드되면, content script가 `chrome.storage`에서 토큰을 읽어 iframe에 `postMessage`로 주입 → iframe이 `localStorage.setItem`으로 반영 → 재로그인 없이 바로 로그인 상태.
- gptini 프론트엔드 쪽에 최소한의 대응 필요: `postMessage`로 토큰 수신/발신하는 작은 브릿지 코드 추가 (extension 안에서 열렸을 때만 동작하도록 origin 체크).

## 기능 4 — ChatGPT 느낌의 색상/디자인 (완전 동일 X, 톤만 맞춤)

- 목표는 정확한 복제가 아니라 "이질감 없는 정도".
- content script가 ChatGPT 페이지에서 배경색/텍스트색 정도만 대략 추출해서 `postMessage`로 iframe에 전달 (다크/라이트 모드 여부 포함).
- gptini 쪽은 이 값을 받아 CSS 변수 몇 개(배경, 텍스트, 보더 정도)만 느슨하게 적용. 정교한 매핑은 하지 않음.
- ChatGPT가 스타일을 바꿔도 크게 깨지지 않도록 최소한의 값만 사용.

## 기능 5 — 크기/위치 조절 (구현 완료)

- CSS `resize: both`로 우측 하단 모서리 드래그 리사이즈.
- 컨트롤 바(토글 버튼/슬라이더 제외 영역)를 드래그 핸들로 써서 패널 전체 위치 이동.
- 크기(width/height)와 위치(left/top)는 `chrome.storage.sync`에 저장해서 다음 로드 때 복원.
- 숨김 상태일 때는 `min-height`를 0으로 풀어줘야 컨트롤 바만 남고 나머지가 완전히 접힘 (리사이즈 최소 높이값이 숨김 상태에도 적용되던 버그 수정됨).

## 폴더 구조 (초안)

```
gptini-extension/
  manifest.json
  src/
    content/
      content-script.js   # 오버레이 삽입, 슬라이더/토글 UI, 테마 추출, storage 연동
      overlay.css
    background/
      service-worker.js   # chrome.storage 토큰 read/write 중계
  icons/
  PLAN.md
```

- 별도 빌드 도구 없이 순수 JS/CSS로 시작 (필요해지면 나중에 Vite 등 도입 검토).

## 필요 권한 (manifest.json 초안)

- `content_scripts`: `https://chatgpt.com/*` (필요시 `https://chat.openai.com/*` 도 매치)
- `permissions`: `storage`
- iframe `src`: `https://www.gptini.org`

## 결정 보류 / 다음에 정할 것

- 토글 상태를 세션 단위 vs 영구 저장 중 최종 선택
- 오버레이 위치/크기 고정 vs 드래그·리사이즈 가능 여부
- 브라우저 액션 아이콘 클릭 시 동작(예: 오버레이 전체 on/off) 필요 여부
- Chrome Web Store 공개 배포 여부 (개인/친구용이면 unpacked 로드로 충분, 배포 시 이름/아이콘에서 OpenAI 사칭처럼 보이지 않게 주의)

## 마일스톤

1. manifest.json + content script로 고정 위치 iframe 오버레이 띄우기 (기능 없이 뼈대만)
2. 투명도 슬라이더 + 토글 버튼 UI 및 chrome.storage 연동
3. gptini 프론트엔드에 postMessage 인증 브릿지 추가, 토큰 chrome.storage 왕복 구현
4. ChatGPT 색상 추출 → postMessage → gptini 쪽 CSS 변수 적용
5. 실사용 테스트 (unpacked 로드) 후 다듬기
