const { nativeImage } = require('electron');

// Fonte pixelada 3x5 para desenhar o badge e o relogio HH:MM:SS na barra de tarefas
const DIGITS_3X5 = {
  '0': [1,1,1, 1,0,1, 1,0,1, 1,0,1, 1,1,1],
  '1': [0,1,0, 1,1,0, 0,1,0, 0,1,0, 1,1,1],
  '2': [1,1,1, 0,0,1, 1,1,1, 1,0,0, 1,1,1],
  '3': [1,1,1, 0,0,1, 1,1,1, 0,0,1, 1,1,1],
  '4': [1,0,1, 1,0,1, 1,1,1, 0,0,1, 0,0,1],
  '5': [1,1,1, 1,0,0, 1,1,1, 0,0,1, 1,1,1],
  '6': [1,1,1, 1,0,0, 1,1,1, 1,0,1, 1,1,1],
  '7': [1,1,1, 0,0,1, 0,0,1, 0,1,0, 0,1,0],
  '8': [1,1,1, 1,0,1, 1,1,1, 1,0,1, 1,1,1],
  '9': [1,1,1, 1,0,1, 1,1,1, 0,0,1, 1,1,1],
  '+': [0,0,0, 0,1,0, 1,1,1, 0,1,0, 0,0,0],
  '|': [0,1,0, 0,1,0, 0,1,0, 0,1,0, 0,1,0]
};

function createBadgeOverlayIcon(text, bgRgba) {
  const w = 16, h = 16;
  const buf = Buffer.alloc(w * h * 4, 0);
  const cx = 7.5, cy = 7.5, r = 7.5;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dist = Math.hypot(x - cx, y - cy);
      if (dist <= r) {
        const idx = (y * w + x) * 4;
        buf[idx] = bgRgba[2];
        buf[idx + 1] = bgRgba[1];
        buf[idx + 2] = bgRgba[0];
        buf[idx + 3] = 255;
      }
    }
  }
  const str = String(text).slice(0, 2);
  const totalW = str.length === 1 ? 3 : 7;
  const startX = Math.floor((w - totalW) / 2);
  const startY = 5;
  for (let i = 0; i < str.length; i++) {
    const bmp = DIGITS_3X5[str[i]];
    if (!bmp) continue;
    const ox = startX + i * 4;
    for (let dy = 0; dy < 5; dy++) {
      for (let dx = 0; dx < 3; dx++) {
        if (bmp[dy * 3 + dx]) {
          const px = ox + dx;
          const py = startY + dy;
          if (px >= 0 && px < w && py >= 0 && py < h) {
            const idx = (py * w + px) * 4;
            buf[idx] = 255;
            buf[idx + 1] = 255;
            buf[idx + 2] = 255;
            buf[idx + 3] = 255;
          }
        }
      }
    }
  }
  return nativeImage.createFromBitmap(buf, { width: w, height: h });
}

function createLiveStopwatchIcon(hms, state) {
  const w = 32, h = 32;
  const buf = Buffer.alloc(w * h * 4, 0);
  const parts = String(hms || '00:00:00').split(':').map((n) => Math.max(0, parseInt(n, 10) || 0));
  const hrs = parts[0] || 0;
  const mins = parts[1] || 0;
  const secs = parts[2] || 0;
  const ringColor = state === 'running' ? [34, 197, 94] : [245, 158, 11];
  const cx = 15.5, cy = 16.5;

  const setPx = (x, y, r, g, b, a = 255) => {
    const xi = Math.round(x), yi = Math.round(y);
    if (xi < 0 || xi >= w || yi < 0 || yi >= h) return;
    const idx = (yi * w + xi) * 4;
    buf[idx] = b; buf[idx + 1] = g; buf[idx + 2] = r; buf[idx + 3] = a;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d <= 15.2) setPx(x, y, 1, 14, 56, 255);
      if (d >= 13.0 && d <= 15.2) {
        let ang = Math.atan2(y - cy, x - cx) + Math.PI / 2;
        if (ang < 0) ang += Math.PI * 2;
        const frac = ang / (Math.PI * 2);
        const secFrac = (secs === 0 && state === 'running') ? 1 : (secs / 60);
        if (frac <= secFrac) setPx(x, y, ringColor[0], ringColor[1], ringColor[2], 255);
        else setPx(x, y, 51, 65, 85, 230);
      }
    }
  }

  for (let y = 0; y <= 1; y++) {
    for (let x = 12; x <= 19; x++) setPx(x, y, 253, 224, 71, 255);
  }

  const hhStr = String(hrs).padStart(2, '0').slice(-2);
  const mmStr = String(mins).padStart(2, '0').slice(-2);
  const ssStr = String(secs).padStart(2, '0').slice(-2);

  const drawDigit = (ch, ox, oy, scale, rgb) => {
    const bmp = DIGITS_3X5[ch];
    if (!bmp) return;
    for (let dy = 0; dy < 5; dy++) {
      for (let dx = 0; dx < 3; dx++) {
        if (bmp[dy * 3 + dx]) {
          for (let sy = 0; sy < scale; sy++) {
            for (let sx = 0; sx < scale; sx++) {
              setPx(ox + dx * scale + sx, oy + dy * scale + sy, rgb[0], rgb[1], rgb[2], 255);
            }
          }
        }
      }
    }
  };

  const wCol = [255, 255, 255];
  drawDigit(hhStr[0], 7, 7, 1, wCol);
  drawDigit(hhStr[1], 11, 7, 1, wCol);
  setPx(15, 8, 253, 224, 71, 255);
  setPx(15, 10, 253, 224, 71, 255);
  drawDigit(mmStr[0], 17, 7, 1, wCol);
  drawDigit(mmStr[1], 21, 7, 1, wCol);

  const sCol = state === 'running' ? [253, 224, 71] : [251, 191, 36];
  setPx(7, 17, sCol[0], sCol[1], sCol[2], 255);
  setPx(7, 18, sCol[0], sCol[1], sCol[2], 255);
  setPx(7, 21, sCol[0], sCol[1], sCol[2], 255);
  setPx(7, 22, sCol[0], sCol[1], sCol[2], 255);
  drawDigit(ssStr[0], 10, 15, 2, sCol);
  drawDigit(ssStr[1], 18, 15, 2, sCol);

  return nativeImage.createFromBitmap(buf, { width: w, height: h });
}

module.exports = {
  createBadgeOverlayIcon,
  createLiveStopwatchIcon
};
