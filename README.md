# YT Music Hangeul Romanizer

Shows romanized pronunciation under Korean lyrics on YouTube Music.

## How to install (load as unpacked extension)

1. Download/unzip this folder somewhere on your computer.
2. Open Chrome and go to `chrome://extensions`
3. Turn on **Developer mode** (top-right toggle)
4. Click **Load unpacked**
5. Select this `ytmusic-romanizer` folder
6. Go to https://music.youtube.com, play a Korean song, open the **Lyrics** tab

You should see italic gray romanized text appear under each Korean line.

Click the extension icon in your toolbar to toggle it on/off.

## Important note: this WILL need small fixes over time

YouTube Music's website structure (the HTML/CSS class names) changes periodically as
Google updates the site. The script in `content.js` looks for the lyrics panel using
CSS selectors like `ytmusic-tab-renderer` and `yt-formatted-string`. If YouTube
changes these names, the extension will stop finding the lyrics and you'll need to:

1. Open the Lyrics tab on YT Music
2. Right-click a lyric line → Inspect
3. Note the tag name / class name shown in DevTools
4. Update the `querySelector` / `querySelectorAll` calls in `content.js` to match

This is a normal maintenance need for any extension that reads another site's DOM —
it's not a bug in the romanization logic itself.

## What's NOT implemented yet (ideas for v2)
- English/Indonesian translation alongside romanization (would need a translation API call)
- Toggle to switch romanization style
- Karaoke-style highlighting synced to playback
- Better handling of irregular pronunciation rules (e.g. h-elision: 좋아 → "joa" not "johha")

## Files
- `manifest.json` — extension config
- `content.js` — watches the lyrics panel and injects romanized text
- `romanizer.js` — Hangeul → Revised Romanization logic (pure JS, no dependencies)
- `popup.html` / `popup.js` — on/off toggle UI
- `styles.css` — styling for the injected text
