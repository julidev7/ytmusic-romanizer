const Popup = {
  element: null,
  minimized: false,
  watcherId: null,
  currentKey: null,
  pollMs: 1200,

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

  updateLyrics(text = "hehe ini update") {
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
    this.updateLyrics("Loading lyrics...");

    LyricsService.search(song).then((lyrics) => {
      // If the song changed again while this request was in flight, drop
      // the stale result instead of overwriting newer lyrics.
      if (this.songKey(song) !== this.currentKey) return;

      this.renderLyrics(lyrics);
    });
  },

  renderLyrics(lyrics) {
    if (lyrics.instrumental) {
      this.updateLyrics("🎵 This track is instrumental.");
    } else if (!lyrics.found || !lyrics.originalLyrics) {
      this.updateLyrics("No lyrics found for this song.");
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
        const romanizedEl = document.createElement("div");
        romanizedEl.className = "hangeul-romanizer-line";
        romanizedEl.textContent = line.romanized;
        body.appendChild(romanizedEl);
      }
    }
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
