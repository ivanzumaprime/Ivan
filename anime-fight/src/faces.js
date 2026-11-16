// Hand-drawn (Canvas 2D) anime faces, projected onto the head from the front.
// Canvas is 512x512 and maps to head-local x:[-r, r], y:[-1.1r, 0.9r] "as seen from the front".
import * as THREE from 'three';

const S = 512;
const EYE_Y = 268, EYE_DX = 100, MOUTH_Y = 398, BROW_Y = 208;

const STYLE = {
  boy: {
    eyeW: 96, eyeH: 88, slant: 2, iris: ['#0f5a36', '#27a05a', '#7be08f'], line: '#1a2420',
    browW: 9, browColor: '#17352a', irisRx: 0.30, irisRy: 0.45, lashW: 9,
  },
  girl: {
    eyeW: 104, eyeH: 74, slant: -9, iris: ['#b4631a', '#f0b530', '#ffe98a'], line: '#2a1a1c',
    browW: 4.5, browColor: '#a8873f', irisRx: 0.27, irisRy: 0.48, lashW: 10,
  },
};

// expression presets
export const EXPR = {
  boy: {
    neutral: { open: 0.95, brow: 4, browY: 0, mouth: 'line', pupil: 1 },
    serious: { open: 0.82, brow: 13, browY: 6, mouth: 'frown', pupil: 0.95 },
    grit: { open: 0.8, brow: 17, browY: 9, mouth: 'grit', pupil: 0.85 },
    shout: { open: 1.0, brow: 20, browY: 8, mouth: 'shout', pupil: 0.7 },
    surprised: { open: 1.12, brow: -6, browY: -10, mouth: 'o', pupil: 0.6 },
    glow: { open: 0.86, brow: 18, browY: 9, mouth: 'grit', pupil: 0.9, glow: 1 },
    shoutGlow: { open: 1.0, brow: 20, browY: 8, mouth: 'shout', pupil: 0.7, glow: 1 },
    smile: { open: 0.85, brow: -2, browY: 0, mouth: 'smile', pupil: 1, dmg: 1 },
    hurt: { open: 0.5, brow: 10, browY: 6, mouth: 'grit', pupil: 0.9, wink: 1, dmg: 1 },
  },
  girl: {
    neutral: { open: 0.85, brow: 0, browY: 0, mouth: 'cat', pupil: 1 },
    grin: { open: 0.78, brow: -3, browY: 2, mouth: 'grin', pupil: 1 },
    crazy: { open: 1.12, brow: 8, browY: -6, mouth: 'bigGrin', pupil: 0.55 },
    shout: { open: 1.1, brow: 12, browY: 2, mouth: 'shoutFang', pupil: 0.55 },
    surprised: { open: 1.15, brow: -8, browY: -10, mouth: 'o', pupil: 0.5 },
    focus: { open: 0.7, brow: 12, browY: 5, mouth: 'smirk', pupil: 0.8 },
    happy: { open: 0, brow: -6, browY: -2, mouth: 'bigGrin', pupil: 1, closed: 'happy' },
  },
};

function upperCurve(g, w, h, open, slant) {
  // outer corner at -x, inner corner (nose side) at +x
  g.moveTo(-w / 2, slant);
  g.bezierCurveTo(-w * 0.34, -h * 0.66 * open + slant * 0.5, w * 0.22, -h * 0.66 * open, w / 2, 4);
}
function lowerCurve(g, w, h, open, slant) {
  g.bezierCurveTo(w * 0.3, h * 0.5 * open + 2, -w * 0.3, h * 0.52 * open + slant * 0.4, -w / 2, slant);
}

