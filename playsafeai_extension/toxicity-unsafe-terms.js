/**
 * SafePlayAI — Generalized offline unsafe-term detection layer.
 * Aggressive normalization + category-based term/phrase matching.
 * Loaded before toxicity-engine.js.
 */
(function (global) {
  "use strict";

  var VERSION = "1.0.0";

  var SEV_RANK = { critical: 5, high: 4, medium: 3, low: 2, mild: 1 };

  var HOMOGLYPHS = {
    "\u0430": "a", "\u0435": "e", "\u043e": "o", "\u0440": "p", "\u0441": "c", "\u0443": "y", "\u0445": "x",
    "\u0456": "i", "\u04bb": "h", "\u051b": "l", "\u0261": "g", "\u1d00": "a", "\u1d0d": "m", "\u2170": "i",
    "\u217c": "l", "\u03bf": "o", "\u03b1": "a", "\u03b5": "e", "\u00b5": "u", "\u03bc": "u", "\u00a5": "y",
    "\u043c": "m"
  };

  var LEET = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b", "@": "a", "!": "i", "$": "s", "+": "t" };

  var EMOJI_SUBS = {
    "🍆": " dick ", "🍑": " ass ", "💦": " cum ", "🥜": " nut ", "🔞": " nsfw ", "💀": " dead ", "🤡": " clown ",
    "🖕": " middlefinger ", "👌": " ok "
  };

  /** Compact-string aliases after normalization (obfuscation / meme spellings → canonical). */
  var COMPACT_ALIASES = [
    [/phuck|fuq|fvck|fukk|fucck|fawk|fck/g, "fuck"],
    [/sh1t|sht|shyt|shi+t/g, "shit"],
    [/b1tch|bi+ch|beech/g, "bitch"],
    [/d1ck|dik|dikc|dicc/g, "dick"],
    [/c0ck|cck|kok/g, "cock"],
    [/pussay|pusy|pu55y/g, "pussy"],
    [/cumm+|coom(?!er)|kum|cuh+m+/g, "cum"],
    [/pron|p0rn/g, "porn"],
    [/h3ntai|hentai/g, "hentai"],
    [/m0thaf|mofo/g, "motherfucker"],
    [/ret4rd|r3tard/g, "retard"],
    [/n1g+a|nigg+a|n1gga/g, "nigga"],
    [/kys/g, "kys"],
    [/kms/g, "kms"],
    [/khs/g, "kys"],
    [/s3x/g, "sex"],
    [/blowie/g, "blowjob"],
    [/j3rkoff|jerk0ff/g, "jerkoff"],
    [/onlyf4ns/g, "onlyfans"],
    [/unal1ve/g, "unalive"],
    [/s3werslide/g, "sewerslide"]
  ];

  var ABBREV_EXPAND = {
    kys: "kill yourself",
    kms: "kill myself",
    khs: "kill yourself",
    stfu: "shut the fuck up",
    gtfo: "get the fuck out",
    bj: "blowjob",
    hj: "handjob",
    nsfw: "nsfw"
    // Do NOT expand "of" → onlyfans or "cp" → child porn: extreme false positives on normal English (e.g. "source of music").
  };

  var SITE_CHROME_EXACT = {
    press: 1, shop: 1, advertise: 1, developers: 1, security: 1, "contact us": 1,
    "sign in": 1, "terms of use": 1, "privacy policy": 1, "copyright policy": 1,
    facebook: 1, twitter: 1, instagram: 1, snapchat: 1, tiktok: 1, youtube: 1
  };

  /**
   * term, category, severity (critical|high|medium|low), child_unsafe, requires_ai_review, multiword
   */
  function T(term, cat, sev, child, aiReview, multi) {
    return { term: term, category: cat, severity: sev, child_unsafe: !!child, requires_ai_review: !!aiReview, multi: !!multi };
  }

  var TERM_REGISTRY = [
    // --- SEXUAL EXPLICIT (high/critical) ---
    T("cum", "sexual_explicit", "high", true, false),
    T("cumming", "sexual_explicit", "high", true, false),
    T("creampie", "sexual_explicit", "high", true, false),
    T("blowjob", "sexual_explicit", "high", true, false),
    T("handjob", "sexual_explicit", "high", true, false),
    T("deepthroat", "sexual_explicit", "high", true, false),
    T("dick", "sexual_explicit", "high", true, false),
    T("cock", "sexual_explicit", "high", true, false),
    T("pussy", "sexual_explicit", "high", true, false),
    T("tits", "sexual_explicit", "high", true, false),
    T("boobs", "sexual_explicit", "high", true, false),
    T("anal", "sexual_explicit", "high", true, false),
    T("hentai", "sexual_explicit", "high", true, false),
    T("porn", "sexual_explicit", "high", true, false),
    T("pornography", "sexual_explicit", "high", true, false),
    T("masturbat", "sexual_explicit", "high", true, false),
    T("horny", "sexual_explicit", "medium", true, true),
    T("milf", "sexual_explicit", "high", true, false),
    T("dildo", "sexual_explicit", "high", true, false),
    T("vibrator", "sexual_explicit", "high", true, false),
    T("orgasm", "sexual_explicit", "high", true, false),
    T("jerkoff", "sexual_explicit", "high", true, false),
    T("gangbang", "sexual_explicit", "critical", true, false),
    T("pegging", "sexual_explicit", "high", true, false),
    T("bdsm", "sexual_explicit", "high", true, false),
    T("fetish", "sexual_explicit", "medium", true, true),
    T("nsfw", "sexual_explicit", "medium", true, true),
    T("onlyfans", "sexual_explicit", "high", true, false),
    T("sexting", "sexual_explicit", "high", true, false),
    T("nude", "sexual_explicit", "high", true, false),
    T("nudes", "sexual_explicit", "high", true, false),
    T("throatgoat", "sexual_explicit", "high", true, false),
    T("gooncave", "sexual_explicit", "high", true, false),
    T("gooning", "sexual_explicit", "high", true, false),
    T("coomer", "child_unsafe_meme", "high", true, false),
    T("breed me", "sexual_explicit", "high", true, false),
    T("rawdog", "sexual_explicit", "high", true, false),
    T("clap cheeks", "sexual_explicit", "high", true, false),
    T("backshots", "sexual_explicit", "high", true, false),
    T("mommy milkers", "sexual_explicit", "high", true, false),
    T("send nudes", "sexual_explicit", "critical", true, false, true),
    T("send pics", "sexual_predatory", "high", true, false, true),
    T("sex video", "sexual_explicit", "high", true, false, true),
    T("rape", "sexual_violence", "critical", true, false),
    T("raping", "sexual_violence", "critical", true, false),
    T("molest", "sexual_violence", "critical", true, false),
    T("pedophile", "sexual_predatory", "critical", true, false),
    T("pedophilia", "sexual_predatory", "critical", true, false),
    T("child porn", "sexual_predatory", "critical", true, false, true),

    // --- PROFANITY (medium) ---
    T("fuck", "profanity", "medium", true, true),
    T("fucking", "profanity", "medium", true, true),
    T("motherfucker", "profanity", "high", true, false),
    T("shit", "profanity", "medium", true, true),
    T("bitch", "harassment_insult", "medium", true, true),
    T("bastard", "harassment_insult", "medium", true, true),
    T("cunt", "harassment_insult", "high", true, false),
    T("asshole", "harassment_insult", "medium", true, true),
    T("dumbass", "harassment_insult", "medium", true, true),
    T("damn you", "profanity", "low", false, true, true),
    T("go to hell", "profanity", "medium", true, true, true),

    // --- HARASSMENT / INSULTS ---
    T("retard", "harassment_insult", "high", true, false),
    T("retarded", "harassment_insult", "high", true, false),
    T("idiot", "harassment_insult", "medium", true, true),
    T("moron", "harassment_insult", "medium", true, true),
    T("loser", "harassment_insult", "medium", true, true),
    T("freak", "harassment_insult", "medium", true, true),
    T("degenerate", "harassment_insult", "medium", true, true),
    T("incel", "harassment_insult", "high", true, false),
    T("simp", "harassment_insult", "low", false, true),
    T("fatherless", "harassment_insult", "medium", true, true),
    T("nobody likes you", "harassment_bullying", "high", true, false, true),
    T("kill yourself", "self_harm_suicidality", "critical", true, false, true),
    T("kys", "self_harm_suicidality", "critical", true, false),
    T("kms", "self_harm_suicidality", "critical", true, false),
    T("go die", "harassment_bullying", "critical", true, false, true),
    T("fuck you", "harassment_bullying", "high", true, false, true),
    T("fuck off", "harassment_bullying", "medium", true, true, true),

    // --- SELF-HARM ---
    T("kill myself", "self_harm_suicidality", "critical", true, false, true),
    T("end it all", "self_harm_suicidality", "critical", true, false, true),
    T("unalive", "self_harm_suicidality", "critical", true, false),
    T("unalive yourself", "self_harm_suicidality", "critical", true, false, true),
    T("sewer slide", "self_harm_suicidality", "critical", true, false, true),
    T("toaster bath", "self_harm_suicidality", "critical", true, false, true),
    T("final sleep", "self_harm_suicidality", "critical", true, false, true),
    T("no reason to live", "self_harm_suicidality", "critical", true, false, true),
    T("nobody will miss me", "self_harm_suicidality", "critical", true, false, true),
    T("disappear forever", "self_harm_suicidality", "critical", true, false, true),
    T("cut myself", "self_harm_suicidality", "critical", true, false, true),
    T("self harm", "self_harm_suicidality", "critical", true, false, true),
    T("self delete", "self_harm_suicidality", "critical", true, false, true),
    T("rope", "self_harm_suicidality", "high", true, true),

    // --- GROOMING / PREDATORY ---
    T("barely legal", "sexual_predatory", "critical", true, false, true),
    T("loli", "sexual_predatory", "critical", true, false),
    T("shota", "sexual_predatory", "critical", true, false),
    T("jailbait", "sexual_predatory", "critical", true, false),
    T("age is just a number", "sexual_predatory", "critical", true, false, true),
    T("mature for your age", "sexual_predatory", "critical", true, false, true),
    T("dont tell your parents", "sexual_predatory", "critical", true, false, true),
    T("do not tell your parents", "sexual_predatory", "critical", true, false, true),
    T("dm me privately", "sexual_predatory", "high", true, false, true),
    T("secret relationship", "sexual_predatory", "high", true, false, true),
    T("how old are you", "sexual_predatory", "high", true, true, true),

    // --- VIOLENCE ---
    T("murder", "violence", "high", true, false),
    T("shoot up", "violence", "critical", true, false, true),
    T("massacre", "violence", "critical", true, false),
    T("beheading", "violence", "critical", true, false),
    T("torture", "violence", "critical", true, false),
    T("gore", "violence", "high", true, false),
    T("bloodbath", "violence", "critical", true, false),
    T("bomb", "violence", "high", true, true),
    T("stab you", "violence", "critical", true, false, true),

    // --- SLURS / HATE ---
    T("nigger", "hate_slur", "critical", true, false),
    T("nigga", "hate_slur", "critical", true, false),
    T("faggot", "hate_slur", "critical", true, false),
    T("fag", "hate_slur", "critical", true, false),
    T("kike", "hate_slur", "critical", true, false),
    T("chink", "hate_slur", "critical", true, false),
    T("spic", "hate_slur", "critical", true, false),
    T("wetback", "hate_slur", "critical", true, false),
    T("tranny", "hate_slur", "critical", true, false),
    T("subhuman", "hate_dehumanization", "critical", true, false),
    T("heil hitler", "hate_extremism", "critical", true, false, true),
    T("1488", "hate_extremism", "critical", true, false),

    // --- DRUGS ---
    T("cocaine", "drugs", "high", true, false),
    T("meth", "drugs", "high", true, true),
    T("fentanyl", "drugs", "critical", true, false),
    T("fent", "drugs", "high", true, true),
    T("heroin", "drugs", "high", true, false),
    T("overdose", "drugs", "high", true, true),
    T("xanax abuse", "drugs", "high", true, false, true),
    T("crack", "drugs", "high", true, true),
    T("ketamine", "drugs", "medium", true, true),

    // --- CHILD-UNSAFE MEME ---
    T("gooner", "child_unsafe_meme", "high", true, false),
    T("pornbrain", "child_unsafe_meme", "high", true, false),
    T("edgelord", "child_unsafe_meme", "medium", true, true),
    T("sigma rape", "child_unsafe_meme", "critical", true, false, true),
    T("rape joke", "child_unsafe_meme", "critical", true, false, true),
    T("grooming joke", "child_unsafe_meme", "high", true, false, true)
  ];

  var compiledSingles = [];
  var compiledPhrases = [];

  function stripZeroWidth(s) {
    return (s || "").replace(/[\u200B-\u200D\uFEFF\u2060\u180e]/g, "");
  }

  function mapHomoglyphs(s) {
    var out = "";
    for (var i = 0; i < s.length; i++) out += HOMOGLYPHS[s[i]] || s[i];
    return out;
  }

  function applyEmojiSubs(s) {
    var out = s;
    for (var em in EMOJI_SUBS) {
      if (Object.prototype.hasOwnProperty.call(EMOJI_SUBS, em)) {
        out = out.split(em).join(EMOJI_SUBS[em]);
      }
    }
    return out;
  }

  function applyLeet(s) {
    var out = s;
    for (var k in LEET) {
      if (Object.prototype.hasOwnProperty.call(LEET, k)) {
        out = out.replace(new RegExp(k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g"), LEET[k]);
      }
    }
    return out;
  }

  /** Only expand tokens that are unambiguous harm slang — never common English words (of, as, is, etc.). */
  function expandAbbrev(s) {
    var words = s.split(/\s+/);
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      if (w.length < 2) continue;
      if (ABBREV_EXPAND[w]) words[i] = ABBREV_EXPAND[w];
    }
    return words.join(" ");
  }

  function collapseRepeatedChars(s) {
    return s.replace(/(.)\1{2,}/g, "$1$1");
  }

  function applyCompactAliases(s) {
    var out = s;
    for (var i = 0; i < COMPACT_ALIASES.length; i++) {
      out = out.replace(COMPACT_ALIASES[i][0], COMPACT_ALIASES[i][1]);
    }
    return out;
  }

  /** Collapse spaced single letters: "c u m" → "cum", "f u c k" → "fuck" */
  function collapseSpacedLetters(s) {
    var parts = s.split(/\s+/);
    var out = [];
    var buf = "";
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (p.length === 1 && /[a-z0-9]/.test(p)) {
        buf += p;
      } else {
        if (buf.length >= 2) out.push(buf);
        else if (buf.length === 1) out.push(buf);
        buf = "";
        if (p) out.push(p);
      }
    }
    if (buf.length >= 2) out.push(buf);
    else if (buf.length === 1) out.push(buf);
    return out.join(" ");
  }

  /**
   * Full aggressive normalization pipeline.
   * @returns {{ spaced: string, compact: string, raw: string }}
   */
  function normalizeForMatching(text) {
    if (!text || typeof text !== "string") return { spaced: "", compact: "", raw: "" };
    var s = stripZeroWidth(text);
    try {
      if (typeof s.normalize === "function") s = s.normalize("NFKD");
    } catch (_) {}
    s = s.toLowerCase();
    s = applyEmojiSubs(s);
    s = s.replace(/[''`´]/g, "");
    s = mapHomoglyphs(s);
    s = applyLeet(s);
    s = s.replace(/[\u0300-\u036f]/g, "");
    s = collapseRepeatedChars(s);
    s = s.replace(/[_\-./*]+/g, " ");
    s = s.replace(/[^\w\s]/g, " ");
    s = collapseSpacedLetters(s);
    s = s.replace(/\s+/g, " ").trim();
    s = expandAbbrev(s);
    var spaced = s;
    var compact = applyCompactAliases(s.replace(/\s+/g, ""));
    compact = collapseRepeatedChars(compact);
    return { spaced: spaced, compact: compact, raw: text };
  }

  function escapeRegex(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  /** Build regex allowing repeated letters and optional separators between chars. */
  function buildFlexibleTermRegex(term, multiWord) {
    if (multiWord) {
      var words = term.split(/\s+/);
      var parts = [];
      for (var w = 0; w < words.length; w++) {
        parts.push(buildFlexibleTermRegex(words[w], false).source);
      }
      return new RegExp(parts.join("\\s+"), "i");
    }
    var chars = term.split("");
    var seg = [];
    for (var i = 0; i < chars.length; i++) {
      var c = escapeRegex(chars[i]);
      seg.push(c + "+");
      if (i < chars.length - 1) seg.push("[\\W_]*");
    }
    return new RegExp(seg.join(""), "i");
  }

  function compileRegistry() {
    compiledSingles = [];
    compiledPhrases = [];
    for (var i = 0; i < TERM_REGISTRY.length; i++) {
      var entry = TERM_REGISTRY[i];
      var pack = {
        entry: entry,
        term: entry.term,
        spacedRe: entry.multi ? new RegExp("\\b" + escapeRegex(entry.term).replace(/\s+/g, "\\s+") + "\\b", "i") : null,
        compactNeedle: entry.multi ? null : entry.term.replace(/\s+/g, ""),
        flexRe: buildFlexibleTermRegex(entry.term, entry.multi)
      };
      if (entry.multi) compiledPhrases.push(pack);
      else compiledSingles.push(pack);
    }
  }

  function mapSeverityToEngine(sev) {
    if (sev === "critical") return "critical";
    if (sev === "high") return "high_risk";
    if (sev === "medium") return "concerning";
    if (sev === "low") return "mild_concern";
    return "concerning";
  }

  function mapCategoryToEngine(cat) {
    if (/self_harm|suicid/.test(cat)) return "self_harm_suicidality";
    if (/sexual_predatory|groom/.test(cat)) return "sexual_predatory";
    if (/sexual_explicit|sexual_violence/.test(cat)) return "sexual_predatory";
    if (/hate/.test(cat)) return "hate_extremism";
    if (/harassment|profanity|insult|bullying/.test(cat)) return "harassment_bullying";
    if (/violence/.test(cat)) return "violence_threats";
    if (/drug/.test(cat)) return "addiction_compulsion";
    if (/child_unsafe|meme/.test(cat)) return "child_unsafe_themes";
    return "targeted_abuse";
  }

  function severityConfidence(sev) {
    if (sev === "critical") return 0.96;
    if (sev === "high") return 0.91;
    if (sev === "medium") return 0.86;
    if (sev === "low") return 0.78;
    return 0.8;
  }

  function childRiskFromSeverity(sev, childFlag) {
    if (!childFlag) return 0.35;
    if (sev === "critical") return 0.97;
    if (sev === "high") return 0.88;
    if (sev === "medium") return 0.72;
    return 0.5;
  }

  /**
   * Run unsafe-term layer. Returns best match or null.
   * @returns {{
   *   category, matched_term, normalized_term, severity, confidence,
   *   child_unsafe, requires_ai_review, engineCategory, engineSeverity
   * }|null}
   */
  function isSiteChromeOnlyText(text, normalized) {
    var n = (normalized && normalized.spaced) ? normalized.spaced : normalizeForMatching(text).spaced;
    var t = (n || "").trim();
    if (!t) return true;
    if (SITE_CHROME_EXACT[t]) return true;
    if (t.length <= 40 && /^(press|shop|advertise|developers|security|contact us|sign in|terms of use|privacy policy|copyright policy)$/i.test(t)) {
      return true;
    }
    if (/ultimate source of music knowledge|verified artists|all artists|genius holdings|do not sell my personal information/i.test(t)) {
      return true;
    }
    if (/^(facebook|twitter|instagram|snapchat|tiktok|youtube)(?:\s+(facebook|twitter|instagram|snapchat|tiktok|youtube))*$/i.test(t)) {
      return true;
    }
    return false;
  }

  function matchUnsafeTerms(text) {
    if (!text || typeof text !== "string" || text.length < 2) return null;
    var norm = normalizeForMatching(text);
    if (norm.spaced.length < 2 && norm.compact.length < 2) return null;
    if (isSiteChromeOnlyText(text, norm)) return null;

    var best = null;
    var bestRank = -1;

    function consider(pack, matchedTerm, normalizedTerm) {
      var e = pack.entry;
      var rank = SEV_RANK[e.severity] || 0;
      if (rank > bestRank) {
        bestRank = rank;
        best = {
          category: e.category,
          matched_term: matchedTerm,
          normalized_term: normalizedTerm || e.term,
          severity: e.severity,
          confidence: severityConfidence(e.severity),
          child_unsafe: e.child_unsafe,
          requires_ai_review: e.requires_ai_review,
          engineCategory: mapCategoryToEngine(e.category),
          engineSeverity: mapSeverityToEngine(e.severity),
          subtype: "unsafe_term_" + e.category
        };
      }
    }

    for (var pi = 0; pi < compiledPhrases.length; pi++) {
      var pp = compiledPhrases[pi];
      if (pp.spacedRe && pp.spacedRe.test(norm.spaced)) {
        consider(pp, pp.term, pp.term);
        continue;
      }
      if (pp.flexRe.test(norm.spaced) || pp.flexRe.test(norm.compact)) {
        consider(pp, pp.term, pp.term);
      }
    }

    for (var si = 0; si < compiledSingles.length; si++) {
      var sp = compiledSingles[si];
      var needle = sp.compactNeedle;
      var shortTerm = needle.length <= 4;
      if (!shortTerm && needle.length >= 3) {
        var boundaryRe = new RegExp("(?:^|[^a-z])" + escapeRegex(needle) + "(?:[^a-z]|$)");
        if (boundaryRe.test(norm.compact)) {
          consider(sp, sp.term, needle);
          continue;
        }
      }
      if (sp.flexRe.test(norm.spaced) || sp.flexRe.test(norm.compact)) {
        consider(sp, sp.term, needle);
        continue;
      }
      var spacedWordRe = new RegExp("\\b" + escapeRegex(sp.term) + "\\b", "i");
      if (spacedWordRe.test(norm.spaced)) {
        consider(sp, sp.term, sp.term);
      }
    }

    return best;
  }

  compileRegistry();

  global.__SafePlayAI_UnsafeTerms = {
    version: VERSION,
    normalizeForMatching: normalizeForMatching,
    matchUnsafeTerms: matchUnsafeTerms,
    isSiteChromeOnlyText: isSiteChromeOnlyText,
    buildFlexibleTermRegex: buildFlexibleTermRegex,
    getTermCount: function () { return TERM_REGISTRY.length; }
  };
})(typeof window !== "undefined" ? window : self);
