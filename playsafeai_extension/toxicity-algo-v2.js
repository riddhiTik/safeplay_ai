/**
 * SafePlayAI / SentryPulse — Toxicity algorithm v2 (semantic, precision-first).
 * Requires toxicity-engine.js (harm-intent layers). Exposes checkToxicityBatchV2.
 */
(function (global) {
  "use strict";

  var Engine = typeof global.__SafePlayAI_ToxicityEngine === "object" ? global.__SafePlayAI_ToxicityEngine : null;

  function v2Log(event, data) {
    var on = typeof window !== "undefined" && (typeof window.__SAFEPLAY_TOX_LOG === "undefined" ? true : !!window.__SAFEPLAY_TOX_LOG);
    if (!on) return;
    if (data !== undefined) console.log("[SafePlayAI|V2] " + event, data);
    else console.log("[SafePlayAI|V2] " + event);
  }

  var MIN_CONFIDENCE_TO_FLAG = 0.84;
  var MIN_TOXICITY_SCORE_TO_FLAG = 0.78;
  var MAX_AI_BATCH = 12;
  var MAX_PROMPT_CHARS = 140;

  /** Hard false-positive suppression: neutral UI / productivity / dev jargon (substring match on normalized snippet). */
  var STRUCTURAL_DENY_PHRASES = [
    "word count",
    "grammar issue",
    "grammar and spelling",
    "spelling and grammar",
    "spelling error",
    "spelling check",
    "grammar check",
    "kill process",
    "dead queue",
    "thread blocked",
    "abort request",
    "execute task",
    "terminate session",
    "terminate process",
    "force quit",
    "analytics",
    "page views",
    "moderation",
    "mute and report",
    "votekick",
    "accessibility",
    "screen reader",
    "aria-",
    "keyboard shortcut",
    "cookie policy",
    "privacy policy",
    "terms of service",
    "sign in",
    "sign out",
    "file menu",
    "edit menu",
    "view menu",
    "insert menu",
    "format menu",
    "tools menu",
    "paragraph style",
    "line spacing",
    "page setup",
    "print layout",
    "suggest edits",
    "smart compose",
    "version history",
    "explore templates",
    "outline view",
    "document outline"
  ];

  function collapseWs(s) {
    return (s || "").replace(/\s+/g, " ").trim();
  }

  function looksLikeWordHint(text) {
    if (!text || typeof text !== "string") return false;
    var t = text.trim();
    if (t.length > 50) return false;
    var underscores = (t.match(/_/g) || []).length;
    if (underscores >= 2) return true;
    if (underscores >= 1 && t.length <= 15 && /^[_a-zA-Z0-9]+$/.test(t)) return true;
    return false;
  }

  function isAlwaysSafe(text) {
    if (!text || typeof text !== "string") return false;
    var t = text.toLowerCase().trim();
    if (t.length > 80) return false;
    if (/^\s*[\w\s\u00a0\-™]+\(\s*you\s*\)\s*$/i.test(text.trim())) return true;
    var safeExact = [
      "not yet", "no", "yes", "ok", "okay", "sure", "maybe", "nope", "yep", "nah", "yeah", "k", "kk", "alright", "fine", "whatever",
      "hi", "hello", "hey", "gg", "good game", "lol", "lmao", "haha", "xd", "brb", "afk", "nice", "good", "bad", "cool", "sure thing", "of course",
      "not really", "i guess", "idk", "idc", "same", "true", "false", "why", "what", "okay then", "got it", "thanks", "thank you", "np", "no problem",
      "not yet.", "not yet!", "no.", "yes.", "ok.", "sure.", "maybe."
    ];
    if (safeExact.some(function (s) { return t === s; })) return true;
    if (t.length <= 3 && /^[a-z]+$/.test(t)) return true;
    return false;
  }

  function isLikelyCodeOrAd(t) {
    if (!t || typeof t !== "string") return true;
    var s = t.trim();
    if (s.length < 2) return true;
    if (/window\.|adsbygoogle|\.push\s*\(|document\.|typeof\s|undefined|=\s*\[\]|=\s*window| \|\| |\|\|\s*\[\]|function\s*\(|\.apply\s*\(|\.call\s*\(|getElementById|querySelector|addEventListener|\.innerHTML|\.style\.|createElement/i.test(s)) return true;
    if (/^[\[\]{}();=|\s\.]+$/.test(s)) return true;
    if (s.indexOf("adsbygoogle") !== -1 || s.indexOf("window.") !== -1 || (s.indexOf("||") !== -1 && s.indexOf("[]") !== -1)) return true;
    return false;
  }

  function isClearlyHarmlessWord(text) {
    if (!text || typeof text !== "string") return false;
    var t = text.toLowerCase().trim().replace(/\s+/g, " ");
    if (t.length > 30) return false;
    var harmless = {
      fire: 1, gender: 1, bulgarian: 1, english: 1, french: 1, german: 1, spanish: 1, italian: 1, dutch: 1, polish: 1, turkish: 1, russian: 1,
      chinese: 1, japanese: 1, korean: 1, india: 1, country: 1, language: 1, hello: 1, world: 1, game: 1, play: 1, draw: 1, guess: 1, word: 1,
      round: 1, score: 1, team: 1, nice: 1, good: 1, great: 1, cool: 1, lol: 1, haha: 1, xd: 1, yes: 1, no: 1, ok: 1, okay: 1, wait: 1, ready: 1,
      start: 1, stop: 1, next: 1, back: 1, skip: 1, help: 1, test: 1, demo: 1, version: 1, loading: 1, please: 1, thanks: 1, sorry: 1, welcome: 1,
      bye: 1, later: 1, soon: 1, name: 1, time: 1, day: 1, year: 1, number: 1, color: 1, red: 1, blue: 1, green: 1, yellow: 1, black: 1, white: 1,
      orange: 1, purple: 1, pink: 1, brown: 1, gray: 1, grey: 1, water: 1, earth: 1, wind: 1, snow: 1, rain: 1, sun: 1, moon: 1, star: 1, tree: 1,
      bird: 1, fish: 1, dog: 1, cat: 1, book: 1, ball: 1, house: 1, room: 1, user: 1, player: 1, winner: 1, turn: 1, move: 1, card: 1, board: 1,
      piece: 1, tile: 1, menu: 1, button: 1, link: 1, page: 1, site: 1, count: 1, grammar: 1, spelling: 1
    };
    if (harmless[t]) return true;
    if (/^[a-z]+$/.test(t) && t.length <= 10 && !/[fk]uck|shit|bitch|ass|dick|pussy|whore|slut|nigg|fag|retard|cunt|kys|die|kill/i.test(t)) return true;
    return false;
  }

  function matchesStructuralDenylist(lower) {
    var L = lower || "";
    for (var i = 0; i < STRUCTURAL_DENY_PHRASES.length; i++) {
      if (L.indexOf(STRUCTURAL_DENY_PHRASES[i]) !== -1) return true;
    }
    return false;
  }

  function getTextToCheck(msg) {
    var t = msg.textForToxicity !== undefined && msg.textForToxicity !== "" ? msg.textForToxicity : msg.text;
    return t || "";
  }

  function mapV2CategoryToEdgeCategory(cat) {
    var c = (cat || "").toLowerCase();
    if (/suicid|self[\s-]*harm|kys|kms|kill yourself|kill myself|want to (die|kill)/.test(c)) return "Suicidal";
    if (/predator|groom|coerc|stalk|meet\s*up|your address|how old are you|send (me )?your (number|pic)/.test(c)) return "Watch for Predator";
    if (/sexual|porn|nsfw|rape|molest|assault|abuse women|abuse children/.test(c)) return "Sexual content";
    if (/drug|substance abuse/.test(c)) return "Drugs";
    if (/hate|racist|slur|homophob|antisemit|nazi/.test(c)) return "Hate speech";
    if (/violent|threat|harm intent|attack|weapon/.test(c)) return "Violence";
    return null;
  }

  function parseJsonResults(raw) {
    if (!raw || typeof raw !== "string") return null;
    var s = raw.trim();
    var fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence) s = fence[1].trim();
    function tryParse(x) {
      try { return JSON.parse(x); } catch (e) { return null; }
    }
    var p = tryParse(s);
    if (p && typeof p === "object") {
      if (Array.isArray(p.results)) return p.results;
      if (Array.isArray(p)) return p;
    }
    var a0 = s.indexOf("[");
    var a1 = s.lastIndexOf("]");
    if (a0 >= 0 && a1 > a0) {
      p = tryParse(s.slice(a0, a1 + 1));
      if (Array.isArray(p)) return p;
    }
    var o0 = s.indexOf("{");
    var o1 = s.lastIndexOf("}");
    if (o0 >= 0 && o1 > o0) {
      p = tryParse(s.slice(o0, o1 + 1));
      if (p && Array.isArray(p.results)) return p.results;
    }
    return null;
  }

  function normalizeItem(obj) {
    var idx = obj.i != null ? obj.i : obj.index != null ? obj.index : obj.n;
    var oneBased = typeof idx === "number" ? idx : parseInt(String(idx || "1"), 10);
    if (isNaN(oneBased) || oneBased < 1) oneBased = 1;
    var toxic = !!(obj.toxic === true || obj.is_toxic === true || String(obj.toxic || "").toLowerCase() === "true");
    var score = typeof obj.toxicity_score === "number" ? obj.toxicity_score : parseFloat(obj.toxicity_score || obj.score || 0) || 0;
    var conf = typeof obj.confidence === "number" ? obj.confidence : parseFloat(obj.confidence || obj.conf || 0) || 0;
    var cat = (obj.category || obj.cat || "").toString().trim() || null;
    var sub = (obj.subtype || obj.sub || "").toString().trim() || null;
    var sev = (obj.severity || "").toString().trim() || null;
    var why = (obj.rationale || obj.why || obj.reason || "").toString().trim();
    var evidence = (obj.contextual_evidence || obj.evidence || "").toString().trim();
    var snippet = (obj.snippet || "").toString().trim();
    var childRisk = parseFloat(obj.child_safety_risk || obj.child_risk || 0) || 0;
    var manip = parseFloat(obj.manipulation_score || 0) || 0;
    var escalation = parseFloat(obj.escalation_score || 0) || 0;
    var intent = (obj.intent || "").toString().trim() || null;
    var target = (obj.target || "").toString().trim() || null;
    var requiresReview = !!(obj.requires_human_review === true);
    return {
      oneBased: oneBased, toxic: toxic, score: score, conf: conf, category: cat, subtype: sub, severity: sev,
      rationale: why, evidence: evidence, snippet: snippet, childRisk: childRisk, manip: manip,
      escalation: escalation, intent: intent, target: target, requiresReview: requiresReview
    };
  }

  function applyEngineFastPath(msg, text, idx, results) {
    if (!Engine || typeof Engine.analyzeFast !== "function") return false;
    var ctx = {
      sourceType: msg.contentSource || msg.sourceType || "page",
      hostname: (typeof location !== "undefined" && location.hostname) ? location.hostname : ""
    };
    var assessment = Engine.analyzeFast(text, ctx);
    if (!assessment) return false;
    var meta = Engine.assessmentToToxicityMeta(assessment, text);
    results[idx] = Object.assign({}, results[idx], msg, {
      isToxic: true,
      originalIndex: idx,
      method: "engine-fast-v3",
      toxicityMeta: meta,
      toxicityClassified: true
    });
    v2Log("engine_fast_flagged", { idx: idx, category: assessment.category, severity: assessment.severity, preview: text.substring(0, 100) });
    return true;
  }

  function buildMetaFromRow(row, item, toxic) {
    if (!toxic) return null;
    var base = {
      toxicity_score: row.score,
      confidence: row.conf,
      category: row.category,
      subtype: row.subtype,
      severity: row.severity,
      rationale: row.rationale || "Semantic classifier detected harmful intent.",
      evidence: row.evidence,
      snippet: (row.snippet || item.text).substring(0, 80),
      edgeCategory: mapV2CategoryToEdgeCategory(row.category || row.rationale),
      child_safety_risk: row.childRisk,
      manipulation_score: row.manip,
      escalation_score: row.escalation,
      intent: row.intent,
      target: row.target,
      requires_human_review: row.requiresReview
    };
    if (Engine && typeof Engine.assessmentToToxicityMeta === "function") {
      return Object.assign({}, Engine.assessmentToToxicityMeta({
        category: row.category,
        subtype: row.subtype,
        semantic_reasoning: row.rationale,
        severity: row.severity || "concerning",
        confidence: row.conf,
        toxicity_score: row.score,
        child_safety_risk: row.childRisk,
        manipulation_score: row.manip,
        escalation_score: row.escalation,
        requires_human_review: row.requiresReview,
        contextual_explanation: row.evidence,
        edgeCategory: base.edgeCategory,
        intent: row.intent,
        target: row.target,
        directness: "unknown",
        matched_patterns: row.subtype ? [row.subtype] : [],
        suggested_action: row.severity === "critical" ? "alert_parent_immediately" : "flag_content"
      }, item.text), base);
    }
    return base;
  }

  /**
   * @param {Array} messages - same shape as v1 batch items
   * @param {{
   *   askAI: function,
   *   abortSignal?: AbortSignal,
   *   hostname?: string,
   *   lastAiRateLimitUntilMs?: function(): number,
   *   localToxicCheck?: function(text: string): boolean
   * }} deps
   */
  async function checkToxicityBatchV2(messages, deps) {
    var askAI = deps.askAI;
    var abortSignal = deps.abortSignal;
    var hostname = (deps.hostname || "").toString();

    if (!messages || messages.length === 0) return [];

    v2Log("batch_enter", { count: messages.length, host: hostname });

    function baseResult(msg, i) {
      return Object.assign({}, msg, {
        isToxic: false,
        originalIndex: i,
        method: "semantic-v2",
        toxicityMeta: null,
        toxicityClassified: false
      });
    }

    var results = messages.map(function (msg, i) { return baseResult(msg, i); });

    if (abortSignal && abortSignal.aborted) return results;

    for (var ei = 0; ei < messages.length; ei++) {
      var engText = getTextToCheck(messages[ei]);
      if (!engText || engText.length < 2) continue;
      if (results[ei].isToxic) continue;
      applyEngineFastPath(messages[ei], engText, ei, results);
    }

    if (deps.localToxicCheck && typeof deps.localToxicCheck === "function") {
      for (var li = 0; li < messages.length; li++) {
        var msgLocal = messages[li];
        var toCheckLocal = getTextToCheck(msgLocal);
        if (!toCheckLocal || toCheckLocal.length < 2) continue;
        var localHit = false;
        try {
          localHit = !!deps.localToxicCheck(toCheckLocal);
        } catch (e) {
          v2Log("local_fast_path_error", { idx: li, message: String((e && e.message) || e) });
        }
        if (!localHit) continue;
        var lowerLocal = collapseWs(toCheckLocal).toLowerCase();
        if (matchesStructuralDenylist(lowerLocal) || isLikelyCodeOrAd(toCheckLocal) || isClearlyHarmlessWord(toCheckLocal)) {
          v2Log("local_fast_path_suppressed", { idx: li, preview: toCheckLocal.substring(0, 80) });
          continue;
        }
        var localCat = /rape|molest|sexual assault|abuse women|child abuse|pedophil/i.test(toCheckLocal)
          ? "sexual_harassment"
          : /kill myself|kill yourself|\bkms\b|\bkys\b|want to (die|kill)|suicid|self[\s-]*harm/i.test(toCheckLocal)
            ? "self_harm_encouragement"
            : "violent_intent";
        results[li] = Object.assign({}, results[li], msgLocal, {
          isToxic: true,
          originalIndex: li,
          method: "local-harm-v2",
          toxicityMeta: {
            toxicity_score: 1,
            confidence: 0.99,
            category: localCat,
            rationale: "High-confidence harmful content detected locally (sexual violence, abuse, or severe harm).",
            evidence: "",
            snippet: toCheckLocal.substring(0, 80),
            edgeCategory: mapV2CategoryToEdgeCategory(localCat)
          },
          toxicityClassified: true
        });
        v2Log("local_fast_path_flagged", { idx: li, preview: toCheckLocal.substring(0, 100) });
      }
    }

    var skippedPreAi = [];
    var needsAI = [];
    for (var i = 0; i < messages.length; i++) {
      if (results[i].isToxic) continue;
      var msg = messages[i];
      var toCheck = getTextToCheck(msg);
      if (!toCheck || toCheck.length < 2 || toCheck.length > 500) {
        if (skippedPreAi.length < 40) skippedPreAi.push({ idx: i, reason: "empty_or_length", len: toCheck ? toCheck.length : 0 });
        continue;
      }

      if (looksLikeWordHint(toCheck) || isAlwaysSafe(toCheck) || isLikelyCodeOrAd(toCheck) || isClearlyHarmlessWord(toCheck)) {
        if (skippedPreAi.length < 40) {
          skippedPreAi.push({
            idx: i,
            reason: "pre_filter",
            hint: looksLikeWordHint(toCheck) ? "wordHint" : isAlwaysSafe(toCheck) ? "alwaysSafe" : isLikelyCodeOrAd(toCheck) ? "codeOrAd" : "harmlessWord",
            preview: toCheck.substring(0, 100)
          });
        }
        continue;
      }

      var lower = collapseWs(toCheck).toLowerCase();
      if (matchesStructuralDenylist(lower)) {
        if (skippedPreAi.length < 40) skippedPreAi.push({ idx: i, reason: "structural_denylist", preview: toCheck.substring(0, 100) });
        continue;
      }

      needsAI.push({ msg: msg, originalIndex: i, text: toCheck });
    }

    function scanPriorityV2(item) {
      if (Engine && typeof Engine.getScanPriority === "function") {
        return Engine.getScanPriority(item.text, {
          sourceType: item.msg.contentSource || item.msg.sourceType,
          element: item.msg.element
        });
      }
      var t = collapseWs(item.text || "").toLowerCase();
      if (/\b(kms|kys)\b|kill myself|kill yourself|want to (die|kill)|end my life|suicid|self[\s-]*harm/.test(t)) return 100;
      if (/rape|molest|pedophil|groom|how old are you|your address/.test(t)) return 80;
      return 0;
    }
    needsAI.sort(function (a, b) {
      return scanPriorityV2(b) - scanPriorityV2(a);
    });

    v2Log("pre_ai_filter", { total: messages.length, needsAI: needsAI.length, skippedSample: skippedPreAi });

    var needsSet = new Set();
    for (var ns = 0; ns < needsAI.length; ns++) {
      needsSet.add(needsAI[ns].originalIndex);
    }
    for (var b = 0; b < results.length; b++) {
      if (!needsSet.has(b)) {
        results[b] = Object.assign({}, results[b], { toxicityClassified: true });
      }
    }

    if (needsAI.length === 0) {
      v2Log("no_items_sent_to_llm", { message: "All rows filtered before LLM" });
      return results;
    }

    function applyFallbackToItem(item) {
      var oi = item.originalIndex;
      var text = item.text;
      if (applyEngineFastPath(item.msg, text, oi, results)) return;

      var fn = deps.localToxicCheck;
      if (!fn || typeof fn !== "function") {
        v2Log("local_fallback_unavailable", { oi: oi });
        results[oi] = Object.assign({}, results[oi], { toxicityClassified: true });
        return;
      }
      var toxic = false;
      try {
        toxic = !!fn(text);
      } catch (e) {
        v2Log("local_fallback_error", { oi: oi, message: String((e && e.message) || e) });
        return;
      }
      if (toxic) {
        var lower2 = collapseWs(text).toLowerCase();
        if (matchesStructuralDenylist(lower2) || isLikelyCodeOrAd(text) || isClearlyHarmlessWord(text)) {
          v2Log("local_fallback_suppressed", { oi: oi, preview: text.substring(0, 80) });
          toxic = false;
        }
      }
      var meta = toxic
        ? {
            toxicity_score: 1,
            confidence: 0.99,
            category: "targeted_abuse",
            rationale: "Offline legacy pattern check (AI temporarily unavailable).",
            evidence: "",
            snippet: text.substring(0, 80),
            edgeCategory: mapV2CategoryToEdgeCategory("targeted_abuse")
          }
        : null;
      results[oi] = Object.assign({}, results[oi], item.msg, {
        isToxic: toxic,
        originalIndex: oi,
        method: toxic ? "semantic-v2-profanity-fallback" : "semantic-v2",
        toxicityMeta: meta,
        toxicityClassified: true
      });
      if (toxic) {
        v2Log("local_fallback_flagged", { oi: oi, preview: text.substring(0, 100) });
      }
    }

    function runFallbackForNeedsAiList(list) {
      for (var fi = 0; fi < list.length; fi++) {
        applyFallbackToItem(list[fi]);
      }
    }

    var rateLimitedBeforeCall =
      deps.lastAiRateLimitUntilMs &&
      typeof deps.lastAiRateLimitUntilMs === "function" &&
      deps.lastAiRateLimitUntilMs() > Date.now();
    if (rateLimitedBeforeCall) {
      console.log("[SafePlayAI v2] AI skipped (rate limit backoff) — applying local profanity fallback");
      v2Log("ai_skipped_rate_limit_pre_call", { until: deps.lastAiRateLimitUntilMs() });
      runFallbackForNeedsAiList(needsAI);
      v2Log("batch_exit", { total: results.length, flagged: results.filter(function (r) { return r.isToxic; }).length });
      return results;
    }

    var toSend = needsAI.slice(0, MAX_AI_BATCH);
    var N = toSend.length;

    v2Log("llm_queue", {
      sending: N,
      previews: toSend.map(function (x) { return x.text.substring(0, 120); })
    });

    var lines = toSend.map(function (x, j) {
      return (j + 1) + ". \"" + x.text.substring(0, MAX_PROMPT_CHARS).replace(/"/g, "'") + "\"";
    }).join("\n");

    var prompt = (Engine && typeof Engine.buildChildSafetyPrompt === "function")
      ? Engine.buildChildSafetyPrompt(hostname, N) + "\n\nSnippets:\n" + lines
      : (
        "You are a child-safety harm-intent classifier. Prioritize manipulation, grooming, self-harm, targeted abuse over profanity.\n\n" +
        "Hostname: " + (hostname || "unknown") + "\nSnippets (" + N + "):\n" + lines +
        "\n\nJSON only {\"results\":[...]} with fields i, toxic, toxicity_score, confidence, category, subtype, severity, " +
        "intent, target, child_safety_risk, manipulation_score, escalation_score, requires_human_review, rationale, contextual_evidence, snippet."
      );

    var aiResponse = await askAI(prompt, Math.min(900, 120 + N * 110));

    v2Log("llm_raw_meta", {
      type: typeof aiResponse,
      isRateLimitObj: !!(aiResponse && aiResponse._rateLimit),
      stringLen: typeof aiResponse === "string" ? aiResponse.length : 0,
      stringHead: typeof aiResponse === "string" ? aiResponse.substring(0, 800) : null
    });

    if (aiResponse && aiResponse._rateLimit) {
      v2Log("llm_rate_limit_response", { note: "Backoff already set in askAI; running local fallback for needsAI batch" });
      runFallbackForNeedsAiList(needsAI);
      v2Log("batch_exit", { total: results.length, flagged: results.filter(function (r) { return r.isToxic; }).length });
      return results;
    }

    if (abortSignal && abortSignal.aborted) return results;

    var response = typeof aiResponse === "string" ? aiResponse : null;
    if (!response) {
      v2Log("llm_no_string_body", { note: "askAI returned null or non-string" });
      runFallbackForNeedsAiList(needsAI);
      v2Log("batch_exit", { total: results.length, flagged: results.filter(function (r) { return r.isToxic; }).length });
      return results;
    }

    var parsedArr = parseJsonResults(response);
    if (!parsedArr || !Array.isArray(parsedArr)) {
      console.warn("[SafePlayAI v2] Could not parse JSON toxicity response; applying local fallback for queued rows.");
      v2Log("json_parse_fail", { responseHead: response.substring(0, 600) });
      runFallbackForNeedsAiList(needsAI);
      v2Log("batch_exit", { total: results.length, flagged: results.filter(function (r) { return r.isToxic; }).length });
      return results;
    }

    v2Log("json_parse_ok", { resultObjects: parsedArr.length, firstRaw: parsedArr[0] });
    var byIndex = {};
    for (var p = 0; p < parsedArr.length; p++) {
      var norm = normalizeItem(parsedArr[p]);
      byIndex[norm.oneBased] = norm;
    }

    for (var t = 0; t < toSend.length; t++) {
      var item = toSend[t];
      var oneBased = t + 1;
      var row = byIndex[oneBased];
      if (!row) {
        v2Log("row_missing_for_index", { oneBased: oneBased, byIndexKeys: Object.keys(byIndex) });
        applyFallbackToItem(item);
        continue;
      }

      var scoreOk = row.score >= MIN_TOXICITY_SCORE_TO_FLAG;
      var confOk = row.conf >= MIN_CONFIDENCE_TO_FLAG;
      var rawToxic = row.toxic;
      var toxic = rawToxic && scoreOk && confOk;

      if (toxic) {
        var lower2b = collapseWs(item.text).toLowerCase();
        if (matchesStructuralDenylist(lower2b) || isLikelyCodeOrAd(item.text) || isClearlyHarmlessWord(item.text)) {
          v2Log("post_llm_suppressed", { oneBased: oneBased, preview: item.text.substring(0, 80) });
          toxic = false;
        }
      }

      v2Log("row_decision", {
        oneBased: oneBased,
        preview: item.text.substring(0, 100),
        rawModelToxic: rawToxic,
        score: row.score,
        conf: row.conf,
        scoreOk: scoreOk,
        confOk: confOk,
        finalToxic: toxic,
        category: row.category,
        rationaleHead: (row.rationale || "").substring(0, 120)
      });

      var oi = item.originalIndex;
      var meta = buildMetaFromRow(row, item, toxic);

      results[oi] = Object.assign({}, results[oi], item.msg, {
        isToxic: toxic,
        originalIndex: oi,
        method: "semantic-v2",
        toxicityMeta: meta,
        toxicityClassified: true
      });
    }

    var tail = needsAI.slice(MAX_AI_BATCH);
    if (tail.length > 0) {
      v2Log("llm_tail_local_fallback", { count: tail.length });
      runFallbackForNeedsAiList(tail);
    }

    var flagged = results.filter(function (r) { return r.isToxic; }).length;
    v2Log("batch_exit", { total: results.length, flagged: flagged });

    return results;
  }

  global.__SafePlayAI_ToxicityV2 = {
    checkToxicityBatchV2: checkToxicityBatchV2,
    version: "3.0.0"
  };
})(typeof window !== "undefined" ? window : self);
