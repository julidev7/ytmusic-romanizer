const SongService = {
  getCurrentSong() {
    const title = document
      .querySelector("ytmusic-player-bar .title")
      ?.textContent?.trim();

    const artistAlbumYear = document
      .querySelector("ytmusic-player-bar .byline")
      ?.textContent?.trim()
      .split(" • ");

    const artist = artistAlbumYear?.[0];
    const album = artistAlbumYear?.[1];
    const year = artistAlbumYear?.[2];

    return {
      title,
      artist,
      album,
      year,
      duration: this.getDuration(),
      // Capture the ID before any asynchronous lyrics lookup starts.
      videoId: new URL(location.href).searchParams.get("v"),
    };
  },

  // LRCLIB matches tracks by duration (in whole seconds), so we read it
  // straight from the player bar's "1:23 / 3:45" time display.
  getDuration() {
    const timeInfo = document
      .querySelector("ytmusic-player-bar .time-info")
      ?.textContent?.trim();

    if (!timeInfo) return null;

    const total = timeInfo.split("/")[1]?.trim();

    return total ? this.timeToSeconds(total) : null;
  },

  // YT Music's player is backed by a plain <video> element under the hood —
  // reading currentTime straight off it is far cheaper and more precise
  // than parsing the "1:23 / 3:45" text every tick.
  getCurrentTime() {
    const video = document.querySelector("video");
    return video ? video.currentTime : null;
  },

  timeToSeconds(time) {
    const parts = time.split(":").map(Number);

    if (parts.some((n) => Number.isNaN(n))) return null;

    return parts.reduce((acc, part) => acc * 60 + part, 0);
  },
};

// Supaya bisa dicoba dari DevTools
window.SongService = SongService;
