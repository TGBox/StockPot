import { expect, it } from 'vitest';
import { straighten } from '../src/ocr/cleanImage';
import { findPaper } from '../src/ocr/findPaper';

const width = 300;
const height = 400;
type Color = [number, number, number];
const WOOD: Color = [200, 140, 100];
const PAPER: Color = [205, 210, 200];

function photo(colorAt: (x: number, y: number) => Color) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      data.set([...colorAt(x, y), 255], (y * width + x) * 4);
    }
  }
  return data;
}

/** A receipt 100 wide whose sides lean by one pixel in ten. */
const onReceipt = (x: number, y: number) =>
  y >= 40 && y < 360 && x >= 80 + y / 10 && x < 180 + y / 10;

it('finds a tilted receipt on a wooden table, even with a finger on its edge', () => {
  const corners = findPaper(
    photo((x, y) => {
      const finger = x < 140 && y > 150 && y < 200;
      return onReceipt(x, y) && !finger ? PAPER : WOOD;
    }),
    width,
    height,
  );
  const [topLeft, topRight, bottomRight, bottomLeft] = corners!;
  // The ends are cut at a right angle to the sides, so the heights differ a little.
  expect(topLeft.x - topLeft.y / 10).toBeCloseTo(80, -1);
  expect(topRight.x - topRight.y / 10).toBeCloseTo(180, -1);
  expect(bottomRight.x - bottomRight.y / 10).toBeCloseTo(180, -1);
  expect(bottomLeft.x - bottomLeft.y / 10).toBeCloseTo(80, -1);
  expect(topLeft.y).toBeGreaterThan(topRight.y);
  expect(Math.abs((topLeft.y + topRight.y) / 2 - 40)).toBeLessThan(5);
});

it('finds nothing when only paper is in view or the table is as bright', () => {
  const paperOnly = photo((x, y) => (y % 20 < 3 && x % 7 < 4 ? [40, 40, 40] : PAPER));
  expect(findPaper(paperOnly, width, height)).toBeNull();
  const whiteTable = photo((x, y) => (onReceipt(x, y) ? PAPER : [230, 230, 228]));
  expect(findPaper(whiteTable, width, height)).toBeNull();
});

it('copies the area between the corners', () => {
  const data = photo((x, y) => (onReceipt(x, y) ? PAPER : WOOD));
  const result = straighten(
    { data, width, height } as ImageData,
    [
      { x: 86, y: 45 },
      { x: 183, y: 45 },
      { x: 214, y: 355 },
      { x: 117, y: 355 },
    ],
    50,
    160,
  );
  expect(result).toHaveLength(50 * 160 * 4);
  for (let i = 0; i < result.length; i += 4) expect(result[i + 2]).toBe(PAPER[2]);
});
