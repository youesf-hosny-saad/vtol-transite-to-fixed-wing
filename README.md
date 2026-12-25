# VTOL Transition Simulator

An interactive 3D flight-physics simulator built with **React**, **TypeScript**, **Three.js**, and **Tailwind CSS** that demonstrates the engineering and aerodynamic challenges of a **Tilt-Rotor VTOL** aircraft transitioning from vertical hover (`90°`) to forward wing-borne cruise (`0°`).

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=0B121B)
![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-0.188-000000?logo=three.js&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)

---

## Overview

Transitioning a Vertical Take-Off and Landing (VTOL) aircraft between hover and cruise moves it across two fundamentally different aerodynamic regimes in seconds. This simulator visualizes those forces directly on a procedural 3D tilt-rotor drone inside a high-altitude daylight flight-test environment—complete with real-time telemetry, a live lift-transition curve, toggleable airflow and force overlays, procedural rotor/wind audio, and seven interactive flight and failure scenarios (including an unrecoverable stall crash sequence).

All 3D models, surface textures (carbon fiber twill, runway/helipad, rotor blur discs, contact shadows, scorch/smoke effects), and sound effects are **100% procedurally generated in code** with zero external asset files required.

---

## Five Core Engineering Challenges Covered

The collapsible **Engineering Guide** pairs interactive camera presets, live telemetry, and 3D overlays with the five core problems of VTOL transition:

1. **Complete Lift Source Shift** (`Ty + L = W`)  
   Transfers vertical support smoothly from rotor thrust in hover (`T = W`) to wing lift in cruise (`L = W`) while illustrating vertical sink or ballooning when thrust and speed fall out of sync.
2. **The Dangerous Stall Corridor** (`L = ½ · ρ · v² · S · CL(α)`)  
   Visualizes laminar airflow separating into turbulent red vortices at low airspeed and high angle of attack, including asymmetric wing-drop roll.
3. **Control Authority Blending** (`u = (1 - β(v)) · uRPM + β(v) · uAero`)  
   Demonstrates the real-time handoff from differential rotor RPM control (hover) to wing ailerons and V-tail ruddervators (cruise), plus blending-lag oscillations.
4. **Center of Pressure Shift & Downwash** (`Mpitch = (xCP - xCG) · L + Mdownwash`)  
   Tracks the aft shift of the Center of Pressure (`CP`) relative to the Center of Gravity (`CG`) and shows turbulent rotor downwash sweeping over the wing and tail.
5. **Mechanical & Gyroscopic Precession** (`τgyro = Ωtilt × (I · ωrotor)`)  
   Highlights perpendicular yaw reaction torque arcs whenever high-RPM nacelles tilt rapidly, illustrating why real tilt-rotor flight controllers rate-limit nacelle tilting.

---

## Key Features

- **Composite Procedural 3D Tilt-Rotor Drone**: Sculpted fuselage, tinted canopy visor, EO/IR nose turret, swept main wing with animated ailerons, V-tail with animated ruddervators, carbon landing skids, counter-rotating 3-blade prop-rotors with motion-blur discs, and tilting wingtip nacelles.
- **Flight-Test Range Environment**: Custom GLSL daylight sky dome with solar glow, fog-blended ridge terrain, scrolling runway and VTOL helipad synced to true airspeed, range distance pylons, drifting cloud layer, and high-speed airflow streaks with subtle speed-based FOV scaling.
- **Live Interactive Lift Transition Curve**: Click directly anywhere along the SVG graph to jump to a target airspeed while monitoring `Ty`, `L`, `W = 100%`, and the shaded **Stall Zone**.
- **Catastrophic Stall Crash Sequence**: Multi-stage simulation progressing from stall entry → 100% controller saturation and spiral dive → runway impact with dust shockwave, fireball flash, flickering glow, rising smoke plume, bouncing composite debris, camera shake, procedural impact audio, and a **Black Box Report** banner with one-click replay.
- **Procedural Web Audio Synthesizer**: Real-time rotor blade-pass hum scaled to RPM, bandpass-filtered wind rush tied to airspeed, stall buffet rumble, and ground-impact explosion sound (muted by default; toggleable in the control dock).
- **Resilient Rendering & Accessibility**: Automatic software-WebGL detection for frame pacing and rendering cost guards, `webglcontextlost` fallback screen, `ResizeObserver` viewport syncing, and `prefers-reduced-motion` support.

---

## Interactive Scenarios

| Scenario | Description | Primary Visual Focus |
| --- | --- | --- |
| **Balanced** | Coordinated flight-controller transition smoothly handing lift from rotors to wings. | Optimal lift curve tracking (`Ty + L = W`). |
| **Early Drop** | Rotor vertical thrust drops prematurely before wing lift reaches aircraft weight. | Imbalance drop warning and vertical sink. |
| **Wing Stall** | Right wing stalls before the left wing at critical AoA in the low-speed corridor. | Asymmetric vortex separation and sudden roll. |
| **Oscillation** | Latency between differential RPM and aerodynamic surface blending. | Violent pitch/roll oscillations and surface swings. |
| **Downwash** | Turbulent rotor wake hits the wing and tailplane during forward tilt. | Deflected downwash rings and nose-down pitch moment. |
| **Gyroscope** | Rapid nacelle tilting at high rotor RPM. | Gyroscopic precession yaw torque arc and rudder compensation. |
| **Stall Crash** | Unrecoverable deep stall leading to 100% controller saturation, spiral dive, and impact. | Debris physics, smoke/fire plume, camera shake, Black Box report. |

---

## 3D Overlay Legend

