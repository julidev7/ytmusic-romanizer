// The static styles.css can't reliably reference the bundled font files:
// relative url() paths in a declaratively-injected content script stylesheet
// resolve against the *page's* origin (music.youtube.com), not the
// extension's, so the browser ends up requesting a URL that doesn't exist
// on YT Music's server. chrome.runtime.getURL() always returns the correct
// chrome-extension://<id>/... path regardless of page origin, so we build
// the @font-face rules here and inject them once as a <style> tag.
(function injectFontFace() {
  const weights = [
    { file: "PlusJakartaSans-Regular.woff2", weight: 400, style: "normal" },
    { file: "PlusJakartaSans-SemiBold.woff2", weight: 600, style: "normal" },
    { file: "PlusJakartaSans-Italic.woff2", weight: 400, style: "italic" },
  ];

  const css = weights
    .map(
      ({ file, weight, style }) => `
    @font-face {
      font-family: "Plus Jakarta Sans";
      font-style: ${style};
      font-weight: ${weight};
      font-display: swap;
      src: url("${chrome.runtime.getURL(`fonts/${file}`)}") format("woff2");
    }`,
    )
    .join("\n");

  const styleTag = document.createElement("style");
  styleTag.id = "ytm-lyrics-popup-fontface";
  styleTag.textContent = css;
  document.head.appendChild(styleTag);
})();

