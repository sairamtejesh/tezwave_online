const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("crackDesktop", {
  platform: process.platform,

  hideWindow: () => ipcRenderer.invoke("window:hide"),
  hideAllWindows: () => ipcRenderer.invoke("window:hide-all"),
  showMainWindow: () => ipcRenderer.invoke("window:show-main"),

  openMiniWindow: () => ipcRenderer.invoke("window:open-mini"),
  toggleMiniWindow: () => ipcRenderer.invoke("window:toggle-mini"),
  closeMiniWindow: () => ipcRenderer.invoke("window:close-mini"),
  bringMiniToFront: () => ipcRenderer.invoke("mini:bring-to-front"),

  getMiniOpacity: () => ipcRenderer.invoke("mini:get-opacity"),
  setMiniOpacity: (value) => ipcRenderer.invoke("mini:set-opacity", value),

  minimizeCurrentWindow: () => ipcRenderer.invoke("window:minimize-current"),

  getPrivacyStatus: () => ipcRenderer.invoke("privacy:get-status"),
  setPrivacyStatus: (enabled) => ipcRenderer.invoke("privacy:set-status", enabled),
  togglePrivacyMode: () => ipcRenderer.invoke("privacy:toggle"),
  forcePrivacyModeOn: () => ipcRenderer.invoke("privacy:force-on"),

  getDesktopSources: () => ipcRenderer.invoke("desktop:get-sources"),
  setSelectedDesktopSource: (sourceId) =>
    ipcRenderer.invoke("desktop:set-selected-source", sourceId),
  getCapturePermissions: () =>
    ipcRenderer.invoke("desktop:get-capture-permissions"),
  openScreenPermissions: () =>
    ipcRenderer.invoke("desktop:open-screen-permissions"),

  onPrivacyStatusChanged: (callback) => {
    const listener = (_event, payload) => callback(payload);

    ipcRenderer.on("privacy:status-changed", listener);

    return () => {
      ipcRenderer.removeListener("privacy:status-changed", listener);
    };
  },

  onToggleSmoothListening: (callback) => {
    const listener = () => callback();

    ipcRenderer.on("voice:toggle-smooth-listening", listener);

    return () => {
      ipcRenderer.removeListener("voice:toggle-smooth-listening", listener);
    };
  },

  onMiniOpacityChanged: (callback) => {
    const listener = (_event, payload) => callback(payload);

    ipcRenderer.on("mini:opacity-changed", listener);

    return () => {
      ipcRenderer.removeListener("mini:opacity-changed", listener);
    };
  },
});
