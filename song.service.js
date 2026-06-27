const SongService = {
  getCurrentSong() {
    const title = document
      .querySelector("ytmusic-player-bar .title")
      ?.textContent?.trim();

    const artistAlbumYear = document
      .querySelector("ytmusic-player-bar .byline")
      ?.textContent?.trim()
      .split(" • ");

    const timeInfo = document
      .querySelector("ytmusic-player-bar .time-info")
      ?.textContent?.trim()
      .split(" / ");

    const artist = artistAlbumYear?.[0];
    const album = artistAlbumYear?.[1];
    const year = artistAlbumYear?.[2];
    const duration = timeToSeconds(timeInfo?.[1]);

    return {
      title,
      artist,
      album,
      year,
      duration,
    };
  },
};

function timeToSeconds(time) {
  const [minutes, seconds] = time.split(":").map(Number);
  return minutes * 60 + seconds;
}

// Supaya bisa dicoba dari DevTools
window.SongService = SongService;
