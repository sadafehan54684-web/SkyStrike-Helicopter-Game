import heli from '../data/heli.json';
import weapons from '../data/weapons.json';
import units from '../data/units.json';
import effects from '../data/effects.json';
import missions from '../data/missions.json';
import environments from '../data/environments.json';
import camera from '../data/camera.json';
import manifest from '../data/assets.manifest.json';

const byId = (arr) => Object.fromEntries(arr.map((x) => [x.id, x]));

export const Data = {
  helis: byId(heli),
  weapons: byId(weapons),
  units: byId(units),
  effects: byId(effects),
  missions: byId(missions),
  environments: byId(environments),
  camera,
  manifest,
};

// Basic cross-reference check so broken data fails loudly during loading.
export function validateData() {
  const errs = [];
  for (const h of Object.values(Data.helis))
    for (const w of h.weapons) if (!Data.weapons[w]) errs.push(`heli ${h.id}: unknown weapon ${w}`);
  for (const m of Object.values(Data.missions)) {
    if (!Data.environments[m.environment]) errs.push(`mission ${m.id}: unknown environment`);
    for (const u of m.units) if (!Data.units[u.unit]) errs.push(`mission ${m.id}: unknown unit ${u.unit}`);
  }
  if (errs.length) throw new Error('Data error: ' + errs.join('; '));
}
