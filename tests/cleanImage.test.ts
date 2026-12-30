import { expect, it } from 'vitest';
import { flattenLight } from '../src/ocr/cleanImage';

it('keeps print dark and turns paper white in light and in shadow', () => {
  const size = 100;
  const pixels = new Uint8ClampedArray(size * size * 4);
  const isPrint = (x: number, y: number) => y === 50 && x % 25 > 20;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const paper = x < size / 2 ? 240 : 110;
      // Three rows thick, like a stroke of a letter.
      const print = [y - 1, y, y + 1].some((row) => isPrint(x, row));
      pixels.fill(print ? paper * 0.2 : paper, (y * size + x) * 4, (y * size + x) * 4 + 4);
    }
  }
  flattenLight(pixels, size, size);
  const at = (x: number, y: number) => pixels[(y * size + x) * 4];
  expect(at(23, 50)).toBeLessThan(60);
  expect(at(98, 50)).toBeLessThan(60);
  expect(at(10, 10)).toBeGreaterThan(240);
  expect(at(90, 90)).toBeGreaterThan(240);
});
