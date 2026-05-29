const {
  app,
  BrowserWindow,
  globalShortcut,
  ipcMain,
  desktopCapturer,
  session,
  systemPreferences,
  shell,
} = require("electron");
const path = require("path");

let mainWindow = null;
let miniWindow = null;
let miniOverlayKeepAliveTimer = null;

const isDev = !app.isPackaged;

let miniOpacity = 0.82;
let privacyModeEnabled = true;
let selectedDesktopSourceId = "";

function getDevUrl(route = "/") {
  return `http://127.0.0.1:5173${route}`;
}

function isAlive(windowRef) {
  return windowRef && !windowRef.isDestroyed();
}

function safeCall(label, callback) {
  try {
    callback();
  } catch (error) {
    console.error(`${label} failed:`, error);
  }
}

function showWindowInactive(windowRef) {
  if (!isAlive(windowRef)) return;

  // Important: show without taking focus from the currently active app.
  // This keeps VS Code / Chrome / Meet / Teams active while the overlay appears.
  if (typeof windowRef.showInactive === "function") {
    windowRef.showInactive();
  } else {
    windowRef.show();
  }
}

function stopMiniOverlayKeepAlive() {
  if (miniOverlayKeepAliveTimer) {
    clearInterval(miniOverlayKeepAliveTimer);
    miniOverlayKeepAliveTimer = null;
  }
}

function startMiniOverlayKeepAlive() {
  stopMiniOverlayKeepAlive();

  // macOS fullscreen Spaces can occasionally reorder floating windows.
  // Re-applying the level while visible keeps the mini window above fullscreen apps.
  miniOverlayKeepAliveTimer = setInterval(() => {
    if (!isAlive(miniWindow) || !miniWindow.isVisible()) {
      stopMiniOverlayKeepAlive();
      return;
    }

    applyMiniOverlayMode();
  }, 900);

  if (miniOverlayKeepAliveTimer.unref) {
    miniOverlayKeepAliveTimer.unref();
  }
}

function hideAllWindows() {
  if (isAlive(mainWindow)) {
    mainWindow.hide();
  }

  if (isAlive(miniWindow)) {
    miniWindow.hide();
  }
}

function getProtectedWindows() {
  return [mainWindow, miniWindow].filter(isAlive);
}

function getPrivacyStatusPayload() {
  return {
    enabled: privacyModeEnabled,
    content_protection: true,
    platform: process.platform,
  };
}

function broadcastPrivacyStatus() {
  const payload = getPrivacyStatusPayload();

  getProtectedWindows().forEach((windowRef) => {
    safeCall("privacy:status-changed", () => {
      windowRef.webContents.send("privacy:status-changed", payload);
    });
  });
}

function applyCaptureProtection(windowRef, label) {
  if (!isAlive(windowRef)) return;

  safeCall(`${label}.setContentProtection`, () => {
    windowRef.setContentProtection(privacyModeEnabled);
  });
}

function applyPrivacyModeToAllWindows() {
  applyCaptureProtection(mainWindow, "mainWindow");
  applyCaptureProtection(miniWindow, "miniWindow");
  broadcastPrivacyStatus();
}

function setPrivacyMode(enabled) {
  privacyModeEnabled = Boolean(enabled);
  applyPrivacyModeToAllWindows();

  return getPrivacyStatusPayload();
}

function getScreenCapturePermissionStatus() {
  if (process.platform !== "darwin" && process.platform !== "win32") {
    return "unknown";
  }

  try {
    return systemPreferences.getMediaAccessStatus("screen");
  } catch (error) {
    console.error("screen permission status failed:", error);
    return "unknown";
  }
}

function serializeDesktopSource(source) {
  return {
    id: source.id,
    name: source.name,
    display_id: source.display_id,
    appIcon:
      source.appIcon && !source.appIcon.isEmpty()
        ? source.appIcon.toDataURL()
        : null,
    thumbnail:
      source.thumbnail && !source.thumbnail.isEmpty()
        ? source.thumbnail.toDataURL()
        : null,
  };
}

