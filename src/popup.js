(function () {
  const { parseArchiveText } = globalThis.SafeXDeleteShared;

  const elements = {
    archiveFile: document.getElementById("archiveFile"),
    archiveWarning: document.getElementById("archiveWarning"),
    confirmSafety: document.getElementById("confirmSafety"),
    lastError: document.getElementById("lastError"),
    pageStatusDot: document.getElementById("pageStatusDot"),
    postCount: document.getElementById("postCount"),
    progressBar: document.getElementById("progressBar"),
    progressText: document.getElementById("progressText"),
    queuedCount: document.getElementById("queuedCount"),
    replyCount: document.getElementById("replyCount"),
    runState: document.getElementById("runState"),
    startButton: document.getElementById("startButton"),
    stopButton: document.getElementById("stopButton"),
    summaryPanel: document.getElementById("summaryPanel")
  };

  let parsedArchive = null;
  let pollTimer = null;

  elements.archiveFile.addEventListener("change", handleFileChange);
  elements.confirmSafety.addEventListener("change", updateStartButton);
  elements.startButton.addEventListener("click", startDeletion);
  elements.stopButton.addEventListener("click", stopDeletion);

  pingActiveTab();

  async function handleFileChange() {
    const file = elements.archiveFile.files && elements.archiveFile.files[0];
    parsedArchive = null;
    resetSummary();

    if (!file) {
      setStateText("等待文件");
      return;
    }

    try {
      const result = parseArchiveText(await file.text());
      parsedArchive = result;
      renderArchiveSummary(result);
      setStateText(result.ids.length ? "准备删除" : "没有可删除 ID");
    } catch (error) {
      showError(error.message || String(error));
      setStateText("文件不可用");
    }

    updateStartButton();
  }

  async function startDeletion() {
    if (!parsedArchive || !parsedArchive.ids.length) return;

    const tab = await getActiveTab();
    if (!tab || !isXTab(tab.url)) {
      showError("请先打开 x.com 或 twitter.com 页面，并保持登录。");
      return;
    }

    const count = parsedArchive.ids.length;
    const confirmed = confirm(
      `即将永久删除 ${count} 条内容。这个操作不能撤销，确认继续？`
    );
    if (!confirmed) return;

    setBusy(true);
    showError("");

    try {
      await sendToActiveTab({
        type: "SAFE_X_DELETE_START",
        ids: parsedArchive.ids
      });
      startPolling();
    } catch (error) {
      setBusy(false);
      showError(error.message || String(error));
    }
  }

  async function stopDeletion() {
    try {
      await sendToActiveTab({ type: "SAFE_X_DELETE_STOP" });
      setStateText("正在停止");
    } catch (error) {
      showError(error.message || String(error));
    }
  }

  async function pingActiveTab() {
    try {
      const tab = await getActiveTab();
      if (!tab || !isXTab(tab.url)) {
        elements.pageStatusDot.classList.remove("ready");
        setStateText("请打开 X 页面");
        return;
      }

      await sendToActiveTab({ type: "SAFE_X_DELETE_PING" });
      elements.pageStatusDot.classList.add("ready");
      startPolling();
    } catch (_error) {
      elements.pageStatusDot.classList.remove("ready");
      setStateText("刷新 X 页面后重试");
    }
  }

  function startPolling() {
    if (pollTimer) clearInterval(pollTimer);
    pollStatus();
    pollTimer = setInterval(pollStatus, 1000);
  }

  async function pollStatus() {
    try {
      const response = await sendToActiveTab({ type: "SAFE_X_DELETE_STATUS" });
      if (response && response.status) {
        renderStatus(response.status);
      }
    } catch (_error) {
      if (pollTimer) clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function renderArchiveSummary(result) {
    elements.summaryPanel.hidden = false;
    elements.queuedCount.textContent = String(result.ids.length);
    elements.postCount.textContent = String(result.stats.posts);
    elements.replyCount.textContent = String(result.stats.replies);

    const warning = result.warnings[0] || "";
    elements.archiveWarning.hidden = !warning;
    elements.archiveWarning.textContent = warning;
  }

  function renderStatus(status) {
    const completed = status.deleted + status.failed;
    const total = status.total || 0;

    elements.progressBar.max = Math.max(total, 1);
    elements.progressBar.value = completed;
    elements.progressText.textContent = `${completed} / ${total}`;
    elements.stopButton.disabled = !status.running;
    setBusy(status.running);

    if (status.running) {
      setStateText(status.stopRequested ? "正在停止" : "删除中");
    } else if (total > 0 && status.finishedAt) {
      setStateText(status.stopRequested ? "已停止" : "已结束");
    }

    showError(status.lastError || "");
  }

  function resetSummary() {
    elements.summaryPanel.hidden = true;
    elements.archiveWarning.hidden = true;
    elements.archiveWarning.textContent = "";
    elements.queuedCount.textContent = "0";
    elements.postCount.textContent = "0";
    elements.replyCount.textContent = "0";
    elements.progressBar.value = 0;
    elements.progressBar.max = 1;
    elements.progressText.textContent = "0 / 0";
    showError("");
    updateStartButton();
  }

  function updateStartButton() {
    elements.startButton.disabled =
      !parsedArchive ||
      !parsedArchive.ids.length ||
      !elements.confirmSafety.checked;
  }

  function setBusy(running) {
    elements.startButton.disabled = running || !canStart();
    elements.stopButton.disabled = !running;
  }

  function canStart() {
    return Boolean(
      parsedArchive && parsedArchive.ids.length && elements.confirmSafety.checked
    );
  }

  function setStateText(text) {
    elements.runState.textContent = text;
  }

  function showError(message) {
    elements.lastError.hidden = !message;
    elements.lastError.textContent = message;
  }

  function getActiveTab() {
    return new Promise((resolve) => {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        resolve(tabs && tabs[0]);
      });
    });
  }

  function sendToActiveTab(message) {
    return getActiveTab().then(
      (tab) =>
        new Promise((resolve, reject) => {
          if (!tab || !tab.id) {
            reject(new Error("没有找到当前标签页。"));
            return;
          }

          chrome.tabs.sendMessage(tab.id, message, (response) => {
            const error = chrome.runtime.lastError;
            if (error) {
              reject(new Error("请刷新当前 X 页面后再试。"));
              return;
            }
            resolve(response);
          });
        })
    );
  }

  function isXTab(url) {
    try {
      const host = new URL(url).hostname;
      return host === "x.com" || host === "twitter.com";
    } catch (_error) {
      return false;
    }
  }
})();
