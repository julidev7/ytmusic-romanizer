const LyricsView = {
  icon(path) {
    return `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${path}"/></svg>`;
  },

  neighbor(direction, label) {
    return `<button class="neighbor" data-neighbor="${direction}" hidden>
      <span class="art">♫<img alt="" hidden></span>
      <span><b>${label}</b><strong></strong><small></small></span>
    </button>`;
  },

  create() {
    const root = document.createElement("section");
    root.id = "noraebang-overlay";
    root.setAttribute("aria-label", "Noraebang");
    const icon = this.icon;
    // Static markup only. All track and provider data uses textContent.
    root.innerHTML = `
      <header>
        <div class="art">♫<img alt="" hidden></div>
        <div class="track"><strong id="lyrics-title"></strong><small></small></div>
        <button class="minimize" aria-label="Minimize">
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <path d="M5 12H19"/>
            <path class="vertical" d="M12 5V19"/>
          </svg>
        </button>
        <button class="close" aria-label="Close">${icon("M6 6L18 18M18 6L6 18")}</button>
        <div class="brand"><img alt="" src="${chrome.runtime.getURL("icons/new_icon48.png")}">Noraebang</div>
      </header>
      <div id="lyrics-body" tabindex="0" aria-label="Lyrics"></div>
      <div class="notice" role="status">
        <div class="wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
        ${icon("M3 3L21 21M8 4H20V16M4 8V18H7V22L11 18H15M12 8H16M7 13H9")}
        <span></span>
      </div>
      <footer>
        <div class="sync-label"></div>
        <button class="roman" role="switch" aria-checked="true">Romanization<i></i></button>
        <button class="expand" aria-label="Fullscreen">
          ${icon("M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15")}
          ${icon("M9 4V9H4M15 4V9H20M9 20V15H4M15 20V15H20")}
        </button>
      </footer>
      <div class="transport">
        ${this.neighbor("previous", "PREVIOUS")}
        ${this.neighbor("next", "UP NEXT")}
        <input type="range" min="0" step="0.1" aria-label="Seek">
        <time class="elapsed"></time>
        <button class="previous" aria-label="Previous song">${icon("M5 5V19M18 5L8 12L18 19Z")}</button>
        <button class="play" aria-label="Play">
          ${icon("M7 5L19 12L7 19Z")}${icon("M8 5V19M16 5V19")}
        </button>
        <button class="next" aria-label="Next song">${icon("M19 5V19M6 5L16 12L6 19Z")}</button>
        <time class="duration"></time>
      </div>`;
    root.querySelector("img").onerror = (event) => event.target.hidden = true;
    return root;
  },

  message(root, text, loading = false) {
    root.dataset.state = loading ? "loading" : "empty";
    root.querySelector("#lyrics-body").replaceChildren();
    root.querySelector(".notice span").textContent = text;
    root.querySelector(".roman").hidden = true;
  },

  render(root, lyrics) {
    const synced = Boolean(lyrics.syncedLyrics?.length);
    const rows = synced ? lyrics.syncedLyrics :
      lyrics.originalLyrics.split(/\r?\n/).map(text => ({ text }));
    const body = root.querySelector("#lyrics-body");
    root.dataset.state = synced ? "synced" : "manual";
    root.querySelector(".sync-label").innerHTML = synced
      ? this.icon("M3 9v6M7 5v14M11 7v10M15 4v16M19 9v6") + "Synced"
      : this.icon("M7 5H21M7 12H21M7 19H21M3 5h.3M3 12h.3M3 19h.3") + "Unsynced";
    const fragment = document.createDocumentFragment();
    let hasRomanization = false;
    const lines = rows.map(({ text, time }) => {
      const el = document.createElement("div");
      el.className = "lyrics-line";
      el.textContent = text || (synced ? "♪" : "\u00a0");
      if (text && RomanizationService.containsHangeul(text)) {
        hasRomanization = true;
        const pronunciation = document.createElement("div");
        pronunciation.className = "pronunciation";
        pronunciation.textContent = RomanizationService.romanizeLine(text);
        el.append(pronunciation);
      }
      fragment.append(el);
      return { el, time };
    });
    if (lyrics.source) {
      const credit = document.createElement("div");
      credit.className = "credit";
      credit.textContent = "Lyrics provided by " + lyrics.source;
      fragment.append(credit);
    }
    root.querySelector(".roman").hidden = !hasRomanization;
    body.replaceChildren(fragment);
    body.scrollTop = 0;
    return synced ? lines : null;
  },
};
