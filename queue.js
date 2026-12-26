// Read only the rendered queue. Never reuse a neighbour from a different song.
const NoraebangQueue = {
  track(row) {
    const title = row?.querySelector(".song-title, .title")?.textContent.trim();
    if (!title) return null;
    const artist = row.querySelector(".byline, .secondary-flex-columns")?.textContent.trim() || "";
    const img = row.querySelector("img");
    return { title, artist, cover: img?.currentSrc || img?.src || "" };
  },

  neighbors() {
    const rows = Array.from(document.querySelectorAll(
      "ytmusic-player-queue ytmusic-player-queue-item, ytmusic-player-queue ytmusic-playlist-panel-video-renderer"
    ));
    const title = SongService.getCurrentSong().title;
    let index = rows.findIndex(row => row.matches('[selected], [aria-current="true"], [play-button-state="playing"], [play-button-state="paused"]'));
    if (index < 0 || this.track(rows[index])?.title !== title) {
      const matches = rows.filter(row => this.track(row)?.title === title);
      index = matches.length === 1 ? rows.indexOf(matches[0]) : -1;
    }
    return {
      previous: index > 0 ? rows[index - 1] : null,
      next: index >= 0 ? rows[index + 1] : null,
    };
  },

  refresh(root) {
    const { previous, next } = this.neighbors();
    this.update(root, "previous", previous);
    this.update(root, "next", next);
  },

  playNeighbor(root, direction) {
    // The player bar rewinds after a few seconds. Select the exact queue item instead.
    const row = this.neighbors()[direction];
    const card = root.querySelector(`[data-neighbor="${direction}"]`);
    const track = this.track(row);
    if (!track || card.hidden || card.querySelector("strong").textContent !== track.title ||
        card.querySelector("small").textContent !== track.artist) {
      // A queue change can arrive between the last render and the click.
      this.refresh(root);
      return;
    }
    const play = row.querySelector("#play-button, ytmusic-play-button-renderer");
    (play || row.querySelector(".song-title, .title")).click();
  },

  update(root, direction, row) {
    const card = root.querySelector(`[data-neighbor="${direction}"]`);
    const track = this.track(row);
    card.hidden = !track;
    if (!track) return;
    const key = JSON.stringify(track);
    if (card.dataset.track === key) return;
    card.dataset.track = key;
    card.querySelector("strong").textContent = track.title;
    card.querySelector("small").textContent = track.artist;
    card.title = [track.title, track.artist].filter(Boolean).join(" — ");
    const cover = card.querySelector("img");
    cover.hidden = !track.cover;
    cover.onerror = () => cover.hidden = true;
    if (track.cover) cover.src = track.cover;
  },
};