function drawEye(g, kind, cx, side, ex) {
  const st = STYLE[kind];
  const w = st.eyeW, h = st.eyeH;
  let open = ex.open;
  const cy = EYE_Y;
  const winkThis = ex.wink && side < 0;
  g.save();
  g.translate(cx, cy);
  g.scale(side, 1);
  if (ex.closed || winkThis) {
    g.strokeStyle = st.line; g.lineCap = 'round'; g.lineWidth = st.lashW;
    g.beginPath();
    if (ex.closed === 'happy') { g.moveTo(-w * 0.45, 8); g.quadraticCurveTo(0, -h * 0.5, w * 0.42, 10); }
    else { g.moveTo(-w * 0.46, -2); g.quadraticCurveTo(0, h * 0.22, w * 0.44, 2); }
    g.stroke();
    g.restore();
    return;
  }
  // sclera
  g.beginPath(); upperCurve(g, w, h, open, st.slant); lowerCurve(g, w, h, open, st.slant); g.closePath();
  g.fillStyle = '#ffffff'; g.fill();
  g.save();
  g.clip();
  // top inner shadow on the eyeball
  g.fillStyle = 'rgba(120,110,150,0.35)';
  g.fillRect(-w, -h, 2 * w, h * (1 - 0.72 * open) + h * 0.16);
  // iris
  const rx = w * st.irisRx * (0.82 + 0.18 * ex.pupil), ry = h * st.irisRy * (0.82 + 0.18 * ex.pupil);
  const ix = (ex.lookX || 0) * side, iy = 2 + (ex.lookY || 0);
  const grad = g.createLinearGradient(0, iy - ry, 0, iy + ry);
  if (ex.glow) { grad.addColorStop(0, '#39d87a'); grad.addColorStop(0.55, '#a6ffc8'); grad.addColorStop(1, '#f2fff6'); }
  else { grad.addColorStop(0, st.iris[0]); grad.addColorStop(0.55, st.iris[1]); grad.addColorStop(1, st.iris[2]); }
  g.beginPath(); g.ellipse(ix, iy, rx, ry, 0, 0, Math.PI * 2); g.fillStyle = grad; g.fill();
  g.lineWidth = 4; g.strokeStyle = ex.glow ? '#1c8a4c' : st.iris[0]; g.stroke();
  // pupil
  g.fillStyle = ex.glow ? '#eafff1' : '#120a10';
  g.beginPath();
  if (kind === 'girl') g.ellipse(ix, iy, rx * 0.2 * ex.pupil + 1.5, ry * 0.72, 0, 0, Math.PI * 2);
  else g.ellipse(ix, iy, rx * 0.46 * ex.pupil, ry * 0.5 * ex.pupil, 0, 0, Math.PI * 2);
  g.fill();
  // darker upper iris band
  if (!ex.glow) {
    g.fillStyle = 'rgba(10,8,20,0.32)';
    g.beginPath(); g.ellipse(ix, iy - ry * 0.75, rx * 1.1, ry * 0.55, 0, 0, Math.PI * 2); g.fill();
  }
  g.restore();
  // lashes
  g.strokeStyle = st.line; g.lineCap = 'round'; g.lineJoin = 'round';
  g.lineWidth = st.lashW;
  g.beginPath(); upperCurve(g, w, h, open, st.slant); g.stroke();
  if (kind === 'girl') {
    // wing + lash flicks
    g.lineWidth = 6;
    g.beginPath(); g.moveTo(-w / 2, st.slant); g.lineTo(-w * 0.66, st.slant - 12); g.stroke();
    g.lineWidth = 4;
    g.beginPath(); g.moveTo(-w * 0.42, st.slant + 4); g.lineTo(-w * 0.58, st.slant + 6); g.stroke();
  } else {
    g.lineWidth = 5;
    g.beginPath(); g.moveTo(-w / 2, st.slant); g.lineTo(-w * 0.58, st.slant - 8); g.stroke();
  }
  // lower lid (outer part only)
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(-w / 2, st.slant);
  g.quadraticCurveTo(-w * 0.3, h * 0.46 * open + st.slant * 0.4, 0, h * 0.44 * open + 2);
  g.stroke();
  // crease
  g.lineWidth = 2.5; g.globalAlpha = 0.55;
  g.beginPath(); g.moveTo(-w * 0.3, -h * 0.66 * open - 9); g.quadraticCurveTo(0, -h * 0.66 * open - 15, w * 0.34, -h * 0.5 * open - 8); g.stroke();
  g.globalAlpha = 1;
  g.restore();
  // highlights (not mirrored: light comes from the same side for both eyes)
  if (open > 0.3) {
    g.fillStyle = '#ffffff';
    const hx = cx + (ex.lookX || 0) - w * 0.11, hy = cy - h * 0.2 * open;
    g.beginPath(); g.ellipse(hx, hy, w * 0.085, h * 0.1, -0.4, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(hx + w * 0.2, hy + h * 0.36 * open, w * 0.04, h * 0.045, 0, 0, Math.PI * 2); g.fill();
  }
  if (ex.glow) {
    // electric halo
    g.save();
    g.globalCompositeOperation = 'lighter';
    const rg = g.createRadialGradient(cx, cy, 4, cx, cy, w * 0.75);
    rg.addColorStop(0, 'rgba(120,255,170,0.75)'); rg.addColorStop(1, 'rgba(120,255,170,0)');
    g.fillStyle = rg; g.fillRect(cx - w, cy - w, 2 * w, 2 * w);
    g.restore();
  }
}

function drawBrow(g, kind, cx, side, ex) {
  const st = STYLE[kind];
  const w = st.eyeW;
  g.save();
  g.translate(cx, BROW_Y + (ex.browY || 0));
  g.scale(side, 1);
  g.strokeStyle = st.browColor; g.lineCap = 'round'; g.lineWidth = st.browW;
  const a = ex.brow || 0; // + = inner end lower (angry)
  g.beginPath();
  g.moveTo(-w * 0.52, -a * 0.55 + 6);
  g.quadraticCurveTo(-w * 0.1, -a * 0.6 - 8, w * 0.44, a);
  g.stroke();
  if (kind === 'boy') { // thicker inner half
    g.lineWidth = st.browW + 4;
    g.beginPath(); g.moveTo(w * 0.05, a * 0.4 - 4); g.lineTo(w * 0.42, a); g.stroke();
  }
  g.restore();
}

function drawMouth(g, kind, type) {
  const cx = S / 2, cy = MOUTH_Y;
  const line = '#3a1418';
  g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = line; g.lineWidth = 5;
  const teeth = '#fffaf2', inner = '#7a1e2a', tongue = '#e2687a';
  const openShape = (w, hTop, hBot, fang) => {
    g.beginPath();
    g.moveTo(-w, -hTop * 0.4);
    g.quadraticCurveTo(0, -hTop * 1.15, w, -hTop * 0.4);
    g.quadraticCurveTo(w * 0.72, hBot, 0, hBot * 1.05);
    g.quadraticCurveTo(-w * 0.72, hBot, -w, -hTop * 0.4);
    g.closePath();
    g.fillStyle = inner; g.fill();
    g.save(); g.clip();
    g.fillStyle = teeth; g.fillRect(-w, -hTop * 1.2, 2 * w, hTop * 1.2 + hBot * 0.18);
    g.fillStyle = tongue; g.beginPath(); g.ellipse(0, hBot * 1.02, w * 0.62, hBot * 0.42, 0, 0, Math.PI * 2); g.fill();
    if (fang) {
      g.fillStyle = teeth;
      for (const sx of [-1, 1]) {
        g.beginPath(); g.moveTo(sx * w * 0.62, -hTop); g.lineTo(sx * w * 0.5, hBot * 0.5); g.lineTo(sx * w * 0.36, -hTop); g.fill();
      }
    }
    g.restore();
    g.stroke();
  };
  g.save();
  g.translate(cx, cy);
  switch (type) {
    case 'line':
      g.beginPath(); g.moveTo(-22, 0); g.quadraticCurveTo(0, 4, 22, 0); g.stroke(); break;
    case 'frown':
      g.beginPath(); g.moveTo(-24, 5); g.quadraticCurveTo(0, -6, 24, 5); g.stroke(); break;
    case 'smile':
      g.beginPath(); g.moveTo(-30, -4); g.quadraticCurveTo(0, 16, 30, -4); g.stroke(); break;
    case 'smirk':
      g.beginPath(); g.moveTo(-26, 2); g.quadraticCurveTo(4, 10, 32, -10); g.stroke(); break;
    case 'cat':
      g.beginPath(); g.moveTo(-30, -6); g.quadraticCurveTo(-14, 12, 0, 0); g.quadraticCurveTo(14, 12, 30, -6); g.stroke(); break;
    case 'o':
      g.beginPath(); g.ellipse(0, 4, 13, 17, 0, 0, Math.PI * 2); g.fillStyle = inner; g.fill(); g.stroke(); break;
    case 'grit': {
      g.beginPath();
      g.moveTo(-40, -8); g.quadraticCurveTo(0, -16, 40, -8); g.quadraticCurveTo(44, 8, 36, 16);
      g.quadraticCurveTo(0, 24, -36, 16); g.quadraticCurveTo(-44, 8, -40, -8); g.closePath();
      g.fillStyle = teeth; g.fill(); g.stroke();
      g.lineWidth = 3;
      g.beginPath(); g.moveTo(-40, 4); g.quadraticCurveTo(0, 9, 40, 4); g.stroke();
      for (const x of [-22, -7, 8, 23]) { g.beginPath(); g.moveTo(x, -12); g.lineTo(x, 20); g.stroke(); }
      break;
    }
    case 'shout': openShape(50, 30, 58, false); break;
    case 'shoutFang': openShape(50, 28, 54, true); break;
    case 'grin': {
      // wide closed-teeth grin with fangs
      g.beginPath();
      g.moveTo(-48, -12); g.quadraticCurveTo(0, 8, 48, -12);
      g.quadraticCurveTo(26, 26, 0, 26); g.quadraticCurveTo(-26, 26, -48, -12); g.closePath();
      g.fillStyle = teeth; g.fill(); g.stroke();
      g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(-34, 6); g.quadraticCurveTo(0, 18, 34, 6); g.stroke();
      g.fillStyle = teeth; g.lineWidth = 3;
      for (const sx of [-1, 1]) {
        g.beginPath(); g.moveTo(sx * 30, -2); g.lineTo(sx * 23, 15); g.lineTo(sx * 16, 2); g.stroke();
      }
      break;
    }
    case 'bigGrin': {
      g.beginPath();
      g.moveTo(-56, -18); g.quadraticCurveTo(0, 2, 56, -18);
      g.quadraticCurveTo(34, 44, 0, 44); g.quadraticCurveTo(-34, 44, -56, -18); g.closePath();
      g.fillStyle = inner; g.fill();
      g.save(); g.clip();
      g.fillStyle = teeth; g.fillRect(-60, -24, 120, 26);
      g.fillStyle = tongue; g.beginPath(); g.ellipse(0, 46, 30, 16, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = teeth;
      for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(sx * 38, -4); g.lineTo(sx * 29, 22); g.lineTo(sx * 20, -2); g.fill(); }
      g.restore();
      g.stroke();
      break;
    }
  }
  g.restore();
}

function drawFace(kind, ex) {
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.clearRect(0, 0, S, S);
  const cx = S / 2;
  // soft hair shadow on the forehead
  const fg = g.createLinearGradient(0, 96, 0, 190);
  fg.addColorStop(0, kind === 'girl' ? 'rgba(214,138,140,0.55)' : 'rgba(196,130,120,0.55)');
  fg.addColorStop(1, 'rgba(200,130,120,0)');
  g.fillStyle = fg; g.fillRect(0, 0, S, 200);
  // blush
  if (kind === 'girl') {
    for (const sx of [-1, 1]) {
      const bx = cx + sx * 118, by = EYE_Y + 62;
      const rg = g.createRadialGradient(bx, by, 2, bx, by, 46);
      rg.addColorStop(0, 'rgba(255,110,130,0.75)'); rg.addColorStop(1, 'rgba(255,110,130,0)');
      g.fillStyle = rg; g.fillRect(bx - 50, by - 50, 100, 100);
      g.strokeStyle = 'rgba(214,60,90,0.8)'; g.lineWidth = 3; g.lineCap = 'round';
      for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(bx + i * 14 - 5, by + 9); g.lineTo(bx + i * 14 + 5, by - 9); g.stroke(); }
    }
  } else {
    // freckles
    g.fillStyle = 'rgba(150,80,60,0.85)';
    for (const sx of [-1, 1]) {
      const bx = cx + sx * 122, by = EYE_Y + 62;
      for (const [dx, dy] of [[0, -9], [-10, 0], [10, 0], [0, 9]]) { g.beginPath(); g.arc(bx + dx, by + dy, 3.6, 0, 7); g.fill(); }
    }
  }
  drawEye(g, kind, cx - EYE_DX, 1, ex);
  drawEye(g, kind, cx + EYE_DX, -1, ex);
  drawBrow(g, kind, cx - EYE_DX, 1, ex);
  drawBrow(g, kind, cx + EYE_DX, -1, ex);
  // nose: tiny shadow tick
  g.strokeStyle = 'rgba(150,70,60,0.9)'; g.lineWidth = 3.5; g.lineCap = 'round';
  g.beginPath(); g.moveTo(cx + 3, 334); g.lineTo(cx - 3, 344); g.stroke();
  drawMouth(g, kind, ex.mouth);
  if (ex.dmg) {
    g.strokeStyle = 'rgba(150,40,40,0.9)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(cx - 150, 352); g.lineTo(cx - 122, 368); g.stroke();
    g.beginPath(); g.moveTo(cx - 146, 366); g.lineTo(cx - 128, 356); g.stroke();
    g.beginPath(); g.moveTo(cx + 70, 180); g.lineTo(cx + 96, 170); g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

export function makeFaces(kind) {
  const out = {};
  for (const [name, ex] of Object.entries(EXPR[kind])) out[name] = drawFace(kind, ex);
  return out;
}
