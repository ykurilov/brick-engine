// 585x559 shirt and pants templates drawn by code and composited onto BlockRig avatars.
// Adapted from dimasma0305/blockrig (MIT License).
import { rng, TEMPLATE, TEMPLATE_SIZE } from 'blockrig';

type Rect = [number, number, number, number];
type Faces = Record<'U' | 'D' | 'F' | 'B' | 'L' | 'R', Rect>;

const [TW, TH] = TEMPLATE_SIZE as [number, number];
const T = TEMPLATE as unknown as Record<'Torso' | 'RightLimb' | 'LeftLimb', Faces>;
const SIDES = ['F', 'B', 'L', 'R'] as const;
const LIMBS = [T.RightLimb, T.LeftLimb];

const canvasCache = new Map<string, HTMLCanvasElement>();

function cachedSheet(key: string, paint: (g: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const existing = canvasCache.get(key);
  if (existing) return existing;
  const c = document.createElement('canvas');
  c.width = TW;
  c.height = TH;
  const g = c.getContext('2d')!;
  paint(g);
  canvasCache.set(key, c);
  return c;
}

export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) =>
    Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k))
  );
  return '#' + c.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('');
}

function cloth(
  g: CanvasRenderingContext2D,
  [x, y, w, h]: Rect,
  colour: string,
  from = 0,
  to = 1,
  seed = 1
) {
  const y0 = y + h * from;
  const hh = h * (to - from);
  g.fillStyle = colour;
  g.fillRect(x, y0, w, hh);

  const grad = g.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, 'rgba(255,255,255,0.11)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.22)');
  g.fillStyle = grad;
  g.fillRect(x, y0, w, hh);

  const r = rng(seed + x * 7 + y);
  for (let i = 0; i < (w * hh) / 22; i += 1) {
    g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)';
    g.fillRect(x + r() * w, y0 + r() * hh, 1.2, 1.2);
  }
}

function band(
  g: CanvasRenderingContext2D,
  [x, y, w, h]: Rect,
  colour: string,
  from: number,
  to: number,
  ribs = false
) {
  g.fillStyle = colour;
  g.fillRect(x, y + h * from, w, h * (to - from));
  if (ribs) {
    g.fillStyle = 'rgba(0,0,0,0.18)';
    for (let i = x + 2; i < x + w; i += 4) {
      g.fillRect(i, y + h * from, 1.4, h * (to - from));
    }
  }
}

function seam(
  g: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  colour = 'rgba(0,0,0,0.35)',
  width = 1.5,
  dash: number[] = [4, 3]
) {
  g.save();
  g.strokeStyle = colour;
  g.lineWidth = width;
  g.setLineDash(dash);
  g.beginPath();
  g.moveTo(x0, y0);
  g.lineTo(x1, y1);
  g.stroke();
  g.restore();
}

