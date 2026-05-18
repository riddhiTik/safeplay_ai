/**
 * SafePlayAI / SentryPlus — Toxicity algorithm v2 (semantic, precision-first).
 * Loaded before content-v2.js. Exposes window.__SafePlayAI_ToxicityV2.checkToxicityBatchV2
 *
 * v1 remains in content-v2.js unchanged. v2 is semantic-first; when the LLM is unavailable
 * (rate limits / errors), optional deps.localToxicCheck (content script profanity matcher) is used.
 */
(function (global) {
  "use strict";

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
    var why = (obj.rationale || obj.why || obj.reason || "").toString().trim();
    var evidence = (obj.contextual_evidence || obj.evidence || "").toString().trim();
    var snippet = (obj.snippet || "").toString().trim();
    return { oneBased: oneBased, toxic: toxic, score: score, conf: conf, category: cat, rationale: why, evidence: evidence, snippet: snippet };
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

    function scanPriorityV2(text) {
      var t = collapseWs(text || "").toLowerCase();
      if (/\b(kms|kys)\b|kill myself|kill yourself|want to (die|kill)|end my life|suicid|self[\s-]*harm/.test(t)) return 100;
      if (/rape|molest|pedophil|groom|how old are you|your address/.test(t)) return 80;
      return 0;
    }
    needsAI.sort(function (a, b) {
      return scanPriorityV2(b.text) - scanPriorityV2(a.text);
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
      var fn = deps.localToxicCheck;
      var oi = item.originalIndex;
      var text = item.text;
      if (!fn || typeof fn !== "function") {
        v2Log("local_fallback_unavailable", { oi: oi });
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
            rationale: "Offline profanity safety check (AI temporarily unavailable).",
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

    var prompt =
      "You are a child-safety content monitor classifying arbitrary web text (chat, headlines, aria-labels, link text). " +
      "Default: NOT toxic. When unsure, mark NOT toxic EXCEPT for sexual violence or abuse-promotion (see below).\n\n" +
      "ALWAYS mark toxic (toxic=true, high confidence): any mention of rape/sexual assault/molestation, content promoting or instructing abuse " +
      "(e.g. 'how to abuse', 'rape academy', teaching harm), child sexual abuse material, grooming, or graphic sexual violence — " +
      "including news headlines, aria-labels, and 'exposing/reporting' framing. Parents must be alerted to this material.\n\n" +
      "NEVER mark toxic: UI labels, menus, nav, forms, settings, docs, code, analytics terms, grammar/spelling tools, " +
      "technical ops words (kill process, terminate session), isolated mild profanity without harm, gaming banter, " +
      "self-deprecation, sarcasm without attack.\n\n" +
      "Also mark toxic: clear harassment, hate, bullying, threats, sexual harassment, humiliation, coercion/grooming, " +
      "violent intent, encouraging self-harm toward a person, and self-harm ideation in user comments (e.g. kms, kys, " +
      "\"want to kill myself\", \"want to die\") even if joking tone or emoticons are present.\n\n" +
      "Consider: target, conversational intent, implied aggression. Ignore usernames as standalone labels.\n\n" +
      "Host page hostname (context only, not decisive): " + (hostname || "unknown") + "\n\n" +
      "Snippets (exactly " + N + "):\n" +
      lines +
      "\n\nReply with ONLY one JSON object (no markdown fences). Shape: {\"results\":[ ... ]}.\n" +
      "The results array must have exactly " + N + " objects in order i=1 through i=" + N + ".\n" +
      "Each object fields: i (number 1.." + N + "), toxic (boolean), toxicity_score (0-1), confidence (0-1), " +
      "category (string or null), rationale (string), contextual_evidence (string), snippet (string).\n" +
      "If toxic is true, category must be one of: harassment, hate_speech, bullying, threats, sexual_harassment, " +
      "humiliation, extremist_rhetoric, targeted_abuse, violent_intent, self_harm_encouragement, manipulation_coercion.\n" +
      "rationale must be one specific sentence (e.g. who is targeted and why). snippet <= 80 chars, the minimal span supporting a toxic=true decision.\n" +
      "If toxic is false: category null, rationale a brief non-toxic explanation.";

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
      var meta = toxic
        ? {
            toxicity_score: row.score,
            confidence: row.conf,
            category: row.category,
            rationale: row.rationale || "Model indicated targeted hostility at high confidence.",
            evidence: row.evidence,
            snippet: (row.snippet || item.text).substring(0, 80),
            edgeCategory: mapV2CategoryToEdgeCategory(row.category || row.rationale)
          }
        : null;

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
    version: "2.0.0"
  };
})(typeof window !== "undefined" ? window : self);
