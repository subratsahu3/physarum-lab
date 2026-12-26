# Physarum Lab

[![CI](https://github.com/subratsahu3/physarum-lab/actions/workflows/ci.yml/badge.svg)](https://github.com/subratsahu3/physarum-lab/actions/workflows/ci.yml)
[![Deploy to GitHub Pages](https://github.com/subratsahu3/physarum-lab/actions/workflows/pages.yml/badge.svg)](https://github.com/subratsahu3/physarum-lab/actions/workflows/pages.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**Live Web App:** https://subratsahu3.github.io/physarum-lab/

Interactive browser simulator for *Physarum polycephalum* slime mold transport networks and bio-routing.

Thousands of autonomous agents roam a 2D pheromone field, sense nearby nutrient gradients and trails, avoid walls and repellents, and spontaneously converge onto efficient branching corridors.

## Features

- **Real-Time Simulation Kernel** ([physarumEngine.js](src/sim/physarumEngine.js)): Structure-of-Arrays agent solver supporting up to 40,000 agents, dual competing colonies, pheromone diffusion/evaporation, wall collisions, and repellent fields.
- **Seven Built-In Maps** ([presets.js](src/sim/presets.js)):
  - **Tokyo rail**: Labeled Greater Tokyo nutrient nodes with a Tokyo Bay water barrier.
  - **India rail**: Major Indian metro hubs with coastal barriers.
  - **Maze solver**: Baffled corridor labyrinth with Start and Goal nodes.
  - **Split maze**: Symmetric dual-colony race toward a central core.
  - **Coral bloom**: Radial nutrient ring producing organic branching veins.
  - **Dual colony**: Two competing species contesting shared food sources.
  - **Free canvas**: Open petri dish ready for painting.
- **Network Analyzer & Graph Overlay** ([networkAnalyzer.js](src/sim/networkAnalyzer.js)): Computes live Minimum Spanning Tree (MST) baseline length, efficiency ratio, corridor redundancy, and dual-colony share bar. Toggle the overlay with **Graph** (`G`).
- **Interactive Brushes & Snapshots**: Paint nutrients, cut active corridors (`Cut trail`), draw/erase walls, place repellents, spawn Colony A/B, pulse nutrients, single-step when paused, save/load JSON experiment snapshots, and export PNG images.
- **Bio-Sonification & Export**: Optional pentatonic chime triggered when colonies link new food nodes, plus PNG snapshot export.

## Local Quick Start

```bash
git clone https://github.com/subratsahu3/physarum-lab.git
cd physarum-lab
npm start
```

Open `http://127.0.0.1:4180` in a modern browser.

## Verification

```bash
npm run check
```
