// ============================================================================
// ⚙️ config/app_config.js — 한국어 따라말하기 튜터 중앙 설정
// ★ 유사도 기준, TTS 속도, 인식 타임아웃, 레슨 경로를 여기서 바로 조절하세요!
// ============================================================================

export const APP_CONFIG = {
  // 레슨 데이터 JSON 경로 (이 파일만 수정하면 문장 추가/난이도 조절 가능!)
  lessonsUrl: "./data/lessons.json",

  // 채점 기준 (공백·문장부호 무시, 글자 단위 유사도 %)
  scoring: {
    greatMin: 80, // 80% 이상: 아주 좋음 (Rất tốt)
    closeMin: 50, // 50~79%: 거의 맞음 (Gần đúng)
    passMin:  50, // 통과 기준 (50% 이상이면 다음 문장 추천 & 오늘 진행도 반영)
  },

  // 브라우저 내장 TTS (SpeechSynthesis, 무료)
  tts: {
    lang: "ko-KR",
    normalRate: 0.90, // 또박또박 기본 속도
    slowRate:   0.64, // 느리게 듣기 속도
    pitch:      1.0,
    volume:     1.0,
  },

  // 브라우저 내장 STT (Web Speech API SpeechRecognition, 무료)
  stt: {
    lang: "ko-KR",
    maxAlternatives: 3,    // 상위 후보 중 목표 문장과 가장 가까운 인식 채택
    listenTimeoutMs: 7500, // 무응답 시 자동 종료 시간 (ms)
  },

  // UI 표시 & 진행도 저장 (★ 음성 저장 0% — 오직 오늘 통과한 문장 ID만 로컬 저장)
  ui: {
    storageKey: "korean_tutor_daily_v1",
    noticeDurationMs: 4200,
  },

  // 담백한 1줄 피드백 문구 (베트남어 메인 + 한국어 보조)
  feedback: {
    great: {
      badgeVi: "Rất tốt!",
      badgeKo: "아주 좋음",
      commentVi: "Phát âm rất rõ ràng và tự nhiên. Tiếp tục nhé!",
      commentKo: "발음이 아주 정확해요. 다음 문장으로 넘어가 볼까요?",
    },
    close: {
      badgeVi: "Gần đúng rồi",
      badgeKo: "거의 맞음",
      commentVi: "Khá tốt rồi! Nghe lại một lần hoặc sang câu tiếp theo nhé.",
      commentKo: "거의 맞았어요. 한 번 더 연습하거나 다음 문장으로 가도 좋아요.",
    },
    retry: {
      badgeVi: "Thử lại nhé",
      badgeKo: "다시 한번",
      commentVi: "Hãy nghe chậm rồi nói theo từng chữ thật thoải mái nhé.",
      commentKo: "느리게 듣기로 한 번 듣고 천천히 다시 따라 말해 보세요.",
    },
  },
};
