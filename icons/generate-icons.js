// Simple script to generate minimal valid PNG icons
// Uses raw PNG encoding (no dependencies)

const fs = require('fs');
const path = require('path');

function createPNG(size, pixels) {
  // Minimal PNG file creator
  const width = size;
  const height = size;
  
  // PNG signature
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  
  // IHDR chunk
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData[8] = 8; // bit depth
  ihdrData[9] = 2; // color type: RGB
  ihdrData[10] = 0; // compression
  ihdrData[11] = 0; // filter
  ihdrData[12] = 0; // interlace
  const ihdr = makeChunk('IHDR', ihdrData);
  
  // IDAT chunk - raw image data
  const rawData = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y++) {
    rawData[y * (1 + width * 3)] = 0; // filter: none
    for (let x = 0; x < width; x++) {
      const idx = y * (1 + width * 3) + 1 + x * 3;
      const pixel = pixels(x, y, width, height);
      rawData[idx] = pixel[0];     // R
      rawData[idx + 1] = pixel[1]; // G
      rawData[idx + 2] = pixel[2]; // B
    }
  }
  
  // Compress with zlib
  const zlib = require('zlib');
  const compressed = zlib.deflateSync(rawData);
  const idat = makeChunk('IDAT', compressed);
  
  // IEND
  const iend = makeChunk('IEND', Buffer.alloc(0));
  
  return Buffer.concat([signature, ihdr, idat, iend]);
}

function makeChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuffer = Buffer.from(type, 'ascii');
  const crcData = Buffer.concat([typeBuffer, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(crcData), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function crc32(buf) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xEDB88320 : 0);
    }
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

// Icon pixel function - calendar with green accent
function iconPixels(x, y, w, h) {
  const s = w / 128;
  const cx = x / s;
  const cy = y / s;
  
  const bg = [30, 30, 46];       // #1e1e2e
  const white = [255, 255, 255];
  const green = [37, 211, 102];  // #25D366
  const darkBg = [15, 15, 23];   // #0f0f17
  
  // Rounded background
  const margin = 4;
  const radius = 20;
  if (!inRoundedRect(cx, cy, margin, margin, 128 - margin*2, 128 - margin*2, radius)) {
    return darkBg;
  }
  
  // Calendar body (white area)
  if (inRoundedRect(cx, cy, 24, 34, 80, 68, 8)) {
    // Calendar header band (green)
    if (cy >= 34 && cy <= 52) {
      return green;
    }
    
    // Plus sign
    const plusCx = 64, plusCy = 77;
    const armLen = 14, armW = 3;
    // Vertical arm
    if (Math.abs(cx - plusCx) < armW && Math.abs(cy - plusCy) < armLen) {
      return green;
    }
    // Horizontal arm
    if (Math.abs(cy - plusCy) < armW && Math.abs(cx - plusCx) < armLen) {
      return green;
    }
    
    return white;
  }
  
  // Calendar hooks (green pegs)
  if ((Math.abs(cx - 44) < 3 || Math.abs(cx - 84) < 3) && cy >= 26 && cy <= 40) {
    return green;
  }
  
  return bg;
}

function inRoundedRect(x, y, rx, ry, rw, rh, r) {
  if (x < rx || x > rx + rw || y < ry || y > ry + rh) return false;
  // Check corners
  const corners = [
    [rx + r, ry + r],
    [rx + rw - r, ry + r],
    [rx + r, ry + rh - r],
    [rx + rw - r, ry + rh - r]
  ];
  for (const [cx, cy] of corners) {
    const dx = x < cx ? cx - x : (x > cx + (rw - 2*r) ? x - (cx + (rw - 2*r)) : 0);
    // Simple: just check if in the bounding box
  }
  return true;
}

// Generate icons
const iconsDir = path.join(__dirname);
[16, 48, 128].forEach(size => {
  const png = createPNG(size, iconPixels);
  const filePath = path.join(iconsDir, `icon${size}.png`);
  fs.writeFileSync(filePath, png);
  console.log(`Created ${filePath} (${png.length} bytes)`);
});

console.log('Done! All icons generated.');
