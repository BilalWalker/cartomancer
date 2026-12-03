# Third-party software

Cartomancer ships no third-party code. The engine, the maker, the two applications and the landing page have no runtime dependency: what a visitor's browser loads is only what is written in this repository.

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
- No fonts, pictures, sounds or other media from third parties are included. The pages use the fonts of the visitor's system.
