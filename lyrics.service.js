const context = {
  client: {
    clientName: "WEB_REMIX",
    clientVersion: "1.20250101.01.00",
    hl: "en",
  },
};

const LyricsService = {
  BASE_URL: "https://lrclib.net/api",

  // Resolved lyrics results, keyed by song identity. Lives only for the
  // tab's lifetime (cleared on page reload) — that's fine since a track's
  // lyrics don't change while you're listening to it.
  cache: new Map(),

  // Promises for requests that are currently in flight, keyed the same way.
  // Prevents firing a second LRCLIB request for the same song if search()
  // gets called again before the first one resolves (e.g. popup reopened
  // quickly, or the poll tick firing while a fetch is still pending).
  pending: new Map(),

  // Stable identity for a song, shared with content.js's change
  // detection so both use the exact same notion of "same song".
  cacheKey(song) {
    if (!song || !song.title) return null;
    return JSON.stringify([song.title, song.artist, song.duration, song.videoId]);
  },

  async search(song) {
    const key = this.cacheKey(song);

    if (!key) return this.fetchLyrics(song);

    if (this.cache.has(key)) {
      return this.cache.get(key);
    }

    if (this.pending.has(key)) {
      return this.pending.get(key);
    }

    const request = this.fetchLyrics(song)
      .then((result) => {
        if (result.found) this.cache.set(key, result);
        return result;
      })
      .finally(() => {
        this.pending.delete(key);
      });

    this.pending.set(key, request);

    return request;
  },

  clearCache() {
    this.cache.clear();
  },

  async fetchLyrics(song) {
    try {
      // 1. Try an exact match first. /api/get needs the duration (in
      // seconds) to find the right recording — LRCLIB allows a ±2s gap.
      let record = await this.getExact(song);

      // 2. Fall back to fuzzy search when there's no exact match (e.g. we
      // couldn't read the duration, or this exact release isn't indexed).
      if (!this.hasLyrics(record)) {
        record = await this.getBySearch(song);
      }

      if (this.hasLyrics(record)) {
        return this.toLyricsResult(song, record);
      }
    } catch (error) {
      console.warn("[LyricsService] LRCLIB lookup failed:", error);
    }

    // A missing LRCLIB match is normal. Try the built-in lyrics tab next.
    const fallback = song.videoId ? await this.getYtmLyrics(song.videoId) : null;
    return fallback?.plainLyrics?.trim()
      ? this.toLyricsResult(song, fallback)
      : this.notFoundResult(song);
  },

  hasLyrics(record) {
    return Boolean(record?.instrumental || record?.plainLyrics?.trim() || record?.syncedLyrics?.trim());
  },

  async getExact(song) {
    if (!song.title || !song.artist || !song.duration) return null;

    const params = new URLSearchParams({
      track_name: song.title,
      artist_name: song.artist,
      duration: String(song.duration),
    });

    const response = await fetch(`${this.BASE_URL}/get?${params}`);

    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`LRCLIB /get failed: ${response.status}`);

    return response.json();
  },

  async getBySearch(song) {
    if (!song.title) return null;

    const params = new URLSearchParams({ track_name: song.title });
    if (song.artist) params.set("artist_name", song.artist);

    const response = await fetch(`${this.BASE_URL}/search?${params}`);

    if (!response.ok)
      throw new Error(`LRCLIB /search failed: ${response.status}`);

    const results = await response.json();

    if (!Array.isArray(results) || results.length === 0) return null;

    // Prefer a result whose artist matches (search is keyword-based and can
    // return unrelated tracks), then prefer one that actually has lyrics.
    const normalize = (s) => (s || "").toLowerCase().trim();

    const candidates = results.filter(record => this.hasLyrics(record));
    const artistMatch = candidates.find(
      (r) => normalize(r.artistName) === normalize(song.artist),
    );

    return artistMatch || candidates[0] || null;
  },

  async ytm(endpoint, body) {
    const res = await fetch(
      `https://music.youtube.com/youtubei/v1/${endpoint}?prettyPrint=false`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ context, ...body }),
      },
    );
    if (!res.ok) throw new Error(`YouTube Music ${endpoint} failed: ${res.status}`);
    return res.json();
  },

  async getYtmLyrics(videoId) {
    const next = await this.ytm("next", { videoId });
    const tabs =
      next?.contents?.singleColumnMusicWatchNextResultsRenderer?.tabbedRenderer
        ?.watchNextTabbedResultsRenderer?.tabs ?? [];

    const browseId = tabs
      .map((t) => t.tabRenderer?.endpoint?.browseEndpoint?.browseId)
      .find((id) => id?.startsWith("MPLYt"));
    if (!browseId) return null; // song has no lyrics tab

    const data = await this.ytm("browse", { browseId });
    const shelf =
      data?.contents?.sectionListRenderer?.contents?.[0]
        ?.musicDescriptionShelfRenderer;
    if (!shelf) return null;

    return {
      plainLyrics: shelf.description?.runs?.map((r) => r.text).join("") ?? "",
      source: shelf.footer?.runs?.[0]?.text?.split(":")[1]?.trim() || "YouTube Music", // e.g. "Source: Musixmatch"
    };
  },

  toLyricsResult(song, record) {
    const syncedLyrics = record.syncedLyrics
      ? this.parseSyncedLyrics(record.syncedLyrics)
      : null;

    return {
      title: record.trackName || song.title,
      artist: record.artistName || song.artist,
      album: record.albumName || song.album || null,
      duration: record.duration ?? song.duration ?? null,
      instrumental: Boolean(record.instrumental),
      language: null, // LRCLIB doesn't return a language field
      originalLyrics: record.plainLyrics || null,
      syncedLyrics, // [{ time: seconds, text: "..." }, ...] for karaoke-style sync later
      romanizedLyrics: null,
      translatedLyrics: null,
      source: record.source || "LRCLIB",
      found: Boolean(
        record.plainLyrics || record.syncedLyrics || record.instrumental,
      ),
    };
  },

  notFoundResult(song) {
    return {
      title: song.title,
      artist: song.artist,
      album: song.album || null,
      duration: song.duration || null,
      instrumental: false,
      language: null,
      originalLyrics: null,
      syncedLyrics: null,
      romanizedLyrics: null,
      translatedLyrics: null,
      source: "lrclib",
      found: false,
    };
  },

  // Turns LRC-formatted text like "[00:17.12] line one\n[00:20.41] line two"
  // into [{ time: 17.12, text: "line one" }, ...], sorted by time.
  parseSyncedLyrics(lrc) {
    const lineRegex = /\[(\d{2}):(\d{2})(?:\.(\d{1,3}))?\]/g;

    const lines = lrc
      .split("\n")
      .map((line) => {
        const matches = [...line.matchAll(lineRegex)];
        if (matches.length === 0) return null;

        const text = line.replace(lineRegex, "").trim();
        // A line can carry multiple timestamps (rare); emit one entry each.
        return matches.map((match) => {
          const [, minutes, seconds, millis = "0"] = match;
          const time =
            Number(minutes) * 60 + Number(seconds) + Number(`0.${millis}`);

          return { time, text };
        });
      })
      .filter(Boolean)
      .flat();

    return lines.sort((a, b) => a.time - b.time);
  },
};

// Supaya bisa dicoba dari DevTools
window.LyricsService = LyricsService;
