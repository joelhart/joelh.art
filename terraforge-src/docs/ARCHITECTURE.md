# Terraforge — Project Architecture

## Overview

Terraforge is a single-player 2D procedural exploration and engineering sandbox built with TypeScript, **Phaser 3** (`phaser@3.90.0` aliased via `phaser3`), **React 19**, **Tailwind CSS v4**, **Vite**, and **IndexedDB**. It is isolated inside `/terraforge-src/` and compiles to static bundle `/terraforge/` served by the root Express server.

## Architectural Separation

```
terraforge-src/src/
├── types/          # Pure TypeScript contracts (world, items, player, bridge)
├── data/           # Data-driven registries (tiles, walls, items, recipes, presets)
├── world/          # Deterministic generation, chunk streaming, BFS lighting
├── engine/         # Headless simulation: AABB physics, touch pathfinder, audio, crafting
├── storage/        # IndexedDB multi-world persistence & JSON export/import
├── phaser/         # Pixel-art atlas factory, parallax sky, pooled chunk textures, scene
├── bridge/         # GameBridge decoupling headless simulation + Phaser from React
└── ui/             # React screens, HUD, hotbar, inventory/crafting modal, touch pad
```

### Core Boundaries

1. **Headless Simulation (`world/`, `engine/`, `data/`)**:
   - Contains zero Phaser or DOM dependencies.
   - `WorldManager` stores `32×32` chunks (`Uint16Array` foreground tiles + walls, `Uint8Array` light levels) and maintains modified chunk deltas so distant unmodified chunks unload cleanly without losing edits.
   - `WorldGenerator` uses deterministic Mulberry32/hash/fractal noise (`prng.ts`) to create consistent surface elevations, trees, dirt/stone/deep-slate strata, cave networks, and mineral veins from any numeric seed.
   - `LightingEngine` propagates skylight and emissive tile light (`Torch`, `Campfire`, `LuminaCrystal`) across loaded chunks using a bounded 4-neighbor BFS flood fill.
   - `PlayerPhysics` runs fixed-order, axis-separated swept tile AABB collision with 1-tile auto-step, coyote time, jump buffer, variable jump height, one-way platforms, and fall damage.

2. **Phaser 3 Rendering (`phaser/`)**:
   - `PixelArtFactory` generates procedural `16×16` tile variants, background walls, mining crack stages, `24×32` multi-frame explorer sprite sheet, and cached item icon data URLs. Designed so external pixel-art sprite sheets can drop in by replacing texture generation without touching gameplay logic.
   - `ParallaxSky` renders time-of-day sky domes, twinkling stars, sun/moon arcs, and 3-layer mountain ridges that smoothly transition into cavern slate underground.
   - `ChunkRenderer` maintains pooled `Phaser.Textures.CanvasTexture` surfaces per visible chunk, redrawing only dirty chunks and applying 4-quadrant smoothed tile lighting plus exposed-edge highlights.
   - `SandboxScene` connects camera follow/zoom, inputs, player animation frames, tile cursor preview, and break debris particles.

3. **Bridge & React UI (`bridge/`, `ui/`)**:
   - `GameBridge` owns `GameSimulation`, `Phaser.Game`, periodic IndexedDB autosaves (20s), and throttled `HudSnapshot` broadcasts (~10 Hz + immediate on discrete changes).
   - React renders `TitleScreen`, `HudOverlay`, `InventoryModal`, `TouchControls`, and `PauseMenu` cleanly over the Phaser viewport without running per-frame physics inside React state.
