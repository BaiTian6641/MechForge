import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0d151f"/>
      <stop offset="100%" stop-color="#172838"/>
    </linearGradient>
    <linearGradient id="teal" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#2cd0b6"/>
      <stop offset="100%" stop-color="#158f7d"/>
    </linearGradient>
  </defs>
  <rect x="44" y="44" width="936" height="936" rx="208" fill="url(#bg)" stroke="#294057" stroke-width="18"/>
  <!-- Blueprint precision grid -->
  <g stroke="#22b8a0" stroke-opacity="0.14" stroke-width="4">
    <line x1="256" y1="128" x2="256" y2="896"/>
    <line x1="512" y1="128" x2="512" y2="896"/>
    <line x1="768" y1="128" x2="768" y2="896"/>
    <line x1="128" y1="256" x2="896" y2="256"/>
    <line x1="128" y1="512" x2="896" y2="512"/>
    <line x1="128" y1="768" x2="896" y2="768"/>
  </g>
  <!-- Crop/Slice frame brackets -->
  <g fill="none" stroke="url(#teal)" stroke-width="28" stroke-linecap="round" stroke-linejoin="round">
    <polyline points="200,340 200,200 340,200"/>
    <polyline points="684,200 824,200 824,340"/>
    <polyline points="200,684 200,824 340,824"/>
    <polyline points="684,824 824,824 824,684"/>
  </g>
  <!-- Stylized geometric Mech / Anvil silhouette -->
  <rect x="312" y="312" width="400" height="400" rx="56" fill="#0b1117" stroke="#edf3f7" stroke-width="22"/>
  <rect x="372" y="388" width="280" height="72" rx="18" fill="url(#teal)"/>
  <rect x="372" y="510" width="116" height="126" rx="16" fill="#233447" stroke="#93a7ba" stroke-width="12"/>
  <rect x="536" y="510" width="116" height="126" rx="16" fill="#233447" stroke="#93a7ba" stroke-width="12"/>
  <circle cx="512" cy="240" r="34" fill="#edf3f7"/>
  <!-- 1.7 precision mark -->
  <rect x="646" y="646" width="160" height="86" rx="20" fill="#22b8a0"/>
  <text x="726" y="707" text-anchor="middle" font-family="Inter, Helvetica, Arial, sans-serif" font-weight="800" font-size="52" fill="#071311">1.7</text>
</svg>`;

async function main() {
  const repoRoot = path.resolve(process.cwd(), process.cwd().endsWith('desktop') ? '../..' : '.');
  const outDir = path.join(repoRoot, 'apps/desktop/assets');
  await fs.mkdir(outDir, { recursive: true });
  await fs.writeFile(path.join(outDir, 'icon.svg'), svg, 'utf-8');
  await sharp(Buffer.from(svg)).resize(1024, 1024).png().toFile(path.join(outDir, 'icon.png'));
  console.log('Generated 1024x1024 app icon at', path.join(outDir, 'icon.png'));
}

void main();
