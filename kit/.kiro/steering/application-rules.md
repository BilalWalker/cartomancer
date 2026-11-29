---
inclusion: always
---

# Rules for an application on this kit

- Logic reads no system clock. The caller passes time in.
- Feed positions to the engine with a timestamp in milliseconds: `engine.feedPosition(position, timestampMs)`. Only the code that drives the frame loop reads the clock.
- Never edit the engine to fit one application. If the engine lacks a feature, report it to the kit maintainer, so that it is added for every application.
- The engine knows a map, a position with a heading and a destination. Vehicles, missions, rooms and scores belong to the application.
- Keep colours and art in one palette file, so they can be swapped.
- Keyboard works everywhere. The page works at 375 px width.
- Name no existing game or product in code, text or docs.

## How to run things

Run these from the kit folder:

```
npm --prefix engine install
npm --prefix engine run test
npm --prefix demo install
npm --prefix demo run dev
npm run test:kit
```

- Engine tests: the script `test` in `engine/package.json`. Also `build` (type check) and `bench` (speed of route finding).
- Kit tests: the script `test:kit` in `package.json`, which runs the Node tests in `scripts/`.
- Demo page: the script `dev` in `demo/package.json`. Also `test`, `build`, `gate` and `bench` there.
