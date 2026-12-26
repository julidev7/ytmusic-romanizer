// Keep YouTube Music selectors out of the lyrics view.
const NoraebangPlayer = {
  video() {
    return document.querySelector("video");
  },

  action(direction) {
    return document.querySelector(`ytmusic-player-bar .${direction}-button`);
  },

  cover() {
    const image = document.querySelector("ytmusic-player-bar img.image, ytmusic-player-bar img");
    return image?.currentSrc || image?.src || "";
  },

  time(seconds) {
    const total = Math.floor(seconds);
    return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
  },

  refresh(root) {
    const video = this.video();
    const seek = root.querySelector("input");
    const duration = video?.duration;
    const available = Number.isFinite(duration) && duration > 0;
    seek.disabled = !available;
    seek.max = available ? duration : 1;
    seek.value = available ? video.currentTime : 0;
    root.querySelector(".elapsed").textContent = this.time(video?.currentTime || 0);
    root.querySelector(".duration").textContent = available ? this.time(SongService.getDuration() ?? Math.ceil(duration)) : "–:––";
    const play = root.querySelector(".play");
    play.disabled = !video;
    play.setAttribute("aria-label", !video || video.paused ? "Play" : "Pause");
    for (const direction of ["previous", "next"]) {
      const target = this.action(direction);
      root.querySelector("." + direction).disabled = !target || target.disabled;
    }
  },

  bind(root) {
    root.querySelector(".play").onclick = async () => {
      const video = this.video();
      if (!video) return;
      try {
        if (video.paused) await video.play();
        else video.pause();
      } catch (error) {
        console.warn("Noraebang playback failed", error);
      }
      this.refresh(root);
    };
    for (const direction of ["previous", "next"]) {
      root.querySelector("." + direction).onclick = () => this.action(direction)?.click();
      root.querySelector(`[data-neighbor="${direction}"]`).onclick = () =>
        NoraebangQueue.playNeighbor(root, direction);
    }
    root.querySelector("input").oninput = (event) => {
      const video = this.video();
      if (video && Number.isFinite(video.duration)) video.currentTime = event.target.valueAsNumber;
    };
  },
};
