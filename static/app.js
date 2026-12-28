/* One controller per page; HTMX fragments contain no executable scripts. */
(() => {
  "use strict";
  let socket = null;
  let reconnect = null;
  let tick = null;
  let cleanup = () => {};
  let activeDrawer = null;

  const notice = (message) => {
    const box = document.getElementById("notice");
    box.replaceChildren();
    const wrap = document.createElement("div");
    wrap.className = "notice-message";
    wrap.setAttribute("role", "status");
    const p = document.createElement("p");
    p.textContent = message;
    wrap.append(p);
    box.append(wrap);
  };

  function applyTheme(theme) {
    const light = theme === "light";
    document.documentElement.dataset.theme = light ? "light" : "dark";
    const button = document.getElementById("theme-toggle");
    if (button) button.setAttribute("aria-pressed", String(light));
  }

  try {
    const savedTheme = localStorage.getItem("lingolyrics-theme");
    if (savedTheme === "dark" || savedTheme === "light") applyTheme(savedTheme);
  } catch {
    /* ignore storage restrictions */
  }

  document.getElementById("theme-toggle")?.addEventListener("click", () => {
    const next =
      document.documentElement.dataset.theme === "light" ? "dark" : "light";
    applyTheme(next);
    try {
      localStorage.setItem("lingolyrics-theme", next);
    } catch {
      /* ignore storage restrictions */
    }
  });

  function closeDrawers() {
    if (!activeDrawer) return;
    activeDrawer.hidden = true;
    activeDrawer = null;
    document.getElementById("drawer-backdrop").hidden = true;
  }

  function openDrawer(id) {
    closeDrawers();
    const drawer = document.getElementById(id);
    if (!drawer) return;
    drawer.hidden = false;
    activeDrawer = drawer;
    document.getElementById("drawer-backdrop").hidden = false;
    drawer.querySelector("input, select, button")?.focus();
  }

  document
    .getElementById("open-search")
    ?.addEventListener("click", () => openDrawer("search-drawer"));
  document
    .getElementById("open-settings")
    ?.addEventListener("click", () => openDrawer("settings-drawer"));
  document
    .getElementById("drawer-backdrop")
    ?.addEventListener("click", closeDrawers);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeDrawers();
  });

  function updateSettingsSummary() {
    const select = document.getElementById("profile");
    const summary = document.getElementById("settings-summary");
    if (!select || !summary) return;
    const raw = select.selectedOptions[0]?.textContent || "Settings";
    const shortModel = raw.split("·")[0].trim();
    const codes = [
      ...document.querySelectorAll(
        '#language-list input[type="checkbox"]:checked',
      ),
    ].map((input) => input.value.toUpperCase());
    summary.textContent = codes.length
      ? `${shortModel} · ${codes.slice(0, 2).join(", ")}${codes.length > 2 ? ` +${codes.length - 2}` : ""}`
      : shortModel;
  }

  function updateProviderHint() {
    const form = document.getElementById("settings-form");
    const select = document.getElementById("profile");
    const hint = document.getElementById("provider-hint");
    if (!form || !select || !hint) return;
    const option = select.selectedOptions[0];
    const provider = option?.dataset.provider || "openrouter";
    const ready =
      provider === "openrouter"
        ? form.dataset.openrouterReady === "true"
        : form.dataset.geminiReady === "true";
    hint.classList.toggle("is-ready", ready);
    if (provider === "openrouter") {
      hint.textContent = ready
        ? "OpenRouter API key detected."
        : "Add OPENROUTER_API_KEY in .env to translate with OpenRouter.";
    } else {
      hint.textContent = ready
        ? "Gemini API key detected."
        : "Add GEMINI_API_KEY in .env to translate directly with Gemini.";
    }
  }

  function renderSelectedLanguageChips() {
    const tray = document.getElementById("selected-languages-chips");
    const counter = document.getElementById("language-count");
    if (!tray || !counter) return;
    const checked = [
      ...document.querySelectorAll(
        '#language-list input[type="checkbox"]:checked',
      ),
    ];
    counter.textContent = `${checked.length} / 5`;
    tray.replaceChildren(
      ...checked.map((input) => {
        const chip = document.createElement("span");
        chip.className = "lang-chip";
        const label = document.createElement("span");
        label.textContent = input.dataset.name || input.value.toUpperCase();
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "lang-chip-remove";
        remove.setAttribute("aria-label", `Remove ${label.textContent}`);
        remove.textContent = "×";
        remove.addEventListener("click", () => {
          input.checked = false;
          input.dispatchEvent(new Event("change", { bubbles: true }));
        });
        chip.append(label, remove);
        return chip;
      }),
    );
    updateSettingsSummary();
  }

  function initializeLyrics() {
    cleanup();
    if (socket) {
      socket.onclose = null;
      socket.close();
      socket = null;
    }
    clearTimeout(reconnect);
    clearInterval(tick);
    const container = document.getElementById("lyrics-container");
    if (!container) {
      document.body.classList.remove("focus-mode");
      return;
    }
    const abort = new AbortController();
    cleanup = () => abort.abort();
    const on = (id, event, handler) =>
      document
        .getElementById(id)
        ?.addEventListener(event, handler, { signal: abort.signal });

    let position = Number(container.dataset.position) || 0;
    let playing = container.dataset.playing === "true";
    let syncedAt = performance.now();
    let active = null;
    const demo = container.dataset.demo === "true";
    const synced = container.dataset.synced === "true";
    const status = document.getElementById("playback-status");
    const progressFill = document.getElementById("playback-progress");
    const miniRecord = document.getElementById("mini-record");
    const lines = [...container.querySelectorAll(".lyric-line")];
    const totalDuration = lines.length
      ? Number(lines.at(-1).dataset.time) + 6
      : 0;

    const currentPosition = () =>
      position + (playing ? (performance.now() - syncedAt) / 1000 : 0);

    function setActiveLine(line, shouldScroll) {
      if (line === active) return;
      active?.classList.remove("active");
      active = line;
      active?.classList.add("active");
      if (
        active &&
        shouldScroll &&
        document.getElementById("follow-lyrics")?.checked
      ) {
        active.scrollIntoView({
          block: "center",
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "instant"
            : "smooth",
        });
      }
    }

    function update() {
      const time = currentPosition();
      miniRecord?.classList.toggle("is-spinning", playing);
      if (!synced) return;
      if (progressFill && totalDuration > 0) {
        const pct = Math.max(0, Math.min(100, (time / totalDuration) * 100));
        progressFill.style.width = `${pct.toFixed(1)}%`;
      }
      const line = lines
        .filter((item) => Number(item.dataset.time) <= time)
        .at(-1);
      setActiveLine(line || null, playing);
      if (demo && playing && time >= totalDuration) {
        playing = false;
        position = 0;
        syncedAt = performance.now();
        miniRecord?.classList.remove("is-spinning");
        if (progressFill) progressFill.style.width = "0%";
        document.getElementById("demo-play").textContent = "▶ Play demo timer";
        status.textContent = "Demo finished · play again to follow the words";
        return;
      }
      if (playing) {
        status.textContent = `${demo ? "Demo timer · no audio" : "Playing on Spotify"} · ${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, "0")}`;
      }
    }

    lines.forEach((line) => {
      line.addEventListener(
        "click",
        () => {
          if (demo && synced) {
            position = Number(line.dataset.time) || 0;
            syncedAt = performance.now();
            update();
          } else {
            setActiveLine(line, false);
          }
        },
        { signal: abort.signal },
      );
    });

    on("show-translations", "change", (event) =>
      container.classList.toggle("hide-translations", !event.target.checked),
    );
    on("show-phonetics", "change", (event) =>
      container.classList.toggle("hide-phonetics", !event.target.checked),
    );
    on("focus-mode", "click", (event) => {
      const enabled = document.body.classList.toggle("focus-mode");
      event.currentTarget.setAttribute("aria-pressed", String(enabled));
    });
    document
      .getElementById("focus-mode")
      ?.setAttribute(
        "aria-pressed",
        String(document.body.classList.contains("focus-mode")),
      );
    on("copy-lyrics", "click", async () => {
      try {
        await navigator.clipboard.writeText(
          lines
            .map((line) => line.querySelector(".line-content").innerText)
            .join("\n\n"),
        );
        notice("Lyrics copied to clipboard.");
      } catch {
        notice("Clipboard access is unavailable. Use Download lyrics instead.");
      }
    });
    on("demo-play", "click", (event) => {
      position = currentPosition();
      syncedAt = performance.now();
      playing = !playing;
      event.currentTarget.textContent = playing
        ? "Ⅱ Pause demo timer"
        : "▶ Play demo timer";
      if (!playing) status.textContent = "Demo timer paused · no audio";
      update();
    });

    function connect() {
      if (abort.signal.aborted) return;
      socket = new WebSocket(
        `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`,
      );
      socket.onmessage = (event) => {
        let data;
        try {
          data = JSON.parse(event.data);
        } catch {
          return;
        }
        if (data.error || data.track_id !== container.dataset.trackId) {
          position = currentPosition();
          playing = false;
          status.textContent =
            data.error ||
            "Spotify changed tracks. Load from Spotify to follow the new song.";
          miniRecord?.classList.remove("is-spinning");
          return;
        }
        position = Number(data.position) || 0;
        playing = Boolean(data.is_playing);
        syncedAt = performance.now();
        if (!playing) status.textContent = "Paused on Spotify";
        update();
      };
      socket.onclose = () => {
        position = currentPosition();
        playing = false;
        miniRecord?.classList.remove("is-spinning");
        status.textContent = "Playback disconnected. Reconnecting…";
        reconnect = setTimeout(connect, 5000);
      };
    }

    if (!demo && container.dataset.trackId) connect();
    tick = setInterval(update, 250);
    update();
  }

  document
    .getElementById("language-search")
    .addEventListener("input", (event) => {
      const query = event.target.value.trim().toLowerCase();
      let visible = 0;
      document.querySelectorAll(".language-option").forEach((label) => {
        label.hidden =
          !label.dataset.language.includes(query) &&
          !label.querySelector("input").value.includes(query);
        if (!label.hidden) visible++;
      });
      document.getElementById("language-empty").hidden = visible > 0;
    });

  document.getElementById("profile").addEventListener("change", (event) => {
    document.getElementById("custom-model-field").hidden =
      event.target.value !== "openrouter/custom";
    updateProviderHint();
    updateSettingsSummary();
  });

  document.getElementById("settings-form").addEventListener("change", () => {
    renderSelectedLanguageChips();
    document.getElementById("settings-status").textContent =
      "Unsaved changes. Save before translating.";
  });

  document
    .getElementById("load-models")
    .addEventListener("click", async (event) => {
      const button = event.currentTarget;
      const status = document.getElementById("model-status");
      button.disabled = true;
      status.textContent = "Loading model catalog…";
      try {
        const response = await fetch("/models/openrouter");
        if (!response.ok) throw new Error();
        const data = await response.json();
        const options = data.models.map((model) => {
          const option = document.createElement("option");
          option.value = model.id;
          option.label = model.price
            ? `${model.name} (${model.price})`
            : model.name;
          return option;
        });
        document
          .getElementById("openrouter-models")
          .replaceChildren(...options);
        status.textContent = `${options.length} models loaded. Type a provider or model name above.`;
      } catch {
        status.textContent =
          "Catalog unavailable. You can still enter a model ID manually.";
      } finally {
        button.disabled = false;
      }
    });

  document.body.addEventListener("click", (event) => {
    if (event.target.closest("[data-dismiss-notice]")) {
      document.getElementById("notice").replaceChildren();
    }
    if (event.target.closest("[data-close-drawer]")) {
      closeDrawers();
    }
    if (event.target.closest("[data-open-settings]")) {
      openDrawer("settings-drawer");
    }
  });
  document.body.addEventListener("htmx:beforeRequest", (event) => {
    document.getElementById("notice").replaceChildren();
    if (event.detail.target.id === "workspace") {
      document.getElementById("workspace").setAttribute("aria-busy", "true");
    }
  });
  document.body.addEventListener("htmx:afterRequest", () =>
    document.getElementById("workspace").removeAttribute("aria-busy"),
  );
  document.body.addEventListener("htmx:afterSwap", (event) => {
    if (event.detail.target.id === "workspace") {
      closeDrawers();
      initializeLyrics();
    } else if (event.detail.target.id === "notice") {
      closeDrawers();
    }
  });
  document.body.addEventListener("htmx:responseError", () =>
    notice(
      "The request failed. Your current lyrics are preserved. Please retry.",
    ),
  );
  document.body.addEventListener("htmx:sendError", () =>
    notice(
      "The app could not be reached. Check that the local server is running.",
    ),
  );
  window.addEventListener("pagehide", () => {
    cleanup();
    clearInterval(tick);
    clearTimeout(reconnect);
    if (socket) {
      socket.onclose = null;
      socket.close();
    }
  });

  updateProviderHint();
  renderSelectedLanguageChips();
  initializeLyrics();
})();
