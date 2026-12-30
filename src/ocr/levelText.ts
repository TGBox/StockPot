/** Slopes of text lines to try, about six degrees to each side. */
const STEEPEST = 0.1;
const SLOPE_STEP = 0.005;
/** Looking at every sixth column is enough to see the lines. */
const COLUMN_STEP = 6;

/** How strongly ink gathers in rows when lines of this slope are made level. */
function lineScore(
  pixels: Uint8ClampedArray,
  width: number,
  from: number,
  to: number,
  slope: number,
): number {
  const rows = new Float32Array(to - from);
  for (let x = 0; x < width; x += COLUMN_STEP) {
    const shift = Math.round(slope * (x - width / 2));
    const last = Math.min(to, pixels.length / 4 / width - shift);
    for (let y = Math.max(from, -shift); y < last; y++) {
      rows[y - from] += 255 - pixels[((y + shift) * width + x) * 4];
    }
  }
  let score = 0;
  // The change from row to row is large at the upper and lower ends of level letters.
  for (let i = 2; i < rows.length; i++) score += (rows[i] - rows[i - 2]) ** 2;
  return score;
}

/** The slope of the text between two rows, or null when there is no clear text. */
function slopeOf(pixels: Uint8ClampedArray, width: number, from: number, to: number) {
  let best = 0;
  let slope = 0;
  let sum = 0;
  let count = 0;
  for (let step = -STEEPEST / SLOPE_STEP; step <= STEEPEST / SLOPE_STEP; step++) {
    const score = lineScore(pixels, width, from, to, step * SLOPE_STEP);
    sum += score;
    count++;
    if (score > best) {
      best = score;
      slope = step * SLOPE_STEP;
    }
  }
  return best > (sum / count) * 1.5 ? slope : null;
}

/**
 * Makes text lines level in an image of dark text on white. A creased receipt leans differently
 * in each part, so names and prices would otherwise end up in different lines.
 */
export function levelText(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
): Uint8ClampedArray<ArrayBuffer> {
  const band = Math.round(width / 8);
  const slopes: { y: number; slope: number }[] = [];
  for (let y = band; y < height; y += band) {
    const slope = slopeOf(pixels, width, Math.max(0, y - band), Math.min(height, y + band));
    if (slope !== null) slopes.push({ y, slope });
  }
  // A single band that differs from both neighbours was misled, by a barcode for example.
  const smooth = slopes.map(({ y, slope }, i) => {
    const around = [slopes[i - 1]?.slope ?? slope, slope, slopes[i + 1]?.slope ?? slope];
    return { y, slope: around.sort((a, b) => a - b)[1] };
  });

  const result = new Uint8ClampedArray(pixels.length).fill(255);
  let next = 0;
  for (let y = 0; y < height; y++) {
    while (next < smooth.length && smooth[next].y < y) next++;
    const after = smooth[next] ?? smooth[next - 1];
    const before = smooth[next - 1] ?? after;
    if (!after) return new Uint8ClampedArray(pixels);
    const part = after.y > before.y ? (y - before.y) / (after.y - before.y) : 0;
    const slope = before.slope + (after.slope - before.slope) * part;
    for (let x = 0; x < width; x++) {
      const source = y + slope * (x - width / 2);
      const row = Math.floor(source);
      if (row < 0 || row + 1 >= height) continue;
      const from = (row * width + x) * 4;
      const value = pixels[from] * (row + 1 - source) + pixels[from + width * 4] * (source - row);
      const to = (y * width + x) * 4;
      result[to] = result[to + 1] = result[to + 2] = value;
    }
  }
  return result;
}
