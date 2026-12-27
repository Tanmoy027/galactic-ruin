"use client";

import GameScreen from "../shared/GameScreen";
import { level2 } from "./level2Engine";

export default function Level2Game() {
  return (
    <GameScreen
      level={level2}
      sector="Vortex Rift"
      objective="Singularity"
      victoryTitle="Mission Complete"
      victoryText="Relay beacon secured"
    />
  );
}
