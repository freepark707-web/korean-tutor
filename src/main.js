// ============================================================================
// 🇰🇷🇻🇳 src/main.js — 한국어 따라말하기 튜터 MVP 메인 컨트롤러
// - 100% 브라우저 내장 무료 (외부 API·서버·키·녹음 0%)
// - 모든 기준·속도·레슨은 config/app_config.js & data/lessons.json 에서 로드
// ============================================================================

import { APP_CONFIG } from "../config/app_config.js";
import { evaluateSpeech } from "./similarity.js";
import { FreeKoreanSpeech } from "./speech.js";

// file:// 직접 실행 또는 네트워크 끊김 시 크래시 방지용 최소 폴백
const OFFLINE_FALLBACK_LESSONS = [
  { id: "l01", level: 1, categoryKo: "인사", categoryVi: "Chào hỏi", ko: "안녕하세요", vi: "Xin chào", roman: "an-nyeong-ha-se-yo" },
  { id: "l02", level: 1, categoryKo: "인사", categoryVi: "Chào hỏi", ko: "감사합니다", vi: "Cảm ơn nhiều", roman: "gam-sa-ham-ni-da" },
  { id: "l03", level: 1, categoryKo: "가족·일상", categoryVi: "Gia đình", ko: "밥 먹었어요?", vi: "Ăn cơm chưa?", roman: "bap meo-geo-sseo-yo?" },
];

const speech = new FreeKoreanSpeech(APP_CONFIG);

const state = {
  allLessons: [],
  filteredLessons: [],
  levelFilter: "all", // "all" | "1" | "2"
  currentIndex: 0,
  completedToday: new Set(),
  lastResult: null,
  hasSpokenOnce: false,
};

// DOM refs
const elProgressText = document.getElementById("progress-text");
const elProgressFill = document.getElementById("progress-fill");
const elCategoryPill = document.getElementById("category-pill");
const elLevelPill = document.getElementById("level-pill");
const elSentenceKo = document.getElementById("sentence-ko");
const elSentenceRoman = document.getElementById("sentence-roman");
const elSentenceVi = document.getElementById("sentence-vi");
const elBtnListen = document.getElementById("btn-listen");
const elBtnSlow = document.getElementById("btn-slow");
const elBtnMic = document.getElementById("btn-mic");
const elMicLabel = document.getElementById("mic-label");
const elMicSub = document.getElementById("mic-sub");
const elInterimBox = document.getElementById("interim-box");
const elNoticeBox = document.getElementById("notice-box");
const elFeedbackCard = document.getElementById("feedback-card");
const elFbScore = document.getElementById("fb-score");
const elFbBadge = document.getElementById("fb-badge");
const elFbDiff = document.getElementById("fb-diff");
const elFbHeard = document.getElementById("fb-heard");
const elFbCommentVi = document.getElementById("fb-comment-vi");
const elFbCommentKo = document.getElementById("fb-comment-ko");
const elBtnRetry = document.getElementById("btn-retry");
const elBtnNextFb = document.getElementById("btn-next-fb");
const elBtnPrev = document.getElementById("btn-prev");
const elBtnNext = document.getElementById("btn-next");
const elBtnList = document.getElementById("btn-list");
const elListModal = document.getElementById("list-modal");
const elListBody = document.getElementById("list-body");
const elBtnCloseList = document.getElementById("btn-close-list");
const elPageCounter = document.getElementById("page-counter");

// ==================== 오늘 진행도 로컬 저장 (음성 저장 0% — 문장 ID만!) ====================
function getTodayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function loadDailyProgress() {
  try {
    const raw = localStorage.getItem(APP_CONFIG.ui.storageKey);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.date === getTodayKey() && Array.isArray(parsed.completed)) {
      state.completedToday = new Set(parsed.completed);
    }
  } catch (_) {}
}

function saveDailyProgress() {
  try {
    localStorage.setItem(
      APP_CONFIG.ui.storageKey,
      JSON.stringify({ date: getTodayKey(), completed: Array.from(state.completedToday) })
    );
  } catch (_) {}
}

