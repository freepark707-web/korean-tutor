// ============================================================================
// 🎙️ src/speech.js — 100% 무료 브라우저 내장 TTS(SpeechSynthesis) & STT(SpeechRecognition)
// ★ 외부 API / 서버 / 키 0개 · 음성 녹음·저장·전송 0% (실시간 인식 후 즉시 폐기!)
// ============================================================================

export class FreeKoreanSpeech {
  constructor(config) {
    this.config = config;
    this.voices = [];
    this.hasKoreanVoice = false;
    this.recognition = null;
    this.isListening = false;
    this.listenTimer = null;

    this._initTtsVoices();
  }

  _initTtsVoices() {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const refresh = () => {
      try {
        this.voices = window.speechSynthesis.getVoices() || [];
        this.hasKoreanVoice = this.voices.some((v) =>
          (v.lang || "").toLowerCase().startsWith("ko")
        );
      } catch (_) {
        this.voices = [];
      }
    };
    refresh();
    window.speechSynthesis.onvoiceschanged = refresh;
  }

  isTtsSupported() {
    return typeof window !== "undefined" && "speechSynthesis" in window;
  }

  isSttSupported() {
    if (typeof window === "undefined") return false;
    return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  }

  _pickKoreanVoice() {
    const koList = this.voices.filter((v) => (v.lang || "").toLowerCase().startsWith("ko"));
    if (koList.length > 0) {
      // 자연스러운 Google/Microsoft/Apple 한국어 음성 우선 선택
      return (
        koList.find((v) => /google|sunhi|yuna|heami|sora/i.test(v.name || "")) ||
        koList[0]
      );
    }
    return this.voices[0] || null;
  }

  /**
   * 한국어 문장을 또박또박 읽어줌 (slow=true 시 느리게)
   * @returns {{ ok: boolean, fallbackNotice: boolean, voiceName: string }}
   */
  speakKorean(text, { slow = false, onStart = null, onEnd = null } = {}) {
    if (!this.isTtsSupported() || !text) {
      if (onEnd) onEnd();
      return { ok: false, fallbackNotice: true, voiceName: "" };
    }
    try {
      this.stopListening();
      window.speechSynthesis.cancel();

      const u = new SpeechSynthesisUtterance(String(text));
      u.lang = this.config.tts.lang || "ko-KR";
      u.rate = slow ? this.config.tts.slowRate : this.config.tts.normalRate;
      u.pitch = this.config.tts.pitch ?? 1.0;
      u.volume = this.config.tts.volume ?? 1.0;

      const voice = this._pickKoreanVoice();
      const usingKo = !!(voice && (voice.lang || "").toLowerCase().startsWith("ko"));
      if (voice) u.voice = voice;

      u.onstart = () => { if (onStart) onStart(); };
      u.onend = () => { if (onEnd) onEnd(); };
      u.onerror = () => { if (onEnd) onEnd(); };

      window.speechSynthesis.speak(u);
      return {
        ok: true,
        fallbackNotice: !usingKo && this.voices.length > 0,
        voiceName: voice ? `${voice.name} (${voice.lang})` : "default",
      };
    } catch (_) {
      if (onEnd) onEnd();
      return { ok: false, fallbackNotice: true, voiceName: "" };
    }
  }

  stopSpeaking() {
    if (this.isTtsSupported()) {
      try { window.speechSynthesis.cancel(); } catch (_) {}
    }
  }

  /**
   * 실시간 한국어 음성 인식 시작 (반드시 사용자 클릭 이벤트 안에서 호출!)
   */
  startListening({ onInterim, onResult, onError, onEnd }) {
    if (!this.isSttSupported()) {
      if (onError) onError("unsupported");
      return false;
    }

    this.stopSpeaking();
    this.stopListening();

    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const rec = new SR();
    rec.lang = this.config.stt.lang || "ko-KR";
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = this.config.stt.maxAlternatives || 3;

    let gotFinal = false;

    rec.onresult = (ev) => {
      let interimText = "";
      const finalAlts = [];
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        if (res.isFinal) {
          gotFinal = true;
          for (let j = 0; j < res.length; j++) {
            const t = (res[j].transcript || "").trim();
            if (t) finalAlts.push(t);
          }
        } else {
          interimText += res[0]?.transcript || "";
        }
      }
      if (interimText && onInterim) onInterim(interimText.trim());
      if (gotFinal && finalAlts.length > 0) {
        clearTimeout(this.listenTimer);
        if (onResult) onResult(finalAlts);
      }
    };

    rec.onerror = (ev) => {
      clearTimeout(this.listenTimer);
      this.isListening = false;
      const code = ev?.error || "unknown";
      if (code === "not-allowed" || code === "service-not-allowed") {
        if (onError) onError("permission_denied");
      } else if (code === "network") {
        if (onError) onError("network");
      } else if (code === "no-speech") {
        if (onError) onError("no_speech");
      } else if (code !== "aborted") {
        if (onError) onError("other");
      }
    };

    rec.onend = () => {
      clearTimeout(this.listenTimer);
      this.isListening = false;
      this.recognition = null;
      if (onEnd) onEnd(gotFinal);
    };

    this.recognition = rec;
    this.isListening = true;

    try {
      rec.start();
      this.listenTimer = setTimeout(() => {
        if (this.isListening) this.stopListening();
      }, this.config.stt.listenTimeoutMs || 7500);
      return true;
    } catch (_) {
      this.isListening = false;
      this.recognition = null;
      if (onError) onError("other");
      return false;
    }
  }

  stopListening() {
    clearTimeout(this.listenTimer);
    if (this.recognition) {
      try { this.recognition.stop(); } catch (_) {}
      this.recognition = null;
    }
    this.isListening = false;
  }
}
