import QRCode from 'qrcode';
import { saveImageToAlbum } from '@/os/albumBridge';
import { saveScreenshot } from '@/os/backendSystem';
import { now } from '@/os/TimeService';
import type { Note } from '../types';

export function noteLink(note: Note) {
  return 'https://www.xiaohongshu.com/explore/' + encodeURIComponent(note.id);
}

async function loadCover(src?: string) {
  if (!src) return;
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.src = src;
  try {
    await image.decode();
    return image;
  } catch {
    // A text-only poster also works for notes with unavailable media.
    return;
  }
}

function paragraph(ctx: CanvasRenderingContext2D, text: string, y: number, height: number, lines: number) {
  let line = '';
  for (const char of text.trim().replace(/\s+/g, ' ')) {
    if (ctx.measureText(line + char).width > 620) {
      if (--lines === 0) {
        line += '…';
        break;
      }
      ctx.fillText(line, 48, y);
      line = '';
      y += height;
    }
    line += char;
  }
  if (line) ctx.fillText(line, 48, y, 632);
  return y + height;
}

export async function makePoster(note: Note, author: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 1080;
  const ctx = canvas.getContext('2d')!;
  const cover = await loadCover(note.images[0] || note.cover);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 720, 1080);
  if (cover) {
    const size = Math.min(cover.naturalWidth, cover.naturalHeight);
    ctx.drawImage(cover, (cover.naturalWidth - size) / 2, (cover.naturalHeight - size) / 2,
      size, size, 0, 0, 720, 720);
  } else {
    ctx.fillStyle = '#fff1f1';
    ctx.fillRect(0, 0, 720, 720);
    ctx.fillStyle = '#522b34';
    ctx.font = 'bold 52px sans-serif';
    paragraph(ctx, note.coverText || note.content || note.title, 160, 76, 7);
  }
  ctx.fillStyle = '#222';
  ctx.font = 'bold 38px sans-serif';
  const y = paragraph(ctx, note.title || note.content, 784, 49, 2);
  if (note.title && note.content) {
    ctx.font = '27px sans-serif';
    ctx.fillStyle = '#696969';
    paragraph(ctx, note.content, y, 36, 1);
  }
  ctx.fillStyle = '#ff2442';
  ctx.font = 'bold 32px sans-serif';
  ctx.fillText('小红书', 48, 974);
  ctx.fillStyle = '#444';
  ctx.font = '28px sans-serif';
  ctx.fillText('@' + author, 48, 1022, 438);
  const qr = await QRCode.toCanvas(noteLink(note), { width: 150, margin: 2 });
  ctx.drawImage(qr, 524, 904);
  return canvas.toDataURL('image/png');
}

export async function savePoster(image: string, source: string) {
  const id = crypto.randomUUID();
  const blob = await (await fetch(image)).blob();
  const saved = await saveImageToAlbum(blob, {
    mimeType: blob.type, fileName: 'redbook_' + id + '.png', width: 720, height: 1080,
  });
  if (!saved) throw new Error('Cannot save poster');
  // The phone snapshot and chat image picker also need the image bytes.
  saveScreenshot({ id, image, source, timestamp: now() });
}