// ==================== 안내 메시지 (과장 없이 담백하게) ====================
let noticeTimer = null;
function showNotice(viMsg, koMsg = "", persist = false) {
  elNoticeBox.innerHTML = koMsg
    ? `<div>${viMsg}</div><div class="notice-ko">${koMsg}</div>`
    : `<div>${viMsg}</div>`;
  elNoticeBox.classList.remove("hidden");
  clearTimeout(noticeTimer);
  if (!persist) {
    noticeTimer = setTimeout(() => elNoticeBox.classList.add("hidden"), APP_CONFIG.ui.noticeDurationMs);
  }
}

function hideNotice() {
  clearTimeout(noticeTimer);
  elNoticeBox.classList.add("hidden");
}

// ==================== 레슨 로드 & 필터 ====================
async function loadLessons() {
  try {
    const resp = await fetch(APP_CONFIG.lessonsUrl);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    const list = Array.isArray(data) ? data : data.lessons;
    if (Array.isArray(list) && list.length > 0) {
      state.allLessons = list;
      return;
    }
  } catch (_) {
    // 오프라인 / file:// 환경에서도 크래시 없이 기본 문장 로드
  }
  state.allLessons = OFFLINE_FALLBACK_LESSONS;
}

function applyLevelFilter(level) {
  state.levelFilter = level;
  state.filteredLessons =
    level === "all"
      ? [...state.allLessons]
      : state.allLessons.filter((item) => String(item.level) === String(level));
  if (!state.filteredLessons.length) state.filteredLessons = [...state.allLessons];
  state.currentIndex = 0;
  state.lastResult = null;

  document.querySelectorAll("[data-level-filter]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.levelFilter === String(level));
  });
  renderCurrentLesson();
}

function currentLesson() {
  return state.filteredLessons[state.currentIndex] || state.allLessons[0];
}

// ==================== 화면 렌더링 ====================
function renderProgress() {
  const total = state.allLessons.length || 1;
  const done = state.allLessons.filter((l) => state.completedToday.has(l.id)).length;
  elProgressText.textContent = `Hôm nay ${done} / ${total} · 오늘 ${done}/${total}`;
  elProgressFill.style.width = `${Math.min(100, Math.round((done / total) * 100))}%`;
}

function renderCurrentLesson() {
  const lesson = currentLesson();
  if (!lesson) return;

  speech.stopListening();
  speech.stopSpeaking();
  setMicIdleUI();
  elInterimBox.classList.add("hidden");
  elFeedbackCard.classList.add("hidden");
  state.lastResult = null;

  const isDone = state.completedToday.has(lesson.id);
  elCategoryPill.textContent = `${lesson.categoryVi} · ${lesson.categoryKo}`;
  elLevelPill.textContent = isDone
    ? `✓ Lv.${lesson.level}`
    : `Lv.${lesson.level}`;
  elLevelPill.classList.toggle("done", isDone);

  elSentenceKo.textContent = lesson.ko;
  elSentenceRoman.textContent = lesson.roman || "";
  elSentenceVi.textContent = lesson.vi;
  elPageCounter.textContent = `${state.currentIndex + 1} / ${state.filteredLessons.length}`;

  elBtnPrev.disabled = state.currentIndex <= 0;
  elBtnNext.disabled = state.currentIndex >= state.filteredLessons.length - 1;
  renderProgress();
}

function setMicListeningUI() {
  elBtnMic.classList.add("listening");
  elBtnMic.setAttribute("aria-pressed", "true");
  elMicLabel.textContent = "Đang nghe... · 듣고 있어요";
  elMicSub.textContent = "Nhấn lại để dừng · 누르면 멈춤";
}

function setMicIdleUI() {
  elBtnMic.classList.remove("listening");
  elBtnMic.setAttribute("aria-pressed", "false");
  elMicLabel.textContent = "Nhấn để nói · 따라 말하기";
  elMicSub.textContent = "Nói theo câu tiếng Hàn ở trên";
}

