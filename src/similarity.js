// ============================================================================
// 📏 src/similarity.js — 공백·문장부호 무시, 글자 단위 유사도(%) 채점 & 음절 비교
// ============================================================================

/**
 * 공백과 문장부호를 제거한 순수 한글/문자열 반환
 */
export function normalizeKorean(str) {
  return String(str || "")
    .normalize("NFC")
    .replace(/[\s.,!?~·…'"“”‘’()\[\]{}\-–—:;\/\\]/g, "")
    .toLowerCase();
}

/**
 * 표준 Levenshtein 편집 거리 (글자 단위)
 */
export function levenshteinDistance(a, b) {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,      // 삭제
        dp[i][j - 1] + 1,      // 삽입
        dp[i - 1][j - 1] + cost // 치환
      );
    }
  }
  return dp[m][n];
}

/**
 * 목표 문장과 인식 텍스트(단일 문자열 또는 후보 배열) 비교 -> 최고 유사도 결과 반환
 */
export function evaluateSpeech(targetText, spokenOrAlts, scoringConfig) {
  const targetClean = normalizeKorean(targetText);
  const candidates = Array.isArray(spokenOrAlts)
    ? spokenOrAlts.filter((s) => typeof s === "string" && s.trim().length > 0)
    : [String(spokenOrAlts || "")];

  if (!candidates.length || !targetClean) {
    return {
      score: 0,
      grade: "retry",
      passed: false,
      recognized: "",
      charDiff: buildCharDiff(targetText, ""),
    };
  }

  let bestScore = -1;
  let bestText = candidates[0];

  for (const cand of candidates) {
    const cleanCand = normalizeKorean(cand);
    const maxLen = Math.max(targetClean.length, cleanCand.length);
    const dist = levenshteinDistance(targetClean, cleanCand);
    const pct = maxLen === 0 ? 0 : Math.max(0, Math.round((1 - dist / maxLen) * 100));
    if (pct > bestScore) {
      bestScore = pct;
      bestText = cand.trim();
    }
  }

  const greatMin = scoringConfig?.greatMin ?? 80;
  const closeMin = scoringConfig?.closeMin ?? 50;
  const passMin = scoringConfig?.passMin ?? 50;

  let grade = "retry";
  if (bestScore >= greatMin) grade = "great";
  else if (bestScore >= closeMin) grade = "close";

  return {
    score: bestScore,
    grade,
    passed: bestScore >= passMin,
    recognized: bestText,
    charDiff: buildCharDiff(targetText, bestText),
  };
}

/**
 * 목표 문장의 각 글자가 인식 문장에 포함/일치하는지 담백하게 표시하기 위한 문자 배열 생성
 */
export function buildCharDiff(targetText, spokenText) {
  const spokenSet = new Set(normalizeKorean(spokenText).split(""));
  return Array.from(String(targetText || "")).map((ch) => {
    const clean = normalizeKorean(ch);
    if (!clean) return { ch, status: "space" };
    return { ch, status: spokenSet.has(clean) ? "hit" : "miss" };
  });
}
