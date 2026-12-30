import { findPaper, type Corners } from './findPaper';
import { levelText } from './levelText';

/** Text needs about this many pixels across the receipt; more only costs time. */
const SHORT_SIDE = 1600;
const MAX_PIXELS = 6_000_000;
/** The receipt is searched in a small copy of the photo. */
const SEARCH_SIDE = 500;
/** Width of the cut out receipt, which makes the letters about 40 pixels high. */
const PAPER_WIDTH = 1200;
/** Long receipts get narrower, so they stay readable for phones too. */
const MAX_PAPER_PIXELS = 9_000_000;
/** Larger canvases fail on some phones. */
const MAX_SOURCE_SIDE = 4000;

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
    const value = ((ratio - 0.45) / 0.5) * 255;
    pixels[i * 4] = pixels[i * 4 + 1] = pixels[i * 4 + 2] = value;
    pixels[i * 4 + 3] = 255;
  }
}

/** Copies the area between the corners into an upright rectangle. */
export function straighten(
  source: ImageData,
  corners: Corners,
  width: number,
  height: number,
): Uint8ClampedArray<ArrayBuffer> {
  const [a, b, c, d] = corners;
  // Coefficients of the projection from the unit square onto the four corners.
  const sum = { x: a.x - b.x + c.x - d.x, y: a.y - b.y + c.y - d.y };
  const u = { x: b.x - c.x, y: b.y - c.y };
  const v = { x: d.x - c.x, y: d.y - c.y };
  const area = u.x * v.y - v.x * u.y;
  const g = (sum.x * v.y - v.x * sum.y) / area;
  const h = (u.x * sum.y - sum.x * u.y) / area;
  const across = { x: b.x - a.x + g * b.x, y: b.y - a.y + g * b.y };
  const down = { x: d.x - a.x + h * d.x, y: d.y - a.y + h * d.y };

  const result = new Uint8ClampedArray(width * height * 4);
  const { data, width: sourceWidth, height: sourceHeight } = source;
  for (let row = 0; row < height; row++) {
    const t = row / height;
    for (let column = 0; column < width; column++) {
      const s = column / width;
      const depth = g * s + h * t + 1;
      const x = Math.max(
        0,
        Math.min(sourceWidth - 1.001, (across.x * s + down.x * t + a.x) / depth),
      );
      const y = Math.max(
        0,
        Math.min(sourceHeight - 1.001, (across.y * s + down.y * t + a.y) / depth),
      );
      const x0 = Math.floor(x);
      const y0 = Math.floor(y);
      const right = x - x0;
      const below = y - y0;
      const from = (y0 * sourceWidth + x0) * 4;
      const under = from + sourceWidth * 4;
      const to = (row * width + column) * 4;
      for (let channel = 0; channel < 4; channel++) {
        result[to + channel] =
          (data[from + channel] * (1 - right) + data[from + 4 + channel] * right) * (1 - below) +
          (data[under + channel] * (1 - right) + data[under + 4 + channel] * right) * below;
      }
    }
  }
  return result;
}

function contextOf(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('No 2d canvas');
  return context;
}

function drawScaled(bitmap: ImageBitmap, scale: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = contextOf(canvas);
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return { canvas, image: context.getImageData(0, 0, canvas.width, canvas.height) };
}

/** Cuts the receipt out of the photo and makes its lines level. */
function cutOut(bitmap: ImageBitmap, corners: Corners): HTMLCanvasElement {
  const [a, b, c, d] = corners;
  const paperWidth = (Math.hypot(b.x - a.x, b.y - a.y) + Math.hypot(c.x - d.x, c.y - d.y)) / 2;
  const paperHeight = (Math.hypot(d.x - a.x, d.y - a.y) + Math.hypot(c.x - b.x, c.y - b.y)) / 2;
  const width = Math.round(
    Math.min(PAPER_WIDTH, Math.sqrt((MAX_PAPER_PIXELS * paperWidth) / paperHeight)),
  );
  const height = Math.round((width * paperHeight) / paperWidth);
  // A little more detail than the result needs, but no more than phones can hold.
  const scale = Math.min(
    1,
    (width * 1.5) / paperWidth,
    MAX_SOURCE_SIDE / Math.max(bitmap.width, bitmap.height),
  );
  const { image } = drawScaled(bitmap, scale);
  const scaled = corners.map(({ x, y }) => ({ x: x * scale, y: y * scale })) as Corners;
  const pixels = straighten(image, scaled, width, height);
  flattenLight(pixels, width, height);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const level = new ImageData(levelText(pixels, width, height), width, height);
  contextOf(canvas).putImageData(level, 0, 0);
  return canvas;
}

/** Throws when the browser cannot open the file as an image. */
export async function cleanPhoto(photo: Blob): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(photo);
  try {
    const { width, height } = bitmap;
    const searchScale = Math.min(1, SEARCH_SIDE / Math.max(width, height));
    const { image: small } = drawScaled(bitmap, searchScale);
    const paper = findPaper(small.data, small.width, small.height);
    if (paper) {
      const corners = paper.map(({ x, y }) => ({ x: x / searchScale, y: y / searchScale }));
      return cutOut(bitmap, corners as Corners);
    }

    const scale = Math.min(
      1,
      SHORT_SIDE / Math.min(width, height),
      Math.sqrt(MAX_PIXELS / (width * height)),
    );
    const { canvas, image } = drawScaled(bitmap, scale);
    flattenLight(image.data, canvas.width, canvas.height);
    image.data.set(levelText(image.data, canvas.width, canvas.height));
    contextOf(canvas).putImageData(image, 0, 0);
    return canvas;
  } finally {
    bitmap.close();
  }
}
