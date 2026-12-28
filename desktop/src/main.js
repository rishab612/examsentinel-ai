const { app, BrowserWindow, ipcMain, session } = require("electron");
const { execFileSync } = require("child_process");
const path = require("path");

const EXAM_ORIGIN = process.env.EXAM_ORIGIN || "https://examsentinel-ai.vercel.app";
const BLOCKED = [
  "zoom",
  "teams",
  "slack",
  "discord",
  "anydesk",
  "teamviewer",
  "obs",
  "screenconnect",
  "remotedesktop",
];

let windowRef;

function processNames() {
  try {
    if (process.platform === "win32") {
      const raw = execFileSync("tasklist", ["/fo", "csv", "/nh"], {
        encoding: "utf8",
        windowsHide: true,
      });
      return raw
        .split(/\r?\n/)
        .map((line) => line.split(",")[0]?.replace(/^"|"$/g, ""))
        .filter(Boolean);
    }
    return execFileSync("ps", ["-axo", "comm="], { encoding: "utf8" })
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

function preflight() {
  const running = processNames();
  const blocked = running.filter((name) =>
    BLOCKED.some((item) => name.toLowerCase().includes(item)),
  );
  return { ok: blocked.length === 0, blocked: [...new Set(blocked)] };
}

function createWindow() {
  windowRef = new BrowserWindow({
    width: 1280,
    height: 900,
    show: false,
    kiosk: true,
    fullscreenable: true,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  windowRef.setContentProtection(true);
  windowRef.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  session.defaultSession.webRequest.onBeforeSendHeaders(
    { urls: [`${EXAM_ORIGIN}/*`] },
    (details, callback) => {
      details.requestHeaders["X-ExamSentinel-Desktop"] = "1";
      callback({ requestHeaders: details.requestHeaders });
    },
  );
  windowRef.loadFile(path.join(__dirname, "preflight.html"));
}

ipcMain.handle("preflight", () => preflight());
ipcMain.handle("open-exam", async () => {
  const result = preflight();
  if (!result.ok) return result;
  await windowRef.loadURL(EXAM_ORIGIN);
  windowRef.show();
  windowRef.setKiosk(true);
  return { ok: true, blocked: [] };
});

app.whenReady().then(createWindow);
app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
