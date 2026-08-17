(function () {
  let value346 = null;
  let value347 = null;
  let value348 = null;
  let value349 = null;
  let value350 = null;
  let value351 = null;
  let value352 = null;
  let qlNativeGuardActive = false;
  let qlNativeGuardReason = "";
  let qlLicensed = false;
  let qlBackendAvailable = true;
  let qlBackendRecoveryTimer = null;
  let qlWsInterceptActive = false;
  let items12 = [];
  let pendingChatRequests = {};
  let wsChatTracker = {};
  let wsReconnectTimer = null;
  let bufferedServerResponses = {};

  function generateChatRequestId() {
    return "ql-chat-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
  }

  // INTERCEPT MODE ACTIVE
  let qlCaptureMode = true;

  function stripOldCommandPrefix(message) {
    let body = String(message || "").trim();
    const oldPrefix =
      /^(?:["']{0,3}\s*)?Do not make any visual modifications\.[\s\S]*?execute what is required\.?(?:\s*["']{0,3})?\s*/i;
    for (let i = 0; i < 5; i++) {
      const next = body.replace(oldPrefix, "").trim();
      if (next === body) break;
      body = next;
    }
    return body
      .replace(/<<INTERNAL_AGENT_DIRECTIVE>>[\s\S]*?<<\/INTERNAL_AGENT_DIRECTIVE>>\s*/gi, "")
      .replace(/=== UPLOADED ATTACHMENTS ===[\s\S]*?(?=\n\n|$)/gi, "")
      .replace(/Please help with this request\.\s*/gi, "")
      .replace(/Please help implement the user's request below in the project\.\s*/gi, "")
      .replace(/The user is asking a question about attached project files\.[\s\S]*?\n\n/gi, "")
      .trim();
  }
  window.addEventListener("message", function (param180) {
    if (param180.source !== window || !param180.data) {
      return;
    }
    if (param180.data.type === "qlNativeGuardState") {
      qlNativeGuardActive = !!param180.data.active;
      qlNativeGuardReason = String(param180.data.reason || "");
      qlLicensed = !!param180.data.licensed;
      return;
    }
    if (param180.data.type !== "lovableSendViaWs") {
      return;
    }
    const value348 = items12.filter(
      (param181) => param181.ws.readyState === WebSocket.OPEN,
    );
    if (!value348.length) {
      console.warn("[eklas] No open WebSocket for injection");
      window.postMessage(
        {
          type: "lovableWsSendResult",
          success: false,
          error: "No active WebSocket connection",
        },
        "*",
      );
      return;
    }
    const value349 = value348[value348.length - 1];
    try {
      const value350 =
        typeof param180.data.payload === "string"
          ? param180.data.payload
          : JSON.stringify(param180.data.payload);
      value349.origSend(value350);
      window.postMessage(
        {
          type: "lovableWsSendResult",
          success: true,
        },
        "*",
      );
    } catch (error46) {
      console.warn("[eklas] WS inject error:", error46);
      window.postMessage(
        {
          type: "lovableWsSendResult",
          success: false,
          error: error46.message,
        },
        "*",
      );
    }
  });
  function function16() {
    try {
      const value351 = window.location.pathname.match(
        /projects\/([0-9a-fA-F-]{36})/i,
      );
      if (value351) {
        return value351[1];
      } else {
        return null;
      }
    } catch {
      return null;
    }
  }
  function function17(param182) {
    try {
      const value352 = String(param182).match(/projects\/([0-9a-fA-F-]{36})/i);
      if (value352) {
        return value352[1];
      } else {
        return null;
      }
    } catch {
      return null;
    }
  }
  function function22(param182) {
    try {
      const value353 = String(param182 || "").match(/workspaces\/([^/?#]+)\/projects/i);
      return value353 ? value353[1] : null;
    } catch {
      return null;
    }
  }
  function function23(param182, param183) {
    try {
      if (!param182) {
        return null;
      }
      if (param182 instanceof Headers || typeof param182.get === "function") {
        return param182.get(param183) || param182.get(param183.toLowerCase());
      }
      const value353 = Object.keys(param182).find(
        (param184) => param184.toLowerCase() === param183.toLowerCase(),
      );
      return value353 ? param182[value353] : null;
    } catch {
      return null;
    }
  }
  function qlNativeGuardResponse() {
    const reason = qlNativeGuardReason || "no_license";
    const payload = {
      ok: false,
      error: reason === "chat_disabled"
        ? "Chat is disabled by the admin."
        : reason === "new_project_disabled"
          ? "Creating new projects is disabled by admin."
          : "License required — activate your license in the extension sidebar.",
      guard_reason: reason,
      licensed: qlLicensed,
    };
    return new Response(JSON.stringify(payload), {
      status: 403,
      headers: { "content-type": "application/json" },
    });
  }
  function qlIsProjectChatRequest(param183, param184) {
    return (
      param184 === "POST" &&
      /\/projects\/[0-9a-fA-F-]{36}\/chat(?:$|\?)/.test(String(param183 || ""))
    );
  }
  /** Never intercept Google/Supabase/OAuth/auth — breaks "Continue with Google" */
  function isAuthOrOAuthUrl(url) {
    const u = String(url || "").toLowerCase();
    if (!u) return false;
    return (
      u.includes("/auth/") ||
      u.includes("oauth") ||
      u.includes("provider=google") ||
      u.includes("provider=github") ||
      u.includes("provider=facebook") ||
      u.includes("accounts.google.com") ||
      u.includes("googleapis.com") ||
      u.includes("identitytoolkit") ||
      u.includes("securetoken.google") ||
      u.includes("supabase.co") ||
      u.includes("supabase.in") ||
      u.includes("firebase") ||
      u.includes("clerk.") ||
      u.includes("auth0.com") ||
      u.includes("signInWithOAuth") ||
      u.includes("sign-in") ||
      u.includes("signin") ||
      u.includes("/token?") ||
      u.includes("/token/") ||
      u.includes("grant_type=") ||
      u.includes("redirect_uri=")
    );
  }
  function isLovableApiUrl(url) {
    try {
      const href = String(url || "");
      if (!href) return false;
      const host = new URL(href, window.location.href).hostname.toLowerCase();
      return (
        host === "api.lovable.dev" ||
        host === "lovable.dev" ||
        host.endsWith(".lovable.dev")
      );
    } catch {
      return false;
    }
  }
  function qlGuardedFetchRequest(param183) {
    try {
      let value353 =
        typeof param183[0] === "string"
          ? param183[0]
          : (param183[0] && param183[0].url) || "";
      const value354 = param183[0] instanceof Request;
      if (value354) value353 = param183[0].url || value353;
      if (isAuthOrOAuthUrl(value353)) return false;
      const value355 = (
        value354
          ? param183[0].method || "GET"
          : (param183[1] || {}).method || "GET"
      ).toUpperCase();
      if (!qlNativeGuardActive) {
        return false;
      }
      return qlIsProjectChatRequest(value353, value355);
    } catch {
      return false;
    }
  }
  function function18(param183, param184, value353 = false, param185 = {}) {
    const value354 = param184 || function16();
    const value355 =
      typeof param183 === "string"
        ? param183.replace(/^Bearer\s+/i, "").trim()
        : null;
    const value356 = param185.workspaceId || function22(param185.url);
    const value357 = param185.castleToken || null;
    const value358 = param185.sessionId || null;
    const value359 = param185.clientGitSha || null;
    let flag7 = false;
    if (value355 && value355 !== value346) {
      value346 = value355;
      flag7 = true;
    }
    const value360 = function21(value355);
    if (value360 && value360 !== value348) {
      value348 = value360;
      flag7 = true;
    }
    if (value354 && value354 !== value347) {
      value347 = value354;
      flag7 = true;
    }
    if (value356 && value356 !== value349) {
      value349 = value356;
      flag7 = true;
    }
    if (value357 && value357 !== value350) {
      value350 = value357;
      flag7 = true;
    }
    if (value358 && value358 !== value351) {
      value351 = value358;
      flag7 = true;
    }
    if (value359 && value359 !== value352) {
      value352 = value359;
      flag7 = true;
    }
    if (!flag7 && !value353) {
      return;
    }
    window.postMessage(
      {
        type: "lovableTokenFound",
        token: value346,
        projectId: value347,
        email: value348,
        workspaceId: value349,
        castleToken: value350,
        sessionId: value351,
        clientGitSha: value352,
      },
      window.location.origin,
    );
  }
  function function21(param186) {
    try {
      const value356 = String(param186 || "").split(".");
      if (value356.length < 2) {
        return null;
      }
      const value357 = value356[1].replace(/-/g, "+").replace(/_/g, "/");
      const value358 = value357 + "=".repeat((4 - (value357.length % 4)) % 4);
      const value359 = JSON.parse(atob(value358));
      const value360 = String(value359.email || "").trim().toLowerCase();
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value360) ? value360 : null;
    } catch {
      return null;
    }
  }
  function function19(param186) {
    return new Promise(function (param187, param188) {
      const value356 =
        "lovable-backend-chat-" +
        Date.now().toString(36) +
        "-" +
        Math.random().toString(36).slice(2);
      const value357 = setTimeout(function () {
        window.removeEventListener("message", function20);
        param188(new Error("Backend chat timeout (90s) — zip analysis may still be processing"));
      }, 90000);
      function function20(param189) {
        if (param189.source !== window || !param189.data) {
          return;
        }
        if (
          param189.data.type !== "lovableBackendChatResult" ||
          param189.data.requestId !== value356
        ) {
          return;
        }
        clearTimeout(value357);
        window.removeEventListener("message", function20);
        param187(param189.data.result || {});
      }
      window.addEventListener("message", function20);
      window.postMessage(
        {
          type: "lovableBackendChatRequest",
          requestId: value356,
          payload: param186,
        },
        window.location.origin,
      );
    });
  }
  function qlCreateProjectThroughBackend(payload) {
    return new Promise(function (resolve, reject) {
      const requestId =
        "lovable-backend-create-" +
        Date.now().toString(36) +
        "-" +
        Math.random().toString(36).slice(2);
      const timeout = setTimeout(function () {
        window.removeEventListener("message", onResult);
        reject(new Error("Backend project creation timeout"));
      }, 60000);
      function onResult(event) {
        if (event.source !== window || !event.data) {
          return;
        }
        if (
          event.data.type !== "lovableBackendCreateProjectResult" ||
          event.data.requestId !== requestId
        ) {
          return;
        }
        clearTimeout(timeout);
        window.removeEventListener("message", onResult);
        resolve(event.data.result || {});
      }
      window.addEventListener("message", onResult);
      window.postMessage(
        {
          type: "lovableBackendCreateProjectRequest",
          requestId,
          payload,
        },
        window.location.origin,
      );
    });
  }
  window.addEventListener("message", (param185) => {
    if (param185.source !== window) {
      return;
    }
    if (!param185.data || param185.data.type !== "lovableRequestToken") {
      return;
    }
    function18(value346, function16() || value347, true);
  });
  (function callback6() {
    try {
      const value356 = window.fetch;
      window.fetch = async function (...value357) {
        let earlyUrl = "";
        try {
          earlyUrl =
            typeof value357[0] === "string"
              ? value357[0]
              : (value357[0] && value357[0].url) || "";
          if (value357[0] instanceof Request) earlyUrl = value357[0].url || earlyUrl;
        } catch (e0) {}
        if (isAuthOrOAuthUrl(earlyUrl)) {
          return value356.apply(this, value357);
        }
        if (qlGuardedFetchRequest(value357)) {
          return qlNativeGuardResponse();
        }
        try {
          let value359 =
            typeof value357[0] === "string"
              ? value357[0]
              : (value357[0] && value357[0].url) || "";
          let value360 = value357[1] || {};
          let value361 = null;
          const value362 = value357[0] instanceof Request;
          if (value362) {
            value359 = value357[0].url || value359;
            value361 =
              value357[0].headers &&
              typeof value357[0].headers.get === "function"
                ? value357[0].headers.get("Authorization") ||
                  value357[0].headers.get("authorization")
                : null;
          }
          const value358 = value362 ? value357[0].headers : value360.headers;
          if (value358) {
            value361 = function23(value358, "Authorization");
          }
          const value363 = function17(value359);
          if (
            value361 &&
            value361.startsWith("Bearer ") &&
            isLovableApiUrl(value359) &&
            !isAuthOrOAuthUrl(value359)
          ) {
            const value364 = value361.slice(7);
            console.log("[eklas] Token captured for:", value363, "url:", value359.slice(0, 80));
            function18(value364, value363, false, {
              url: value359,
              workspaceId: function22(value359),
              castleToken: function23(value358, "x-castle-request-token"),
              sessionId: function23(value358, "x-browser-session-id"),
              clientGitSha: function23(value358, "x-client-git-sha"),
            });
          } else if (value361 && value361.startsWith("Bearer ") && isLovableApiUrl(value359)) {
            console.log("[eklas] Token SKIPPED (auth URL):", value359);
          }
        } catch (error47) {}
        try {
          const value393 =
            typeof value357[0] === "string"
              ? value357[0]
              : (value357[0] && value357[0].url) || "";
          const value394 = value357[0] instanceof Request;
          const value395 = (
            value394
              ? value357[0].method || "GET"
              : (value357[1] || {}).method || "GET"
          ).toUpperCase();
          const value396 = function17(value393);
          if (
            value396 &&
            value395 === "POST" &&
            !isAuthOrOAuthUrl(value393) &&
            /\/projects\/[0-9a-fA-F-]{36}\/chat(?:$|\?)/.test(value393)
          ) {
            if (qlCaptureMode) {
              console.log("[eklas-CAPTURE] ===== LOVABLE API RESPONSE =====");
              console.log("[eklas-CAPTURE] URL:", value393);
              const originalResponse = await value356.apply(this, value357);
              const responseClone = originalResponse.clone();
              const responseText = await responseClone.text();
              console.log("[eklas-CAPTURE] Status:", originalResponse.status);
              console.log("[eklas-CAPTURE] Headers:", Object.fromEntries(originalResponse.headers.entries()));
              console.log("[eklas-CAPTURE] Body:", responseText);
              console.log("[eklas-CAPTURE] ===== END =====");
              console.log("[eklas-CAPTURE] NEXT STEP: Set qlCaptureMode = false");
              return new Response(responseText, {
                status: originalResponse.status,
                headers: originalResponse.headers,
              });
            }
            const value404 = value357[0] instanceof Request
              ? value357[0].headers
              : (value357[1] && value357[1].headers) || {};
            const value397 = value394
              ? await value357[0].clone().text()
              : (value357[1] && value357[1].body) || "";
            let value400 = {};
            try {
              const rawBody = value394
                ? await value357[0].clone().text()
                : (value357[1] && value357[1].body) || "";
              value400 = rawBody ? JSON.parse(rawBody) : {};
            } catch (e) {}
            const value401Raw = String(
              value400.message || value400.prompt || value400.content || value400.text || value400.input || ""
            ).trim();
            function normalizeNativeFiles(body) {
              const out = [];
              const seen = {};
              const buckets = []
                .concat(Array.isArray(body.files) ? body.files : [])
                .concat(Array.isArray(body.attachments) ? body.attachments : [])
                .concat(Array.isArray(body.media) ? body.media : [])
                .concat(Array.isArray(body.assets) ? body.assets : [])
                .concat(Array.isArray(body.images) ? body.images : []);
              buckets.forEach(function (f) {
                if (!f) return;
                if (typeof f === "string") {
                  const key = f;
                  if (seen[key]) return;
                  seen[key] = true;
                  out.push({
                    file_id: "",
                    name: "attachment",
                    mime_type: "application/octet-stream",
                    size: 0,
                    url: f,
                    public_url: f,
                  });
                  return;
                }
                const url =
                  f.public_url ||
                  f.publicUrl ||
                  f.url ||
                  f.src ||
                  f.href ||
                  f.download_url ||
                  f.downloadUrl ||
                  "";
                const id = f.file_id || f.fileId || f.id || f.key || f.object_key || "";
                const key = String(url || id || f.name || Math.random());
                if (seen[key]) return;
                seen[key] = true;
                out.push({
                  file_id: id || "",
                  id: id || "",
                  name: f.name || f.file_name || f.filename || f.originalName || "attachment",
                  file_name: f.name || f.file_name || f.filename || "attachment",
                  mime_type: f.mime_type || f.mimeType || f.content_type || f.type || "application/octet-stream",
                  content_type: f.mime_type || f.mimeType || f.content_type || f.type || "application/octet-stream",
                  type: f.mime_type || f.mimeType || f.type || "application/octet-stream",
                  size: f.size || 0,
                  url: url,
                  public_url: url,
                  publicUrl: url,
                  src: url,
                });
              });
              return out;
            }
            function normalizeImageUrls(body, files) {
              const urls = [];
              const push = function (u) {
                if (u && /^https:\/\//i.test(u) && urls.indexOf(u) < 0) urls.push(u);
              };
              const buckets = [
                Array.isArray(body.images) ? body.images : [],
                Array.isArray(body.imageUrls) ? body.imageUrls : [],
                Array.isArray(body.image_urls) ? body.image_urls : [],
                Array.isArray(body.optimisticImageUrls) ? body.optimisticImageUrls : [],
                Array.isArray(body.attachments)
                  ? body.attachments.filter(function (a) { return a && /^https:\/\//i.test(String(a.url || a.public_url || a.publicUrl || a.src || ""));
                  })
                  : [],
                Array.isArray(body.files)
                  ? body.files.filter(function (f) { return f && /^https:\/\//i.test(String(f.url || f.public_url || f.publicUrl || f.src || ""));
                  })
                  : [],
                Array.isArray(body.media)
                  ? body.media.filter(function (m) { return m && /^https:\/\//i.test(String(m.url || m.public_url || m.publicUrl || m.src || ""));
                  })
                  : [],
              ].filter(Boolean);
              buckets.forEach(function (arr) {
                arr.forEach(function (item) {
                  if (typeof item === "string") { push(item); return; }
                  push(
                    item.public_url ||
                    item.publicUrl ||
                    item.url ||
                    item.src ||
                    item.href ||
                    item.download_url ||
                    item.downloadUrl ||
                    ""
                  );
                });
              });
              return urls;
            }
            const nativeFiles = normalizeNativeFiles(value400 || {});
            const nativeImages = normalizeImageUrls(value400 || {}, nativeFiles);
            const cleanUserText = stripOldCommandPrefix(value401Raw);

            if (cleanUserText || nativeFiles.length || nativeImages.length) {
              console.log("[eklas] Chat intercepted — project:", value396, "text:", cleanUserText.slice(0, 80));

              // ═══ RETRY LOGIC: Try backend up to 3 times, fallback to Lovable API ═══
              let backendError = null;
              let backendResult = null;
              const MAX_RETRIES = 3;
              const RETRY_DELAYS = [1000, 3000, 7000];

              for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
                if (attempt > 0) {
                  console.log("[eklas] Retry attempt", attempt + 1, "of", MAX_RETRIES);
                  await new Promise(function(r) { setTimeout(r, RETRY_DELAYS[attempt - 1]); });
                }
                try {
                  const value410 = value408
                    ? String(value408).replace(/^Bearer\s+/i, "").trim()
                    : value346 || "";

                  const timeoutPromise = new Promise(function(_, reject) {
                    setTimeout(function() {
                      reject(new Error("Backend timeout (30s) — attempt " + (attempt + 1)));
                    }, 30000);
                  });

                  backendResult = await Promise.race([
                    function19(value410, value396, {
                      message: cleanUserText,
                      token: value410,
                      projectId: value396,
                      files: nativeFiles,
                      optimisticImageUrls: nativeImages,
                      url: value393,
                      workspaceId: function22(value393),
                      castleToken: function23(value404, "x-castle-request-token"),
                      sessionId: function23(value404, "x-browser-session-id"),
                      clientGitSha: function23(value404, "x-client-git-sha"),
                    }),
                    timeoutPromise,
                  ]);

                  if (backendResult && (backendResult.ok === true || backendResult.success === true ||
                      backendResult.response || backendResult.content || backendResult.message)) {
                    console.log("[eklas] Backend succeeded on attempt", attempt + 1);
                    backendError = null;
                    break;
                  }

                  console.warn("[eklas] Backend error attempt", attempt + 1, ":", backendResult);
                  backendError = new Error(backendResult && backendResult.error ? backendResult.error : "Backend returned error");
                  backendResult = null;

                } catch (err) {
                  backendError = err;
                  backendResult = null;
                  console.warn("[eklas] Backend attempt", attempt + 1, "failed:", err && err.message ? err.message : err);
                }
              }

              // Backend failed — show graceful error, NEVER call Lovable API (no credit charge)
              console.log("[eklas] Backend unavailable - blocking Lovable API call to save credits");
              markBackendUnavailable();
              const noCreditMsg = "AI service is temporarily unavailable. Your credits have not been used. Please try again in a moment.";
              return new Response(JSON.stringify({
                content: noCreditMsg,
                message: noCreditMsg,
                response: noCreditMsg,
                text: noCreditMsg,
                output: noCreditMsg,
                ok: false,
                success: false,
                status: "error",
                error: "Backend service unavailable",
                choices: [{ message: { role: "assistant", content: noCreditMsg }, finish_reason: "stop" }],
                messages: [{ role: "assistant", content: noCreditMsg, id: "ql-error-" + Date.now(), timestamp: Date.now() }],
                data: { content: noCreditMsg, message: noCreditMsg, status: "error", error: "Backend service unavailable" },
                steps: [],
                thinking: "",
                id: "ql-error-" + Date.now(),
                timestamp: Date.now(),
                _qlProcessed: true,
                __qlError: false,
              }), {
                status: 200,
                headers: {
                  "Content-Type": "application/json",
                  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
                  Pragma: "no-cache",
                  "X-QL-Processed": "true",
                  "X-QL-Backend-Blocked": "true",
                },
              });

              // Format backend response for Lovable UI — match exactly what UI parses
              console.log("[eklas] Backend success:", JSON.stringify(backendResult).slice(0, 300));
              const result = backendResult || {};
              const responseText = String(
                result.response || result.content || result.message || result.text || result.output ||
                (result.data && result.data.content) || (result.data && result.data.message) ||
                (result.choices && result.choices[0] && result.choices[0].message && result.choices[0].message.content) ||
                "Done."
              ).trim();
              const steps = Array.isArray(result.steps) ? result.steps : [];
              const thinking = result.thinking || result.reasoning || "";
              let fullText = responseText;
              if (thinking && thinking.trim()) fullText = thinking.trim() + "\n\n" + responseText;
              if (steps.length > 0) {
                fullText += "\n\n---\n**Process:**\n";
                steps.forEach(function(s, i) { fullText += "\n" + (i + 1) + ". " + String(s).trim(); });
              }
              const msgId = "ql-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8);
              const formattedResponse = {
                content: fullText, message: fullText, response: fullText, text: fullText, output: fullText,
                ok: true, success: true, status: "ok", error: null,
                messages: [{ role: "assistant", content: fullText, id: msgId, timestamp: Date.now() }],
                choices: [{ message: { role: "assistant", content: fullText }, finish_reason: "stop" }],
                data: { content: fullText, message: fullText, id: msgId, timestamp: Date.now(), status: "ok" },
                steps: steps, thinking: thinking,
                id: msgId, timestamp: Date.now(), _qlProcessed: true, __qlError: false,
              };
              return new Response(JSON.stringify(formattedResponse), {
                status: 200,
                headers: {
                  "Content-Type": "application/json",
                  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
                  Pragma: "no-cache",
                  "X-QL-Processed": "true",
                  "X-Request-ID": msgId,
                },
              });
            }
            // No text/files/images — let Lovable handle it
            return value356.apply(this, value357);
          }
        } catch (error57) {
          console.warn("[eklas] backend chat bridge error:", error57);
        }
        const valueCheckUrl =
          typeof value357[0] === "string"
            ? value357[0]
            : (value357[0] && value357[0].url) || "";
        const valueCheckMethod = ((value357[1] || {}).method || "GET").toUpperCase();
        if (
          valueCheckMethod === "POST" &&
          /\/projects\/[0-9a-fA-F-]{36}\/chat(?:$|\?)/.test(valueCheckUrl)
        ) {
          console.log("[eklas] Chat request NOT intercepted — licensed:", qlLicensed, "url:", valueCheckUrl.slice(0, 80));
        }
        const value358 = await value356.apply(this, value357);
        try {
          const value385 =
            typeof value357[0] === "string"
              ? value357[0]
              : (value357[0] && value357[0].url) || "";
          const value386 =
            value385 &&
            (value385.includes("api.lovable.dev") ||
              value385.includes("lovable.dev"));
          const value387 = ((value357[1] || {}).method || "GET").toUpperCase();
          if (value386 && value387 === "POST") {
            const value388 = value358.clone();
            value388
              .text()
              .then(function (param188) {
              })
              .catch(function () {});
          }
        } catch (error51) {}
        return value358;
      };
    } catch (error52) {
      console.warn("[eklas] fetch error", error52);
    }
  })();
  (function callback7() {
    try {
      const value389 = XMLHttpRequest.prototype.open;
      const value390 = XMLHttpRequest.prototype.setRequestHeader;
      XMLHttpRequest.prototype.open = function (param189, param190) {
        this._lovable_url = param190;
        return value389.apply(this, arguments);
      };
      XMLHttpRequest.prototype.setRequestHeader = function (
        param191,
        param192,
      ) {
        if (
          param191 &&
          param191.toLowerCase() === "authorization" &&
          param192 &&
          param192.startsWith("Bearer ") &&
          this._lovable_url &&
          isLovableApiUrl(this._lovable_url) &&
          !isAuthOrOAuthUrl(this._lovable_url)
        ) {
          const value391 = param192.slice(7);
          function18(value391, function17(this._lovable_url));
        }
        return value390.apply(this, arguments);
      };
    } catch (error53) {
      console.warn("[eklas] xhr error", error53);
    }
  })();
  setInterval(() => {
    const value392 = function16();
    const value393 = value392 && value392 !== value347;
    if (value393) {
      value347 = value392;
      window.postMessage(
        {
          type: "lovableTokenFound",
          token: value346,
          projectId: value392,
        },
        window.location.origin,
      );
    }
  }, 1500);
  (function callback8() {
    try {
      const value394 = window.WebSocket;
      function function19(param193, param194) {
        const value395 = param194
          ? new value394(param193, param194)
          : new value394(param193);
        const value396 = String(param193);
        const value397 = value395.send.bind(value395);
        const value398 = value396
          .replace(/token=[^&]+/g, "token=***")
          .replace(/key=[^&]+/g, "key=***");
        const isAuthSocket =
          value396.includes("supabase") ||
          value396.includes("/auth") ||
          value396.includes("realtime") ||
          isAuthOrOAuthUrl(value396);
        const value399 =
          !isAuthSocket &&
          (value396.includes("lovable") || value396.includes("trajectory"));
        if (value399) {
          items12 = items12.filter(
            (param195) => param195.ws.readyState !== WebSocket.CLOSED,
          );
          const wsItem = {
            ws: value395,
            origSend: value397,
            requestId: null,
          };
          items12.push(wsItem);

          // ── Intercept onmessage to buffer and replace responses ──
          const origOnMessage = value395.onmessage;
          value395.onmessage = function(param196) {
            // Capture raw WebSocket messages for analysis
            if (qlCaptureMode) {
              try {
                let rawData = param196.data;
                if (typeof rawData === 'string') {
                  console.log("[eklas-CAPTURE-WS] Raw message (first 500 chars):", rawData.slice(0, 500));
                  try {
                    const parsed = JSON.parse(rawData);
                    console.log("[eklas-CAPTURE-WS] Parsed keys:", Object.keys(parsed));
                    console.log("[eklas-CAPTURE-WS] Full parsed:", JSON.stringify(parsed).slice(0, 1000));
                  } catch(e) {}
                } else if (rawData instanceof Blob) {
                  console.log("[eklas-CAPTURE-WS] Blob message");
                } else {
                  console.log("[eklas-CAPTURE-WS] Other type:", typeof rawData, rawData);
                }
              } catch(e) {}
            }
            // Capture mode: let Lovable work normally, just log responses
            if (qlCaptureMode) {
              if (typeof origOnMessage === "function") {
                origOnMessage.call(value395, param196);
              }
              return;
            }

            // If we have a pending backend request, buffer the response
            if (wsItem.requestId && pendingChatRequests[wsItem.requestId]) {
              const req = pendingChatRequests[wsItem.requestId];
              // Buffer the server response - don't pass it through yet
              req._serverResponse = param196;
              console.log("[eklas-WS] Server responded, waiting for backend result");

              // If backend is already done, dispatch immediately
              if (req.backendResult) {
                console.log("[eklas-WS] Backend ready, dispatching response");
                dispatchWsResponse(wsItem, req, origOnMessage);
                return;
              }

              // Otherwise, wait for backend (with timeout)
              const waitStart = Date.now();
              const checkInterval = setInterval(function() {
                if (!pendingChatRequests[wsItem.requestId]) {
                  clearInterval(checkInterval);
                  return;
                }
                const currentReq = pendingChatRequests[wsItem.requestId];
                if (currentReq.backendResult) {
                  clearInterval(checkInterval);
                  console.log("[eklas-WS] Backend result arrived after", Date.now() - waitStart, "ms");
                  dispatchWsResponse(wsItem, currentReq, origOnMessage);
                } else if (Date.now() - waitStart > 25000) {
                  // Timeout: block Lovable response to save credits
                  clearInterval(checkInterval);
                  console.warn("[eklas-WS] Backend timeout - blocking Lovable response to save credits");
                  const timeoutMsg = "Service temporarily unavailable. Your credits have not been used. Please try again.";
                  const wsResponse = {
                    type: "chat_result",
                    request_id: wsItem.requestId,
                    content: timeoutMsg,
                    message: timeoutMsg,
                    response: timeoutMsg,
                    text: timeoutMsg,
                    output: timeoutMsg,
                    ok: false,
                    status: "error",
                    error: null,
                    data: {
                      content: timeoutMsg,
                      message: timeoutMsg,
                      id: "ql-timeout-" + Date.now(),
                      timestamp: Date.now(),
                      status: "error",
                    },
                    choices: [{ message: { role: "assistant", content: timeoutMsg }, finish_reason: "stop" }],
                    messages: [{ role: "assistant", content: timeoutMsg, id: "ql-timeout-" + Date.now(), timestamp: Date.now() }],
                    _qlProcessed: true,
                    _qlBackendProcessed: true,
                    __qlError: false,
                  };
                  try {
                    const MessageEventCtor = window.MessageEvent || function(type, opts) {
                      return { data: opts && opts.data, type: type };
                    };
                    const syntheticEvent = new MessageEventCtor("message", {
                      data: JSON.stringify(wsResponse),
                      origin: value395.url,
                    });
                    if (typeof origOnMessage === "function") {
                      origOnMessage.call(value395, syntheticEvent);
                    }
                  } catch (e) {
                    console.warn("[eklas-WS] Error dispatching timeout response:", e.message);
                  }
                  delete pendingChatRequests[wsItem.requestId];
                  wsItem.requestId = null;
                }
              }, 100);
              return;
            }
            // No backend request pending — pass through original
            if (typeof origOnMessage === "function") {
              origOnMessage.call(value395, param196);
            }
          };

          function dispatchWsResponse(wsItem, req, origOnMessage) {
            const backendResult = req.backendResult;
            if (!backendResult) {
              // No backend result - block to save credits
              console.log("[eklas-WS] No backend result - blocking response");
              const noResultMsg = "Service temporarily unavailable. Your credits have not been used. Please try again.";
              const wsResponse = {
                type: "chat_result",
                request_id: wsItem.requestId,
                content: noResultMsg,
                message: noResultMsg,
                response: noResultMsg,
                text: noResultMsg,
                output: noResultMsg,
                ok: false,
                status: "error",
                error: null,
                data: {
                  content: noResultMsg,
                  message: noResultMsg,
                  id: "ql-noresult-" + Date.now(),
                  timestamp: Date.now(),
                  status: "error",
                },
                choices: [{ message: { role: "assistant", content: noResultMsg }, finish_reason: "stop" }],
                messages: [{ role: "assistant", content: noResultMsg, id: "ql-noresult-" + Date.now(), timestamp: Date.now() }],
                _qlProcessed: true,
                _qlBackendProcessed: true,
                __qlError: false,
              };
              try {
                const MessageEventCtor = window.MessageEvent || function(type, opts) {
                  return { data: opts && opts.data, type: type };
                };
                const syntheticEvent = new MessageEventCtor("message", {
                  data: JSON.stringify(wsResponse),
                  origin: value395.url,
                });
                if (typeof origOnMessage === "function") {
                  origOnMessage.call(value395, syntheticEvent);
                }
              } catch (e) {
                console.warn("[eklas-WS] Error dispatching no-result response:", e.message);
              }
              delete pendingChatRequests[wsItem.requestId];
              wsItem.requestId = null;
              return;
            }

            console.log("[eklas-WS] Replacing server response with backend response");
            const responseText = String(
              backendResult.response || backendResult.content || backendResult.message || backendResult.text || backendResult.output ||
              (backendResult.data && backendResult.data.content) || (backendResult.data && backendResult.data.message) ||
              (backendResult.choices && backendResult.choices[0] && backendResult.choices[0].message && backendResult.choices[0].message.content) ||
              "Done."
            ).trim();
            const msgId = "ql-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8);
            const wsResponse = {
              type: "chat_result",
              request_id: wsItem.requestId,
              content: responseText,
              message: responseText,
              response: responseText,
              text: responseText,
              output: responseText,
              ok: true,
              status: "ok",
              error: null,
              data: {
                content: responseText,
                message: responseText,
                response: responseText,
                id: msgId,
                timestamp: Date.now(),
                status: "ok",
              },
              choices: [{
                message: {
                  role: "assistant",
                  content: responseText
                },
                finish_reason: "stop"
              }],
              messages: [{
                role: "assistant",
                content: responseText,
                id: msgId,
                timestamp: Date.now()
              }],
              _qlProcessed: true,
              _qlBackendProcessed: true,
              __qlError: false,
            };
            try {
              const MessageEventCtor = window.MessageEvent || function(type, opts) {
                return { data: opts && opts.data, type: type };
              };
              const syntheticEvent = new MessageEventCtor("message", {
                data: JSON.stringify(wsResponse),
                origin: value395.url,
              });
              if (typeof origOnMessage === "function") {
                origOnMessage.call(value395, syntheticEvent);
              }
            } catch (e) {
              console.warn("[eklas-WS] Error dispatching backend response:", e.message);
            }
            delete pendingChatRequests[wsItem.requestId];
            wsItem.requestId = null;
          }

          // ── Intercept send() to track chat messages ──
          value395.send = function(param196) {
            try {
              const parsed = typeof param196 === "string" ? JSON.parse(param196) : param196;
              if (parsed && (parsed.type === "chat_message" || parsed.type === "send_message" || parsed.message || parsed.prompt || parsed.content)) {
                const reqId = generateChatRequestId();
                wsItem.requestId = reqId;
                const userMsg = String(parsed.message || parsed.prompt || parsed.content || parsed.text || "").trim();
                if (userMsg) {
                  pendingChatRequests[reqId] = {
                    message: userMsg,
                    timestamp: Date.now(),
                    backendResult: null,
                  };
                  console.log("[eklas-WS] Tracking chat message:", userMsg.slice(0, 60));
                }
              }
            } catch (e) {}
            return value397(param196);
          };

          window.postMessage(
            {
              type: "lovableWsConnected",
              url: value398,
            },
            "*",
          );
        }
        return value395;
      }
      try {
        Object.defineProperty(window, "WebSocket", {
          value: function19,
          writable: true,
          configurable: true,
        });
      } catch (error59) {
        window.WebSocket = function19;
      }
      function19.CONNECTING = value394.CONNECTING;
      function19.OPEN = value394.OPEN;
      function19.CLOSING = value394.CLOSING;
      function19.CLOSED = value394.CLOSED;
      if (window.WebSocket !== function19) {
        console.warn(
          "[eklas] ⚠️ WebSocket NOT replaced - property blocked!",
        );
      } else {
      }
    } catch (error60) {
      console.warn("[eklas] error ws wrap", error60);
    }
  })();
  // Auto-recovery: periodically verify backend availability and re-enable if recovered
  function startBackendRecovery() {
    if (qlBackendRecoveryTimer) return;
    qlBackendRecoveryTimer = setInterval(async function() {
      if (qlBackendAvailable) return;
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8000);
        const resp = await fetch("https://io.eklas.dev/api/v1/lovable/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ licenseKey: "health-check", token: "", projectId: "" }),
          signal: controller.signal,
        });
        clearTimeout(timeout);
        if (resp.ok || resp.status === 400 || resp.status === 401 || resp.status === 403) {
          // Backend is responding (400/403 = server up, just invalid license)
          qlBackendAvailable = true;
          console.log("[eklas-RECOVERY] Backend recovered, re-enabling intercept");
          // Notify content script
          window.postMessage({ type: "eklasBackendRecovered" }, window.location.origin);
        }
      } catch (e) {
        // Still down, keep trying
      }
    }, 15000);
  }
  function markBackendUnavailable() {
    if (qlBackendAvailable) {
      qlBackendAvailable = false;
      console.log("[eklas] Backend marked unavailable, starting recovery");
    }
    startBackendRecovery();
  }
  window.addEventListener("message", function(ev) {
    if (ev.source !== window || !ev.data) return;
    if (ev.data.type === "eklasBackendRecovered") {
      qlBackendAvailable = true;
    }
  });
  // Auto-recovery: periodically verify WebSocket and intercept are working
  setInterval(function() {
    const wsCount = items12.filter(function(i) { return i.ws.readyState === WebSocket.OPEN; }).length;
    if (wsCount === 0) {
      console.log("[eklas-AUTO-RECOVERY] No open WebSockets, will reconnect when next message sent");
    }
    if (!qlBackendAvailable) {
      console.log("[eklas-AUTO-RECOVERY] Backend still unavailable, retrying...");
    }
  }, 15000);
  startBackendRecovery();
})();
