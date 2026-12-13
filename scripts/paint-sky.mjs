import sharp from "sharp";
import { mkdir } from "node:fs/promises";

const width = 1600;
const height = 830;
const data = Buffer.alloc(width * height * 3);
const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);

function hash(x, y) {
  let h = Math.imul(x + 8147, 374761393) + Math.imul(y + 1511, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function noise(x, y) {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = smooth(x - i);
  const v = smooth(y - j);
  return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}

function mist(x, y) {
  return noise(x, y) * .54 + noise(x * 2.14 + 7, y * 2.02) * .25 +
    noise(x * 4.42, y * 4.33 + 3) * .13 + noise(x * 8.7, y * 8.69) * .06 + noise(x * 18, y * 17) * .02;
}

function glow(x, y, cx, cy, rx, ry) {
  return Math.exp(-(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2));
}

const moonX = .725;
const moonY = .39;
const moonRadius = .174;
for (let j = 0; j < height; j++) {
  for (let i = 0; i < width; i++) {
    const x = i / width;
    const y = j / height;
    const grain = (hash(i, j) - .5) * 4;
    const nebula = glow(x, y, .74, .57, .45, .48);
    const ether = mist(x * 4 + 19, y * 7 + 41);
    const sky = .46 * nebula + .5 * nebula * ether + .1 * y;
    let r = 28 + sky * 94;
    let g = 22 + sky * 51;
    let b = 46 + sky * 76;

    const mx = (x - moonX) * width / height;
    const my = y - moonY;
    const distance = Math.hypot(mx, my);
    const halo = Math.exp(-((distance / .25) ** 2)) * .28 + Math.exp(-((distance / .34) ** 2)) * .05;
    r += halo * 103;
    g += halo * 59;
    b += halo * 52;
    const outside = Math.hypot(mx - .073, my + .052) - .164;
    const edge = 1 / height;
    const lunar = clamp((moonRadius - distance) / edge + .5) * clamp(outside / edge + .5);
    if (lunar) {
      const craters = mist(x * 57, y * 57);
      const small = noise(x * 148, y * 179);
      const light = clamp((.62 + my * 1.4 - mx * .55) * .64 + craters * .44 + small * .06);
      r = mix(r, 223 + 31 * light, lunar);
      g = mix(g, 164 + 66 * light, lunar);
      b = mix(b, 169 + 47 * light, lunar);
    }

    const wave = .69 + Math.sin(x * 11 + 1.09) * .065 - x * .09;
    const wind = mist(x * 8.6 + 18, y * 11.3 - x * .8);
    const rim = mist(x * 14.8 - 6, y * 17.8 + 9);
    const horizon = glow(x, y, .74, .769, .55, .22);
    const cloud = clamp((wind - .54 + (y - wave) * 1.1) * 2.54) *
      clamp((y - .51 + rim * .17) * 5) * (.33 + .67 * horizon);
    const lit = clamp((rim - .25) * 1.55) * (.49 + .51 * Math.exp(-(((y - .67) / .18) ** 2)));
    r = mix(r, 108 + lit * 139, cloud);
    g = mix(g, 72 + lit * 99, cloud);
    b = mix(b, 112 + lit * 95, cloud);
    const veil = clamp((mist(x * 13 + 51, y * 23 + 11) - .34) * (y - .77) * 5);
    r = mix(r, 95 + rim * 108, veil);
    g = mix(g, 61 + rim * 83, veil);
    b = mix(b, 95 + rim * 99, veil);
    const index = (j * width + i) * 3;
    data[index] = clamp(r + grain, 0, 255);
    data[index + 1] = clamp(g + grain, 0, 255);
    data[index + 2] = clamp(b + grain, 0, 255);
  }
}

function star(x, y, radius, strength, cross = false) {
  const extent = Math.ceil(radius * (cross ? 7 : 3));
  for (let oy = -extent; oy <= extent; oy++) {
    for (let ox = -extent; ox <= extent; ox++) {
      if (x + ox < 0 || x + ox >= width || y + oy < 0 || y + oy >= height) continue;
      const core = Math.exp(-(ox * ox + oy * oy) / (radius * radius * 1.5));
      const ray = cross ? .25 * Math.max(
        Math.exp(-Math.abs(ox) / (radius * 2.5) - Math.abs(oy) * 2),
        Math.exp(-Math.abs(oy) / (radius * 2.5) - Math.abs(ox) * 2)
      ) : 0;
      const alpha = clamp((core + ray) * strength);
      const offset = ((y + oy) * width + x + ox) * 3;
      data[offset] = mix(data[offset], 255, alpha);
      data[offset + 1] = mix(data[offset + 1], 226, alpha);
      data[offset + 2] = mix(data[offset + 2], 231, alpha);
    }
  }
}

for (let n = 0; n < 1250; n++) {
  const x = hash(n, 14);
  const y = hash(n, 73) * .88;
  if (Math.hypot((x - moonX) * width / height, y - moonY) < moonRadius * 1.03) continue;
  const brightness = hash(n, 61);
  const emphasis = glow(x, y, .76, .38, .55, .68);
  star(Math.floor(x * width), Math.floor(y * height), .38 + .85 * brightness ** 5,
    (.09 + .6 * brightness ** 3) * (.6 + emphasis * .4), brightness > .976);
}
for (const [x, y, radius] of [[.61, .19, 2.2], [.8, .17, 1.8], [.91, .42, 1.65], [.54, .45, 1.65], [.88, .56, 1.6]]) {
  star(Math.round(x * width), Math.round(y * height), radius, .72, true);
}

await mkdir("public", { recursive: true });
await sharp(data, { raw: { width, height, channels: 3 } }).webp({ quality: 85 }).toFile("public/moon-clouds.webp");
await sharp(data, { raw: { width, height, channels: 3 } })
  .extract({ left: 932, top: 103, width: 458, height: 458 })
  .resize(64).png().toFile("public/moon.png");