async function getDesktopCaptureSources() {
  return desktopCapturer.getSources({
    types: ["screen", "window"],
    thumbnailSize: {
      width: 320,
      height: 180,
    },
    fetchWindowIcons: true,
  });
}

function chooseDesktopCaptureSource(sources) {
  return (
    sources.find((source) => source.id === selectedDesktopSourceId) ||
    sources.find((source) => String(source.id || "").startsWith("screen:")) ||
    sources[0]
  );
}

function openScreenRecordingSettings() {
  if (process.platform === "darwin") {
    shell.openExternal(
      "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture"
    );
    return true;
  }

  return false;
}

function registerDisplayMediaHandler() {
  session.defaultSession.setDisplayMediaRequestHandler(
    async (_request, callback) => {
      try {
        const sources = await getDesktopCaptureSources();
        const source = chooseDesktopCaptureSource(sources);

        if (!source) {
          callback({});
          return;
        }

        callback({
          video: source,
          audio: process.platform === "win32" ? "loopback" : undefined,
        });
      } catch (error) {
        console.error("display media request failed:", error);
        callback({});
      }
    },
    {
      useSystemPicker: false,
    }
  );
}

function sendToggleSmoothListening() {
  if (isAlive(mainWindow)) {
    mainWindow.webContents.send("voice:toggle-smooth-listening");
  }

  if (isAlive(miniWindow)) {
    miniWindow.webContents.send("voice:toggle-smooth-listening");
  }
}

function applyMiniOverlayMode() {
  if (!isAlive(miniWindow)) return;

  applyCaptureProtection(miniWindow, "miniWindow");

  safeCall("miniWindow.setAlwaysOnTop", () => {
    if (process.platform === "darwin") {
      // Highest practical level for showing above macOS fullscreen Spaces.
      // Do NOT call focus(); this keeps the current app active.
      miniWindow.setAlwaysOnTop(true, "screen-saver", 1);
    } else {
      miniWindow.setAlwaysOnTop(true, "screen-saver");
    }
  });

  safeCall("miniWindow.setVisibleOnAllWorkspaces", () => {
    miniWindow.setVisibleOnAllWorkspaces(true, {
      visibleOnFullScreen: true,
      skipTransformProcessType: true,
    });
  });

  safeCall("miniWindow.setFullScreenable", () => {
    miniWindow.setFullScreenable(false);
  });

  safeCall("miniWindow.setOpacity", () => {
    miniWindow.setOpacity(miniOpacity);
  });

  safeCall("miniWindow.moveTop", () => {
    miniWindow.moveTop();
  });
}

