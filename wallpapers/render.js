const TAU = Math.PI * 2;
function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = a + 1831565813 >>> 0;
    let t = a;
    t = Math.imul(t ^ t >>> 15, 1 | t);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function rgb(hex) {
  const h = hex.replace("#", "").trim();
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const n = parseInt(full, 16);
  if (!Number.isFinite(n)) return [0, 0, 0];
  return [n >> 16 & 255, n >> 8 & 255, n & 255];
}
function rgba(color, a) {
  let r = 0;
  let g = 0;
  let b = 0;
  if (color.startsWith("rgb")) {
    const parts = color.match(/[\d.]+/g) || [];
    r = Number(parts[0]) || 0;
    g = Number(parts[1]) || 0;
    b = Number(parts[2]) || 0;
  } else {
    [r, g, b] = rgb(color);
  }
  return `rgba(${r},${g},${b},${a})`;
}
function mixHex(a, b, t) {
  const A = rgb(a);
  const B = rgb(b);
  const r = Math.round(A[0] + (B[0] - A[0]) * t);
  const g = Math.round(A[1] + (B[1] - A[1]) * t);
  const bl = Math.round(A[2] + (B[2] - A[2]) * t);
  return `rgb(${r},${g},${bl})`;
}
function luminance(hex) {
  const [r, g, b] = rgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}
let noiseTile = null;
function noisePattern(ctx) {
  if (!noiseTile) {
    const size = 128;
    noiseTile = document.createElement("canvas");
    noiseTile.width = size;
    noiseTile.height = size;
    const nctx = noiseTile.getContext("2d");
    if (nctx) {
      const img = nctx.createImageData(size, size);
      const rnd = mulberry(9182734);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = Math.floor(rnd() * 255);
        img.data[i] = v;
        img.data[i + 1] = v;
        img.data[i + 2] = v;
        img.data[i + 3] = 26;
      }
      nctx.putImageData(img, 0, 0);
    }
  }
  return ctx.createPattern(noiseTile, "repeat");
}
function baseGradient(ctx, W, H, c1, c2, angle) {
  const cx = W / 2;
  const cy = H / 2;
  const len = Math.hypot(W, H) / 2;
  const dx = Math.cos(angle) * len;
  const dy = Math.sin(angle) * len;
  const g = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}
function glow(ctx, x, y, r, color, alpha) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(1, r));
  g.addColorStop(0, rgba(color, alpha));
  g.addColorStop(0.55, rgba(color, alpha * 0.42));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}
