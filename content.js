chrome.runtime.onMessage.addListener(async (message) => {
  switch (message.action) {
    case "SHOW_POPUP":
      await showLyrics();
      break;
  }
});

async function showLyrics() {
  App.Popup.show();

  App.Popup.updateTitle("Loading...");
  App.Popup.loading();

  const song = App.SongService.getCurrentSong();

  if (!song.title) {
    App.Popup.error("No song playing.");
    return;
  }

  const lyrics = await App.LyricsService.search(song);

  App.Popup.updateTitle(song.title);

  App.Popup.updateLyrics(lyrics.originalLyrics);
}