const Popup = {
  element: null,
  romanization: true,

  show() {
    if (this.element) return this.hide();
    const root = LyricsView.create();
    this.element = root;
    this.events = new AbortController();
    document.body.append(root);
    this.bindEvents(root);
    this.setRomanization(this.romanization);
    this.loadLyricsForCurrentSong();
    this.watcher = setInterval(() => {
      const song = SongService.getCurrentSong();
      if (LyricsService.cacheKey(song) !== this.currentKey) this.loadLyricsForCurrentSong(song);
      this.updateCover();
      if (root.classList.contains("full")) NoraebangQueue.refresh(root);
    }, 1200);
    this.clock = setInterval(() => {
      if (root.classList.contains("full")) NoraebangPlayer.refresh(root);
      if (this.lines) this.updateActiveLine();
    }, 250);
  },

  hide() {
    if (!this.element) return;
    clearInterval(this.watcher);
    clearInterval(this.clock);
    clearTimeout(this.resumeTimer);
    this.events.abort();
    this.element.remove();
    this.element = null;
    this.lines = null;
  },

  updateCover() {
    const image = this.element.querySelector("img");
    const src = NoraebangPlayer.cover();
    if (!src) {
      image.hidden = true;
      image.removeAttribute("src");
    } else if (image.getAttribute("src") !== src) {
      image.hidden = false;
      image.src = src;
    }
  },

  updateTitle(title) {
    if (this.element) this.element.querySelector("#lyrics-title").textContent = title;
  },

  updateLyrics(text, loading = false) {
    if (!this.element) return;
    this.lines = null;
    this.activeIndex = -1;
    clearTimeout(this.resumeTimer);
    this.resumeTimer = null;
    LyricsView.message(this.element, text, loading);
  },

  async loadLyricsForCurrentSong(song = SongService.getCurrentSong()) {
    const root = this.element;
    const request = Symbol();
    this.request = request;
    this.currentKey = LyricsService.cacheKey(song);
    this.updateTitle(song.title || "Lyrics");
    root.querySelector("small").textContent = song.artist || "";
    this.updateCover();
    if (!song.title) return this.updateLyrics("No song playing.");
    this.updateLyrics("Loading lyrics…", true);
    try {
      const lyrics = await LyricsService.search(song);
      // Do not let a slow lookup overwrite the next track or a reopened panel.
      if (this.element !== root || this.request !== request) return;
      if (lyrics?.instrumental) return this.updateLyrics("This track is instrumental.");
      if (!lyrics?.syncedLyrics?.length && !lyrics?.originalLyrics?.trim()) {
        return this.updateLyrics("Lyrics unavailable for this song");
      }
      this.lines = LyricsView.render(root, lyrics);
      if (this.lines) this.updateActiveLine();
    } catch (error) {
      if (this.element !== root || this.request !== request) return;
      console.warn("Noraebang lyrics failed", error);
      this.updateLyrics("Could not load lyrics.");
    }
  },

  updateActiveLine() {
    const time = SongService.getCurrentTime();
    if (time == null) return;
    const index = this.lines.findLastIndex(line => line.time <= time);
    if (index === this.activeIndex) return;
    this.lines[this.activeIndex]?.el.classList.remove("active");
    this.activeIndex = index;
    this.lines[index]?.el.classList.add("active");
    if (!this.resumeTimer) this.centerLine("smooth");
  },

  centerLine(behavior = "instant") {
    if (!this.lines) return;
    const body = this.element.querySelector("#lyrics-body");
    // Seeking into the intro clears the highlight and returns to the first line.
    if (this.activeIndex < 0) {
      body.scrollTop = 0;
      return;
    }
    const line = this.lines[this.activeIndex].el;
    if (!line?.isConnected || !line.offsetHeight) return;
    // Scroll only the overlay, never the underlying YouTube Music page.
    body.scrollTo({
      top: line.offsetTop + (line.offsetHeight - body.clientHeight) / 2,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : behavior,
    });
  },

  setRomanization(enabled) {
    this.romanization = enabled;
    this.element.classList.toggle("original-only", !enabled);
    this.element.querySelector(".roman").setAttribute("aria-checked", String(enabled));
    this.centerLine();
  },

  toggleMode() {
    const root = this.element;
    const full = root.classList.toggle("full");
    const button = root.querySelector(".expand");
    button.setAttribute("aria-label", full ? "Exit fullscreen" : "Fullscreen");
    if (full) {
      NoraebangPlayer.refresh(root);
      NoraebangQueue.refresh(root);
    }
    this.fit();
    button.focus({ preventScroll: true });
  },

  fit() {
    const root = this.element;
    if (!root.classList.contains("full")) {
      root.style.left = Math.max(0, Math.min(root.offsetLeft, innerWidth - root.offsetWidth)) + "px";
      root.style.top = Math.max(0, Math.min(root.offsetTop, innerHeight - root.offsetHeight)) + "px";
    }
    this.centerLine();
  },

  bindEvents(root) {
    const { signal } = this.events;
    NoraebangPlayer.bind(root);
    root.querySelector(".close").onclick = () => this.hide();
    root.querySelector(".expand").onclick = () => this.toggleMode();
    root.querySelector(".roman").onclick = () => this.setRomanization(!this.romanization);
    root.querySelector(".minimize").onclick = (event) => {
      const mini = root.classList.toggle("mini");
      event.currentTarget.setAttribute("aria-label", mini ? "Restore" : "Minimize");
      this.fit();
    };
    window.addEventListener("resize", () => this.fit(), { signal });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && root.classList.contains("full")) {
        event.stopPropagation();
        this.toggleMode();
      }
    }, { signal, capture: true });
    root.onkeydown = event => event.stopPropagation();

    const body = root.querySelector("#lyrics-body");
    const pauseFollow = () => {
      if (!this.lines) return;
      clearTimeout(this.resumeTimer);
      this.resumeTimer = setTimeout(() => {
        this.resumeTimer = null;
        this.centerLine("smooth");
      }, 3000);
    };
    for (const type of ["wheel", "touchmove", "pointerdown", "keydown"]) {
      body.addEventListener(type, pauseFollow, { passive: true });
    }
    body.onscroll = () => { if (this.resumeTimer) pauseFollow(); };

    const header = root.querySelector("header");
    header.onpointerdown = event => {
      if (event.button || event.target.closest("button") || root.classList.contains("full")) return;
      const dx = event.clientX - root.offsetLeft;
      const dy = event.clientY - root.offsetTop;
      header.setPointerCapture(event.pointerId);
      header.onpointermove = move => {
        root.style.left = move.clientX - dx + "px";
        root.style.top = move.clientY - dy + "px";
        this.fit();
      };
      header.onlostpointercapture = () => header.onpointermove = null;
    };
    this.fit();
  },
};

chrome.runtime.onMessage.addListener((message) => {
  switch (message.action) {
    case "SHOW_POPUP":
      Popup.show();
      break;

    case "HIDE_POPUP":
      Popup.hide();
      break;

    case "UPDATE_LYRICS":
      Popup.updateLyrics(message.lyrics);
      break;

    case "UPDATE_TITLE":
      Popup.updateTitle(message.title);
      break;
  }
});

// Supaya bisa dicoba dari DevTools
window.Popup = Popup;
