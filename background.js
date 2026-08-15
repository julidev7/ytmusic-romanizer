chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.id || !tab.url?.startsWith("https://music.youtube.com")) return;

  chrome.tabs.sendMessage(tab.id, { action: "SHOW_POPUP" });
});

// fetch()/XHR cannot set the "User-Agent" header — it's on the Fetch
// spec's forbidden-header list and the browser silently drops it. The only
// way an extension can actually set it is by rewriting the outgoing request
// at the network layer with declarativeNetRequest, after the request has
// already left content.js's fetch() call.
//
// LRCLIB asks (not requires) a descriptive User-Agent identifying the app:
// https://lrclib.net/docs -> "AppName vX.Y.Z (homepage-url)"
const USER_AGENT =
  "YTMusicLyricsPopup v1.0.0 (https://github.com/julidev7/ytmusic-romanizer)";

const RULE_ID = 1;

async function setUserAgentRule() {
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: [RULE_ID],
    addRules: [
      {
        id: RULE_ID,
        priority: 1,
        action: {
          type: "modifyHeaders",
          requestHeaders: [
            { header: "User-Agent", operation: "set", value: USER_AGENT },
          ],
        },
        condition: {
          urlFilter: "||lrclib.net/api/",
          resourceTypes: ["xmlhttprequest"],
        },
      },
    ],
  });
}

chrome.runtime.onInstalled.addListener(setUserAgentRule);
chrome.runtime.onStartup.addListener(setUserAgentRule);
