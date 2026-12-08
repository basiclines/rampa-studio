# Changelog

## 7.1.0

- Ship a browser-safe SDK entry with a build-time browser bundle and runtime check.
- Add synchronous `paletteFromPixels` for browser-decoded RGBA images, including GIF, WebP, and AVIF decoded by the caller.
- Export `imageSampleGrid` and `sampleImagePixels` so tiled image readers can use the same sampling coordinates.
- Make dominant colors reproducible with mulberry32 and `DominantOptions.seed` (default: 1). ANSI grouping is unchanged.

## 7.0.0 migration

`color().oklch.l` uses **0 to 1** in 7.x, rather than **0 to 100** in 5.x. Remove any division by 100 when reading lightness for derived themes. Keeping the old conversion can silently turn derived themes gray. Structured `hsl.s` and `hsl.l` also use 0 to 1; hue stays in degrees and formatted CSS strings are unchanged.

The image palette API takes encoded `Uint8Array` or `ArrayBuffer` bytes instead of a file path. Read files or fetch URLs in the caller, then pass the bytes to `palette()`.