function vignette(ctx, W, H, strength = 0.5) {
  const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.22, W / 2, H / 2, Math.hypot(W, H) * 0.62);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, `rgba(0,0,0,${strength})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}
function grain(ctx, W, H, alpha, look) {
  if (look.grain === false) return;
  const p = noisePattern(ctx);
  if (!p) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = p;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}
function drawGradient(ctx, W, H, look, t) {
  const [c1, c2, c3] = look.colors;
  baseGradient(ctx, W, H, c1, c2, -0.9 + Math.sin(t * TAU) * 0.35);
  glow(ctx, W * (0.28 + 0.12 * Math.sin(t * TAU)), H * (0.22 + 0.06 * Math.cos(t * TAU)), Math.max(W, H) * 0.85, c3, 0.62);
  glow(ctx, W * (0.82 - 0.1 * Math.cos(t * TAU)), H * 0.88, Math.max(W, H) * 0.7, c1, 0.45);
  ctx.save();
  ctx.globalCompositeOperation = "soft-light";
  glow(ctx, W * 0.5, H * (0.5 + 0.1 * Math.sin(t * TAU + 1.2)), Math.max(W, H) * 0.55, c2, 0.7);
  ctx.restore();
  vignette(ctx, W, H, 0.34);
  grain(ctx, W, H, 0.5, look);
}
function drawGrid(ctx, W, H, look, t) {
  const [c1, c2, c3] = look.colors;
  baseGradient(ctx, W, H, c1, mixHex(c2, "#000000", 0.15), 1.5);
  glow(ctx, W * 0.5, H * (0.5 + 0.05 * Math.sin(t * TAU)), Math.max(W, H) * 0.62, c3, 0.45);
  const cell = W / 7;
  const lw = Math.max(1, W / 1100);
  ctx.save();
  ctx.strokeStyle = rgba(c3, 0.32);
  ctx.lineWidth = lw;
  const shiftY = t * cell % cell;
  ctx.beginPath();
  for (let x = 0; x <= W + cell; x += cell) {
    ctx.moveTo(Math.round(x), 0);
    ctx.lineTo(Math.round(x), H);
  }
  for (let y2 = -cell; y2 <= H + cell; y2 += cell) {
    const yy = Math.round(y2 + shiftY);
    ctx.moveTo(0, yy);
    ctx.lineTo(W, yy);
  }
  ctx.stroke();
  ctx.restore();
  const rnd = mulberry(look.seed);
  ctx.save();
  for (let i = 0; i < 16; i++) {
    const gx = Math.floor(rnd() * 8) * cell;
    const gy = Math.floor(rnd() * Math.round(H / cell)) * cell + shiftY;
    const s = cell * (0.1 + rnd() * 0.16);
    ctx.fillStyle = rgba(c3, 0.16 + rnd() * 0.3);
    ctx.fillRect(gx - s / 2, gy - s / 2, s, s);
  }
  ctx.restore();
  const y = (t * 1.15 % 1.1 - 0.05) * H;
  const g = ctx.createLinearGradient(0, y - H * 0.12, 0, y + H * 0.12);
  g.addColorStop(0, rgba(c3, 0));
  g.addColorStop(0.5, rgba(c3, 0.5));
  g.addColorStop(1, rgba(c3, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, y - H * 0.12, W, H * 0.24);
  vignette(ctx, W, H, 0.55);
  grain(ctx, W, H, 0.4, look);
}
function drawWaves(ctx, W, H, look, t) {
  const [c1, c2, c3] = look.colors;
  baseGradient(ctx, W, H, mixHex(c1, "#000000", 0.1), c2, -1.57);
  const bands = 7;
  for (let i = bands; i >= 0; i--) {
    const k = i / bands;
    const amp = H * (0.05 + 0.025 * k);
    const yBase = H * (0.26 + 0.11 * k);
    const phase = t * TAU + i * 0.7;
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += Math.max(2, W / 180)) {
      const y = yBase + Math.sin(x / W * TAU * 1.4 + phase) * amp + Math.sin(x / W * TAU * 2.7 - phase * 0.8) * amp * 0.45;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    const col = mixHex(c2, c1, k * 0.9);
    const g = ctx.createLinearGradient(0, yBase - amp * 2, 0, H);
    g.addColorStop(0, rgba(c3, 0.16 + 0.06 * k));
    g.addColorStop(0.35, rgba(col, 0.95));
    g.addColorStop(1, rgba(col, 1));
    ctx.fillStyle = g;
    ctx.fill();
    if (i === 0) {
      ctx.strokeStyle = rgba(c3, 0.45);
      ctx.lineWidth = Math.max(1, W / 900);
      ctx.stroke();
    }
  }
  glow(ctx, W * 0.5, H * 0.2, Math.max(W, H) * 0.5, c3, 0.25);
  vignette(ctx, W, H, 0.3);
  grain(ctx, W, H, 0.45, look);
}
function drawParticles(ctx, W, H, look, t) {
  const [c1, c2, c3] = look.colors;
  baseGradient(ctx, W, H, c2, c1, 1.2);
  glow(ctx, W * 0.5, H * 0.75, Math.max(W, H) * 0.7, c3, 0.2);
  const rnd = mulberry(look.seed);
  const n = 110;
  for (let i = 0; i < n; i++) {
    const x0 = rnd();
    const y0 = rnd();
    const r = 3e-3 + rnd() * 0.016;
    const speed = 0.35 + rnd() * 0.9;
    const drift = (rnd() - 0.5) * 0.05;
    const a = 0.15 + rnd() * 0.65;
    const x = (x0 + drift * Math.sin(t * TAU + i) + 1) % 1;
    const y = (y0 - t * speed + 1) % 1;
    const rr = r * W * (0.7 + 0.3 * Math.sin(t * TAU * 2 + i));
    ctx.fillStyle = rgba(c3, a);
    ctx.beginPath();
    ctx.arc(x * W, y * H, Math.max(0.6, rr), 0, TAU);
    ctx.fill();
    if (r > 0.011) {
      glow(ctx, x * W, y * H, rr * 6, c3, a * 0.4);
    }
  }
  vignette(ctx, W, H, 0.45);
  grain(ctx, W, H, 0.35, look);
}
function drawBlobs(ctx, W, H, look, t) {
  const [c1, c2, c3] = look.colors;
  baseGradient(ctx, W, H, mixHex(c1, c2, 0.35), c1, 1.1);
  const rnd = mulberry(look.seed);
  const cols = [c2, c3, mixHex(c2, c3, 0.45), mixHex(c1, c3, 0.55), mixHex(c1, c2, 0.75), c3];
  for (let i = 0; i < 7; i++) {
    const bx = 0.05 + rnd() * 0.9;
    const by = 0.05 + rnd() * 0.9;
    const rad = (0.16 + rnd() * 0.26) * Math.max(W, H);
    const ph = rnd() * TAU;
    const x = (bx + 0.1 * Math.sin(t * TAU + ph)) * W;
    const y = (by + 0.08 * Math.cos(t * TAU + ph * 1.3)) * H;
    glow(ctx, x, y, rad, cols[i % cols.length], 0.6 + 0.25 * (i % 2));
  }
  ctx.save();
  ctx.globalCompositeOperation = "overlay";
  glow(ctx, W * 0.5, H * (0.5 + 0.08 * Math.sin(t * TAU)), Math.max(W, H) * 0.6, c3, 0.25);
  ctx.restore();
  vignette(ctx, W, H, 0.3);
  grain(ctx, W, H, 0.55, look);
}
function drawDots(ctx, W, H, look, t) {
  const [c1, c2, c3] = look.colors;
  baseGradient(ctx, W, H, c1, c2, 0.7);
  glow(ctx, W * 0.5, H * 0.3, Math.max(W, H) * 0.75, c3, 0.18);
  const gap = W / 11;
  const baseR = gap * 0.11;
  for (let y = gap * 0.5; y < H; y += gap) {
    for (let x = gap * 0.5; x < W; x += gap) {
      const phase = x / W * 2.2 + y / H * 1.6;
      const pulse = 0.65 + 0.35 * Math.sin(t * TAU + phase);
      const r = baseR * pulse;
      ctx.fillStyle = rgba(c3, 0.25 + 0.4 * pulse);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }
  }
  const g = ctx.createLinearGradient(0, H, W, 0);
  g.addColorStop(0, rgba(c3, 0.22));
  g.addColorStop(0.5, rgba(c3, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  vignette(ctx, W, H, 0.4);
  grain(ctx, W, H, 0.4, look);
}
function drawFog(ctx, W, H, look, t) {
  const [c1, c2, c3] = look.colors;
  baseGradient(ctx, W, H, mixHex(c1, c2, 0.3), mixHex(c1, "#000000", 0.4), -1.4);
  ctx.save();
  ctx.globalCompositeOperation = "soft-light";
  for (let i = 0; i < 3; i++) {
    const x = W * (0.25 + i * 0.24 + 0.03 * Math.sin(t * TAU + i));
    const g = ctx.createLinearGradient(x, 0, x + W * 0.18, H);
    g.addColorStop(0, rgba(c3, 0.38));
    g.addColorStop(1, rgba(c3, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - W * 0.22, 0, W * 0.46, H);
  }
  ctx.restore();
  for (let i = 0; i < 5; i++) {
    const k = i / 4;
    const y = H * (0.26 + k * 0.17);
    const h = H * (0.11 + 0.03 * k);
    const drift = Math.sin(t * TAU + i * 1.1) * W * 0.05;
    const col = mixHex(c2, c3, k * 0.7);
    const g = ctx.createLinearGradient(0, y - h, 0, y + h);
    g.addColorStop(0, rgba(col, 0));
    g.addColorStop(0.5, rgba(col, 0.2 + 0.09 * (1 - k)));
    g.addColorStop(1, rgba(col, 0));
    ctx.save();
    ctx.translate(drift, 0);
    ctx.fillStyle = g;
    ctx.fillRect(-W * 0.25, y - h, W * 1.5, h * 2);
    ctx.restore();
  }
  vignette(ctx, W, H, 0.42);
  grain(ctx, W, H, 0.5, look);
}
function drawRings(ctx, W, H, look, t) {
  const [c1, c2, c3] = look.colors;
  baseGradient(ctx, W, H, mixHex(c1, "#000000", 0.25), mixHex(c2, "#000000", 0.15), 1.1);
  const cx = W * (0.5 + 0.06 * Math.sin(t * TAU));
  const cy = H * (0.46 + 0.05 * Math.cos(t * TAU * 1.2));
  glow(ctx, cx, cy, Math.max(W, H) * 0.5, c3, 0.3);
  const rings = 14;
  const step = Math.max(W, H) / rings;
  ctx.save();
  for (let i = 0; i < rings; i++) {
    const r = step * (i + t * 1.2 % 1);
    const a = Math.max(0, 0.55 * (1 - r / (step * rings)));
    if (a <= 0.01) continue;
    ctx.strokeStyle = rgba(i % 2 ? c3 : c2, a);
    ctx.lineWidth = Math.max(1, W / 700) * (1 + i % 3 * 0.4);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
  vignette(ctx, W, H, 0.5);
  grain(ctx, W, H, 0.4, look);
}
function drawPaper(ctx, W, H, look, t) {
  const [c1, c2, c3] = look.colors;
  ctx.fillStyle = mixHex(c1, "#ffffff", 0.08);
  ctx.fillRect(0, 0, W, H);
  const cols = [
    mixHex(c1, c2, 0.4),
    c2,
    mixHex(c2, c3, 0.35),
    c3,
    mixHex(c1, c3, 0.6),
    mixHex(c2, "#000000", 0.12)
  ];
  const layers = 6;
  for (let i = 0; i < layers; i++) {
    const k = i / (layers - 1);
    const cx = W * (0.12 + 0.76 * k) + W * 0.03 * Math.sin(t * TAU + i);
    const cy = H * (0.14 + 0.72 * (i * 0.37 % 1));
    const r = Math.max(W, H) * (0.2 + 0.11 * (i * 0.53 % 1));
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.fillStyle = cols[i % cols.length];
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.1)";
    ctx.lineWidth = Math.max(1, W / 800);
    ctx.stroke();
  }
  vignette(ctx, W, H, 0.26);
  grain(ctx, W, H, 0.3, look);
}
function drawMountains(ctx, W, H, look, t) {
  const [c1, c2, c3] = look.colors;
  baseGradient(ctx, W, H, mixHex(c1, "#000000", 0.15), mixHex(c2, c3, 0.4), -1.57);
  const mx = W * 0.68;
  const my = H * 0.2;
  glow(ctx, mx, my, Math.max(W, H) * 0.34, c3, 0.45);
  ctx.beginPath();
  ctx.arc(mx, my, Math.min(W, H) * 0.05, 0, TAU);
  ctx.fillStyle = rgba(c3, 0.92);
  ctx.fill();
  const rnd = mulberry(look.seed);
  const star = Math.max(1, W / 900);
  for (let i = 0; i < 80; i++) {
    const x = rnd() * W;
    const y = rnd() * H * 0.58;
    const a = 0.2 + 0.55 * Math.abs(Math.sin(t * TAU + i));
    ctx.fillStyle = rgba("#ffffff", a * 0.75);
    ctx.fillRect(x, y, star, star);
  }
  const ridges = 4;
  for (let i = ridges - 1; i >= 0; i--) {
    const k = i / (ridges - 1);
    const baseY = H * (0.56 + 0.1 * k);
    const peaks = 4 + i;
    const seg = W / peaks;
    const drift = Math.sin(t * TAU + i) * W * 8e-3;
    ctx.beginPath();
    ctx.moveTo(-W * 0.05, H + 1);
    for (let p = 0; p <= peaks; p++) {
      const jag = (p % 2 === 0 ? 1 : 0.34) * H * (0.1 + 0.05 * k);
      ctx.lineTo(p * seg + drift, baseY - jag);
    }
    ctx.lineTo(W + W * 0.05, H + 1);
    ctx.closePath();
    ctx.fillStyle = mixHex(mixHex(c1, c2, k * 0.6), "#000000", 0.18 + 0.22 * k);
    ctx.fill();
  }
  vignette(ctx, W, H, 0.45);
  grain(ctx, W, H, 0.4, look);
}
function drawBeams(ctx, W, H, look, t) {
  const [c1, c2, c3] = look.colors;
  baseGradient(ctx, W, H, mixHex(c1, "#000000", 0.12), mixHex(c2, "#000000", 0.32), -1.57);
  const n = 7;
  for (let i = 0; i < n; i++) {
    const x = W * (i + 0.5) / n + Math.sin(t * TAU + i) * W * 0.018;
    const w = W * (0.03 + 0.02 * (i * 0.37 % 1));
    const col = i % 2 ? c3 : c2;
    const g = ctx.createLinearGradient(x, H, x, 0);
    g.addColorStop(0, rgba(col, 0.55));
    g.addColorStop(0.6, rgba(col, 0.15));
    g.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - w, H);
    ctx.lineTo(x + w, H);
    ctx.lineTo(x + w * 2.4, 0);
    ctx.lineTo(x - w * 2.4, 0);
    ctx.closePath();
    ctx.fill();
  }
  const hg = ctx.createLinearGradient(0, H * 0.78, 0, H);
  hg.addColorStop(0, rgba(c3, 0));
  hg.addColorStop(1, rgba(c3, 0.38));
  ctx.fillStyle = hg;
  ctx.fillRect(0, H * 0.78, W, H * 0.22);
  vignette(ctx, W, H, 0.5);
  grain(ctx, W, H, 0.35, look);
}
function drawFabric(ctx, W, H, look, t) {
  const [c1, c2, c3] = look.colors;
  baseGradient(ctx, W, H, mixHex(c1, c2, 0.28), mixHex(c1, "#000000", 0.4), 0.8);
  const gap = Math.max(6, W / 46);
  const lw = Math.max(1, W / 900);
  for (let d = -1; d <= 1; d += 2) {
    ctx.strokeStyle = rgba(d > 0 ? c3 : c2, 0.2);
    ctx.lineWidth = lw;
    ctx.beginPath();
    for (let x = -H; x < W + H; x += gap) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x + H * d, H);
    }
    ctx.stroke();
  }
  const sheen = (t % 1 * 1.4 - 0.2) * W;
  const g = ctx.createLinearGradient(sheen - W * 0.3, 0, sheen + W * 0.3, H * 0.4);
  g.addColorStop(0, rgba(c3, 0));
  g.addColorStop(0.5, rgba(c3, 0.24));
  g.addColorStop(1, rgba(c3, 0));
  ctx.save();
  ctx.globalCompositeOperation = "soft-light";
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
  vignette(ctx, W, H, 0.4);
  grain(ctx, W, H, 0.45, look);
}
const PATTERNS = {
  gradient: drawGradient,
  grid: drawGrid,
  waves: drawWaves,
  particles: drawParticles,
  blobs: drawBlobs,
  dots: drawDots,
  fog: drawFog,
  rings: drawRings,
  paper: drawPaper,
  mountains: drawMountains,
  beams: drawBeams,
  fabric: drawFabric
};
function drawText(ctx, W, H, look) {
  const raw = (look.text || "").trim();
  if (!raw) return;
  const lines = raw.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 3);
  if (!lines.length) return;
  const bright = luminance(look.colors[0]) + luminance(look.colors[1]) > 1.1;
  const ink = bright ? "#191617" : "#ffffff";
  const font = "800 %dpx system-ui, -apple-system, 'Segoe UI', Tahoma, sans-serif";
  const base = typeof look.textSize === "number" && look.textSize > 0 ? look.textSize : 113;
  let size = W * (base / 1080);
  const maxWidth = W * 0.8;
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let i = 0; i < 24; i++) {
    ctx.font = font.replace("%d", String(Math.round(size)));
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
    if (widest <= maxWidth || size <= W * 0.045) break;
    size *= 0.92;
  }
  const lineH = size * 1.35;
  const totalH = lineH * lines.length;
  const pos = look.textPos || "middle";
  let centerY = H * 0.5;
  if (pos === "top") centerY = H * 0.16 + totalH / 2;
  if (pos === "bottom") centerY = H * 0.86 - totalH / 2;
  const startY = centerY - totalH / 2 + lineH / 2;
  if (look.textShadow !== false) {
    ctx.shadowColor = bright ? "rgba(255,255,255,0.35)" : "rgba(0,0,0,0.45)";
    ctx.shadowBlur = size * 0.25;
  }
  ctx.fillStyle = ink;
  lines.forEach((line, i) => {
    ctx.font = font.replace("%d", String(Math.round(size)));
    ctx.fillText(line, W / 2, startY + i * lineH, maxWidth);
  });
  ctx.restore();
}
function draw(ctx, W, H, look, t) {
  ctx.save();
  PATTERNS[look.pattern](ctx, W, H, look, t % 1);
  drawText(ctx, W, H, look);
  ctx.restore();
}
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 3988292384 ^ c >>> 1 : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();
function crc32(bytes) {
  let c = 4294967295;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 255] ^ c >>> 8;
  return (c ^ 4294967295) >>> 0;
}
function u32(n) {
  return new Uint8Array([n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255]);
}
function chunk(type, data) {
  const typeBytes = new Uint8Array([...type].map((c) => c.charCodeAt(0)));
  const body = new Uint8Array(typeBytes.length + data.length);
  body.set(typeBytes, 0);
  body.set(data, typeBytes.length);
  const out = new Uint8Array(4 + body.length + 4);
  out.set(u32(data.length), 0);
  out.set(body, 4);
  out.set(u32(crc32(body)), 4 + body.length);
  return out;
}
function concat(parts) {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
function base64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function bytesToBase64(bytes) {
  let bin = "";
  const step = 32768;
  for (let i = 0; i < bytes.length; i += step) {
    bin += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(bin);
}
function parsePng(bytes) {
  let at = 8;
  let ihdr = null;
  const idat = [];
  while (at + 8 <= bytes.length) {
    const len = bytes[at] << 24 | bytes[at + 1] << 16 | bytes[at + 2] << 8 | bytes[at + 3];
    const type = String.fromCharCode(bytes[at + 4], bytes[at + 5], bytes[at + 6], bytes[at + 7]);
    const data = bytes.subarray(at + 8, at + 8 + len);
    if (type === "IHDR") ihdr = data.slice();
    if (type === "IDAT") idat.push(data.slice());
    at += 12 + len;
    if (type === "IEND") break;
  }
  if (!ihdr || !idat.length) throw new Error("PNG parse failed");
  return { ihdr, idat: concat(idat) };
}
function encodeApng(frames, width, height, delayMs) {
  const parsed = frames.map((url) => parsePng(base64ToBytes(url.slice(url.indexOf(",") + 1))));
  const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const actl = chunk("acTL", concat([u32(parsed.length), u32(0)]));
  const parts = [signature, chunk("IHDR", parsed[0].ihdr), actl];
  let seq = 0;
  const fctl = () => {
    const d = concat([
      u32(seq++),
      u32(width),
      u32(height),
      u32(0),
      u32(0),
      new Uint8Array([delayMs >> 8 & 255, delayMs & 255, 3, 232]),
      new Uint8Array([0, 0])
    ]);
    return chunk("fcTL", d);
  };
  parts.push(fctl());
  parts.push(chunk("IDAT", parsed[0].idat));
  for (let i = 1; i < parsed.length; i++) {
    parts.push(fctl());
    parts.push(chunk("fdAT", concat([u32(seq++), parsed[i].idat])));
  }
  parts.push(chunk("IEND", new Uint8Array(0)));
  const out = concat(parts);
  return `data:image/png;base64,${bytesToBase64(out)}`;
}
export {
  draw,
  encodeApng,
  rgb
};
