#!/usr/bin/env node
/** Uni vite build copy race: ensure builtin mp3 land in dist (P12). */
const fs = require("fs");
const path = require("path");

const destRoot = process.argv[2];
if (!destRoot) {
  console.error("usage: node scripts/copy-static-audio.js <dist-platform-dir>");
  process.exit(1);
}

const src = path.join(__dirname, "../static/audio");
const dest = path.join(destRoot, "static/audio");
if (!fs.existsSync(src)) {
  process.exit(0);
}
fs.mkdirSync(path.dirname(dest), { recursive: true });
fs.cpSync(src, dest, { recursive: true });
// HBuilderX cloud build packages src/static into www/static, not dist/build/app.
const hxDest = path.join(__dirname, "../src/static/audio");
fs.mkdirSync(path.dirname(hxDest), { recursive: true });
fs.cpSync(src, hxDest, { recursive: true });
function countMp3(dir) {
  if (!fs.existsSync(dir)) return 0;
  let n = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) n += countMp3(p);
    else if (entry.name.endsWith(".mp3")) n += 1;
  }
  return n;
}
const mp3Count = countMp3(path.join(dest, "builtin"));
console.log(
  `[copy-static-audio] ${mp3Count} mp3 → ${dest}/builtin/ and ${hxDest}/builtin/`
);