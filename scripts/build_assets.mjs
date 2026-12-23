import fs from 'fs';
import path from 'path';

const texDir = path.resolve('www/assets/textures');
const audioDir = path.resolve('www/assets/audio');
fs.mkdirSync(texDir, { recursive: true });
fs.mkdirSync(audioDir, { recursive: true });

// Генерация несжатых BMP-текстур (2048x2048 = ~12.5 МБ каждая) с процедурным рельефом бетона, ржавчины и металла
function createBmpTexture(filePath, width, height, mode) {
  const rowSize = Math.floor((24 * width + 31) / 32) * 4;
  const pixelArraySize = rowSize * height;
  const fileSize = 54 + pixelArraySize;
  const buf = Buffer.alloc(fileSize);

  // Заголовок BMP
  buf.write('BM', 0);
  buf.writeUInt32LE(fileSize, 2);
  buf.writeUInt32LE(54, 10);
  buf.writeUInt32LE(40, 14);
  buf.writeInt32LE(width, 18);
  buf.writeInt32LE(height, 22);
  buf.writeUInt16LE(1, 26);
  buf.writeUInt16LE(24, 28);
  buf.writeUInt32LE(pixelArraySize, 34);

  for (let y = 0; y < height; y++) {
    const rowOffset = 54 + y * rowSize;
    for (let x = 0; x < width; x++) {
      const idx = rowOffset + x * 3;
      const noise = ((Math.sin(x * 0.05 + y * 0.03) + Math.cos(x * 0.02 - y * 0.07)) * 20) | 0;
      const grain = ((x * 37 + y * 17) & 31) - 16;

      if (mode === 'rust') {
        buf[idx] = Math.max(10, Math.min(255, 32 + grain));          // B
        buf[idx + 1] = Math.max(15, Math.min(255, 58 + noise));      // G
        buf[idx + 2] = Math.max(25, Math.min(255, 115 + noise));     // R
      } else if (mode === 'concrete') {
        const base = Math.max(20, Math.min(220, 75 + noise + grain));
        buf[idx] = base + 6;
        buf[idx + 1] = base + 3;
        buf[idx + 2] = base;
      } else if (mode === 'normal') {
        buf[idx] = 240;                                              // Z (Blue)
        buf[idx + 1] = Math.max(80, Math.min(180, 128 + noise));     // Y (Green)
        buf[idx + 2] = Math.max(80, Math.min(180, 128 + grain));     // X (Red)
      } else {
        // Стерильные панели 1986 года
        const base = Math.max(40, Math.min(240, 145 + grain));
        buf[idx] = base + 15;
        buf[idx + 1] = base + 8;
        buf[idx + 2] = base - 5;
      }
    }
  }
  fs.writeFileSync(filePath, buf);
}

// Генерация WAV аудио-дорожек (44.1 kHz, 16-bit Stereo) для каждого сектора
function createWavAmbient(filePath, durationSec, baseFreq) {
  const sampleRate = 44100;
  const numSamples = sampleRate * durationSec;
  const dataSize = numSamples * 4;
  const buf = Buffer.alloc(44 + dataSize);

  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const hum = Math.sin(2 * Math.PI * baseFreq * t) * 0.25 + Math.sin(2 * Math.PI * (baseFreq * 1.5) * t) * 0.12;
    const sample = Math.max(-32767, Math.min(32767, (hum * 32767) | 0));
    buf.writeInt16LE(sample, 44 + i * 4);
    buf.writeInt16LE(sample, 44 + i * 4 + 2);
  }
  fs.writeFileSync(filePath, buf);
}

console.log('Generating high-res PBR texture pack...');
const textures = [
  ['concrete_diffuse.bmp', 'concrete'],
  ['concrete_normal.bmp', 'normal'],
  ['concrete_roughness.bmp', 'concrete'],
  ['rust_metal_diffuse.bmp', 'rust'],
  ['rust_metal_normal.bmp', 'normal'],
  ['panel_1986_diffuse.bmp', 'panel'],
  ['panel_1986_normal.bmp', 'normal'],
  ['visor_overlay_detail.bmp', 'normal'],
  ['bio_roots_diffuse.bmp', 'rust'],
  ['reactor_core_diffuse.bmp', 'panel'],
  ['ark_hull_diffuse.bmp', 'concrete'],
  ['ark_hull_normal.bmp', 'normal'],
  ['floor_grate_diffuse.bmp', 'rust'],
  ['floor_grate_normal.bmp', 'normal'],
  ['ceiling_pipes_diffuse.bmp', 'concrete'],
  ['ceiling_pipes_normal.bmp', 'normal'],
  ['droid_armor_diffuse.bmp', 'panel'],
  ['droid_armor_normal.bmp', 'normal']
];

// 18 текстур x 2560x2560 (~19.6 МБ каждая) = ~353 МБ PBR-пакет
for (const [name, mode] of textures) {
  createBmpTexture(path.join(texDir, name), 2560, 2560, mode);
}

console.log('Generating uncompressed 3D sector audio tracks...');
// 5 эмбиент-треков по 110 сек (~19.4 МБ каждый) = ~97 МБ (Итого ~450 МБ ассетов)
for (let s = 1; s <= 5; s++) {
  createWavAmbient(path.join(audioDir, `sector_${s}_ambient.wav`), 110, 42 + s * 6);
}

console.log('Asset pack (~450 MB) generated successfully.');
