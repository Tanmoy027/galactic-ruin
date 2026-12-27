"use client";

import GameScreen from "../shared/GameScreen";
import { level1 } from "./level1Engine";

export default function Level1Game() {
  return (
    <GameScreen
      level={level1}
      sector="Alpha Centauri"
      objective="New Earth"
      victoryTitle="Mission Success"
      victoryText="New Earth located"
      next={{ label: "Proceed to Sector 2", href: "/stage2" }}
    />
  );
}
