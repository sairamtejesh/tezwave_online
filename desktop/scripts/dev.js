const { spawn } = require("child_process");
const http = require("http");
const path = require("path");

const desktopRoot = path.resolve(__dirname, "..");
const frontendRoot = path.resolve(desktopRoot, "../frontend");
const frontendUrl = "http://127.0.0.1:5173/";
const npmCommand = process.platform === "win32" ? "npm.cmd" : "npm";
const electronPath = require("electron");

let frontendProcess = null;
let electronProcess = null;
let shuttingDown = false;

function waitForFrontend(timeoutMs = 60000) {
  const startedAt = Date.now();

  return new Promise((resolve, reject) => {
    function check() {
      const request = http.get(frontendUrl, (response) => {
        response.resume();

        if (response.statusCode >= 200 && response.statusCode < 500) {
          resolve();
          return;
        }

        retry();
      });

      request.setTimeout(1000, () => {
        request.destroy();
        retry();
      });

      request.on("error", retry);
    }

    function retry() {
      if (Date.now() - startedAt > timeoutMs) {
        reject(new Error(`Timed out waiting for ${frontendUrl}`));
        return;
      }

      setTimeout(check, 250);
    }

    check();
  });
}

function stopProcess(childProcess) {
  if (childProcess && !childProcess.killed) {
    childProcess.kill();
  }
}

function shutdown(code = 0) {
  if (shuttingDown) return;

  shuttingDown = true;
  stopProcess(electronProcess);
  stopProcess(frontendProcess);

  setTimeout(() => process.exit(code), 100);
}

function startFrontend() {
  frontendProcess = spawn(
    npmCommand,
    ["run", "dev", "--", "--host", "127.0.0.1"],
    {
      cwd: frontendRoot,
      env: process.env,
      stdio: "inherit",
    }
  );

  frontendProcess.on("exit", (code) => {
    if (!shuttingDown) {
      shutdown(code || 1);
    }
  });
}

function startElectron() {
  const electronEnv = { ...process.env };
  delete electronEnv.ELECTRON_RUN_AS_NODE;

  electronProcess = spawn(electronPath, ["."], {
    cwd: desktopRoot,
    env: electronEnv,
    stdio: "inherit",
  });

  electronProcess.on("exit", (code) => {
    if (!shuttingDown) {
      shutdown(code || 0);
    }
  });
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

startFrontend();
waitForFrontend()
  .then(startElectron)
  .catch((error) => {
    console.error(error.message);
    shutdown(1);
  });