| Color | Meaning |
| --- | --- |
| **Sky Blue / Cyan** | Rotor thrust vectors (`T`, `Tx`), RPM perimeter rings, and laminar wing airflow |
| **Emerald Green** | Wing lift vector (`L`) and nominal status |
| **Amber** | Aircraft weight (`W`), active control surfaces, downwash warning, and gyroscopic torque arcs |
| **Rose / Red** | Aerodynamic drag (`D`), separated stall vortices, and critical crash/saturation alerts |
| **Violet** | Wing Center of Pressure (`CP`) marker and `CG`–`CP` moment arm beam |

---

## Controls & Shortcuts

- **Orbit / Zoom**: Drag inside the 3D viewport to orbit freely; scroll to zoom (scripted camera transitions cancel immediately when you drag).
- **Play / Pause Transition**: Click **Play Transition** or press **`Space`** to automatically cycle smoothly between Hover (`90°`) and Cruise (`0°`).
- **Hide / Show Control Dock**: Click **Hide Controls** / **Show Controls** or press **`H`**.
- **Sliders**:
  - **Rotor Tilt**: `0°` (cruise) to `90°` (vertical hover)
  - **Airspeed**: `0` to `220 km/h` (or click directly on the Lift Transition Curve)
  - **Angle of Attack**: `-4°` to `18°`
- **Camera Presets**: `Chase`, `Profile`, `Top`, `Rotor`, `Tail`
- **Overlays**: Toggle `Forces`, `Airflow`, `Downwash`, `CP Shift`, `Surfaces`, and `Gyro Torque` independently.
- **Audio**: Toggle procedural rotor/wind/crash sound from the speaker icon in the dock.

---

## Getting Started

### Prerequisites

- **Node.js** 18+ (20+ LTS recommended)
- **npm** 9+

### Installation

```bash
git clone <your-repo-url>
cd <your-repo-folder>
npm install
```

### Run Locally

```bash
npm run dev
```

The development server runs at `http://localhost:3000`.

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Starts the Vite development server on port `3000`. |
| `npm run build` | Bundles the production build into `dist/`. |
| `npm run preview` | Serves the production build locally for preview. |
| `npm run lint` | Runs TypeScript type-checking (`tsc --noEmit`). |
| `npm run clean` | Removes build output artifacts (`dist/` and `server.js`). |

---

## Project Architecture

```text
├── index.html                        # Entry HTML, metadata, Plus Jakarta Sans & IBM Plex Mono fonts
├── package.json                      # Dependencies and npm scripts
├── tsconfig.json                     # TypeScript configuration
├── vite.config.ts                    # Vite build and asset plugins
└── src/
    ├── main.tsx                      # React root mount
    ├── index.css                     # Tailwind CSS v4 theme, custom sliders, reduced-motion styles
    ├── App.tsx                       # Main layout shell, header, telemetry strip, Black Box report
    ├── types/
    │   └── simulation.ts             # Shared interfaces for physics, controls, chapters, and scenarios
    ├── data/
    │   └── chapters.ts               # Scenario metadata and 5 structured engineering guide chapters
    ├── physics/
    │   └── vtolPhysics.ts            # Deterministic VTOL transition, airfoil C_L(α), and crash timeline engine
    ├── audio/
    │   └── vtolAudio.ts              # Zero-dependency Web Audio API procedural sound engine
    ├── three/
    │   ├── textures.ts               # Procedural CanvasTextures (carbon weave, runway, blur disc, shadow)
    │   ├── buildVtolDrone.ts         # Multi-part procedural tilt-rotor drone rig
    │   ├── buildEnvironment.ts       # GLSL sky dome, ridge terrain, runway/helipad, clouds, speed streaks
    │   ├── buildVisualizers.ts       # Force arrows, airflow/stall ribbons, downwash, CG/CP, gyro torque
    │   ├── buildCrashEffects.ts      # Scorch decal, dust shockwave, fireball, smoke plume, bouncing debris
    │   └── VtolSceneController.ts    # Renderer lifecycle, RoomEnvironment IBL, camera presets, loop pacing
    └── components/
        ├── ControlDock.tsx           # Collapsible bottom control dock
        ├── EngineeringGuide.tsx      # Collapsible right-hand guide rail and chapter inspector
        └── LiftCurveChart.tsx        # Live interactive SVG lift-transfer chart
```

---

## Physics Model Notes

The simulation models an educational tilt-rotor UAV class (`W = 1200 N`, clean cruise around `210 km/h`, stall corridor `38–128 km/h`) designed to make aerodynamic coupling clear and interactive:

- Airfoil lift coefficient `C_L(α)` uses a linear slope with peak softening and sharp post-stall collapse beyond `αcrit ≈ 14.5°`.
- Dynamic pressure scales with `v²`, allowing real-time balance tracking between vertical rotor thrust (`Ty`), wing lift (`L`), and constant weight (`W`).
- Control authority shifts smoothly via a speed-dependent blending curve from differential rotor RPM to aerodynamic surfaces.
- The **Stall Crash** scenario runs a deterministic 3-stage timeline (`0.0–1.6s` stall entry → `1.6–4.1s` saturated spiral plunge → `≥ 4.1s` runway impact and wreckage rest).

> **Note:** This simulator is built for engineering education and visual intuition rather than certified flight-dynamics modeling.

---

## Tech Stack

- **UI & State**: React 19, TypeScript 7, Tailwind CSS 4, Lucide Icons
- **3D Rendering**: Three.js (`OrbitControls`, `RoomEnvironment`, PMREM, custom GLSL `ShaderMaterial`, `InstancedMesh`)
- **Audio**: Native Web Audio API
- **Build Tooling**: Vite 8

---

## License

This project is intended for educational and demonstration use. Update this section with your preferred license (e.g., MIT or Apache-2.0) before publishing.
