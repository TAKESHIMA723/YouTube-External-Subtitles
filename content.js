(function () {
  const STORAGE_KEY = "yt_ext_subtitles_enabled";
  const SUBTITLE_DIV_ID = "yt-external-subtitle-box";
  const TOGGLE_BTN_ID = "yt-ext-sub-toggle";

  let enabled = true;
  let observer = null;
  let subtitleBox = null;

  // ストレージから設定を読み込んで初期化
  try {
    chrome.storage.sync.get([STORAGE_KEY], (result) => {
      enabled = result[STORAGE_KEY] !== false;
      init();
    });
  } catch (_) {
    init();
  }

  function init() {
    waitForPlayer(() => {
      createPlayerButton();
      if (enabled) startObserver();
    });

    // YouTube SPA のページ遷移完了イベント
    document.addEventListener("yt-navigate-finish", () => {
      const box = document.getElementById(SUBTITLE_DIV_ID);
      if (box) box.remove();
      subtitleBox = null;
      stopObserver();

      const btn = document.getElementById(TOGGLE_BTN_ID);
      if (btn) btn.remove();

      waitForPlayer(() => {
        createPlayerButton();
        if (enabled) startObserver();
      });
    });

    // シアター ↔ 通常モード切替の検出
    const watchFlexyObserver = new MutationObserver(() => {
      const box = document.getElementById(SUBTITLE_DIV_ID);
      if (box) box.remove();
      subtitleBox = null;
      stopObserver();

      if (enabled) {
        waitForPlayer(() => startObserver());
      }
    });

    const attachWatchFlexyObserver = () => {
      watchFlexyObserver.disconnect();
      const wf = document.querySelector("ytd-watch-flexy");
      if (wf) watchFlexyObserver.observe(wf, { attributes: true, attributeFilter: ["theater"] });
    };
    attachWatchFlexyObserver();
    document.addEventListener("yt-navigate-finish", attachWatchFlexyObserver);
  }

  function waitForPlayer(callback) {
    const check = setInterval(() => {
      const player = document.querySelector("#movie_player");
      const captionContainer = document.querySelector(".ytp-caption-window-container");
      const anchor = isTheaterMode() ? player : document.querySelector("#below");
      const subtitlesBtn = document.querySelector(".ytp-subtitles-button");
      if (player && captionContainer && anchor && subtitlesBtn) {
        clearInterval(check);
        callback();
      }
    }, 500);
  }

  // --- プレイヤー内トグルボタン ---

  function createPlayerButton() {
    if (document.getElementById(TOGGLE_BTN_ID)) return;

    const subtitlesBtn = document.querySelector(".ytp-subtitles-button");
    if (!subtitlesBtn) return;

    const btn = document.createElement("button");
    btn.id = TOGGLE_BTN_ID;
    btn.className = "ytp-button yt-ext-sub-toggle-btn";
    syncButtonState(btn);

    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      e.stopImmediatePropagation();
      e.preventDefault();
      enabled = !enabled;
      try {
        chrome.storage.sync.set({ [STORAGE_KEY]: enabled });
      } catch (_) {}
      syncButtonState(btn);

      if (enabled) {
        startObserver();
      } else {
        stopObserver();
        clearSubtitleBox();
        showOriginalCaptions();
      }
    });

    subtitlesBtn.insertAdjacentElement("afterend", btn);
  }

  function syncButtonState(btn) {
    if (!btn) btn = document.getElementById(TOGGLE_BTN_ID);
    if (!btn) return;
    btn.title = enabled ? "外部字幕: ON" : "外部字幕: OFF";
    btn.setAttribute("data-enabled", enabled ? "true" : "false");
    btn.textContent = "OUTCC";
  }

  // --- 字幕ボックス ---

  function isTheaterMode() {
    const watchFlexy = document.querySelector("ytd-watch-flexy");
    return watchFlexy && watchFlexy.hasAttribute("theater");
  }

  function getInsertionAnchor() {
    if (isTheaterMode()) {
      return document.querySelector("#movie_player");
    }
    return document.querySelector("#below") || null;
  }

  function createSubtitleBox() {
    const existing = document.getElementById(SUBTITLE_DIV_ID);
    if (existing) {
      subtitleBox = existing;
      return;
    }

    const anchor = getInsertionAnchor();
    if (!anchor) return;

    subtitleBox = document.createElement("div");
    subtitleBox.id = SUBTITLE_DIV_ID;

    if (isTheaterMode()) {
      anchor.parentNode.insertBefore(subtitleBox, anchor.nextSibling);
    } else {
      anchor.parentNode.insertBefore(subtitleBox, anchor);
    }
  }

  function clearSubtitleBox() {
    if (subtitleBox) {
      subtitleBox.textContent = "";
      subtitleBox.style.display = "none";
    }
  }

  function hideOriginalCaptions() {
    document.querySelectorAll(".ytp-caption-window-container").forEach((el) => {
      el.style.setProperty("visibility", "hidden", "important");
    });
  }

  function showOriginalCaptions() {
    document.querySelectorAll(".ytp-caption-window-container").forEach((el) => {
      el.style.removeProperty("visibility");
    });
  }

  function startObserver() {
    if (observer) observer.disconnect();

    createSubtitleBox();
    if (subtitleBox) subtitleBox.style.display = "block";
    hideOriginalCaptions();

    const captionContainer = document.querySelector(".ytp-caption-window-container");
    if (!captionContainer) return;

    observer = new MutationObserver(() => {
      if (!enabled) return;
      hideOriginalCaptions();

      const segments = captionContainer.querySelectorAll(".ytp-caption-segment");
      const lines = [];
      segments.forEach((seg) => {
        const text = seg.textContent.trim();
        if (text) lines.push(text);
      });

      if (subtitleBox) {
        subtitleBox.textContent = lines.join(" ");
      }
    });

    observer.observe(captionContainer, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  }

  function stopObserver() {
    if (observer) {
      observer.disconnect();
      observer = null;
    }
  }
})();
