export interface Point {
  x: number;
  y: number;
}

/** Top left, top right, bottom right, bottom left. */
export type Corners = [Point, Point, Point, Point];

/** A nearly vertical edge: x = at + slope * y. */
interface Edge {
  at: number;
  slope: number;
}

/** The brightness that separates the two main groups of pixels best (Otsu's method). */
function splitLevel(values: Uint8Array): number {
  const histogram = new Array<number>(256).fill(0);
  let total = 0;
  for (const value of values) {
    histogram[value]++;
    total += value;
  }
  let best = 0;
  let level = 0;
  let darkCount = 0;
  let darkSum = 0;
  for (let i = 0; i < 256; i++) {
    darkCount += histogram[i];
    darkSum += i * histogram[i];
    const lightCount = values.length - darkCount;
    if (!darkCount || !lightCount) continue;
    const gap = darkSum / darkCount - (total - darkSum) / lightCount;
    const score = darkCount * lightCount * gap * gap;
    if (score > best) {
      best = score;
      level = i;
    }
  }
  return level;
}

/** Marks the largest connected bright area and returns the indexes of its pixels. */
function largestArea(bright: Uint8Array, width: number): number[] {
  const seen = new Uint8Array(bright.length);
  let largest: number[] = [];
  for (let start = 0; start < bright.length; start++) {
    if (!bright[start] || seen[start]) continue;
    const area = [start];
    seen[start] = 1;
    for (let i = 0; i < area.length; i++) {
      const index = area[i];
      const x = index % width;
      for (const next of [
        x > 0 ? index - 1 : -1,
        x < width - 1 ? index + 1 : -1,
        index - width,
        index + width,
      ]) {
        if (next < 0 || next >= bright.length || !bright[next] || seen[next]) continue;
        seen[next] = 1;
        area.push(next);
      }
    }
    if (area.length > largest.length) largest = area;
  }
  return largest;
}

const median = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1];

/** Fits a line through the points; a finger or a fold over part of the edge does not move it. */
function fitEdge(points: Point[]): Edge {
  const slopes: number[] = [];
  const gap = Math.max(1, points.length >> 2);
  for (let i = 0; i + gap < points.length; i++) {
    for (let j = i + gap; j < points.length; j += 5) {
      slopes.push((points[j].x - points[i].x) / (points[j].y - points[i].y));
    }
  }
  const slope = median(slopes);
  return { slope, at: median(points.map(({ x, y }) => x - slope * y)) };
}

/**
 * Finds the receipt in a small RGBA image. Paper is bright in every color, while wood, skin and
 * most tables lack blue. Returns null when nothing stands out, such as on a white table.
 */
export function findPaper(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
): Corners | null {
  const whiteness = new Uint8Array(width * height);
  for (let i = 0; i < whiteness.length; i++) {
    whiteness[i] = Math.min(pixels[i * 4], pixels[i * 4 + 1], pixels[i * 4 + 2]);
  }
  const level = splitLevel(whiteness);
  const area = largestArea(
    whiteness.map((value) => (value > level ? 1 : 0)),
    width,
  );
  if (area.length < whiteness.length * 0.05) return null;

  const left = new Array<number>(height).fill(width);
  const right = new Array<number>(height).fill(-1);
  for (const index of area) {
    const x = index % width;
    const y = (index - x) / width;
    left[y] = Math.min(left[y], x);
    right[y] = Math.max(right[y], x);
  }
  const rows = left.map((_, y) => y).filter((y) => right[y] >= left[y]);
  if (rows.length < height / 5) return null;
  // Bright from side to side: either only paper is in view or the table is just as bright.
  if (median(rows.map((y) => right[y] - left[y])) > width * 0.97) return null;
  // Torn or rounded ends say little about the sides.
  const middle = rows.slice(Math.floor(rows.length * 0.05), Math.ceil(rows.length * 0.95));
  const leftEdge = fitEdge(middle.map((y) => ({ x: left[y], y })));
  const rightEdge = fitEdge(middle.map((y) => ({ x: right[y], y })));

  const slope = (leftEdge.slope + rightEdge.slope) / 2;
  const top = rows[0];
  const bottom = rows[rows.length - 1];
  const centerAt = (y: number) =>
    (leftEdge.at + rightEdge.at + (leftEdge.slope + rightEdge.slope) * y) / 2;
  /** Where a side meets the line that crosses the receipt at a right angle at this height. */
  const corner = (edge: Edge, y: number): Point => {
    const center = centerAt(y);
    const cornerY = (y + slope * (center - edge.at)) / (1 + slope * edge.slope);
    return { x: edge.at + edge.slope * cornerY, y: cornerY };
  };
  const corners: Corners = [
    corner(leftEdge, top),
    corner(rightEdge, top),
    corner(rightEdge, bottom),
    corner(leftEdge, bottom),
  ];
  const [a, b, c, d] = corners;
  const sides = [b.x - a.x, c.x - d.x];
  if (Math.min(...sides) < width / 12 || Math.max(...sides) > 2 * Math.min(...sides)) return null;
  return corners;
}
