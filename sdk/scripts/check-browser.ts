import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';

const directory = await mkdtemp(join(tmpdir(), 'rampa-browser-'));
try {
  const png = await readFile(new URL('../../tests/fixtures/test-palette.png', import.meta.url));
  const entry = join(directory, 'entry.ts');
  await writeFile(entry, `
    import { color, rampa, palette, paletteFromPixels, imageSampleGrid, sampleImagePixels } from ${JSON.stringify(new URL('../dist/index.js', import.meta.url).pathname)};
    const assert = (condition) => { if (!condition) throw new Error('Browser SDK smoke check failed'); };
    assert(color('#ff0000').hex === '#ff0000');
    assert(rampa('#ff0000').size(3).palette.length === 3);
    const data = new Uint8ClampedArray([255, 0, 0, 255]);
    assert(paletteFromPixels({ data, width: 1, height: 1 }).at(0).color.hex === '#ff0000');
    assert(sampleImagePixels(data, 1, 1)[3] === 255);
    assert(imageSampleGrid(8, 4, 8).cols === 4);
    globalThis.browserCheck = palette(new Uint8Array(${JSON.stringify([...png])})).then(result => {
      assert(result.at(0).color.hex === '#ff0000');
    });
  `);
  const result = await Bun.build({ entrypoints: [entry], target: 'browser', format: 'iife' });
  if (!result.success) throw new AggregateError(result.logs, 'Browser bundle failed');
  const bundle = await result.outputs[0].text();
  if (/\b(?:createRequire|worker_threads)\b|(?:from\s*|require\s*\(|import\s*\()\s*["'](?:node:|module["']|fs["']|zlib["'])/.test(bundle)) {
    throw new Error('Browser bundle contains Node builtins');
  }
  const context = { browserCheck: Promise.resolve(), TextEncoder, TextDecoder };
  await runInNewContext(`self = globalThis;\n${bundle}\nbrowserCheck`, context, { timeout: 10000 });
  console.log('Browser bundle and runtime check passed');
} finally {
  await rm(directory, { recursive: true, force: true });
}
