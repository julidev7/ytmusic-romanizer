const Popup = {
  element: null,
  minimized: false,
  watcherId: null,
  currentKey: null,
  pollMs: 1200,

  // Karaoke-mode state: syncIntervalId drives the highlight tick, syncedLines
  // holds { time, el, romanizedEl } for the currently rendered synced lyrics
  // (null when the current song has no synced lyrics), activeIndex is the
  // currently-highlighted line so we don't re-render on every tick.
  syncIntervalId: null,
  syncMs: 250,
  syncedLines: null,
  activeIndex: -1,

  show() {
    if (this.element) {
      this.element.style.display = "block";
      this.startWatching();
      return;
    }

    this.create();
    this.startWatching();
  },

  hide() {
    if (!this.element) return;

    this.stopWatching();
    this.stopSync();
    this.element.remove();
    this.element = null;
    this.minimized = false;
    this.currentKey = null;
  },

  minimize() {
    if (!this.element) return;

    const body = this.element.querySelector(".body");
    const btn = this.element.querySelector("#lyrics-minimize");

    this.minimized = !this.minimized;

    body.hidden = this.minimized;
    btn.textContent = this.minimized ? "+" : "−";
    this.element.style.height = this.minimized ? "42px" : "420px";
  },

  updateLyrics(text = "") {
    if (!this.element) return;

    const body = this.element.querySelector("#lyrics-body");
    body.textContent = text;
  },

  updateTitle(title) {
    if (!this.element) return;

    this.element.querySelector("#lyrics-title").textContent = title;
  },

  create() {
    const popup = document.createElement("div");

    popup.id = "ytm-lyrics-popup";

    popup.innerHTML = `
      <div class="header">

        <div class="title">🎵 <span id="lyrics-title">Lyrics</span></div>

        <div class="actions">

          <button id="lyrics-minimize">−</button>

          <button id="lyrics-close">×</button>

        </div>

      </div>

      <div class="body" id="lyrics-body">

Waiting for lyrics...

      </div>
    `;

    document.body.appendChild(popup);

    this.element = popup;

    this.bindEvents();

    this.loadLyricsForCurrentSong();
  },

  // Delegates to LyricsService so both files use the exact same notion of
  // "same song" — keeps the popup's change-detection and the service's
  // cache key from ever drifting apart.
  songKey(song) {
    return LyricsService.cacheKey(song);
  },

  // Called on every poll tick. Only kicks off a refetch when the track
  // identity actually changed (next/previous/queue/clicking another song).
  checkForSongChange() {
    const song = SongService.getCurrentSong();
    const key = this.songKey(song);

    if (key === this.currentKey) return;

    this.currentKey = key;
    this.loadLyricsForCurrentSong(song);
  },

  loadLyricsForCurrentSong(song = SongService.getCurrentSong()) {
    this.currentKey = this.songKey(song);

    if (!song.title) {
      this.updateTitle("Lyrics");
      this.updateLyrics("No song playing.");
      return;
    }

    this.updateTitle(song.title.concat(" - ", song.artist));
    this.stopSync();
    this.updateLyrics("Loading lyrics...");

    LyricsService.search(song).then((lyrics) => {
      // If the song changed again while this request was in flight, drop
      // the stale result instead of overwriting newer lyrics.
      if (this.songKey(song) !== this.currentKey) return;

      this.renderLyrics(lyrics);
    });
  },

  renderLyrics(lyrics) {
    // Any previous song's sync timer must die before we render new content,
    // otherwise it'll keep ticking against stale (or now-null) line elements.
    this.stopSync();

    if (lyrics.instrumental) {
      this.updateLyrics("🎵 This track is instrumental.");
    } else if (!lyrics.found || !lyrics.originalLyrics) {
      this.updateLyrics("No lyrics found for this song.");
    } else if (lyrics.syncedLyrics?.length) {
      this.renderSyncedLyricsBody(lyrics.syncedLyrics);
    } else {
      this.renderLyricsBody(lyrics.originalLyrics);
    }
  },

  // Renders each lyric line, with a romanized line underneath whenever the
  // line contains Hangul. English-only lines (common in mixed KR/EN songs)
  // are left as-is with no extra line, since romanizing them is a no-op.
  // Built with createElement/textContent rather than innerHTML, since
  // lyrics text comes from a third-party API and shouldn't be parsed as HTML.
  renderLyricsBody(originalLyrics) {
    if (!this.element) return;

    const body = this.element.querySelector("#lyrics-body");
    body.textContent = "";

    const lines = RomanizationService.romanizeLyrics(originalLyrics);

    for (const line of lines) {
      const lineEl = document.createElement("div");
      lineEl.className = "lyrics-line";
      // Preserve blank lines (paragraph breaks) instead of collapsing them.
      lineEl.textContent = line.original || "\u00A0";
      body.appendChild(lineEl);

      if (line.hasHangeul && line.romanized) {
        lineEl.className = "lyrics-line has-romanization";

        const romanizedEl = document.createElement("div");
        romanizedEl.className = "hangeul-romanizer-line";
        romanizedEl.textContent = line.romanized;
        body.appendChild(romanizedEl);
      }
    }
  },

  // Karaoke mode: same per-line + romanization rendering as renderLyricsBody,
  // but each line also carries its LRCLIB timestamp so updateActiveLine()
  // can highlight and auto-scroll to whichever line is currently playing.
  renderSyncedLyricsBody(syncedLyrics) {
    if (!this.element) return;

    const body = this.element.querySelector("#lyrics-body");
    body.textContent = "";

    this.syncedLines = [];
    this.activeIndex = -1;

    for (const entry of syncedLyrics) {
      const romanizedInfo = RomanizationService.romanizeLyrics(
        entry.text || "",
      )[0];

      const lineEl = document.createElement("div");
      lineEl.className = "lyrics-line synced-line";
      lineEl.textContent = entry.text || "\u266A"; // ♪ for instrumental gaps
      body.appendChild(lineEl);

      let romanizedEl = null;
      if (romanizedInfo?.hasHangeul && romanizedInfo.romanized) {
        lineEl.className = lineEl.className =
          "lyrics-line has-romanization synced-line";

        romanizedEl = document.createElement("div");
        romanizedEl.className = "hangeul-romanizer-line synced-line";
        romanizedEl.textContent = romanizedInfo.romanized;
        body.appendChild(romanizedEl);
      }

      this.syncedLines.push({ time: entry.time, el: lineEl, romanizedEl });
    }

    this.startSync();
  },

  // Finds the line whose timestamp is the latest one at-or-before the
  // current playback position (i.e. the line that should be playing now).
  findActiveIndex(currentTime) {
    let index = -1;

    for (let i = 0; i < this.syncedLines.length; i++) {
      if (this.syncedLines[i].time <= currentTime) {
        index = i;
      } else {
        break; // syncedLyrics is sorted by time, so we can stop early
      }
    }

    return index;
  },

  updateActiveLine() {
    if (!this.syncedLines || this.syncedLines.length === 0) return;

    const currentTime = SongService.getCurrentTime();
    if (currentTime == null) return;

    const index = this.findActiveIndex(currentTime);

    if (index === this.activeIndex) return; // nothing changed, skip DOM work

    const prev = this.syncedLines[this.activeIndex];
    if (prev) {
      prev.el.classList.remove("active");
      prev.romanizedEl?.classList.remove("active");
    }

    const next = this.syncedLines[index];
    if (next) {
      next.el.classList.add("active");
      next.romanizedEl?.classList.add("active");
      next.el.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    this.activeIndex = index;
  },

  startSync() {
    if (this.syncIntervalId) return; // already running

    this.syncIntervalId = setInterval(
      () => this.updateActiveLine(),
      this.syncMs,
    );
  },

  stopSync() {
    if (this.syncIntervalId) {
      clearInterval(this.syncIntervalId);
      this.syncIntervalId = null;
    }

    this.syncedLines = null;
    this.activeIndex = -1;
  },

  startWatching() {
    if (this.watcherId) return; // already watching

    this.watcherId = setInterval(() => this.checkForSongChange(), this.pollMs);
  },

  stopWatching() {
    if (!this.watcherId) return;

    clearInterval(this.watcherId);
    this.watcherId = null;
  },

  bindEvents() {
    this.element
      .querySelector("#lyrics-close")
      .addEventListener("click", () => this.hide());

    this.element
      .querySelector("#lyrics-minimize")
      .addEventListener("click", () => this.minimize());

    this.enableDrag();
  },

  enableDrag() {
    const popup = this.element;
    const header = popup.querySelector(".header");

    let dragging = false;

    let offsetX = 0;
    let offsetY = 0;

    header.addEventListener("mousedown", (e) => {
      dragging = true;

      popup.style.left = popup.offsetLeft + "px";
      popup.style.top = popup.offsetTop + "px";
      popup.style.right = "auto";

      offsetX = e.clientX - popup.offsetLeft;
      offsetY = e.clientY - popup.offsetTop;
    });

    document.addEventListener("mousemove", (e) => {
      if (!dragging) return;

      popup.style.left = e.clientX - offsetX + "px";
      popup.style.top = e.clientY - offsetY + "px";
    });

    document.addEventListener("mouseup", () => {
      dragging = false;
    });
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
