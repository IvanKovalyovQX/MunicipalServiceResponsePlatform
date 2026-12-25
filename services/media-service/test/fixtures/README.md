# Fixtures

Two files that the tools image cannot make, because it has no HEVC encoder. Both show four flat
colours (red, green, blue, light grey) and hold invented tags only: camera "TestCam", author
"Test Author", 10.5 N 20.5 E, the year 2001.

- `heic-tiled.heic`: 4032×3024 sensor picture in 48 tiles, turned by an orientation tag, as an
  iPhone stores it. Made with `heif-enc --cut-tiles 512` (libheif 1.23, x265).
- `mov-hdr.mov`: 10 s, 3840×2160 HEVC 10 bit HLG with a rotation flag, sound and a location. Made
  with FFmpeg 7.1 (x265).

Everything else is made at run time by `test/integration/files.ts`.
