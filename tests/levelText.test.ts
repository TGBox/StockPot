import { expect, it } from 'vitest';
import { levelText } from '../src/ocr/levelText';

const width = 400;
const height = 600;

/** Rows of short strokes that lean differently in the upper and the lower half. */
function leaningText() {
  const pixels = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let line = 40; line < height - 40; line += 20) {
    const slope = line < height / 2 ? 0.05 : -0.03;
    for (let x = 20; x < width - 20; x++) {
      if (x % 9 > 5) continue;
      const top = Math.round(line + slope * (x - width / 2));
      for (let y = top; y < top + 8; y++)
        pixels.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 3);
    }
  }
  return pixels;
}

/** How many rows are free of ink. */
const emptyRows = (pixels: Uint8ClampedArray, from: number, to: number) => {
  let empty = 0;
  for (let y = from; y < to; y++) {
    let ink = 0;
    for (let x = 0; x < width; x++) if (pixels[(y * width + x) * 4] < 128) ink++;
    if (ink < 5) empty++;
  }
  return empty;
};

it('levels lines that lean differently in each part of a receipt', () => {
  const before = leaningText();
  const after = levelText(before, width, height);
  for (const [from, to] of [
    [80, 220],
    [380, 520],
  ]) {
    expect(emptyRows(before, from, to)).toBeLessThan(20);
    expect(emptyRows(after, from, to)).toBeGreaterThan(60);
  }
});

it('leaves an empty image alone', () => {
  const blank = new Uint8ClampedArray(width * height * 4).fill(255);
  expect(levelText(blank, width, height).every((value) => value === 255)).toBe(true);
});