function text(
  g: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  size: number,
  colour: string
) {
  g.save();
  g.font = `800 ${size}px 'Nunito', system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = colour;
  g.fillText(s, x, y);
  g.restore();
}

export type OutfitId = 'noob' | 'hoodie' | 'jacket' | 'sport' | 'hero' | 'street' | 'formal';

function drawHoodie(base: string, accent: string, logo = '★'): HTMLCanvasElement {
  return cachedSheet(`hoodie:${base}:${accent}:${logo}`, (g) => {
    for (const f of Object.values(T.Torso)) cloth(g, f, base, 0, 1, 1);
    for (const L of LIMBS) {
      for (const s of SIDES) {
        cloth(g, L[s], base, 0, 0.8, 4);
        band(g, L[s], shade(base, -0.25), 0.73, 0.8, true);
      }
      cloth(g, L.U, base);
    }
    const [fx, fy, fw, fh] = T.Torso.F;
    band(g, T.Torso.F, shade(base, -0.25), 0.9, 1, true);
    g.fillStyle = shade(base, -0.12);
    g.beginPath();
    g.moveTo(fx + 22, fy + fh * 0.88);
    g.lineTo(fx + 32, fy + fh * 0.62);
    g.lineTo(fx + fw - 32, fy + fh * 0.62);
    g.lineTo(fx + fw - 22, fy + fh * 0.88);
    g.closePath();
    g.fill();
    seam(g, fx + 32, fy + fh * 0.62, fx + fw - 32, fy + fh * 0.62);
    g.strokeStyle = '#f1f1f1';
    g.lineWidth = 3;
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(fx + fw / 2 + s * 12, fy + 4);
      g.lineTo(fx + fw / 2 + s * 14, fy + 40);
      g.stroke();
      g.fillStyle = '#cfcfcf';
      g.fillRect(fx + fw / 2 + s * 14 - 2, fy + 40, 4, 7);
    }
    band(g, T.Torso.F, shade(base, -0.18), 0, 0.06);
    band(g, T.Torso.B, shade(base, -0.18), 0, 0.22);
    cloth(g, T.Torso.U, shade(base, -0.1));
    text(g, logo, fx + fw / 2, fy + 56, 36, accent);
  });
}

let jacketWord = '';

/** The word on the back of every sport jacket; none by default. Call it before the first character is drawn. */
export function printOnSportJackets(word: string) {
  jacketWord = word;
}

function drawSportJacket(base: string, accent: string, num = '01'): HTMLCanvasElement {
  return cachedSheet(`sport:${base}:${accent}:${num}`, (g) => {
    for (const f of Object.values(T.Torso)) cloth(g, f, base, 0, 1, 2);
    for (const L of LIMBS) {
      for (const s of SIDES) {
        cloth(g, L[s], base, 0, 0.8, 2);
        band(g, L[s], shade(base, -0.3), 0.74, 0.8, true);
      }
      for (const s of ['L', 'R'] as const) {
        const [x, y, w, h] = L[s];
        g.fillStyle = accent;
        g.fillRect(x + w / 2 - 5, y, 10, h * 0.74);
      }
      cloth(g, L.U, accent);
    }
    const [fx, fy, fw, fh] = T.Torso.F;
    g.fillStyle = accent;
    g.beginPath();
    g.moveTo(fx, fy + fh * 0.35);
    g.lineTo(fx + fw, fy + fh * 0.1);
    g.lineTo(fx + fw, fy + fh * 0.22);
    g.lineTo(fx, fy + fh * 0.47);
    g.fill();
    g.fillStyle = '#d8d8d8';
    g.fillRect(fx + fw / 2 - 1.5, fy, 3, fh);
    band(g, T.Torso.F, shade(base, -0.3), 0.9, 1, true);
    text(g, num, fx + fw * 0.75, fy + fh * 0.62, 24, '#ffffff');
    const [bx, by, bw, bh] = T.Torso.B;
    text(g, jacketWord, bx + bw / 2, by + 26, 18, accent);
    text(g, num, bx + bw / 2, by + bh * 0.58, 58, '#ffffff');
    band(g, T.Torso.F, accent, 0, 0.05);
    band(g, T.Torso.B, accent, 0, 0.05);
  });
}

function drawOpenJacket(base: string, inner = '#ffffff', print = '#1'): HTMLCanvasElement {
  return cachedSheet(`jacket:${base}:${inner}:${print}`, (g) => {
    for (const f of Object.values(T.Torso)) cloth(g, f, base, 0, 1, 10);
    for (const L of LIMBS) {
      for (const s of SIDES) {
        cloth(g, L[s], base, 0, 0.8, 10);
        band(g, L[s], shade(base, -0.25), 0.74, 0.8);
      }
      cloth(g, L.U, base);
    }
    const [fx, fy, fw, fh] = T.Torso.F;
    cloth(g, [fx + fw * 0.3, fy, fw * 0.4, fh], inner, 0, 1, 11);
    text(g, print, fx + fw / 2, fy + fh * 0.42, 26, shade(inner, -0.65));
    for (const s of [0.3, 0.7]) {
      seam(g, fx + fw * s, fy, fx + fw * s, fy + fh, 'rgba(255,255,255,0.55)', 2, []);
    }
    for (const s of [-1, 1]) {
      g.fillStyle = shade(base, -0.2);
      g.fillRect(fx + fw / 2 + s * fw * 0.32 - 9, fy + fh * 0.6, 18, 16);
    }
    band(g, T.Torso.F, shade(base, -0.25), 0.92, 1);
    band(g, T.Torso.B, shade(base, -0.25), 0.92, 1);
  });
}

/** A plump five-pointed star: its rays are short and rounded. */
function star(g: CanvasRenderingContext2D, cx: number, cy: number, radius: number, colour: string) {
  g.save();
  g.fillStyle = colour;
  g.strokeStyle = colour;
  g.lineJoin = 'round';
  g.lineWidth = radius * 0.3;
  g.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const reach = i % 2 === 0 ? radius * 0.85 : radius * 0.45;
    const turn = (i * Math.PI) / 5;
    g.lineTo(cx + Math.sin(turn) * reach, cy - Math.cos(turn) * reach);
  }
  g.closePath();
  g.stroke();
  g.fill();
  g.restore();
}

function drawHeroSuit(base: string, accent: string): HTMLCanvasElement {
  return cachedSheet(`suit:${base}:${accent}`, (g) => {
    for (const f of Object.values(T.Torso)) cloth(g, f, base, 0, 1, 14);
    for (const L of LIMBS) {
      for (const s of SIDES) {
        cloth(g, L[s], base, 0, 0.72, 14);
        cloth(g, L[s], accent, 0.72, 1, 14);
        band(g, L[s], shade(accent, -0.25), 0.72, 0.76);
      }
      cloth(g, L.U, base);
      cloth(g, L.D, accent);
    }
    const [fx, fy, fw, fh] = T.Torso.F;
    star(g, fx + fw / 2, fy + fh * 0.4, 32, accent);
  });
}

function drawStreetCrop(base: string, accent = '#ffffff'): HTMLCanvasElement {
  return cachedSheet(`street:${base}:${accent}`, (g) => {
    for (const s of SIDES) cloth(g, T.Torso[s], base, 0, 0.68, 9);
    cloth(g, T.Torso.U, base);
    for (const L of LIMBS) {
      for (const s of SIDES) {
        cloth(g, L[s], base, 0, 0.3, 9);
        band(g, L[s], accent, 0.25, 0.3);
      }
      cloth(g, L.U, base);
    }
    for (const s of SIDES) band(g, T.Torso[s], accent, 0.62, 0.68, true);
    const [fx, fy, fw] = T.Torso.F;
    g.fillStyle = accent;
    g.beginPath();
    g.moveTo(fx + fw / 2 - 20, fy);
    g.lineTo(fx + fw / 2, fy + 18);
    g.lineTo(fx + fw / 2 + 20, fy);
    g.fill();
  });
}

function drawFormalShirt(tie: string): HTMLCanvasElement {
  return cachedSheet(`formal:${tie}`, (g) => {
    for (const f of Object.values(T.Torso)) cloth(g, f, '#f5f7fb', 0, 1, 4);
    for (const L of LIMBS) {
      for (const s of SIDES) {
        cloth(g, L[s], '#f5f7fb', 0, 0.82, 4);
        band(g, L[s], '#dde3ee', 0.76, 0.82);
      }
      cloth(g, L.U, '#f5f7fb');
    }
    const [fx, fy, fw, fh] = T.Torso.F;
    g.fillStyle = tie;
    g.beginPath();
    g.moveTo(fx + fw / 2 - 7, fy + 10);
    g.lineTo(fx + fw / 2 + 7, fy + 10);
    g.lineTo(fx + fw / 2 + 9, fy + fh * 0.6);
    g.lineTo(fx + fw / 2, fy + fh * 0.68);
    g.lineTo(fx + fw / 2 - 9, fy + fh * 0.6);
    g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(fx + fw / 2 - 26, fy);
    g.lineTo(fx + fw / 2, fy + 14);
    g.lineTo(fx + fw / 2 + 26, fy);
    g.fill();
  });
}

function drawShoes(g: CanvasRenderingContext2D, colour: string, stripe: string) {
  for (const L of LIMBS) {
    for (const s of SIDES) {
      cloth(g, L[s], colour, 0.86, 1);
      band(g, L[s], '#e9e9e9', 0.95, 1);
    }
    for (const s of ['L', 'R'] as const) {
      const [x, y, w, h] = L[s];
      g.fillStyle = stripe;
      g.fillRect(x, y + h * 0.9, w, h * 0.02);
    }
    cloth(g, L.D, '#e9e9e9');
  }
}

function drawBoots(g: CanvasRenderingContext2D, colour: string, from = 0.82) {
  for (const L of LIMBS) {
    for (const s of SIDES) {
      cloth(g, L[s], colour, from, 1);
      band(g, L[s], shade(colour, -0.4), 0.96, 1);
    }
    cloth(g, L.D, shade(colour, -0.4));
  }
}

function drawJeans(base: string, stripe = '#38bdf8'): HTMLCanvasElement {
  return cachedSheet(`jeans:${base}:${stripe}`, (g) => {
    for (const L of LIMBS) {
      for (const s of SIDES) {
        cloth(g, L[s], base, 0, 0.86, 7);
        const [x, y, w, h] = L[s];
        seam(g, x + w / 2, y, x + w / 2, y + h * 0.86, 'rgba(230,180,90,0.55)', 1.2);
      }
      cloth(g, L.U, base);
    }
    for (const s of SIDES) cloth(g, T.Torso[s], base, 0.8, 1, 7);
    band(g, T.Torso.F, '#3d2b1f', 0.8, 0.84);
    band(g, T.Torso.B, '#3d2b1f', 0.8, 0.84);
    drawShoes(g, '#f2f2f2', stripe);
  });
}

function drawCargo(base: string, stripe = '#00e5ff'): HTMLCanvasElement {
  return cachedSheet(`cargo:${base}:${stripe}`, (g) => {
    for (const L of LIMBS) {
      for (const s of SIDES) {
        cloth(g, L[s], base, 0, 0.86, 6);
        band(g, L[s], shade(base, -0.25), 0.8, 0.86, true);
      }
      cloth(g, L.U, base);
      for (const s of ['L', 'R'] as const) {
        const [x, y, w, h] = L[s];
        g.fillStyle = shade(base, -0.12);
        g.fillRect(x + 8, y + h * 0.32, w - 16, h * 0.18);
        seam(g, x + 8, y + h * 0.32, x + w - 8, y + h * 0.32);
      }
    }
    for (const s of SIDES) cloth(g, T.Torso[s], base, 0.8, 1, 6);
    band(g, T.Torso.F, '#1d1d1d', 0.8, 0.84);
    band(g, T.Torso.B, '#1d1d1d', 0.8, 0.84);
    drawShoes(g, '#f2f2f2', stripe);
  });
}

function drawHeroTights(base: string, boot: string, belt = '#facc15'): HTMLCanvasElement {
  return cachedSheet(`tights:${base}:${boot}:${belt}`, (g) => {
    for (const L of LIMBS) {
      for (const s of SIDES) cloth(g, L[s], base, 0, 0.58, 17);
      cloth(g, L.U, base);
    }
    for (const s of SIDES) {
      cloth(g, T.Torso[s], base, 0.8, 1, 17);
      band(g, T.Torso[s], belt, 0.8, 0.86);
    }
    const [fx, fy, fw, fh] = T.Torso.F;
    g.fillStyle = shade(belt, -0.3);
    g.fillRect(fx + fw / 2 - 10, fy + fh * 0.8, 20, fh * 0.06);
    drawBoots(g, boot, 0.58);
  });
}

function drawSkirt(base: string): HTMLCanvasElement {
  return cachedSheet(`skirt:${base}`, (g) => {
    const to = 0.36;
    for (const L of LIMBS) {
      for (const s of SIDES) {
        cloth(g, L[s], base, 0, to, 15);
        band(g, L[s], shade(base, -0.3), to - 0.04, to);
        const [x, y, w, h] = L[s];
        for (let i = 1; i < 4; i += 1) {
          seam(g, x + (w * i) / 4, y, x + (w * i) / 4, y + h * to, 'rgba(0,0,0,0.18)', 1.2, []);
        }
      }
      cloth(g, L.U, base);
    }
    for (const s of SIDES) cloth(g, T.Torso[s], base, 0.8, 1, 15);
    band(g, T.Torso.F, shade(base, -0.35), 0.8, 0.84);
    band(g, T.Torso.B, shade(base, -0.35), 0.8, 0.84);
    drawBoots(g, '#1b1b1b', 0.8);
  });
}

export function buildOutfitTextures(
  outfit: OutfitId,
  primaryColor: string,
  pantsColor: string
): { shirt?: HTMLCanvasElement; pants?: HTMLCanvasElement } {
  if (typeof document === 'undefined' || outfit === 'noob') return {};

  if (outfit === 'hoodie') {
    return {
      shirt: drawHoodie(primaryColor, '#fde047', '★'),
      pants: drawJeans(pantsColor, primaryColor),
    };
  }
  if (outfit === 'sport') {
    return {
      shirt: drawSportJacket(primaryColor, '#facc15', '01'),
      pants: drawCargo(pantsColor, '#facc15'),
    };
  }
  if (outfit === 'jacket') {
    return {
      shirt: drawOpenJacket(primaryColor, '#ffffff', '#1'),
      pants: drawJeans(pantsColor, '#38bdf8'),
    };
  }
  if (outfit === 'hero') {
    return {
      shirt: drawHeroSuit(primaryColor, '#facc15'),
      pants: drawHeroTights(pantsColor, '#ef4444', '#facc15'),
    };
  }
  if (outfit === 'street') {
    return {
      shirt: drawStreetCrop(primaryColor, '#ffffff'),
      pants: drawSkirt(pantsColor),
    };
  }
  // formal
  return {
    shirt: drawFormalShirt(primaryColor),
    pants: drawCargo(pantsColor, '#ef4444'),
  };
}
