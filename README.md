# http://joelh.art

A repository hosting my personal website, including **Deepworks** — a single-player, characterless 2D underground exploration, automation, and factory-building game built with Phaser 3, TypeScript, Vite, and Tailwind CSS v4.

## Deepworks Overview

Deepworks has no playable character. You command an underground expedition directly through the camera: queuing excavation areas, scanning biomes and landmarks, building automated conveyors, electrical grids, fluid pipelines, environmental defenses, blueprints, and a six-tier research tree. All simulation runs **active-play only** (no offline production) with local **IndexedDB** persistence.

## Requirements

- [Bun](https://bun.sh/) (recommended) or Node.js 20+
- A modern desktop or mobile browser with IndexedDB and Web Audio support

## Installation

```bash
bun install
```

## Development Server

```bash
bun run dev
```

Or run the repository server directly:

```bash
npm start
```

## Production Build

Builds the TypeScript/Phaser bundle for Deepworks into `/deepworks/`:

```bash
npm run build
```

Run syntax and TypeScript verification checks:

```bash
npm run lint
```

## Launching the Game

1. Start the dev server or serve the built repository root.
2. Open the site home page and select **Deepworks** (or navigate directly to `/deepworks/`).
3. Choose **New World** (with custom name, seed, and world size), **Load World**, or **Quick Explore**.

## Controls

### Desktop
- **Pan Camera**: Drag canvas or use `WASD` / Arrow keys
- **Zoom**: Mouse wheel or `+` / `−` / zoom tier buttons
- **Modes**: `V` Select · `G` Excavate · `F` Scan · `B` Build · `X` Dismantle
- **Rotate Placement / Blueprint**: `R`
- **Panels**: `T` Research & Tech Tree · `K` Factory Analytics · `P` Blueprints · `U` Power & Fluid Grid · `J` Environment & Defenses
- **Overlays**: `N` Logistics · `O` Power & Fluids · `Z` Hazards
- **Dev Inspector** (when enabled in Settings): `F9`
- **Cancel / Close**: `Esc`

### Mobile / Touch
- **Pan & Zoom**: Two-finger drag and pinch-to-zoom (works across build, dismantle, and exploration modes)
- **Interact**: Tap tiles, machines, landmarks, or objects to inspect and configure
- **Area / Run Selection**: Drag in Excavate, conveyor, cable, or pipe modes to preview and confirm via the pinned bottom action bar
- **Settings**: Customize Touch Controls, Touch Pad Layout (`Standard Split`, `Compact`, `Left-Handed`), Audio channels (`Master`, `SFX`, `Cave Ambience`, `Music`, mute), and Reduced Motion

## Project Layout (`deepworks-src/`)

- `src/world/` — Chunk streaming, procedural generation, excavation queue, environment hazards, creature ecosystem
- `src/building/`, `src/machines/`, `src/logistics/`, `src/power/`, `src/fluids/` — Construction, production chains, conveyors, electricity, fluid pipelines, blueprints, analytics
- `src/research/` — 6-tier technology tree, science packs, lab scaling, circuit logic rules, endgame milestones
- `src/storage/` — IndexedDB persistence and save schema migrations (`v1` → `v11`)
- `src/rendering/` — Phaser chunk renderer (fixed-point pixel blitting), pixel sprites, icons, lighting, overlays
- `src/ui/` — Responsive desktop/mobile HUD, menus, inspectors, and management modals
- `assets/audio/` — Procedural multi-channel Web Audio synthesizer and biome ambience

## Known Limitations

- **Active-Play Only**: Machines, conveyors, power, fluids, and research advance only while the game tab is active; there is no offline production or multiplayer/cloud sync.
- **Procedural Audio**: Sound effects, cave ambience, and atmospheric music pulses are synthesized in Web Audio (no external audio files) and require a user gesture to unlock in most browsers.
- **Local Saves Only**: World data persists per-browser inside IndexedDB; clearing browser site data deletes local worlds.
- **Automated Testing Scope**: Build, typechecking, headless simulation, save migrations (`v1`–`v11`), and registry integrity checks run in CLI; visual touch/orientation feel should still be spot-checked on target mobile browsers.
