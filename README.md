# 단어 듣기 (saussure-vocab)

Google 시트에 정리한 영어 단어장을 불러와서, 카드로 넘기며 뜻을 확인하거나 자동 재생으로 들을 수 있는 웹앱입니다. 단어는 영어 음성으로, 뜻은 한국어 음성으로 읽어 줍니다. 서버 없이 브라우저만으로 돌아갑니다.

## 쓰는 법

1. Google 시트에서 **파일 → 공유 → 웹에 게시**를 엽니다.
2. 단어가 있는 시트(예: 어휘장)와 **쉼표로 구분된 값(.csv)** 을 고르고 **게시**를 누릅니다.
3. 나온 링크를 앱 첫 화면에 붙여 넣고 **불러오기**를 누릅니다.

링크와 단어 목록은 그 브라우저에만 저장되고, 다음에 열면 자동으로 다시 불러옵니다. CSV 파일을 직접 열 수도 있습니다.

다른 사람에게 내 단어장과 함께 앱을 보내려면 주소 뒤에 `?sheet=게시링크`를 붙여서 공유하면 됩니다. 링크는 URL 인코딩해서 붙입니다.

> 웹에 게시한 시트는 링크를 아는 누구나 볼 수 있습니다. 개인 정보가 든 시트는 게시하지 마십시오.

### 시트 형식

첫 줄의 열 이름으로 칸을 찾으므로 순서는 상관없습니다.

| 열 이름 | 내용 | 필수 |
|---|---|---|
| 어휘 (또는 단어, word) | 영어 단어 | ✓ |
| 뜻 (한글 뜻, meaning) | 뜻. 한국어와 영어가 섞여 있으면 둘 다 읽습니다. | ✓ |
| 상태 | 미점검, 관찰, 주의, 집중공략, 안정, 졸업 등. 앱에서 상태별로 골라 볼 수 있고, 처음에는 졸업을 숨깁니다. | |
| 품사 | n., v., vi., vt., adj. 등 | |
| 유의어, 반의어, 예문 | 카드 뒷면에 표시. 설정에서 켜면 뜻 다음에 유의어("유의어"라고 먼저 말한 뒤)와 예문도 읽습니다. | |

뜻 칸에 쓴 n., v., vi., vt., adj. 같은 품사 표시는 명사, 동사, 자동사, 타동사, 형용사처럼 한국어로 읽습니다. 예문은 문장마다 영어는 영어 음성으로, 한국어 번역은 한국어 음성으로 읽습니다.

열 이름이 없으면 A 단어, B 상태, D 품사, E 뜻, G 유의어, H 반의어, I 예문 순서로 읽습니다.

## 음성

설정(오른쪽 위)에서 고릅니다.

- **기기 음성** (기본): 브라우저와 운영체제에 들어 있는 음성입니다. 바로 쓸 수 있지만 품질은 기기마다 다릅니다. Microsoft Edge의 "Online (Natural)" 음성이나 Chrome의 "Google" 음성이 비교적 좋습니다.
- **내장 고품질**: [Supertonic 3](https://huggingface.co/Supertone/supertonic-3) 모델을 브라우저 안에서 [ONNX Runtime Web](https://onnxruntime.ai/)으로 돌립니다. 글자가 밖으로 나가지 않고 사용량 제한도 없습니다.
  - 처음 켤 때 약 150MB(int8 경량판)를 jsDelivr CDN에서 받고, 그 뒤로는 브라우저 저장소(Cache Storage)에 둔 것을 씁니다. 받은 파일은 SHA-256으로 검사합니다.
  - CDN에서 받지 못하면 Hugging Face의 공식 원본(약 400MB)에서 받습니다.
  - 목소리 10가지와 품질(빠름·보통·좋음)을 고를 수 있습니다. 느린 기기에서는 **빠름**을 권합니다.

음성 모델은 이 저장소에 들어 있지 않고 방문자 브라우저가 CDN에서 직접 받으므로, GitHub Pages 트래픽에는 거의 영향을 주지 않습니다.

## 파일 구성

```
index.html      앱 전체 (화면, CSV 불러오기, 카드·자동 재생, 기기 음성)
st/worker.js    내장 고품질 음성 (모델 내려받기·검사·합성, Web Worker)
```

외부에서 불러오는 것:

- 글꼴: Pretendard (한글), IBM Plex Sans·Sofia Sans Condensed (영문, Google Fonts)
- ONNX Runtime Web 1.31.1 (jsDelivr)
- Supertonic 3 int8 모델: npm `@3sln/donki-lle-voice-multi`, `-2`, `-3` 0.1.1 (jsDelivr), 대체 경로 Hugging Face `Supertone/supertonic-3`

## 로컬에서 실행

Web Worker를 쓰기 때문에 파일을 더블클릭해서 열면 내장 음성이 작동하지 않습니다. 폴더에서 간단한 서버를 띄웁니다.

```
python -m http.server 8000
```

그다음 http://localhost:8000 을 엽니다.

## 배포 (GitHub Pages)

저장소 **Settings → Pages**에서 Source를 **Deploy from a branch**, 브랜치를 `main`, 폴더를 `/ (root)`로 정하면 `https://saussure-transfer.github.io/saussure-vocab/` 에 올라갑니다.

## 라이선스

- Supertonic 3 모델: Supertone Inc., OpenRAIL-M. 예제 코드는 MIT
- ONNX Runtime Web: Microsoft, MIT
- Pretendard: SIL Open Font License 1.1
