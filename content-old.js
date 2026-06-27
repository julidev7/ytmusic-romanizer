const Popup = {
  element: null,
  minimized: false,
  styleInjected: false,
  watcherId: null,
  currentKey: null,
  pollMs: 1200,

  show() {
    if (this.element) {
      this.element.style.display = "block";
      this.startWatching();
      return;
    }

    this.injectStyle();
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

  injectStyle() {
    if (this.styleInjected) return;

    const style = document.createElement("style");

    style.textContent = `
      #ytm-lyrics-popup{
        position:fixed;
        top:80px;
        right:20px;
        width:320px;
        height:420px;

        background:#1f1f1f;
        color:white;

        border-radius:12px;
        overflow:hidden;

        box-shadow:0 10px 30px rgba(0,0,0,.35);

        z-index:999999;

        font-family:Arial,sans-serif;

        transition:height .2s;
      }

      #ytm-lyrics-popup .header{
        font-size:12px;
        height:42px;

        background:#303030;

        display:flex;
        justify-content:space-between;
        align-items:center;

        padding:0 12px;

        cursor:move;

        user-select:none;
      }

      #ytm-lyrics-popup .actions{
        display:flex;
        gap:6px;
      }

      #ytm-lyrics-popup button{

        width:26px;
        height:26px;

        border:none;

        border-radius:6px;

        background:#555;

        color:white;

        cursor:pointer;
      }

      #ytm-lyrics-popup button:hover{

        background:#666;

      }

      #ytm-lyrics-popup .body{
        font-size:16px;
        height:calc(100% - 80px);
        white-space:pre-wrap;
        overflow:auto;

        padding:16px;

        line-height:1.5;
      }
    `;

    document.head.appendChild(style);

    this.styleInjected = true;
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
      this.updateLyrics(lyrics.originalLyrics);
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