// ==================== TTS 재생 (사용자 클릭 후 동작) ====================
function playCurrentTts(slow = false) {
  const lesson = currentLesson();
  if (!lesson) return;
  hideNotice();

  const btn = slow ? elBtnSlow : elBtnListen;
  const res = speech.speakKorean(lesson.ko, {
    slow,
    onStart: () => btn.classList.add("speaking"),
    onEnd: () => btn.classList.remove("speaking"),
  });

  if (!res.ok) {
    showNotice(
      "Trình duyệt này chưa hỗ trợ đọc giọng nói.",
      "이 브라우저는 음성 출력을 지원하지 않습니다."
    );
  } else if (res.fallbackNotice) {
    showNotice(
      "Chưa có giọng tiếng Hàn trên máy, đang dùng giọng mặc định.",
      "기기에 한국어 음성이 없어 기본 음성으로 읽어드립니다."
    );
  }
}

// ==================== STT 결과 채점 & 담백한 피드백 표시 ====================
function handleRecognitionResult(alternatives) {
  const lesson = currentLesson();
  if (!lesson) return;

  const result = evaluateSpeech(lesson.ko, alternatives, APP_CONFIG.scoring);
  state.lastResult = result;
  state.hasSpokenOnce = true;

  if (result.passed) {
    state.completedToday.add(lesson.id);
    saveDailyProgress();
    renderProgress();
    elLevelPill.textContent = `✓ Lv.${lesson.level}`;
    elLevelPill.classList.add("done");
  }

  const fb = APP_CONFIG.feedback[result.grade] || APP_CONFIG.feedback.retry;

  elFeedbackCard.classList.remove("hidden", "grade-great", "grade-close", "grade-retry");
  elFeedbackCard.classList.add(`grade-${result.grade}`);

  elFbScore.textContent = `${result.score}%`;
  elFbBadge.textContent = `${fb.badgeVi} · ${fb.badgeKo}`;

  // 목표 문장 글자별 일치 표시 (담백한 색 강조)
  elFbDiff.innerHTML = result.charDiff
    .map((item) => {
      if (item.status === "space") return `<span class="diff-space">${escapeHtml(item.ch)}</span>`;
      return `<span class="diff-${item.status}">${escapeHtml(item.ch)}</span>`;
    })
    .join("");

  elFbHeard.textContent = result.recognized || "(인식된 내용 없음)";
  elFbCommentVi.textContent = fb.commentVi;
  elFbCommentKo.textContent = fb.commentKo;

  const hasNext = state.currentIndex < state.filteredLessons.length - 1;
  elBtnNextFb.classList.toggle("hidden", !hasNext);
  elBtnNextFb.classList.toggle("primary-emphasis", result.passed && hasNext);

  elInterimBox.classList.add("hidden");
  return result;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}

// ==================== 마이크 버튼 토글 ====================
function onMicClick() {
  if (speech.isListening) {
    speech.stopListening();
    setMicIdleUI();
    return;
  }

  if (!speech.isSttSupported()) {
    showNotice(
      "Trình duyệt này chưa hỗ trợ nhận diện giọng nói. Hãy mở bằng Chrome hoặc Safari nhé.",
      "이 브라우저는 음성 인식을 지원하지 않습니다. 크롬 또는 사파리에서 열어 주세요.",
      true
    );
    return;
  }

  hideNotice();
  elFeedbackCard.classList.add("hidden");
  elInterimBox.textContent = "...";
  elInterimBox.classList.remove("hidden");
  setMicListeningUI();

  speech.startListening({
    onInterim: (text) => {
      elInterimBox.textContent = text;
    },
    onResult: (alts) => {
      setMicIdleUI();
      handleRecognitionResult(alts);
    },
    onError: (errType) => {
      setMicIdleUI();
      elInterimBox.classList.add("hidden");
      if (errType === "permission_denied") {
        showNotice(
          "Chưa có quyền micro. Hãy cho phép Micro trong cài đặt trình duyệt rồi thử lại nhé.",
          "마이크 권한이 거부되었습니다. 브라우저 주소창/설정에서 마이크를 허용해 주세요.",
          true
        );
      } else if (errType === "network") {
        showNotice(
          "Không có kết nối mạng để nhận diện giọng nói. Kiểm tra Wi-Fi / 4G rồi thử lại nhé.",
          "네트워크 연결이 끊겨 음성 인식을 할 수 없습니다. 인터넷 연결을 확인해 주세요."
        );
      } else if (errType === "no_speech") {
        showNotice(
          "Chưa nghe rõ giọng nói. Hãy đưa điện thoại gần hơn và nói lại nhé.",
          "목소리가 잘 들리지 않았어요. 조금 더 가까이에서 다시 말해 보세요."
        );
      } else {
        showNotice(
          "Không thể nhận diện lúc này. Hãy nhấn micro và thử lại nhé.",
          "일시적으로 인식이 되지 않았어요. 마이크 버튼을 다시 눌러 주세요."
        );
      }
    },
    onEnd: (gotFinal) => {
      setMicIdleUI();
      if (!gotFinal) elInterimBox.classList.add("hidden");
    },
  });
}

