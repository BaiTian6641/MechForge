import type { PixelBuffer } from '@mechforge/art-pipeline';

export async function decodeBlobToPixelBuffer(blob: Blob): Promise<PixelBuffer> {
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法获取 2D Canvas 上下文');
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return {
    width: canvas.width,
    height: canvas.height,
    data: new Uint8ClampedArray(imgData.data),
  };
}

export function drawPixelBufferToCanvas(canvas: HTMLCanvasElement, buf: PixelBuffer): void {
  canvas.width = buf.width;
  canvas.height = buf.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const imgData = new ImageData(new Uint8ClampedArray(buf.data), buf.width, buf.height);
  ctx.putImageData(imgData, 0, 0);
}

export function pixelBufferToDataUrl(buf: PixelBuffer): string {
  const canvas = document.createElement('canvas');
  drawPixelBufferToCanvas(canvas, buf);
  return canvas.toDataURL('image/png');
}

export async function pixelBufferToPngBytes(buf: PixelBuffer): Promise<Uint8Array> {
  const canvas = document.createElement('canvas');
  drawPixelBufferToCanvas(canvas, buf);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('PNG 编码失败');
  return new Uint8Array(await blob.arrayBuffer());
}

export function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * Generates a polished 640x360 RimWorld About/Preview.png showcasing the project's rendered sprites.
 */
export async function generateModCoverPreview(
  modName: string,
  author: string,
  sprites: PixelBuffer[],
): Promise<{ pngBytes: Uint8Array; dataUrl: string }> {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext('2d')!;

  // Background industrial blueprint gradient
  const grad = ctx.createLinearGradient(0, 0, 640, 360);
  grad.addColorStop(0, '#0c141d');
  grad.addColorStop(1, '#162636');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 640, 360);

  // Subtle engineering grid
  ctx.strokeStyle = 'rgba(34, 184, 160, 0.12)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= 640; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 360);
    ctx.stroke();
  }
  for (let y = 0; y <= 360; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(640, y);
    ctx.stroke();
  }

  // Accent bar
  ctx.fillStyle = '#22b8a0';
  ctx.fillRect(0, 0, 640, 5);

  // Render up to 3 featured sprites cleanly across the center stage
  const featured = sprites.slice(0, 3);
  if (featured.length > 0) {
    const slotW = 540 / featured.length;
    featured.forEach((sp, i) => {
      const tmp = document.createElement('canvas');
      drawPixelBufferToCanvas(tmp, sp);
      const size = Math.min(180, slotW - 24);
      const cx = 50 + slotW * i + slotW / 2;
      const cy = 158;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(tmp, cx - size / 2, cy - size / 2, size, size);
    });
  }

  // Bottom title plate
  ctx.fillStyle = 'rgba(9, 14, 20, 0.86)';
  ctx.fillRect(0, 268, 640, 92);
  ctx.strokeStyle = 'rgba(34, 184, 160, 0.4)';
  ctx.beginPath();
  ctx.moveTo(0, 268);
  ctx.lineTo(640, 268);
  ctx.stroke();

  ctx.fillStyle = '#edf3f7';
  ctx.font = '700 28px Inter, -apple-system, sans-serif';
  ctx.fillText(modName.slice(0, 32), 28, 308);

  ctx.fillStyle = '#22b8a0';
  ctx.font = '600 14px Inter, -apple-system, sans-serif';
  ctx.fillText(`RimWorld 1.7  |  By ${author.slice(0, 28)}  |  MechForge Studio`, 28, 338);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('封面生成失败');
  return {
    pngBytes: new Uint8Array(await blob.arrayBuffer()),
    dataUrl: canvas.toDataURL('image/png'),
  };
}
