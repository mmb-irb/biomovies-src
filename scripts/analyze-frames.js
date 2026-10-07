#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');

const USAGE = `Usage: node scripts/analyze-frames.js <frames-dir-or-png> [options]

Options:
  --list                 List the frames found and exit
  --from N               First frame id to analyze
  --to N                 Last frame id to analyze
  --step N               Only every Nth frame (default 1)
  --region x,y,w,h       Restrict stats to a rectangle (w/h may be % of frame size)
  --pixel x,y            Also print exact RGBA at one point, per frame
  --diff A B             Compare two frames (frame ids or filenames) and exit
  --alpha T              Also report % of pixels with alpha < T (T in 0-255)
  --help                 Show this help

Frame id = the trailing number in the filename (new-image-37.png -> 37).
Intended for the PNG frames produced by the app's HD export.`;

function die(msg) {
  console.error('error: ' + msg);
  process.exit(1);
}

function arg(v, flag) {
  if (v === undefined) die(`${flag} expects a value`);
  return v;
}

function intArg(v, flag) {
  const n = parseInt(v, 10);
  if (Number.isNaN(n)) die(`${flag} expects an integer, got "${v}"`);
  return n;
}

function parseArgs(argv) {
  const opts = {
    target: null,
    list: false,
    from: null,
    to: null,
    step: 1,
    region: null,
    pixel: null,
    diff: null,
    alpha: null,
    help: false
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--list') opts.list = true;
    else if (a === '--from') opts.from = intArg(arg(argv[++i], a), a);
    else if (a === '--to') opts.to = intArg(arg(argv[++i], a), a);
    else if (a === '--step') opts.step = intArg(arg(argv[++i], a), a);
    else if (a === '--alpha') opts.alpha = intArg(arg(argv[++i], a), a);
    else if (a === '--diff') opts.diff = [arg(argv[++i], a), arg(argv[++i], a)];
    else if (a === '--help') opts.help = true;
    else if (a === '--region') {
      const p = arg(argv[++i], a).split(',').map(s => s.trim());
      if (p.length !== 4) die('--region expects x,y,w,h');
      opts.region = {
        x: intArg(p[0], '--region'),
        y: intArg(p[1], '--region'),
        w: sizeArg(p[2]),
        h: sizeArg(p[3])
      };
    } else if (a === '--pixel') {
      const p = arg(argv[++i], a).split(',').map(s => s.trim());
      if (p.length !== 2) die('--pixel expects x,y');
      opts.pixel = { x: intArg(p[0], '--pixel'), y: intArg(p[1], '--pixel') };
    } else if (!a.startsWith('--') && opts.target === null) {
      opts.target = a;
    } else {
      die(`unknown option "${a}" (see --help)`);
    }
  }
  return opts;
}

function sizeArg(s) {
  if (s.endsWith('%')) {
    const n = parseFloat(s);
    if (Number.isNaN(n)) die(`--region: bad percent "${s}"`);
    return { pct: n };
  }
  return { px: intArg(s, '--region') };
}

function collectFrames(target) {
  if (!fs.existsSync(target)) die(`no such file or directory: ${target}`);
  const st = fs.statSync(target);
  let entries;
  if (st.isFile()) {
    entries = [target];
  } else {
    entries = fs.readdirSync(target).filter(f => /\.png$/i.test(f));
  }
  const frames = entries.map(f => {
    const name = path.basename(f);
    const m = name.match(/(\d+)\.png$/i);
    return {
      file: st.isFile() ? f : path.join(target, f),
      name,
      id: m ? parseInt(m[1], 10) : null
    };
  });
  const hasIds = frames.every(f => f.id !== null);
  frames.sort((a, b) => hasIds ? (a.id - b.id || a.name.localeCompare(b.name)) : a.name.localeCompare(b.name));
  return frames;
}

