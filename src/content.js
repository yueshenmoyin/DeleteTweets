(function () {
  const {
    buildDeleteTweetRequest,
    isTweetId,
    normalizeXOrigin
  } = globalThis.SafeXDeleteShared;

  const DEFAULT_DELAY_MS = 1300;
  const RATE_LIMIT_FALLBACK_MS = 60000;
  const MAX_RATE_LIMIT_WAIT_MS = 15 * 60 * 1000;
  const MAX_ERRORS_TO_KEEP = 12;

  const state = {
    running: false,
    stopRequested: false,
    total: 0,
    deleted: 0,
    failed: 0,
    currentId: "",
    lastError: "",
    errors: [],
    startedAt: "",
    finishedAt: ""
  };

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || typeof message.type !== "string") {
      return false;
    }

    if (message.type === "SAFE_X_DELETE_PING") {
      sendResponse({ ok: true, status: publicStatus() });
      return false;
    }

    if (message.type === "SAFE_X_DELETE_STATUS") {
      sendResponse({ ok: true, status: publicStatus() });
      return false;
    }

    if (message.type === "SAFE_X_DELETE_STOP") {
      state.stopRequested = true;
      sendResponse({ ok: true, status: publicStatus() });
      return false;
    }

    if (message.type === "SAFE_X_DELETE_START") {
      const ids = Array.isArray(message.ids) ? message.ids : [];
      startDeletion(ids).catch((error) => {
        state.running = false;
        state.finishedAt = new Date().toISOString();
        rememberError(error.message || String(error));
      });
      sendResponse({ ok: true, status: publicStatus() });
      return false;
    }

    return false;
  });

  async function startDeletion(ids) {
    if (state.running) {
      rememberError("Deletion is already running.");
      return;
    }

    const cleanIds = ids.filter(isTweetId);
    if (cleanIds.length !== ids.length) {
      throw new Error("The deletion list contains invalid tweet IDs.");
    }

    normalizeXOrigin(location.origin);
    resetState(cleanIds.length);

    for (const id of cleanIds) {
      if (state.stopRequested) break;

      state.currentId = id;
      const deleted = await deleteWithRetry(id);
      if (deleted) {
        state.deleted++;
      } else {
        state.failed++;
      }

      await sleep(DEFAULT_DELAY_MS + Math.floor(Math.random() * 500));
    }

    state.running = false;
    state.currentId = "";
    state.finishedAt = new Date().toISOString();
  }

  async function deleteWithRetry(id) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const csrfToken = getCookie("ct0");
      const request = buildDeleteTweetRequest({
        origin: location.origin,
        tweetId: id,
        csrfToken
      });

      try {
        const response = await fetch(request.url, request.options);
        if (response.ok) return true;

        rememberError(`ID ${id}: HTTP ${response.status}`);
        if (response.status === 429 || rateLimitRemaining(response) === 0) {
          await waitForRateLimit(response);
          continue;
        }

        return false;
      } catch (error) {
        rememberError(`ID ${id}: ${error.message || String(error)}`);
        await sleep(3000);
      }
    }

    return false;
  }

  function rateLimitRemaining(response) {
    const raw = response.headers.get("x-rate-limit-remaining");
    if (raw === null) return null;
    const remaining = Number(raw);
    return Number.isFinite(remaining) ? remaining : null;
  }

  async function waitForRateLimit(response) {
    const resetSeconds = Number(response.headers.get("x-rate-limit-reset"));
    let waitMs = RATE_LIMIT_FALLBACK_MS;

    if (Number.isFinite(resetSeconds) && resetSeconds > 0) {
      waitMs = Math.max(resetSeconds * 1000 - Date.now(), RATE_LIMIT_FALLBACK_MS);
    }

    await sleep(Math.min(waitMs, MAX_RATE_LIMIT_WAIT_MS));
  }

  function getCookie(name) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = document.cookie.match(
      new RegExp(`(?:^|; )${escaped}=([^;]*)`)
    );
    return match ? decodeURIComponent(match[1]) : "";
  }

  function resetState(total) {
    state.running = true;
    state.stopRequested = false;
    state.total = total;
    state.deleted = 0;
    state.failed = 0;
    state.currentId = "";
    state.lastError = "";
    state.errors = [];
    state.startedAt = new Date().toISOString();
    state.finishedAt = "";
  }

  function rememberError(message) {
    state.lastError = message;
    state.errors.push(message);
    if (state.errors.length > MAX_ERRORS_TO_KEEP) {
      state.errors.shift();
    }
  }

  function publicStatus() {
    return {
      running: state.running,
      stopRequested: state.stopRequested,
      total: state.total,
      deleted: state.deleted,
      failed: state.failed,
      remaining: Math.max(state.total - state.deleted - state.failed, 0),
      currentId: state.currentId,
      lastError: state.lastError,
      errors: state.errors.slice(),
      startedAt: state.startedAt,
      finishedAt: state.finishedAt
    };
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
})();
