const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("examSentinelDesktop", {
  isDesktopClient: true,
  version: "0.1.0",
  checkProcesses: () => ipcRenderer.invoke("preflight"),
  openExam: () => ipcRenderer.invoke("open-exam"),
});
