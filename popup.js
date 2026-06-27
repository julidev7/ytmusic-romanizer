document.getElementById("showLyrics").onclick = async () => {
  const [tab] = await chrome.tabs.query({
    active: true,
    currentWindow: true,
  });

  chrome.tabs.sendMessage(tab.id, {
    action: "SHOW_POPUP",
  });

  window.close();
};
