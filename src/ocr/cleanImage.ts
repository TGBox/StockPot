/** Text needs about this many pixels across the receipt; more only costs time. */
const SHORT_SIDE = 1600;
const MAX_PIXELS = 6_000_000;

/** Average of the square around each pixel, computed from running sums. */
function blur(values: Float32Array, width: number, height: number, radius: number): Float32Array {
  const stride = width + 1;
  const sums = new Float64Array(stride * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += values[y * width + x];
      sums[(y + 1) * stride + x + 1] = sums[y * stride + x + 1] + row;
    }
  }
  const result = new Float32Array(values.length);
  for (let y = 0; y < height; y++) {
    const top = Math.max(0, y - radius) * stride;
    const bottom = Math.min(height, y + radius + 1) * stride;
    const rows = (bottom - top) / stride;
    for (let x = 0; x < width; x++) {
      const left = Math.max(0, x - radius);
      const right = Math.min(width, x + radius + 1);
      const sum = sums[bottom + right] - sums[top + right] - sums[bottom + left] + sums[top + left];
      result[y * width + x] = sum / (rows * (right - left));
    }
  }
  return result;
}

/** Turns RGBA pixels into dark text on white, evening out shadows and creases. */
export function flattenLight(pixels: Uint8ClampedArray, width: number, height: number): void {
  const gray = new Float32Array(width * height);
  for (let i = 0; i < gray.length; i++) {
    gray[i] = 0.299 * pixels[i * 4] + 0.587 * pixels[i * 4 + 1] + 0.114 * pixels[i * 4 + 2];
  }
  const smooth = blur(gray, width, height, 1);
  const light = blur(smooth, width, height, Math.round(Math.max(width, height) / 50));
  for (let i = 0; i < gray.length; i++) {
    // Print is clearly darker than the paper around it; weaker differences are noise.
    const ratio = smooth[i] / Math.max(light[i], 1);
    const value = ((ratio - 0.55) / 0.33) * 255;
    pixels[i * 4] = pixels[i * 4 + 1] = pixels[i * 4 + 2] = value;
    pixels[i * 4 + 3] = 255;
  }
}

/** Throws when the browser cannot open the file as an image. */
export async function cleanPhoto(photo: Blob): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(photo);
  const { width, height } = bitmap;
  const scale = Math.min(
    1,
    SHORT_SIDE / Math.min(width, height),
    Math.sqrt(MAX_PIXELS / (width * height)),
  );
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('No 2d canvas');
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  flattenLight(image.data, canvas.width, canvas.height);
  context.putImageData(image, 0, 0);
  return canvas;
}
