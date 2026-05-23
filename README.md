# Galactic Ruin 🚀

[![Live Demo](https://img.shields.io/badge/demo-live%20link-brightgreen?style=for-the-badge)](https://galactic-ruin.vercel.app/)

**Galactic Ruin** is an interactive, high-fidelity 3D WebGL space survival shooter built using **Three.js** and **Next.js**. The project was developed as a Computer Graphics Lab project and features procedural texturing, real-time lighting, advanced shader effects, and dynamic physics simulations.

🔗 **Play the Game Live:** [https://galactic-ruin.vercel.app/](https://galactic-ruin.vercel.app/)

---

## 🎮 What is this Project?
Galactic Ruin is a two-stage space combat and survival game showcasing advanced graphics techniques directly in the browser without plugins:
- **Procedural Canvas Texturing**: Real-time rendering of detailed planets (Earth-like oceans, beaches, and polar caps in Sector 1; cracked volcanic obsidian and flowing magma in Sector 2) and atmospheres using dynamically generated canvas maps.
- **Relativistic Black Hole Hazard**: Rendered singularity featuring a swirling accretion disk, photon ring, lensed atmospheric halo, and Z-axis gravitational suction physics.
- **Visual Intangibility Indicator**: Activating the booster triggers a translucent cyan-blue glowing effect on the ship materials, allowing it to glide cleanly *through* all obstacles, enemy ships, and bullets without taking damage.
- **Capital Boss Fight (Sector 1)**: Visual engines, rotating shields, and three alternating bullet hell patterns (Fan Volley, rotating Spiral Barrage, and heavy Doom Blasts).
- **Navigation Controls**: Full Pause overlay menu with Resume, Restart Level, and Return to Hangar (Main Menu) options.

---

## 🕹️ Controls
- **WASD / Arrow Keys**: Ship Navigation
- **Space**: Thrust Booster (3 seconds of intangibility, gravity pull resistance, and 3x distance cover speed)
- **F / J**: Plasma Weapon Fire
- **ESC / HUD Button**: Pause Operations

---

## 🛠️ Local Setup Instructions

Follow these steps to run the project on your local machine:

### 1. Prerequisites
Make sure you have [Node.js](https://nodejs.org/) installed (v18+ recommended).

### 2. Clone the Repository
```bash
git clone https://github.com/Tanmoy027/galactic-ruin.git
cd galactic-ruin
```

### 3. Install Dependencies
```bash
npm install
```

### 4. Run the Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your web browser to play.

### 5. Build for Production
To generate an optimized production bundle:
```bash
npm run build
npm run start
```

---

## 🎓 Academic Info
- **Project Type**: Computer Graphics Lab Semester Project
- **Presentation Date**: 24th May 2026
- **Technologies Used**: Next.js 16, React 19, Three.js, HTML5 Canvas, TailwindCSS