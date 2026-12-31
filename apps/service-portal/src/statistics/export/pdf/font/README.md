# Font of the PDF report

`Roboto-Regular-cut.ttf` is Roboto Regular with Latin and Cyrillic letters only. The portal puts it into every PDF file. It is under the SIL Open Font License 1.1, in `OFL.txt`, which must stay beside it.

|                |                                                                                                                          |
| -------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Source         | `https://github.com/google/fonts`, `ofl/roboto/Roboto[wdth,wght].ttf`, commit `6183fc0d26361f6ddfd6f6b7a736e1467c6d8a43` |
| Upstream       | `https://github.com/googlefonts/roboto-classic`, commit `91d5d3e5b81efa04a77925cc609fdcdd7ee663d1`                       |
| Source SHA-256 | `d7598e12c5dbef095ff8272cfc55da0250bd07fbdecbac8a530b9b277872a134`                                                       |
| Result SHA-256 | `714da6b52dd717f6f8846fa06ec1fc1a86093668314f0d12ab29bb6f5accde9e`                                                       |
| Tool           | `fonttools` 4.60.1 (Python), run by hand; it is not a dependency of this repository                                      |

To make it again, for example with more letters:

```bash
fonttools varLib.instancer --no-recalc-timestamp 'Roboto[wdth,wght].ttf' wght=400 wdth=100 -o Roboto-Regular.ttf
pyftsubset Roboto-Regular.ttf --no-recalc-timestamp --output-file=Roboto-Regular-cut.ttf \
  --unicodes='U+0020-007E,U+00A0-017F,U+02BC,U+0400-04FF,U+2013,U+2014,U+2018,U+2019,U+201C-201E,U+2022,U+2026,U+2116,U+2212,U+FFFD' \
  --layout-features='' --no-hinting --name-IDs='*' --drop-tables+=GDEF,GPOS,GSUB,STAT,gasp
```

Then write the new SHA-256 above, take the glyph numbers and widths in `font.spec.ts` again from `ttx`, and repeat the check of a real file by hand (AC-NFR-02 of `docs/specs/stage2-report-pdf`).
