const fs = require("fs");
const path = require("path");

const desktopRoot = path.resolve(__dirname, "..");
const sourceDir = path.resolve(desktopRoot, "../frontend/dist");
const targetDir = path.join(desktopRoot, "frontend-dist");

if (!fs.existsSync(path.join(sourceDir, "index.html"))) {
  throw new Error(
    "frontend/dist is missing. Run `cd ../frontend && npm run build` first."
  );
}

fs.rmSync(targetDir, {
  recursive: true,
  force: true,
});

fs.cpSync(sourceDir, targetDir, {
  recursive: true,
  filter: (source) => {
    return !source.includes(`${path.sep}downloads${path.sep}`);
  },
});

console.log(`Copied frontend build to ${targetDir}`);
