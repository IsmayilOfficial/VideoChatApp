import { WhiteboardElement, WhiteboardPoint } from '../types/nexora';

export const WHITEBOARD_WIDTH = 1200;
export const WHITEBOARD_HEIGHT = 720;

export const WHITEBOARD_INK_COLORS = [
  { hex: '#E2E8F0', label: 'Ice White' },
  { hex: '#38BDF8', label: 'Cyan' },
  { hex: '#818CF8', label: 'Indigo' },
  { hex: '#34D399', label: 'Emerald' },
  { hex: '#FBBF24', label: 'Amber' },
  { hex: '#FB7185', label: 'Rose' },
] as const;

export const WHITEBOARD_STICKY_COLORS = [
  { hex: '#FEF08A', label: 'Canary' },
  { hex: '#BAE6FD', label: 'Sky' },
  { hex: '#BBF7D0', label: 'Mint' },
  { hex: '#FBCFE8', label: 'Blush' },
  { hex: '#DDD6FE', label: 'Lavender' },
] as const;

export const WHITEBOARD_STROKE_WIDTHS = [
  { value: 2, label: 'S' },
  { value: 4, label: 'M' },
  { value: 8, label: 'L' },
] as const;

export function buildSmoothPenPath(points: WhiteboardPoint[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    const p = points[0];
    return `M ${p.x} ${p.y} L ${p.x + 0.1} ${p.y + 0.1}`;
  }
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length - 1; i += 1) {
    const midX = (points[i].x + points[i + 1].x) / 2;
    const midY = (points[i].y + points[i + 1].y) / 2;
    d += ` Q ${points[i].x} ${points[i].y} ${midX} ${midY}`;
  }
  const last = points[points.length - 1];
  d += ` L ${last.x} ${last.y}`;
  return d;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapStickyLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = (text || '').split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    if (!para) {
      lines.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

export function renderWhiteboardToCanvas(
  canvas: HTMLCanvasElement,
  elements: WhiteboardElement[],
  scale = 2
): boolean {
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  canvas.width = WHITEBOARD_WIDTH * scale;
  canvas.height = WHITEBOARD_HEIGHT * scale;

  ctx.save();
  ctx.scale(scale, scale);

  // Studio midnight indigo backdrop
  ctx.fillStyle = '#0B0F1A';
  ctx.fillRect(0, 0, WHITEBOARD_WIDTH, WHITEBOARD_HEIGHT);

  // Subtle architectural grid
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
  ctx.lineWidth = 1;
  for (let gx = 40; gx < WHITEBOARD_WIDTH; gx += 40) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, WHITEBOARD_HEIGHT);
    ctx.stroke();
  }
  for (let gy = 40; gy < WHITEBOARD_HEIGHT; gy += 40) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(WHITEBOARD_WIDTH, gy);
    ctx.stroke();
  }

  for (const el of elements) {
    if (el.kind === 'pen') {
      if (el.points.length === 0) continue;
      ctx.save();
      ctx.strokeStyle = el.color;
      ctx.lineWidth = el.strokeWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(el.points[0].x, el.points[0].y);
      if (el.points.length === 1) {
        ctx.lineTo(el.points[0].x + 0.1, el.points[0].y + 0.1);
      } else {
        for (let i = 1; i < el.points.length - 1; i += 1) {
          const midX = (el.points[i].x + el.points[i + 1].x) / 2;
          const midY = (el.points[i].y + el.points[i + 1].y) / 2;
          ctx.quadraticCurveTo(el.points[i].x, el.points[i].y, midX, midY);
        }
        const last = el.points[el.points.length - 1];
        ctx.lineTo(last.x, last.y);
      }
      ctx.stroke();
      ctx.restore();
    } else if (el.kind === 'rect') {
      const rx = el.width >= 0 ? el.x : el.x + el.width;
      const ry = el.height >= 0 ? el.y : el.y + el.height;
      const rw = Math.abs(el.width);
      const rh = Math.abs(el.height);
      ctx.save();
      ctx.strokeStyle = el.color;
      ctx.lineWidth = el.strokeWidth;
      drawRoundedRectPath(ctx, rx, ry, rw, rh, 8);
      ctx.fillStyle = `${el.color}18`;
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (el.kind === 'ellipse') {
      const rx = el.width >= 0 ? el.x : el.x + el.width;
      const ry = el.height >= 0 ? el.y : el.y + el.height;
      const rw = Math.abs(el.width);
      const rh = Math.abs(el.height);
      ctx.save();
      ctx.strokeStyle = el.color;
      ctx.lineWidth = el.strokeWidth;
      ctx.beginPath();
      ctx.ellipse(rx + rw / 2, ry + rh / 2, Math.max(1, rw / 2), Math.max(1, rh / 2), 0, 0, Math.PI * 2);
      ctx.fillStyle = `${el.color}18`;
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (el.kind === 'line') {
      ctx.save();
      ctx.strokeStyle = el.color;
      ctx.lineWidth = el.strokeWidth;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(el.x, el.y);
      ctx.lineTo(el.x + el.width, el.y + el.height);
      ctx.stroke();
      ctx.restore();
    } else if (el.kind === 'sticky') {
      ctx.save();
      drawRoundedRectPath(ctx, el.x, el.y, el.width, el.height, 12);
      ctx.fillStyle = el.color;
      ctx.fill();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.18)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Author footer/header
      ctx.fillStyle = 'rgba(15, 23, 42, 0.6)';
      ctx.font = '600 11px Inter, system-ui, sans-serif';
      ctx.fillText(el.authorName || 'Participant', el.x + 12, el.y + 20);

      // Note text
      ctx.fillStyle = '#0F172A';
      ctx.font = '500 14px Inter, system-ui, sans-serif';
      const lines = wrapStickyLines(ctx, el.text || 'Note', el.width - 24);
      let lineY = el.y + 42;
      for (const line of lines) {
        if (lineY > el.y + el.height - 12) break;
        ctx.fillText(line, el.x + 12, lineY);
        lineY += 20;
      }
      ctx.restore();
    }
  }

  ctx.restore();
  return true;
}

export async function exportWhiteboardToPng(
  elements: WhiteboardElement[],
  roomTitle?: string
): Promise<{ ok: boolean; filename: string }> {
  const safeSlug = (roomTitle || 'nexora-board')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'board';
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `nexora-whiteboard-${safeSlug}-${dateStamp}.png`;

  const canvas = document.createElement('canvas');
  const rendered = renderWhiteboardToCanvas(canvas, elements, 2);
  if (!rendered) {
    return { ok: false, filename };
  }

  const triggerDownload = (href: string, revokeAfter: boolean) => {
    const anchor = document.createElement('a');
    anchor.href = href;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    if (revokeAfter) {
      setTimeout(() => URL.revokeObjectURL(href), 500);
    }
  };

  if (typeof canvas.toBlob === 'function') {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((res) => resolve(res), 'image/png')
    );
    if (blob) {
      const url = URL.createObjectURL(blob);
      triggerDownload(url, true);
      return { ok: true, filename };
    }
  }

  if (typeof canvas.toDataURL === 'function') {
    const dataUrl = canvas.toDataURL('image/png');
    if (dataUrl && dataUrl.startsWith('data:image/png')) {
      triggerDownload(dataUrl, false);
      return { ok: true, filename };
    }
  }

  return { ok: false, filename };
}
