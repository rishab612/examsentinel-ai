const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("examSentinelDesktop", {
  isDesktopClient: true,
  version: "0.2.1",
  checkProcesses: () => ipcRenderer.invoke("preflight"),
  openExam: () => ipcRenderer.invoke("open-exam"),
});
