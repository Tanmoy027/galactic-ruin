const BOOSTER_STORAGE_KEY = "galacticRuinBoosters";

/** Boosters left over from Sector 1 are carried into Sector 2. */
export function saveBoosters(count: number) {
  try {
    window.localStorage.setItem(BOOSTER_STORAGE_KEY, String(count));
  } catch {
    // Storage can be unavailable in private mode.
  }
}

export function loadBoosters() {
  try {
    const value = Number(window.localStorage.getItem(BOOSTER_STORAGE_KEY));
    return Number.isFinite(value) ? Math.max(0, value) : 0;
  } catch {
    return 0;
  }
}
