# Third-party software

Cartomancer ships no third-party code. The engine, the maker, the two applications and the landing page have no runtime dependency: what a visitor's browser loads is only what is in this repository. The one thing in it that was not made for this project is the two typefaces of the landing page, listed under Fonts below.

The tools below are used to build and test. They are installed by `npm install` from each folder's `package.json` and are not part of the built pages.

| Tool | Used for | Licence |
| --- | --- | --- |
| TypeScript | type checking and compiling | Apache-2.0 |
| Vite | development server and build | MIT |
| Vitest | unit tests | MIT |
| vite-node | running TypeScript scripts (map files, measurements) | MIT |
| fast-check | property tests | MIT |
| Playwright (`@playwright/test`) | browser checks | Apache-2.0 |
| `@types/node` | type definitions for Node | MIT |

Their own dependencies come with them and carry their own licences; `npm ls --all` in a folder lists them, and each package's licence text is in its folder under `node_modules`.

## Content

- Maps, floor plans, ground drawings, icons and colours are original and made for this project.
- No real-world map data is used.
- No pictures, sounds or other media from third parties are included.
- City Run, Room Finder and the map maker load no font file. They use the fonts of the visitor's system.

## Fonts

The landing page ships three font files in `site/public/fonts/`. They are served with the page, from its own origin; nothing is loaded from another host. Each file is as its project published it: not subset, not converted, not renamed.

| File | Typeface | Size | Licence | Source |
| --- | --- | --- | --- | --- |
| `Urbanist-ExtraBold.woff2` | Urbanist ExtraBold, by The Urbanist Project Authors | 29,764 bytes | SIL Open Font License 1.1 | `fonts/webfonts/` of https://github.com/coreyhu/Urbanist at commit `549716453f76335ccc5a9e537cbe0da03d6fed34` |
| `WorkSans-Regular.woff2` | Work Sans Regular, by The Work Sans Project Authors | 71,988 bytes | SIL Open Font License 1.1 | `fonts/webfonts/` of https://github.com/weiweihuanghuang/Work-Sans at commit `b35c81086186162164947bd39574683073d9b268` |
| `WorkSans-SemiBold.woff2` | Work Sans SemiBold, by The Work Sans Project Authors | 76,560 bytes | SIL Open Font License 1.1 | the same folder and commit |

The licence text of each typeface is the `OFL.txt` of its repository at the same commit, kept beside the files as `site/public/fonts/Urbanist-OFL.txt` and `site/public/fonts/WorkSans-OFL.txt`. Neither licence names a Reserved Font Name.

SHA-256 of the files as downloaded on 2026-12-04:

- `Urbanist-ExtraBold.woff2`: `13f68fdd1c0b98ccb748699ed61fd83b088ce6c8e2a8c0a5826a63afa87e8196`
- `WorkSans-Regular.woff2`: `495ec293f0e79ad3d77bcfcf4c4adffb2fe8bd993c6c3800e4528850a3634108`
- `WorkSans-SemiBold.woff2`: `033cdeb57547fafefe005f63587aa3b6b61be14b13f660ae9468f058c279f645`
