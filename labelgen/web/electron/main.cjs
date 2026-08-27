const { app, BrowserWindow, dialog } = require("electron");
const { spawn } = require("child_process");
const fs = require("fs");
const http = require("http");
const net = require("net");
const path = require("path");

let server;

function copyDir(source, destination) {
  if (fs.existsSync(destination)) return;
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.cpSync(source, destination, { recursive: true });
}

function availablePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.unref();
    probe.on("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close((error) => error ? reject(error) : resolve(port));
    });
  });
}

function waitForServer(url, attempts = 60) {
  return new Promise((resolve, reject) => {
    const check = (remaining) => {
      const request = http.get(url, (response) => {
        response.resume();
        if (response.statusCode && response.statusCode < 500) resolve();
        else if (remaining > 0) setTimeout(() => check(remaining - 1), 250);
        else reject(new Error(`server returned ${response.statusCode}`));
      });
      request.on("error", () => {
        if (remaining > 0) setTimeout(() => check(remaining - 1), 250);
        else reject(new Error("Bakelabel-server did not start"));
      });
      request.setTimeout(1000, () => request.destroy());
    };
    check(attempts);
  });
}

async function startServer() {
  const packageRoot = path.resolve(__dirname, "..");
  const bundledLabelgen = app.isPackaged
    ? path.join(process.resourcesPath, "labelgen")
    : path.resolve(packageRoot, "..");
  const writableLabelgen = path.join(app.getPath("userData"), "labelgen");
  copyDir(path.join(bundledLabelgen, "templates"), path.join(writableLabelgen, "templates"));
  copyDir(path.join(bundledLabelgen, "fonts"), path.join(writableLabelgen, "fonts"));
  copyDir(path.join(bundledLabelgen, "web", "public"), path.join(writableLabelgen, "web", "public"));

  const port = await availablePort();
  const serverEntry = app.isPackaged
    ? path.join(process.resourcesPath, "server", "server.js")
    : path.join(packageRoot, ".next", "standalone", "server.js");
  if (!fs.existsSync(serverEntry)) throw new Error("Desktop build ontbreekt. Voer eerst npm run build uit.");

  server = spawn(process.execPath, [serverEntry], {
    cwd: path.dirname(serverEntry),
    windowsHide: true,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: "1",
      HOSTNAME: "127.0.0.1",
      PORT: String(port),
      BAKELABEL_BIN: path.join(bundledLabelgen, "build", `bakelabel${process.platform === "win32" ? ".exe" : ""}`),
      BAKELABEL_TEMPLATES: path.join(writableLabelgen, "templates"),
      BAKELABEL_FONTS: path.join(writableLabelgen, "fonts"),
      BAKELABEL_DATA: path.join(app.getPath("userData"), "data"),
    },
    stdio: "ignore",
  });
  server.unref();
  const url = `http://127.0.0.1:${port}`;
  await waitForServer(url);
  return url;
}

async function createWindow() {
  try {
    const url = await startServer();
    const window = new BrowserWindow({
      width: 1280, height: 900, minWidth: 960, minHeight: 700,
      webPreferences: { contextIsolation: true, nodeIntegration: false },
    });
    await window.loadURL(url);
  } catch (error) {
    dialog.showErrorBox("Bakelabel kon niet starten", error instanceof Error ? error.message : String(error));
    app.quit();
  }
}

app.whenReady().then(createWindow);
app.on("window-all-closed", () => app.quit());
app.on("before-quit", () => {
  if (server && !server.killed) server.kill();
});