// ==================== 문장 목록 모달 ====================
function openLessonList() {
  elListBody.innerHTML = "";
  state.filteredLessons.forEach((item, idx) => {
    const done = state.completedToday.has(item.id);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `lesson-row ${idx === state.currentIndex ? "current" : ""} ${done ? "done" : ""}`;
    btn.innerHTML = `
      <span class="row-num">${done ? "✓" : idx + 1}</span>
      <span class="row-text">
        <strong>${escapeHtml(item.ko)}</strong>
        <small>${escapeHtml(item.vi)}</small>
      </span>
      <span class="row-lv">Lv.${item.level}</span>
    `;
    btn.addEventListener("click", () => {
      state.currentIndex = idx;
      elListModal.classList.add("hidden");
      renderCurrentLesson();
    });
    elListBody.appendChild(btn);
  });
  elListModal.classList.remove("hidden");
}

function goPrev() {
  if (state.currentIndex > 0) {
    state.currentIndex -= 1;
    renderCurrentLesson();
  }
}

function goNext() {
  if (state.currentIndex < state.filteredLessons.length - 1) {
    state.currentIndex += 1;
    renderCurrentLesson();
  }
}

// ==================== 이벤트 바인딩 ====================
elBtnListen.addEventListener("click", () => playCurrentTts(false));
elBtnSlow.addEventListener("click", () => playCurrentTts(true));
elBtnMic.addEventListener("click", onMicClick);
elBtnRetry.addEventListener("click", onMicClick);
elBtnNextFb.addEventListener("click", goNext);
elBtnPrev.addEventListener("click", goPrev);
elBtnNext.addEventListener("click", goNext);
elBtnList.addEventListener("click", openLessonList);
elBtnCloseList.addEventListener("click", () => elListModal.classList.add("hidden"));
elListModal.addEventListener("click", (ev) => {
  if (ev.target === elListModal) elListModal.classList.add("hidden");
});

document.querySelectorAll("[data-level-filter]").forEach((btn) => {
  btn.addEventListener("click", () => applyLevelFilter(btn.dataset.levelFilter));
});

// 오프라인 상태 감지 (크래시 방지)
window.addEventListener("offline", () => {
  showNotice(
    "Đang ngoại tuyến — bạn vẫn có thể nghe lại câu mẫu, nhưng nhận diện giọng nói cần mạng.",
    "오프라인 상태입니다. 예문 듣기는 가능하지만 음성 인식에는 인터넷이 필요합니다."
  );
});

// 자동 QA 검증용 읽기/시뮬레이션 훅
window.__koreanTutor = {
  getState: () => ({
    totalLessons: state.allLessons.length,
    currentIndex: state.currentIndex,
    currentLesson: currentLesson(),
    completedToday: Array.from(state.completedToday),
    lastResult: state.lastResult,
    ttsSupported: speech.isTtsSupported(),
    sttSupported: speech.isSttSupported(),
  }),
  testRecognizedSpeech: (alts) => handleRecognitionResult(alts),
  testSpeak: (slow = false) => speech.speakKorean(currentLesson().ko, { slow }),
};

// 부팅! (자동 오디오/마이크 실행 금지 — 첫 사용자 클릭 대기!)
async function boot() {
  loadDailyProgress();
  await loadLessons();
  applyLevelFilter("all");
}

boot();
