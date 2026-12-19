import sharp from "sharp";

const staff = [196, 236, 276, 316, 356].map((y) => `<rect x="64" y="${y - 5}" width="384" height="10" rx="5" fill="#1c1c1e"/>`).join("");
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#ececf1"/></linearGradient></defs>
  <rect width="512" height="512" fill="url(#g)"/>
  ${staff}
  <ellipse cx="226" cy="336" rx="46" ry="34" transform="rotate(-22 226 336)" fill="#1c1c1e"/>
  <rect x="258" y="136" width="16" height="200" rx="4" fill="#1c1c1e"/>
  <path d="M266 136 c34 28 86 44 80 112 c-6 -34 -40 -52 -80 -56 z" fill="#ff9f0a"/>
</svg>`;

for (const [file, size] of [["icon-512.png", 512], ["icon-192.png", 192], ["apple-touch-icon.png", 180]] as const) {
  await sharp(Buffer.from(svg)).resize(size, size).png().toFile(`public/${file}`);
}
