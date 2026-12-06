// LearnTune – config: כל הספים במקום אחד (04 §7).
// חשוב: כל הערכים כאן הם **היוריסטיקה מנומקת שלא כוילה מחקרית** (01, ראש המסמך).
// אין פיילוט ואין נורמות אוכלוסייה. שינוי ערך כאן משנה את ההתנהגות בכל האפליקציה.
(function (root) {
  'use strict';
  var LT = root.LT = root.LT || {};

  LT.config = {
    schemaVersion: 1,

    // מבחן "מעל רמת ניחוש": בינומי חד-צדדי (01 §4)
    alpha: 0.05,

    // רמות תחום (01 §4): מתחיל < 60%, בדרך 60–84%, שולט ≥ 85%
    bands: { beginningMax: 0.60, masteredMin: 0.85 },

    // כלל עצירה (01 §3): 4 טעויות רצופות אחרי 4 פריטים לפחות
    stopRule: { consecutiveErrors: 4, minItems: 4 },

    // ניחוש מהיר (01 §3): < 500 מ"ש, או אותו מיקום ב-80% מהפריטים; ביטחון תחום נמוך מעל 20% (01 §4)
    // samePositionMinItems (P2): מתחת למספר תשובות כזה לא מסמנים "אותו מיקום" (היוריסטיקה: 01 לא מגדיר מינימום)
    rapid: { rtMs: 500, samePositionFrac: 0.8, domainLowFrac: 0.20, samePositionMinItems: 4 },

    // ביטחון תחום (01 §4): נמוך אם הושלמו < 75%; "גבוה יחסית" אם אותה רמה (±1) בסבב אימות
    domainConf: { minCompletedFrac: 0.75, verifyBandTolerance: 1 },

    // שער אותיות (01 §3, תחנה 1): LET-NAME + LET-SOUND מתחת ל-50% → מסלול יסודות
    letterGate: { maxFrac: 0.50 },

    // מסלול יסודות (01 §3, תחנה 1; P2-7): תחנה 4 מתקצרת ל-8 פריטי DEC-WORD, בלי DEC-SIGHT ובלי SPL-REC (פרשנות, ראו הערת P2 ב-assessment.js)
    foundations: { decWordItems: 8 },

    // MEM-DIGIT (01 §3, תחנה 6): מתחילים ב-3 ספרות, 2 ניסיונות לכל אורך. כל השאר היוריסטיקה (01 לא מגדיר):
    //   maxLen = האורך המרבי (נחתך למספר הספרות ב-digits, כי אין חזרות); practiceLen = אורך רצף התרגול.
    //   digits = הספרות שמהן נבנים הרצפים: 1–9 בלי אפס (אפס נשמע ונראה דומה ל"או").
    //   runLen = רצף של כל כך הרבה ספרות עוקבות עולות/יורדות (123, 987) נדחה. seqTries = כמה הגרלות לנסות לפני שמסתפקים ברצף הנוכחי.
    mem: { startLen: 3, maxLen: 9, trialsPerLen: 2, practiceLen: 2, digits: [1, 2, 3, 4, 5, 6, 7, 8, 9], runLen: 3, seqTries: 50 },

    // חוזקות/אתגרים יחסית לילד עצמו (01 §4): סטייה מממוצע התחומים שלו בנקודות אחוז, ומינימום תחומים להשוואה. היוריסטיקה
    relative: { marginPct: 10, minDomains: 3 },

    practiceItems: 2,          // פריטי תרגול לפני כל משימה (01 §3)
    backupReminderDays: 7,     // תזכורת גיבוי (02 §1.1)

    // דיבור (02 §3.2; F4): timeout לגיבוי אם onend לא נקרא
    speech: { rate: 0.9, voicesWaitMs: 3000, endTimeoutBaseMs: 1500, endTimeoutPerCharMs: 120 },

    // מסלולים (01 §1; 04 §0 I-1)
    tracks: {
      full: { rounds: 5, followup: true, extraRoundAllowed: true },
      short: { rounds: 3, followup: false }
    },

    // חלונות זמן (01 §5.2, §5.4)
    delayed: { minH: 18, maxH: 24 },
    followup: { minDays: 7, maxDays: 9, maxItemsPerPart: 25 },   // I-9

    // ניסוי V (01 §5.2)
    V: {
      candidates: 14, perMethod: 4, ctrl: 2, exposures: 3,
      retrievalTries: 2, retryGap: 2, maxSameOrderRun: 2,
      breakSec: 30, distractSec: 45, recallPartialCredit: 0.5, balanceTries: 200
    },

    // ניסוי D (01 §5.3)
    D: { families: 3, teachWords: 4, transferWords: 3, exposures: 3, requiresLetBand: 'onTheWay' },

    // אלגוריתם הביטחון (01 §6; 04 §0 I-1..I-5). הפרשים בנקודות אחוז (0..100)
    conf: {
      gate: { minRounds: 4, minRoundsShort: 3, minItemsPerMethod: 16 },
      taughtMinDiff: 15,
      medium: { minRounds: 5, minItems: 20, minAbsD: 15, ci: 0.90, minWinFrac: 0.8 },
      high: { minRounds: 6, minItems: 24, ci: 0.95, minWinFrac: 5 / 6 },
      ceilingPct: 90,
      // מינימום פריטי מעקב 7 ימים לכל שיטה, כדי שמעקב ייחשב "הושלם" (ביקורת P1, M2). היוריסטיקה
      followupMinItemsPerMethod: 12,
      sim: { draws: 20000, seed: 20261206 }
    },

    // חדר אימון (01 §7)
    practice: { sessionMin: 5, leitnerDays: [0, 1, 3, 7, 14] },

    // פרמטרי תצוגה של ה-UI (P2). אינם ספי מחקר ואינם משפיעים על ניקוד
    ui: {
      encourageMs: 450,         // כמה זמן מוצג "תודה! ממשיכים" אחרי תשובה במדידה (ms)
      childQEncourageMs: 350,   // הפסקה קצרה בין שאלות בשאלון הילד (ms)
      visualMsPerDigit: 1000,   // כמה זמן מוצגת כל ספרה ברצף חזותי של MEM-DIGIT כשאין קול (ms)
      parentTextMax: 600,       // אורך מרבי בתווים לשדה טקסט חופשי בשאלון הורה
      urlRevokeMs: 10000        // כמה זמן אחרי הורדת קובץ ייצוא משחררים את כתובת ה-Blob (ms)
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
