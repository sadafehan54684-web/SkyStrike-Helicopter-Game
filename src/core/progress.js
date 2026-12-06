export const STORAGE_KEY = 'skystrike_campaign_v1';

export const RANKS = [
  { level: 1, name: 'CADET', xp: 0 },
  { level: 2, name: 'PILOT', xp: 500 },
  { level: 3, name: 'FLIGHT OFFICER', xp: 1200 },
  { level: 4, name: 'CAPTAIN', xp: 2500 },
  { level: 5, name: 'MAJOR', xp: 5000 },
  { level: 6, name: 'COLONEL', xp: 9000 },
  { level: 7, name: 'ACE COMMANDER', xp: 15000 },
];

export const MEDAL_CATALOG = [
  { id: 'first_clear', title: 'FIRST CLEAR', description: 'Completed your first operation' },
  { id: 'combat_wings', title: 'COMBAT WINGS', description: 'Destroyed at least one hostile target' },
  { id: 'swift_wing', title: 'SWIFT WING', description: 'Completed an operation in three minutes or less' },
  { id: 'veteran', title: 'VETERAN', description: 'Completed an operation again' },
];

export function readProgress() {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return {
      completed: Array.isArray(value.completed) ? value.completed : [],
      xp: Number(value.xp) || 0,
      bestTime: value.bestTime && typeof value.bestTime === 'object' ? value.bestTime : {},
      totalSorties: Number(value.totalSorties) || 0,
      totalKills: Number(value.totalKills) || 0,
      totalFlightSeconds: Number(value.totalFlightSeconds) || 0,
      medals: Array.isArray(value.medals) ? value.medals : [],
    };
  } catch {
    return {
      completed: [],
      xp: 0,
      bestTime: {},
      totalSorties: 0,
      totalKills: 0,
      totalFlightSeconds: 0,
      medals: [],
    };
  }
}

export function saveProgress(progress) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage may be unavailable */
  }
}

export function getRankInfo(xp = 0) {
  let rank = RANKS[0];
  for (const item of RANKS) {
    if (xp >= item.xp) rank = item;
  }
  const next = RANKS.find((item) => item.xp > xp) || null;
  const pct = next
    ? Math.max(0, Math.min(100, ((xp - rank.xp) / (next.xp - rank.xp)) * 100))
    : 100;
  return { rank, next, pct };
}
