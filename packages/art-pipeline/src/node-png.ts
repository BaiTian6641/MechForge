import { PNG } from 'pngjs';
import type { PixelBuffer } from './types.js';

export function decodePngBytes(bytes: Uint8Array): PixelBuffer {
  const png = PNG.sync.read(Buffer.from(bytes));
  return {
    width: png.width,
    height: png.height,
    data: new Uint8ClampedArray(png.data),
  };
}

export function encodePngBytes(buf: PixelBuffer): Uint8Array {
  const png = new PNG({ width: buf.width, height: buf.height });
  png.data = Buffer.from(buf.data);
  return new Uint8Array(PNG.sync.write(png));
}