function createMainWindow() {
  if (isAlive(mainWindow)) {
    applyCaptureProtection(mainWindow, "mainWindow");
    mainWindow.show();
    mainWindow.focus();
    return;
  }

  mainWindow = new BrowserWindow({
    width: 1180,
    height: 760,
    minWidth: 920,
    minHeight: 620,
    title: "TEZWAVE",
    backgroundColor: "#0f172a",
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  applyCaptureProtection(mainWindow, "mainWindow");

  if (isDev) {
    mainWindow.loadURL(getDevUrl("/"));
    mainWindow.webContents.openDevTools({ mode: "detach" });
  } else {
    mainWindow.loadFile(path.join(__dirname, "../frontend-dist/index.html"));
  }

  mainWindow.once("ready-to-show", () => {
    if (!isAlive(mainWindow)) return;
    applyCaptureProtection(mainWindow, "mainWindow");
    mainWindow.show();
  });

  mainWindow.webContents.once("did-finish-load", () => {
    if (!isAlive(mainWindow)) return;
    applyCaptureProtection(mainWindow, "mainWindow");
    mainWindow.webContents.send("privacy:status-changed", getPrivacyStatusPayload());
  });

  mainWindow.on("close", (event) => {
    if (!app.isQuiting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

function createMiniWindow() {
  if (isAlive(miniWindow)) {
    applyMiniOverlayMode();
    showWindowInactive(miniWindow);
    startMiniOverlayKeepAlive();
    return;
  }

  miniWindow = new BrowserWindow({
    width: 430,
    height: 540,
    minWidth: 320,
    minHeight: 280,
    title: "TEZWAVE Mini",
    frame: false,
    transparent: true,
    hasShadow: false,
    backgroundColor: "#00000000",
    alwaysOnTop: true,
    resizable: true,
    movable: true,
    show: false,
    skipTaskbar: true,
    fullscreenable: false,
    roundedCorners: true,
    ...(process.platform === "darwin" ? { type: "panel" } : {}),

    // Keep this true so the mini input can be clicked/typed into.
    // We still avoid stealing focus by using showInactive() instead of show()+focus().
    focusable: true,

    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
    },
  });

  applyCaptureProtection(miniWindow, "miniWindow");
  applyMiniOverlayMode();

  if (process.platform === "darwin") {
    safeCall("miniWindow.setWindowButtonVisibility", () => {
      miniWindow.setWindowButtonVisibility(false);
    });
  }

  if (isDev) {
    miniWindow.loadURL(getDevUrl("/mini"));
  } else {
    miniWindow.loadFile(path.join(__dirname, "../frontend-dist/index.html"), {
      hash: "/mini",
    });
  }

  miniWindow.once("ready-to-show", () => {
    if (!isAlive(miniWindow)) return;
    applyMiniOverlayMode();
    showWindowInactive(miniWindow);
    applyMiniOverlayMode();
    startMiniOverlayKeepAlive();
  });

  miniWindow.webContents.once("did-finish-load", () => {
    if (!isAlive(miniWindow)) return;
    applyMiniOverlayMode();
    miniWindow.webContents.send("privacy:status-changed", getPrivacyStatusPayload());
  });

  miniWindow.on("show", () => {
    applyMiniOverlayMode();
    startMiniOverlayKeepAlive();
  });

  miniWindow.on("hide", () => {
    stopMiniOverlayKeepAlive();
  });

  miniWindow.on("blur", () => {
    applyMiniOverlayMode();
  });

  miniWindow.on("closed", () => {
    stopMiniOverlayKeepAlive();
    miniWindow = null;
  });
}

function toggleMainWindow() {
  if (!isAlive(mainWindow)) {
    createMainWindow();
    return;
  }

  if (mainWindow.isVisible()) {
    mainWindow.hide();
  } else {
    applyCaptureProtection(mainWindow, "mainWindow");
    mainWindow.show();
    mainWindow.focus();
  }
}

function toggleMiniWindow() {
  if (!isAlive(miniWindow)) {
    createMiniWindow();
    return;
  }

  if (miniWindow.isVisible()) {
    miniWindow.hide();
  } else {
    applyMiniOverlayMode();
    showWindowInactive(miniWindow);
    applyMiniOverlayMode();
    startMiniOverlayKeepAlive();
  }
}

function registerIpcHandlers() {
  ipcMain.handle("window:hide", () => {
    const focusedWindow = BrowserWindow.getFocusedWindow();

    if (focusedWindow) {
      focusedWindow.hide();
    }

    return true;
  });

  ipcMain.handle("window:hide-all", () => {
    hideAllWindows();
    return true;
  });

  ipcMain.handle("window:show-main", () => {
    createMainWindow();
    return true;
  });

  ipcMain.handle("window:open-mini", () => {
    createMiniWindow();
    return true;
  });

  ipcMain.handle("window:toggle-mini", () => {
    toggleMiniWindow();
    return true;
  });

  ipcMain.handle("window:close-mini", () => {
    if (isAlive(miniWindow)) {
      miniWindow.close();
    }

    return true;
  });

  ipcMain.handle("window:minimize-current", () => {
    const focusedWindow = BrowserWindow.getFocusedWindow();

    if (focusedWindow) {
      focusedWindow.minimize();
    }

    return true;
  });

  ipcMain.handle("mini:bring-to-front", () => {
    if (isAlive(miniWindow)) {
      applyMiniOverlayMode();
      showWindowInactive(miniWindow);
      applyMiniOverlayMode();
      startMiniOverlayKeepAlive();
    }

    return true;
  });

  ipcMain.handle("mini:set-opacity", (_event, value) => {
    const nextOpacity = Number(value);

    if (!Number.isFinite(nextOpacity)) {
      return {
        opacity: miniOpacity,
      };
    }

    miniOpacity = Math.min(1, Math.max(0.35, nextOpacity));

    if (isAlive(miniWindow)) {
      miniWindow.setOpacity(miniOpacity);
      miniWindow.webContents.send("mini:opacity-changed", {
        opacity: miniOpacity,
      });
    }

    return {
      opacity: miniOpacity,
    };
  });

  ipcMain.handle("mini:get-opacity", () => {
    return {
      opacity: miniOpacity,
    };
  });

  ipcMain.handle("privacy:get-status", () => {
    return getPrivacyStatusPayload();
  });

  ipcMain.handle("privacy:set-status", (_event, enabled) => {
    return setPrivacyMode(enabled);
  });

  ipcMain.handle("privacy:toggle", () => {
    return setPrivacyMode(!privacyModeEnabled);
  });

  ipcMain.handle("privacy:force-on", () => {
    return setPrivacyMode(true);
  });

  ipcMain.handle("desktop:get-sources", async () => {
    try {
      const sources = await getDesktopCaptureSources();

      return {
        success: true,
        sources: sources.map(serializeDesktopSource),
        permission: getScreenCapturePermissionStatus(),
        supports_loopback_audio: process.platform === "win32",
        platform: process.platform,
      };
    } catch (error) {
      console.error("desktop:get-sources failed:", error);

      return {
        success: false,
        sources: [],
        permission: getScreenCapturePermissionStatus(),
        supports_loopback_audio: process.platform === "win32",
        platform: process.platform,
        message:
          error?.message ||
          "Could not load screen sources. Check screen recording permission.",
      };
    }
  });

  ipcMain.handle("desktop:set-selected-source", (_event, sourceId) => {
    selectedDesktopSourceId = String(sourceId || "");

    return {
      success: true,
      source_id: selectedDesktopSourceId,
    };
  });

  ipcMain.handle("desktop:get-capture-permissions", () => {
    return {
      screen: getScreenCapturePermissionStatus(),
      supports_loopback_audio: process.platform === "win32",
      platform: process.platform,
    };
  });

  ipcMain.handle("desktop:open-screen-permissions", () => {
    return {
      opened: openScreenRecordingSettings(),
    };
  });
}

function registerShortcuts() {
  const shortcuts = [
    {
      accelerator: "CommandOrControl+Shift+H",
      handler: toggleMainWindow,
    },
    {
      accelerator: "CommandOrControl+Shift+M",
      handler: toggleMiniWindow,
    },
    {
      accelerator: "CommandOrControl+Space",
      handler: createMainWindow,
    },
    {
      accelerator: "CommandOrControl+Shift+Space",
      handler: createMainWindow,
    },
    {
      accelerator: "CommandOrControl+Shift+X",
      handler: hideAllWindows,
    },
    {
      accelerator: "CommandOrControl+Shift+L",
      handler: sendToggleSmoothListening,
    },
    {
      accelerator: "CommandOrControl+Shift+O",
      handler: () => {
        miniOpacity = miniOpacity <= 0.55 ? 0.82 : 0.48;

        if (isAlive(miniWindow)) {
          miniWindow.setOpacity(miniOpacity);
          miniWindow.webContents.send("mini:opacity-changed", {
            opacity: miniOpacity,
          });
          applyMiniOverlayMode();
        }
      },
    },
  ];

  shortcuts.forEach(({ accelerator, handler }) => {
    const registered = globalShortcut.register(accelerator, handler);

    if (!registered) {
      console.warn(`Shortcut not registered: ${accelerator}`);
    }
  });
}

app.whenReady().then(() => {
  registerDisplayMediaHandler();
  registerIpcHandlers();
  createMainWindow();
  registerShortcuts();

  app.on("activate", () => {
    createMainWindow();
  });
});

app.on("will-quit", () => {
  app.isQuiting = true;
  stopMiniOverlayKeepAlive();
  globalShortcut.unregisterAll();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
