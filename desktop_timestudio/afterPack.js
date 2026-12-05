const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');

exports.default = async function afterPack(context) {
  const exePath = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.exe`);
  const icoPath = path.join(__dirname, 'icon.ico');
  if (!fs.existsSync(exePath) || !fs.existsSync(icoPath)) return;

  const cacheRoot = path.join(process.env.LOCALAPPDATA || '', 'electron-builder', 'Cache', 'winCodeSign');
  let rceditPath = null;
  if (fs.existsSync(cacheRoot)) {
    for (const dir of fs.readdirSync(cacheRoot)) {
      const candidate = path.join(cacheRoot, dir, 'rcedit-x64.exe');
      if (fs.existsSync(candidate)) {
        rceditPath = candidate;
        break;
      }
    }
  }
  if (!rceditPath) {
    console.warn('[afterPack] rcedit-x64.exe not found in cache, skipping icon embed');
    return;
  }

  execFileSync(rceditPath, [exePath, '--set-icon', icoPath], { stdio: 'inherit' });
  console.log('[afterPack] Embedded stopwatch icon.ico into', exePath);
};
