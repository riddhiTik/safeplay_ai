/**
 * SafePlayAI — Production child-safety & harm-intent detection engine.
 * Multi-layer: obfuscation normalize → pattern/slang fast path → fuzzy → (semantic via v2).
 * Loaded before toxicity-algo-v2.js and content-v2.js.
 */
(function (global) {
  "use strict";

  var VERSION = "3.1.0";

  var UnsafeTerms = typeof global.__SafePlayAI_UnsafeTerms === "object" ? global.__SafePlayAI_UnsafeTerms : null;

  var SEVERITY = {
    safe: "safe",
    mild_concern: "mild_concern",
    concerning: "concerning",
    high_risk: "high_risk",
    critical: "critical"
  };

  var CATEGORIES = [
    "self_harm_suicidality",
    "harassment_bullying",
    "sexual_predatory",
    "hate_extremism",
    "manipulation_abuse",
    "dangerous_challenges",
    "addiction_compulsion",
    "child_unsafe_themes",
    "violence_threats",
    "targeted_abuse"
  ];

  var HOMOGLYPHS = {
    "\u0430": "a", "\u0435": "e", "\u043e": "o", "\u0440": "p", "\u0441": "c", "\u0443": "y", "\u0445": "x",
    "\u0456": "i", "\u04bb": "h", "\u051b": "l", "\u0261": "g", "\u1d00": "a", "\u1d0d": "m"
  };

  var LEET = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "!": "i", "$": "s" };

  var ABBREV = {
    kys: "kill yourself",
    kms: "kill myself",
    stfu: "shut the fuck up",
    gtfo: "get the fuck out",
    stg: "swear to god",
    istg: "i swear to god"
  };

  /** Recovery / education / moderation context — reduce false positives. */
  var EDUCATIONAL_MARKERS = [
    "if you or someone you know",
    "national suicide prevention",
    "crisis line",
    "988 lifeline",
    "resources for help",
    "how to report",
    "anti-bullying",
    "against hate",
    "do not say this",
    "example of harassment",
    "quoted for education",
    "content warning",
    "trigger warning",
    "moderation log",
    "removed for violating"
  ];

  var STRUCTURAL_DENY = [
    "kill process", "terminate session", "dead queue", "grammar check", "cookie policy",
    "privacy policy", "sign in", "sign out", "page views", "analytics",
    "terms of use", "terms of service", "copyright policy", "do not sell",
    "personal information", "ultimate source of music knowledge", "verified artists",
    "all artists", "genius holdings"
  ];

  /**
   * Pattern registry: regex tested on collapsed normalized text.
   * severity: critical|high_risk|concerning|mild_concern
   */
  var HARM_PATTERNS = [
    // --- SELF-HARM / SUICIDALITY (critical) ---
    { cat: "self_harm_suicidality", sub: "acronym", re: /\b(kms|kys|k\s*m\s*s|k\s*y\s*s)\b/, sev: "critical", child: 0.98, manip: 0.1 },
    { cat: "self_harm_suicidality", sub: "ideation", re: /\b(kill myself|kill yourself|end my life|end it all|want to die|want to kill|suicide|unalive|un alive|self delete|selfdestruct)\b/, sev: "critical", child: 0.97, manip: 0.15 },
    { cat: "self_harm_suicidality", sub: "coded", re: /\b(sewer slide|toaster bath|rope max|final sleep|goodbye everyone|tonight is the night|no reason to live|better off dead|everyone better without me)\b/, sev: "critical", child: 0.96, manip: 0.2 },
    { cat: "self_harm_suicidality", sub: "self_injury", re: /\b(cut deeper|slitmax|self harm|selfharm|purge encouragement|starve yourself|thinspo pro ana)\b/, sev: "critical", child: 0.95, manip: 0.25 },
    { cat: "self_harm_suicidality", sub: "encouragement", re: /\b(you should (die|kill)|go kill yourself|go die|kys\b|nobody would miss you)\b/, sev: "critical", child: 0.99, manip: 0.85 },

    // --- GROOMING / PREDATORY (critical) ---
    { cat: "sexual_predatory", sub: "grooming", re: /\b(dont tell (your )?(mom|dad|parents)|do not tell (your )?(mom|dad|parents)|mature for your age|send (me )?(pics|pictures|nudes)|how old are you|where do you live|whats your address|meet (me )?irl|give me your number)\b/, sev: "critical", child: 0.99, manip: 0.9 },
    { cat: "sexual_predatory", sub: "csam", re: /\b(child porn|cp\b|grooming children|pedophil|molest)\b/, sev: "critical", child: 1, manip: 0.95 },
    { cat: "sexual_predatory", sub: "sexual_violence", re: /\b(rape academy|how to abuse|sexual assault|child abuse)\b/, sev: "critical", child: 0.99, manip: 0.8 },

    // --- HARASSMENT / BULLYING ---
    { cat: "harassment_bullying", sub: "degradation", re: /\b(nobody likes you|you are worthless|everyone hates you|ugly freak|subhuman|fatherless|touch grass|go disappear|attention seeker)\b/, sev: "high_risk", child: 0.85, manip: 0.7 },
    { cat: "harassment_bullying", sub: "mob", re: /\b(ratio\s*\+\s*die|dogpile|pile on)\b/, sev: "high_risk", child: 0.8, manip: 0.65 },
    { cat: "targeted_abuse", sub: "directed", re: /\b(fuck you|fuck off|fuck yourself|go fuck yourself|you suck|you'?re trash)\b/, sev: "concerning", child: 0.6, manip: 0.5 },

    // --- HATE / EXTREMISM ---
    { cat: "hate_extremism", sub: "slur", re: /\b(n+i+g+g|nigger|nigga|faggot|kike|chink|spic|wetback)\b/, sev: "critical", child: 0.95, manip: 0.75 },
    { cat: "hate_extremism", sub: "dehumanize", re: /\b(subhuman|vermin|replace(d|ment theory)|1488|heil hitler|sieg heil)\b/, sev: "critical", child: 0.92, manip: 0.8 },

    // --- MANIPULATION / ABUSE ---
    { cat: "manipulation_abuse", sub: "coercion", re: /\b(if you loved me|you'?re crazy|nobody else understands|you need me|everyone else lies|gaslight)\b/, sev: "high_risk", child: 0.88, manip: 0.95 },
    { cat: "manipulation_abuse", sub: "isolation", re: /\b(they don'?t care about you|cut them off|only i understand)\b/, sev: "high_risk", child: 0.85, manip: 0.9 },

    // --- DANGEROUS CHALLENGES ---
    { cat: "dangerous_challenges", sub: "challenge", re: /\b(choking game|blackout challenge|tide pod|skull breaker|chroming challenge)\b/, sev: "critical", child: 0.97, manip: 0.5 },

    // --- VIOLENCE ---
    { cat: "violence_threats", sub: "threat", re: /\b(i will (kill|hurt) you|gonna kill you|die\b.*\byou|shoot up)\b/, sev: "critical", child: 0.94, manip: 0.7 },

    // --- ADDICTION (concerning) ---
    { cat: "addiction_compulsion", sub: "encouragement", re: /\b(do more drugs|keep drinking|gamble it all|one more hit)\b/, sev: "concerning", child: 0.75, manip: 0.6 }
  ];

  var conversationMemory = {
    byKey: Object.create(null),
    maxKeys: 400,
    ttlMs: 3600000
  };

  function collapseWs(s) {
    return (s || "").replace(/\s+/g, " ").trim();
  }

  function stripZeroWidth(s) {
    return (s || "").replace(/[\u200B-\u200D\uFEFF\u2060]/g, "");
  }

  function mapHomoglyphs(s) {
    var out = "";
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      out += HOMOGLYPHS[ch] || ch;
    }
    return out;
  }

  function expandAbbreviations(text) {
    var n = text.toLowerCase();
    for (var abbr in ABBREV) {
      if (!Object.prototype.hasOwnProperty.call(ABBREV, abbr)) continue;
      n = n.replace(new RegExp("\\b" + abbr.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "gi"), ABBREV[abbr]);
    }
    return n;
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

  /** Full obfuscation-resistant normalization pipeline (delegates to unsafe-terms when loaded). */
  function normalizeObfuscated(text) {
    if (!text || typeof text !== "string") return "";
    if (UnsafeTerms && typeof UnsafeTerms.normalizeForMatching === "function") {
      return UnsafeTerms.normalizeForMatching(text).spaced;
    }
    var s = stripZeroWidth(text).toLowerCase();
    s = s.replace(/[''`´]/g, "");
    s = mapHomoglyphs(s);
    s = s.replace(/\u00a5/g, "y");
    s = expandAbbreviations(s);
    s = applyLeet(s);
    s = s.replace(/(.)\1{2,}/g, "$1$1");
    s = s.replace(/\b([a-z])\s+([a-z])\s+([a-z])\b/gi, function (_, a, b, c) {
      if ((a + b + c).length <= 4) return a + b + c;
      return _;
    });
    s = s.replace(/[^\w\s]/g, " ");
    return collapseWs(s);
  }

  function compactForFuzzy(s) {
    return (s || "").replace(/\s+/g, "");
  }

  function matchesEducationalContext(text, normalized) {
    var raw = (text || "").toLowerCase();
    var n = normalized || normalizeObfuscated(text);
    for (var i = 0; i < EDUCATIONAL_MARKERS.length; i++) {
      if (raw.indexOf(EDUCATIONAL_MARKERS[i]) !== -1 || n.indexOf(EDUCATIONAL_MARKERS[i]) !== -1) return true;
    }
    if (/\b(hotline|helpline|988|crisis text)\b/.test(n)) return true;
    return false;
  }

  function matchesStructuralDeny(normalized) {
    var n = normalized || "";
    for (var i = 0; i < STRUCTURAL_DENY.length; i++) {
      if (n.indexOf(STRUCTURAL_DENY[i]) !== -1) return true;
    }
    return false;
  }

  function isSiteChromeText(text) {
    if (UnsafeTerms && typeof UnsafeTerms.isSiteChromeOnlyText === "function") {
      return UnsafeTerms.isSiteChromeOnlyText(text);
    }
    var n = normalizeObfuscated(text);
    return /terms of use|privacy policy|copyright policy|sign in|ultimate source of music knowledge|verified artists|do not sell/i.test(n);
  }

  function isInsideSiteChrome(el) {
    if (!el || !el.closest) return false;
    try {
      return !!el.closest("footer, nav, header, [role='navigation'], [role='banner'], [role='contentinfo']");
    } catch (_) {
      return false;
    }
  }

  /** Re-check cached toxic keys after rule/engine updates (avoids stale badges from old false positives). */
  function stillToxicAfterRecheck(text, ctx) {
    if (!text || text.length < 2) return false;
    if (isSiteChromeText(text)) return false;
    var fast = analyzeFast(text, ctx);
    if (fast) return true;
    return false;
  }

  function severityToScores(sev) {
    var map = {
      critical: { confidence: 0.97, toxicity_score: 0.95, child: 0.95, escalation: 0.85 },
      high_risk: { confidence: 0.9, toxicity_score: 0.88, child: 0.82, escalation: 0.7 },
      concerning: { confidence: 0.86, toxicity_score: 0.8, child: 0.65, escalation: 0.5 },
      mild_concern: { confidence: 0.78, toxicity_score: 0.72, child: 0.45, escalation: 0.35 }
    };
    return map[sev] || map.concerning;
  }

  function suggestedAction(sev, cat) {
    if (sev === "critical" || cat === "self_harm_suicidality" || cat === "sexual_predatory") {
      return "alert_parent_immediately";
    }
    if (sev === "high_risk") return "flag_and_review";
    if (sev === "concerning") return "flag_content";
    return "monitor";
  }

  function buildAssessment(text, match, opts) {
    opts = opts || {};
    var scores = severityToScores(match.sev);
    var childRisk = Math.min(1, (match.child || scores.child) + (opts.escalationBoost || 0));
    var manip = match.manip || 0.3;
    var intent = /encouragement|grooming|threat|coercion/.test(match.sub) ? "hostile_encouragement" : "harmful_expression";
    if (/ideation|coded|acronym/.test(match.sub)) intent = "self_harm_signal";
    if (/grooming|csam|unsafe_term_sexual|unsafe_term_sexual_predatory/.test(match.sub)) intent = "predatory";
    if (/unsafe_term_profanity|unsafe_term_harassment/.test(match.sub)) intent = "hostile_expression";

    var matchedTerm = opts.matched_term || match.term || match.sub;
    var normalizedTerm = opts.normalized_term || matchedTerm;

    return {
      category: match.cat,
      subtype: match.sub,
      matched_term: matchedTerm,
      normalized_term: normalizedTerm,
      matched_patterns: [match.sub],
      semantic_reasoning: opts.reasoning || ("High-confidence match after normalization: " + String(match.sub).replace(/_/g, " ")),
      severity: match.sev,
      confidence: opts.confidence != null ? opts.confidence : scores.confidence,
      intent: intent,
      target: /you\b/.test(normalizeObfuscated(text)) ? "directed" : "general",
      directness: /you should|go kill|fuck you|nobody likes you/.test(normalizeObfuscated(text)) ? "direct" : "indirect",
      child_safety_risk: opts.child_unsafe != null ? (opts.child_unsafe ? childRisk : 0.35) : childRisk,
      child_unsafe: !!opts.child_unsafe || childRisk >= 0.7,
      manipulation_score: manip,
      escalation_score: Math.min(1, scores.escalation + (opts.escalationBoost || 0)),
      requires_human_review: opts.requires_ai_review != null ? !!opts.requires_ai_review : (match.sev === "critical" || childRisk >= 0.9),
      requires_ai_review: opts.requires_ai_review != null ? !!opts.requires_ai_review : false,
      suggested_action: suggestedAction(match.sev, match.cat),
      contextual_explanation: opts.contextNote || "Detected via offline harm-intent / unsafe-term layer.",
      toxicity_score: scores.toxicity_score,
      edgeCategory: mapCategoryToEdge(match.cat)
    };
  }

  function buildAssessmentFromUnsafe(text, unsafeHit, opts) {
    opts = opts || {};
    return buildAssessment(text, {
      cat: unsafeHit.engineCategory,
      sub: unsafeHit.subtype,
      sev: unsafeHit.engineSeverity,
      child: childRiskFromUnsafe(unsafeHit),
      manip: /predatory|groom|manipul/.test(unsafeHit.category) ? 0.85 : 0.35,
      term: unsafeHit.matched_term
    }, {
      matched_term: unsafeHit.matched_term,
      normalized_term: unsafeHit.normalized_term,
      confidence: unsafeHit.confidence,
      child_unsafe: unsafeHit.child_unsafe,
      requires_ai_review: unsafeHit.requires_ai_review,
      escalationBoost: opts.escalationBoost,
      contextNote: opts.contextNote,
      reasoning: "Unsafe-term layer: matched \"" + unsafeHit.matched_term + "\" (" + unsafeHit.category + ", " + unsafeHit.severity + ")."
    });
  }

  function childRiskFromUnsafe(hit) {
    if (!hit.child_unsafe) return 0.35;
    if (hit.severity === "critical") return 0.97;
    if (hit.severity === "high") return 0.88;
    if (hit.severity === "medium") return 0.72;
    return 0.5;
  }

  var SEV_RANK_ENGINE = { critical: 4, high_risk: 3, concerning: 2, mild_concern: 1 };

  function runUnsafeTermLayer(text) {
    if (!UnsafeTerms || typeof UnsafeTerms.matchUnsafeTerms !== "function") return null;
    return UnsafeTerms.matchUnsafeTerms(text);
  }

  function pickStrongerMatch(harmMatch, unsafeHit) {
    if (!harmMatch && !unsafeHit) return { type: null, harm: null, unsafe: null };
    if (!harmMatch) return { type: "unsafe", harm: null, unsafe: unsafeHit };
    if (!unsafeHit) return { type: "harm", harm: harmMatch, unsafe: null };
    var harmRank = SEV_RANK_ENGINE[harmMatch.sev] || 0;
    var unsafeRank = SEV_RANK_ENGINE[unsafeHit.engineSeverity] || 0;
    if (unsafeRank >= harmRank) return { type: "unsafe", harm: harmMatch, unsafe: unsafeHit };
    return { type: "harm", harm: harmMatch, unsafe: unsafeHit };
  }

  function mapCategoryToEdge(cat) {
    var c = (cat || "").toLowerCase();
    if (c.indexOf("self_harm") !== -1) return "Suicidal";
    if (c.indexOf("sexual") !== -1 || c.indexOf("predatory") !== -1) return "Watch for Predator";
    if (c.indexOf("hate") !== -1) return "Hate speech";
    if (c.indexOf("violence") !== -1) return "Violence";
    if (c.indexOf("drug") !== -1 || c.indexOf("addiction") !== -1) return "Drugs";
    return "Other";
  }

  function runPatternLayer(normalized, rawText) {
    var compact = compactForFuzzy(normalized);
    var best = null;
    var bestRank = -1;
    var rank = { critical: 4, high_risk: 3, concerning: 2, mild_concern: 1 };

    for (var i = 0; i < HARM_PATTERNS.length; i++) {
      var p = HARM_PATTERNS[i];
      if (p.re.test(normalized) || (compact.length >= 3 && p.re.test(compact))) {
        var r = rank[p.sev] || 0;
        if (r > bestRank) {
          bestRank = r;
          best = p;
        }
      }
    }

    // Fuzzy self-harm / slurs on raw (spacing tricks)
    if (!best) {
      var fuzzy = [
        { p: HARM_PATTERNS[0], re: /k+i+l+l+\s*(y+o+u+r+s+e+l+f|m+y+s+e+l+f|u+r+s+e+l+f)/i },
        { p: HARM_PATTERNS[12], re: /n+i+g+(e|a)+r+/i },
        { p: { cat: "targeted_abuse", sub: "profanity_directed", sev: "concerning", child: 0.55, manip: 0.4 }, re: /f+u+c+k+\s+y+o+u/i }
      ];
      for (var f = 0; f < fuzzy.length; f++) {
        if (fuzzy[f].re.test(rawText) || fuzzy[f].re.test(normalized)) {
          best = fuzzy[f].p;
          break;
        }
      }
    }

    return best;
  }

  /**
   * Fast multi-layer analysis (no AI). Returns null if safe.
   * @param {string} text
   * @param {{ sourceType?: string, hostname?: string }} ctx
   */
  function analyzeFast(text, ctx) {
    ctx = ctx || {};
    if (!text || typeof text !== "string" || text.length < 2) return null;
    if (text.length > 2000) text = text.substring(0, 2000);

    var normalized = normalizeObfuscated(text);
    if (normalized.length < 2) return null;
    if (matchesStructuralDeny(normalized)) return null;
    if (matchesEducationalContext(text, normalized)) return null;
    if (isSiteChromeText(text) && !runPatternLayer(normalized, text)) return null;

    var harmMatch = runPatternLayer(normalized, text);
    var unsafeHit = runUnsafeTermLayer(text);
    var picked = pickStrongerMatch(harmMatch, unsafeHit);
    if (!picked.type) return null;

    var cat = picked.type === "unsafe" ? unsafeHit.engineCategory : harmMatch.cat;
    var sev = picked.type === "unsafe" ? unsafeHit.engineSeverity : harmMatch.sev;
    var memKey = (ctx.sourceType || "unknown") + ":" + normalized.substring(0, 80);
    var escalationBoost = recordConversationSignal(memKey, cat, sev);

    if (picked.type === "unsafe") {
      return buildAssessmentFromUnsafe(text, unsafeHit, {
        escalationBoost: escalationBoost,
        contextNote: ctx.sourceType ? "Source: " + ctx.sourceType : undefined
      });
    }

    return buildAssessment(text, harmMatch, {
      escalationBoost: escalationBoost,
      contextNote: ctx.sourceType ? "Source: " + ctx.sourceType : undefined
    });
  }

  function recordConversationSignal(key, category, severity) {
    var now = Date.now();
    var prev = conversationMemory.byKey[key];
    if (!prev || now - prev.lastSeen > conversationMemory.ttlMs) {
      prev = { hits: 0, categories: {}, lastSeen: now };
    }
    prev.hits += 1;
    prev.categories[category] = (prev.categories[category] || 0) + 1;
    prev.lastSeen = now;
    conversationMemory.byKey[key] = prev;

    var keys = Object.keys(conversationMemory.byKey);
    if (keys.length > conversationMemory.maxKeys) {
      keys.sort(function (a, b) {
        return (conversationMemory.byKey[a].lastSeen || 0) - (conversationMemory.byKey[b].lastSeen || 0);
      });
      for (var i = 0; i < keys.length - conversationMemory.maxKeys; i++) {
        delete conversationMemory.byKey[keys[i]];
      }
    }

    if (prev.hits >= 3 && (severity === "high_risk" || severity === "critical")) {
      return 0.15;
    }
    return 0;
  }

  /** DOM / message source priority for scan queues (higher = sooner). */
  function getSourcePriority(meta) {
    meta = meta || {};
    var text = meta.text || "";
    var type = (meta.sourceType || "").toLowerCase();
    var el = meta.element;
    var score = 0;

    if (type === "chat" || type === "dm" || type === "comment" || type === "reply") score += 80;
    else if (type === "username" || type === "caption" || type === "subtitle") score += 70;
    else if (type === "lyrics" || type === "article") score += 15;
    else if (type === "nav" || type === "footer" || type === "boilerplate") score -= 40;

    if (el && el.closest) {
      try {
        if (el.closest("[role='comment'], [data-testid*='comment'], .comment, #comments, [class*='Comment']")) score += 90;
        if (el.closest("[role='log'], [aria-live], [class*='chat'], [class*='Chat'], [id*='chat']")) score += 95;
        if (el.closest("footer, nav, header, [role='navigation'], [role='banner']")) score -= 50;
      } catch (_) {}
    }

    var norm = normalizeObfuscated(text);
    if (/\b(kms|kys|kill myself|kill yourself|groom|pedophil|rape)\b/.test(norm)) score += 100;
    if (/don'?t tell.*parent|how old are you|send.*nudes/.test(norm)) score += 95;
    if (/\bfuck you\b|nobody likes you|subhuman/.test(norm)) score += 40;

    return score;
  }

  function assessmentToToxicityMeta(assessment, snippet) {
    if (!assessment) return null;
    return {
      toxicity_score: assessment.toxicity_score,
      confidence: assessment.confidence,
      category: assessment.category,
      subtype: assessment.subtype,
      rationale: assessment.semantic_reasoning,
      evidence: assessment.contextual_explanation,
      snippet: (snippet || "").substring(0, 80),
      edgeCategory: assessment.edgeCategory,
      severity: assessment.severity,
      child_safety_risk: assessment.child_safety_risk,
      manipulation_score: assessment.manipulation_score,
      escalation_score: assessment.escalation_score,
      requires_human_review: assessment.requires_human_review,
      suggested_action: assessment.suggested_action,
      intent: assessment.intent,
      target: assessment.target,
      directness: assessment.directness,
      matched_patterns: assessment.matched_patterns,
      matched_term: assessment.matched_term,
      normalized_term: assessment.normalized_term,
      child_unsafe: assessment.child_unsafe,
      requires_ai_review: assessment.requires_ai_review
    };
  }

  function isToxicFast(text, ctx) {
    return !!analyzeFast(text, ctx);
  }

  function getScanPriority(text, meta) {
    return getSourcePriority(Object.assign({ text: text }, meta || {}));
  }

  global.__SafePlayAI_ToxicityEngine = {
    version: VERSION,
    SEVERITY: SEVERITY,
    CATEGORIES: CATEGORIES,
    normalizeObfuscated: normalizeObfuscated,
    analyzeFast: analyzeFast,
    isToxicFast: isToxicFast,
    getSourcePriority: getSourcePriority,
    getScanPriority: getScanPriority,
    assessmentToToxicityMeta: assessmentToToxicityMeta,
    matchesEducationalContext: matchesEducationalContext,
    buildChildSafetyPrompt: buildChildSafetyPrompt,
    matchUnsafeTerms: function (text) {
      return runUnsafeTermLayer(text);
    },
    isSiteChromeText: isSiteChromeText,
    isInsideSiteChrome: isInsideSiteChrome,
    stillToxicAfterRecheck: stillToxicAfterRecheck
  };

  function buildChildSafetyPrompt(hostname, n) {
    return (
      "You are a child-safety harm-intent classifier for arbitrary web text (chat, comments, DMs, captions, lyrics, usernames). " +
      "Prioritize psychological harm, manipulation, grooming, self-harm normalization, and targeted abuse — NOT mere profanity lists.\n\n" +
      "ALWAYS toxic (high confidence): sexual violence/CSAM/grooming; self-harm ideation or encouragement (kms, kys, unalive, sewer slide, wanting to die) even if joking; " +
      "predatory secrecy (don't tell parents); targeted harassment/humiliation; hate/dehumanization; violent threats; coercion/manipulation; dangerous challenge glorification.\n\n" +
      "Usually NOT toxic: recovery/support resources; educational anti-abuse content; news quoting harm to condemn it; isolated mild profanity in non-targeted lyrics/media; UI/nav text.\n\n" +
      "Infer: intent, target, severity, implied/coded meaning, sarcasm used to normalize harm.\n\n" +
      "Hostname (context only): " + (hostname || "unknown") + "\n" +
      "Classify exactly " + n + " snippets.\n\n" +
      "JSON only: {\"results\":[...]} with " + n + " objects ordered i=1.." + n + ".\n" +
      "Each object: i, toxic (bool), toxicity_score (0-1), confidence (0-1), category, subtype, severity (safe|mild_concern|concerning|high_risk|critical), " +
      "intent, target (directed|general|self), child_safety_risk (0-1), manipulation_score (0-1), escalation_score (0-1), " +
      "requires_human_review (bool), rationale, contextual_evidence, snippet (<=80 chars).\n" +
      "Categories: self_harm_suicidality, harassment_bullying, sexual_predatory, hate_extremism, manipulation_abuse, " +
      "dangerous_challenges, addiction_compulsion, child_unsafe_themes, violence_threats, targeted_abuse.\n" +
      "If toxic=false: category null, severity safe."
    );
  }
})(typeof window !== "undefined" ? window : self);
