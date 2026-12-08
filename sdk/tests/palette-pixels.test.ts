import { describe, expect, it } from 'bun:test';
import { encode } from 'fast-png';
import { decodeImage } from '../../src/engine/ImageDecoder';
import { palette, paletteFromPixels, imageSampleGrid, sampleImagePixels } from '../src/index';

const data = Uint8Array.from({ length: 16 * 16 * 4 }, (_, i) =>
  i % 4 === 3 ? 255 : ((i >> 2) * [37, 73, 113][i % 4]) % 256
);
const png = encode({ data, width: 16, height: 16, channels: 4 });

describe('deterministic image palettes', () => {
  it('returns identical dominant colors and at(0) for 100 fresh PNG analyses', async () => {
    const first = await palette(png);
    const expected = first.dominant().map(entry => entry.color.hex);
    expect(expected).toEqual([
      '#53965d', '#c5c475', '#7e2cb8', '#c46acf', '#3f4077',
      '#57ea44', '#3deab5', '#d62730', '#dc0ac5', '#000000',
    ]);
    for (let run = 0; run < 100; run++) {
      const result = await palette(png);
      expect(result.dominant().map(entry => entry.color.hex)).toEqual(expected);
      expect(result.at(0).color.hex).toBe(expected[0]);
    }
  });

  it('keeps seeds separate in the cache and uses seed 1 by default', async () => {
    const result = await palette(png);
    const defaultColors = result.dominant();
    expect(result.dominant({ seed: 1 })).toEqual(defaultColors);
    const otherSeed = result.dominant({ seed: 2 });
    expect(otherSeed.map(entry => entry.color.hex)).not.toEqual(defaultColors.map(entry => entry.color.hex));
    const fresh = await palette(png);
    expect(otherSeed.map(e => [e.color.hex, e.frequency]))
      .toEqual(fresh.dominant({ seed: 2 }).map(e => [e.color.hex, e.frequency]));
    expect(result.at(0)).toEqual(defaultColors[0]);
  });
});

describe('decoded pixel palettes', () => {
  it('matches encoded PNG analysis across all result methods with subsampling', async () => {
    const encoded = await palette(png, { sampleSize: 64 });
    const decoded = paletteFromPixels(decodeImage(png), { sampleSize: 64 });
    const entries = (result: typeof decoded) => result.raw().map(({ color, frequency }) => [color.hex, frequency]);
    expect(entries(decoded)).toEqual(entries(encoded));
    expect(decoded.at(0).color.hex).toBe(encoded.at(0).color.hex);
    expect(decoded.average().hex).toBe(encoded.average().hex);
    expect(decoded.temperature()).toBe(encoded.temperature());
    for (const by of ['L', 'C', 'H'] as const) {
      const groups = (result: typeof decoded) => Object.fromEntries(
        Object.entries(result.group({ by })).map(([key, values]) => [key, values.map(e => [e.color.hex, e.frequency])])
      );
      expect(groups(decoded)).toEqual(groups(encoded));
    }
    for (const format of ['json', 'css', 'text'] as const) {
      expect(decoded.output(format)).toBe(encoded.output(format));
    }
  });

  it('accepts clamped pixels and ignores alpha below 128 in both entry points', async () => {
    const pixels = new Uint8ClampedArray([255, 0, 0, 0, 0, 255, 0, 127, 0, 0, 255, 128, 0, 0, 255, 255]);
    const image = { data: pixels, width: 4, height: 1 };
    const result = paletteFromPixels(image);
    expect(result.raw().map(e => [e.color.hex, e.frequency])).toEqual([['#0000ff', 1]]);
    const encoded = await palette(encode({ ...image, data: new Uint8Array(pixels), channels: 4 }));
    expect(encoded.output('json')).toBe(result.output('json'));
  });
});

describe('image sampling', () => {
  it('uses grid cell centers in row-major order and drops transparent samples', () => {
    const pixels = new Uint8Array(8 * 4 * 4);
    for (let i = 0; i < 32; i++) pixels.set([i, 0, 0, 255], i * 4);
    pixels[11 * 4 + 3] = 127;
    expect(imageSampleGrid(8, 4, 8)).toEqual({ cols: 4, rows: 2 });
    expect(sampleImagePixels(pixels, 8, 4, 8)).toEqual(new Uint8ClampedArray(
      [9, 13, 15, 25, 27, 29, 31].flatMap(value => [value, 0, 0, 255])
    ));
  });

  it('keeps all pixels for small images and normalizes accepted alpha to 255', () => {
    expect(sampleImagePixels(new Uint8Array([1, 2, 3, 128, 4, 5, 6, 0]), 2, 1))
      .toEqual(new Uint8ClampedArray([1, 2, 3, 255]));
  });
});
