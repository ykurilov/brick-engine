export type FaceId =
  | 'smile'
  | 'grin'
  | 'smirk'
  | 'shocked'
  | 'angry'
  | 'deadpan'
  | 'tears'
  | 'dizzy';

const faceCanvasCache = new Map<FaceId, HTMLCanvasElement>();

function drawFace(faceId: FaceId): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Face proportions inside BlockRig's head projection (centered around y=250)
  const drawOvalEye = (cx: number, cy: number, rx = 20, ry = 32, shine = true) => {
    ctx.fillStyle = '#0d0d10';
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    if (shine) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx - rx * 0.25, cy - ry * 0.34, rx * 0.32, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  if (faceId === 'smile') {
    // Plain smile :)
    drawOvalEye(192, 224, 19, 31, true);
    drawOvalEye(320, 224, 19, 31, true);
    ctx.strokeStyle = '#0d0d10';
    ctx.lineWidth = 17;
    ctx.beginPath();
    ctx.arc(256, 266, 68, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
  } else if (faceId === 'grin') {
    // Winning Grin :D
    drawOvalEye(190, 218, 22, 34, true);
    drawOvalEye(322, 218, 22, 34, true);

    ctx.fillStyle = '#0d0d10';
    ctx.beginPath();
    ctx.arc(256, 286, 64, 0, Math.PI);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(202, 286, 108, 22);

    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.ellipse(256, 330, 32, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (faceId === 'smirk') {
    // Smirk
    drawOvalEye(194, 232, 19, 28, true);
    drawOvalEye(318, 236, 18, 25, true);

    // Expressive angled eyebrows
    ctx.strokeStyle = '#0d0d10';
    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.moveTo(164, 188);
    ctx.quadraticCurveTo(194, 174, 224, 192);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(286, 196);
    ctx.quadraticCurveTo(320, 178, 350, 184);
    ctx.stroke();

    // Side smirk
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.moveTo(212, 316);
    ctx.quadraticCurveTo(268, 324, 316, 294);
    ctx.stroke();
  } else if (faceId === 'shocked') {
    // Shocked O_O
    for (const cx of [190, 322]) {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#0d0d10';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.ellipse(cx, 224, 32, 38, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#0d0d10';
      ctx.beginPath();
      ctx.arc(cx, 224, 13, 0, Math.PI * 2);
      ctx.fill();
    }
    // High surprised brows
    ctx.strokeStyle = '#0d0d10';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(190, 178, 26, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(322, 178, 26, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();

    // Open O mouth
    ctx.fillStyle = '#0d0d10';
    ctx.beginPath();
    ctx.ellipse(256, 322, 30, 38, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.ellipse(256, 340, 18, 12, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (faceId === 'angry') {
    // Angry
    drawOvalEye(194, 232, 19, 28, true);
    drawOvalEye(318, 232, 19, 28, true);

    ctx.strokeStyle = '#0d0d10';
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.moveTo(158, 178);
    ctx.lineTo(232, 206);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(354, 178);
    ctx.lineTo(280, 206);
    ctx.stroke();

    // Determined gritted grin
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.moveTo(200, 318);
    ctx.quadraticCurveTo(256, 304, 312, 318);
    ctx.stroke();
  } else if (faceId === 'deadpan') {
    // Deadpan -_-
    ctx.strokeStyle = '#0d0d10';
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.moveTo(164, 224);
    ctx.lineTo(222, 224);
    ctx.moveTo(290, 224);
    ctx.lineTo(348, 224);
    ctx.moveTo(224, 312);
    ctx.lineTo(288, 312);
    ctx.stroke();
  } else if (faceId === 'tears') {
    // Funny Waterfall Tears
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(172, 240, 38, 150);
    ctx.fillRect(302, 240, 38, 150);
    ctx.fillStyle = '#bae6fd';
    ctx.fillRect(182, 246, 10, 136);
    ctx.fillRect(312, 246, 10, 136);

    ctx.strokeStyle = '#0d0d10';
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.moveTo(162, 228);
    ctx.lineTo(218, 228);
    ctx.moveTo(294, 228);
    ctx.lineTo(350, 228);
    ctx.stroke();

    ctx.fillStyle = '#0d0d10';
    ctx.beginPath();
    ctx.arc(256, 336, 44, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.ellipse(256, 330, 24, 12, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (faceId === 'dizzy') {
    // Classic KO Dizzy X_X
    ctx.strokeStyle = '#0d0d10';
    ctx.lineWidth = 16;
    for (const cx of [190, 322]) {
      ctx.beginPath();
      ctx.moveTo(cx - 24, 200);
      ctx.lineTo(cx + 24, 248);
      ctx.moveTo(cx + 24, 200);
      ctx.lineTo(cx - 24, 248);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(214, 316);
    ctx.quadraticCurveTo(235, 302, 256, 316);
    ctx.quadraticCurveTo(277, 330, 298, 316);
    ctx.stroke();
  }

  return canvas;
}

export function getFaceCanvas(faceId: FaceId): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const cached = faceCanvasCache.get(faceId);
  if (cached) return cached;
  const created = drawFace(faceId);
  faceCanvasCache.set(faceId, created);
  return created;
}