function decode(file) {
  return PNG.sync.read(fs.readFileSync(file));
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function resolveRect(rect, width, height) {
  const w = rect.w.px !== undefined ? rect.w.px : Math.round(width * rect.w.pct / 100);
  const h = rect.h.px !== undefined ? rect.h.px : Math.round(height * rect.h.pct / 100);
  const x0 = clamp(rect.x, 0, width);
  const y0 = clamp(rect.y, 0, height);
  const x1 = clamp(rect.x + w, 0, width);
  const y1 = clamp(rect.y + h, 0, height);
  if (x1 <= x0 || y1 <= y0) return null;
  return { x0, y0, x1, y1 };
}

function computeStats(png, rect) {
  const { width, height, data } = png;
  let x0 = 0, y0 = 0, x1 = width, y1 = height;
  if (rect) {
    const r = resolveRect(rect, width, height);
    if (!r) return null;
    x0 = r.x0; y0 = r.y0; x1 = r.x1; y1 = r.y1;
  }
  let n = 0, sr = 0, sg = 0, sb = 0, sa = 0;
  let amin = 256, amax = -1, a0 = 0, a255 = 0, aLow = 0;
  const alphaT = optsAlpha;
  for (let y = y0; y < y1; y++) {
    let i = (y * width + x0) * 4;
    const end = (y * width + x1) * 4;
    while (i < end) {
      sr += data[i];
      sg += data[i + 1];
      sb += data[i + 2];
      const a = data[i + 3];
      sa += a;
      if (a < amin) amin = a;
      if (a > amax) amax = a;
      if (a === 0) a0++;
      else if (a === 255) a255++;
      if (alphaT !== null && a < alphaT) aLow++;
      n++;
      i += 4;
    }
  }
  if (n === 0) return null;
  return {
    n,
    luma: (0.2126 * sr + 0.7152 * sg + 0.0722 * sb) / n,
    alphaMean: sa / n / 255,
    alphaMin: (amin === 256 ? 0 : amin) / 255,
    alphaMax: amax / 255,
    a0,
    a255,
    aLow
  };
}

let optsAlpha = null;

function f3(v) {
  return v.toFixed(3);
}

function pctPart(part, n) {
  return (100 * part / n).toFixed(2) + '%';
}

function padId(id) {
  return id === null ? '   -' : String(id).padStart(5);
}

function statsLine(tag, name, png, s, prefix, withHeader) {
  const head = withHeader === false ? '' : `${tag} ${name} ${png.width}x${png.height}  `;
  let line = `${head}${prefix}luma=${s.luma.toFixed(1)}  alpha: mean=${f3(s.alphaMean)} min=${f3(s.alphaMin)} max=${f3(s.alphaMax)}  transparent=${pctPart(s.a0, s.n)} opaque=${pctPart(s.a255, s.n)}`;
  if (optsAlpha !== null) line += `  alpha<${optsAlpha}:${pctPart(s.aLow, s.n)}`;
  return line;
}

function findFrame(frames, spec) {
  const id = parseInt(spec, 10);
  if (!Number.isNaN(id)) {
    const byId = frames.find(f => f.id === id);
    if (byId) return byId;
  }
  return frames.find(f => f.name === spec || f.file === spec) || null;
}

function runDiff(A, B) {
  const pa = decode(A.file);
  const pb = decode(B.file);
  if (pa.width !== pb.width || pa.height !== pb.height) {
    die(`size mismatch: ${A.name} is ${pa.width}x${pa.height}, ${B.name} is ${pb.width}x${pb.height}`);
  }
  const n = pa.width * pa.height;
  let d0 = 0, d8 = 0, maxD = 0, sumD = 0;
  const da = pa.data;
  const db = pb.data;
  for (let i = 0; i < da.length; i += 4) {
    let md = 0;
    for (let c = 0; c < 4; c++) {
      const d = Math.abs(da[i + c] - db[i + c]);
      if (d > md) md = d;
    }
    if (md > 0) {
      d0++;
      sumD += md;
      if (md > maxD) maxD = md;
      if (md > 8) d8++;
    }
  }
  console.log(`diff ${A.name} vs ${B.name}  ${pa.width}x${pa.height}`);
  console.log(`  pixels differing (max channel delta > 0): ${d0} (${(100 * d0 / n).toFixed(2)}%)`);
  console.log(`  pixels differing (max channel delta > 8): ${d8} (${(100 * d8 / n).toFixed(2)}%)`);
  console.log(`  max channel delta: ${maxD}`);
  if (d0 > 0) console.log(`  mean max-channel-delta over differing pixels: ${(sumD / d0).toFixed(1)}`);
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help || !opts.target) {
    console.log(USAGE);
    process.exit(opts.help ? 0 : 1);
  }
  optsAlpha = opts.alpha;
  const frames = collectFrames(opts.target);
  if (frames.length === 0) die(`no PNG files found in ${opts.target}`);

  if (opts.list) {
    frames.forEach(f => console.log(`${padId(f.id)}  ${f.name}`));
    return;
  }

  if (opts.diff) {
    const A = findFrame(frames, opts.diff[0]);
    const B = findFrame(frames, opts.diff[1]);
    if (!A || !B) die(`frame not found: ${!A ? opts.diff[0] : opts.diff[1]}`);
    runDiff(A, B);
    return;
  }

  let sel = frames;
  if (opts.from !== null || opts.to !== null) {
    sel = frames.filter(f =>
      f.id !== null &&
      (opts.from === null || f.id >= opts.from) &&
      (opts.to === null || f.id <= opts.to)
    );
    if (sel.length === 0) die(`no frames in range ${opts.from ?? 'start'}..${opts.to ?? 'end'}`);
  }
  if (opts.step > 1) sel = sel.filter((f, i) => i % opts.step === 0);

  sel.forEach(f => {
    const png = decode(f.file);
    const tag = `f=${padId(f.id)}`;
    const overall = computeStats(png, null);
    let line = statsLine(tag, f.name, png, overall, '');
    if (opts.region) {
      const r = computeStats(png, opts.region);
      if (r) line += `  | region(${opts.region.x},${opts.region.y}): ${statsLine('', '', png, r, '', false)}`;
    }
    console.log(line);
    if (opts.pixel) {
      const { x, y } = opts.pixel;
      if (x < 0 || y < 0 || x >= png.width || y >= png.height) {
        die(`pixel (${x},${y}) out of bounds for ${f.name} (${png.width}x${png.height})`);
      }
      const i = (y * png.width + x) * 4;
      console.log(`${tag} pixel(${x},${y}) = rgb(${png.data[i]},${png.data[i + 1]},${png.data[i + 2]}) a=${f3(png.data[i + 3] / 255)}`);
    }
  });
}

main();
