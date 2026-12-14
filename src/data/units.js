// Data-driven unit roster. Add a unit by appending a row — the simulation engine reads only
// these fields. Units are original, historically-inspired archetypes.
//
// Field reference
//  cls        infantry | ranged | cavalry | armor | artillery | air | naval | support
//  armorClass light | mounted | heavy | siege | air | ship      (see combat.js)
//  mobility   foot | mounted | wheeled | tracked | hover | naval | air   (see terrain.js)
//  dmgType    melee | antiCav | pierce | bullet | explosive | antiArmor | antiAir | naval | energy | torpedo | none
//  hp, dmg, armor, range, minRange (px), speed (px/s), vision (px), cd (s between attacks), acc (0..1 hit chance)
//  splash (px radius), heal (hp/s to nearby allies), cost (strength points), size (px on map)
//  sprite     key into render/spriteLibrary.js    proj  projectile visual
//  tags       charge | stealth | fearless

export const CLASSES = {
  infantry: { name: 'Infantry', short: 'INF' },
  ranged: { name: 'Ranged Infantry', short: 'RNG' },
  cavalry: { name: 'Cavalry', short: 'CAV' },
  armor: { name: 'Armored', short: 'ARM' },
  artillery: { name: 'Artillery', short: 'ART' },
  air: { name: 'Air Force', short: 'AIR' },
  naval: { name: 'Naval', short: 'NAV' },
  support: { name: 'Support', short: 'SUP' },
};

const DEFAULTS = {
  infantry:  { armorClass: 'light',   mobility: 'foot',    dmgType: 'melee',     range: 16,  minRange: 0,   speed: 24, vision: 210, cd: 1.1, acc: 0.9,  splash: 0,  size: 11, proj: 'none' },
  ranged:    { armorClass: 'light',   mobility: 'foot',    dmgType: 'pierce',    range: 150, minRange: 0,   speed: 22, vision: 240, cd: 1.6, acc: 0.7,  splash: 0,  size: 11, proj: 'arrow' },
  cavalry:   { armorClass: 'mounted', mobility: 'mounted', dmgType: 'melee',     range: 18,  minRange: 0,   speed: 48, vision: 250, cd: 1.2, acc: 0.9,  splash: 0,  size: 16, proj: 'none', tags: ['charge'] },
  armor:     { armorClass: 'heavy',   mobility: 'tracked', dmgType: 'antiArmor', range: 240, minRange: 0,   speed: 30, vision: 280, cd: 2.4, acc: 0.75, splash: 0,  size: 22, proj: 'shell' },
  artillery: { armorClass: 'siege',   mobility: 'wheeled', dmgType: 'explosive', range: 400, minRange: 90,  speed: 16, vision: 280, cd: 4,   acc: 0.55, splash: 28, size: 18, proj: 'shell' },
  air:       { armorClass: 'air',     mobility: 'air',     dmgType: 'bullet',    range: 170, minRange: 0,   speed: 95, vision: 340, cd: 1,   acc: 0.6,  splash: 0,  size: 22, proj: 'tracer' },
  naval:     { armorClass: 'ship',    mobility: 'naval',   dmgType: 'naval',     range: 320, minRange: 0,   speed: 24, vision: 340, cd: 2.6, acc: 0.6,  splash: 16, size: 36, proj: 'shell' },
  support:   { armorClass: 'light',   mobility: 'foot',    dmgType: 'none',      range: 80,  minRange: 0,   speed: 24, vision: 210, cd: 1,   acc: 1,    splash: 0,  size: 11, proj: 'none', heal: 6 },
};

// [age, id, name, cls, sprite, overrides, description]
const ROWS = [
  // ── Prehistoric ─────────────────────────────────────────
  ['prehistoric', 'club_warrior', 'Club Warrior', 'infantry', 'club', { hp: 80, dmg: 13, armor: 0, speed: 26, cost: 20 }, 'Fast, cheap brawler.'],
  ['prehistoric', 'stone_spearman', 'Stone Spearman', 'infantry', 'spear', { hp: 75, dmg: 11, dmgType: 'antiCav', range: 22, cost: 22 }, 'Long reach; braces against charges.'],
  ['prehistoric', 'slinger', 'Slinger', 'ranged', 'sling', { hp: 50, dmg: 8, range: 130, acc: 0.6, cost: 22, proj: 'stone' }, 'Hurls stones from range.'],
  ['prehistoric', 'javelineer', 'Javelineer', 'ranged', 'javelin', { hp: 62, dmg: 13, range: 95, cd: 2, acc: 0.65, cost: 25, proj: 'javelin' }, 'Short-range heavy throws.'],
  ['prehistoric', 'shaman', 'Tribal Healer', 'support', 'healer', { hp: 50, dmg: 0, heal: 4, cost: 30 }, 'Tends to wounded tribesmen.'],
  ['prehistoric', 'war_canoe', 'War Canoe', 'naval', 'canoe', { hp: 160, dmg: 9, dmgType: 'pierce', range: 120, speed: 32, splash: 0, size: 24, cost: 45, proj: 'arrow' }, 'Dugout raiding boat with archers.'],

  // ── Ancient ─────────────────────────────────────────────
  ['ancient', 'hoplite', 'Hoplite', 'infantry', 'hoplite', { hp: 125, dmg: 14, armor: 10, dmgType: 'antiCav', range: 22, speed: 21, cost: 36 }, 'Bronze-shielded spearman. Counters chariots.'],
  ['ancient', 'bronze_swordsman', 'Bronze Swordsman', 'infantry', 'sword', { hp: 108, dmg: 16, armor: 6, cost: 32 }, 'Versatile close-combat infantry.'],
  ['ancient', 'composite_archer', 'Composite Archer', 'ranged', 'archer', { hp: 60, dmg: 12, range: 165, cost: 34 }, 'Recurve bow archers.'],
  ['ancient', 'war_chariot', 'War Chariot', 'cavalry', 'chariot', { hp: 175, dmg: 20, armor: 6, speed: 50, size: 20, mobility: 'wheeled', cost: 60 }, 'Shock vehicle; weak to spears.'],
  ['ancient', 'war_elephant', 'War Elephant', 'cavalry', 'elephant', { hp: 340, dmg: 26, armor: 14, speed: 27, size: 25, splash: 10, cost: 100 }, 'Tramples infantry; slow and costly.'],
  ['ancient', 'trireme', 'Trireme', 'naval', 'galley', { hp: 280, dmg: 18, dmgType: 'pierce', range: 150, speed: 30, splash: 0, size: 34, cost: 85, proj: 'arrow' }, 'Oared warship with marines.'],
  ['ancient', 'temple_priest', 'Temple Priest', 'support', 'healer', { hp: 60, heal: 5, cost: 35 }, 'Heals nearby soldiers.'],

  // ── Classical ───────────────────────────────────────────
  ['classical', 'legionary', 'Legionary', 'infantry', 'legion', { hp: 140, dmg: 17, armor: 12, speed: 23, cost: 42 }, 'Disciplined heavy infantry.'],
  ['classical', 'phalangite', 'Phalangite', 'infantry', 'pike', { hp: 125, dmg: 15, armor: 9, dmgType: 'antiCav', range: 28, speed: 20, cost: 38 }, 'Long sarissa pike wall.'],
  ['classical', 'auxiliary_archer', 'Auxiliary Archer', 'ranged', 'archer', { hp: 68, dmg: 13, range: 175, cost: 36 }, 'Supporting bowmen.'],
  ['classical', 'cataphract', 'Cataphract', 'cavalry', 'knight', { hp: 250, dmg: 22, armor: 18, speed: 42, cost: 85 }, 'Fully armored heavy cavalry.'],
  ['classical', 'horse_archer', 'Horse Archer', 'cavalry', 'horsearcher', { hp: 125, dmg: 11, dmgType: 'pierce', range: 145, cd: 1.5, acc: 0.6, speed: 54, cost: 62, proj: 'arrow', tags: [] }, 'Mobile skirmisher.'],
  ['classical', 'ballista', 'Ballista', 'artillery', 'ballista', { hp: 110, dmg: 44, dmgType: 'pierce', range: 310, minRange: 50, splash: 0, cd: 3.2, acc: 0.7, cost: 72, proj: 'bolt' }, 'Torsion bolt-thrower.'],
  ['classical', 'onager', 'Onager', 'artillery', 'catapult', { hp: 125, dmg: 36, range: 350, splash: 26, cd: 4.2, cost: 82, proj: 'boulder' }, 'Stone-throwing siege engine.'],
  ['classical', 'quinquereme', 'Quinquereme', 'naval', 'galley', { hp: 400, dmg: 22, dmgType: 'pierce', range: 170, speed: 28, splash: 0, size: 40, cost: 115, proj: 'arrow' }, 'Heavy oared warship.'],
  ['classical', 'capsarius', 'Field Medic', 'support', 'healer', { hp: 70, heal: 6, cost: 40 }, 'Legion field medic.'],

  // ── Medieval ────────────────────────────────────────────
  ['medieval', 'man_at_arms', 'Swordsman', 'infantry', 'sword', { hp: 155, dmg: 19, armor: 15, cost: 46 }, 'Armored sword infantry.'],
  ['medieval', 'pikeman', 'Pikeman', 'infantry', 'pike', { hp: 130, dmg: 16, armor: 10, dmgType: 'antiCav', range: 28, cost: 38 }, 'Stops knights cold.'],
  ['medieval', 'longbowman', 'Longbowman', 'ranged', 'longbow', { hp: 72, dmg: 15, range: 205, cost: 42 }, 'Long-range volley archer.'],
  ['medieval', 'crossbowman', 'Crossbowman', 'ranged', 'crossbow', { hp: 85, dmg: 22, armor: 6, range: 175, cd: 2.6, acc: 0.75, cost: 45, proj: 'bolt' }, 'Slow reload, armor-piercing bolts.'],
  ['medieval', 'knight', 'Knight', 'cavalry', 'knight', { hp: 290, dmg: 28, armor: 24, speed: 44, cost: 100 }, 'Devastating charge; dreads pikes.'],
  ['medieval', 'hobelar', 'Light Cavalry', 'cavalry', 'horse', { hp: 175, dmg: 16, armor: 8, speed: 58, cost: 60 }, 'Fast raiders that hunt archers.'],
  ['medieval', 'trebuchet', 'Trebuchet', 'artillery', 'trebuchet', { hp: 170, dmg: 62, range: 440, minRange: 120, splash: 34, cd: 6, speed: 8, size: 22, cost: 125, proj: 'boulder' }, 'Huge counterweight siege engine.'],
  ['medieval', 'war_cog', 'War Cog', 'naval', 'cog', { hp: 450, dmg: 16, dmgType: 'pierce', range: 180, speed: 24, splash: 0, size: 36, cost: 110, proj: 'arrow' }, 'Sailing ship with archer castles.'],
  ['medieval', 'field_surgeon', 'Field Surgeon', 'support', 'healer', { hp: 80, heal: 7, cost: 45 }, 'Patches up the wounded.'],

  // ── Renaissance ─────────────────────────────────────────
  ['renaissance', 'musketeer', 'Musketeer', 'ranged', 'musket', { hp: 100, dmg: 30, dmgType: 'bullet', range: 155, cd: 3.2, acc: 0.55, cost: 52, proj: 'musket' }, 'Matchlock firearm infantry.'],
  ['renaissance', 'tercio_pikeman', 'Pikeman', 'infantry', 'pike', { hp: 145, dmg: 17, armor: 12, dmgType: 'antiCav', range: 30, cost: 40 }, 'Protects musketeers from horse.'],
  ['renaissance', 'cuirassier', 'Cuirassier', 'cavalry', 'knight', { hp: 270, dmg: 26, armor: 20, speed: 46, cost: 96 }, 'Armored shock cavalry.'],
  ['renaissance', 'reiter', 'Pistol Cavalry', 'cavalry', 'horse', { hp: 195, dmg: 20, dmgType: 'bullet', range: 65, cd: 2.2, acc: 0.6, speed: 52, cost: 78, proj: 'musket', tags: [] }, 'Caracole pistol horsemen.'],
  ['renaissance', 'bronze_cannon', 'Field Cannon', 'artillery', 'cannon', { hp: 180, dmg: 56, range: 390, minRange: 70, splash: 24, cd: 4.5, cost: 112, proj: 'ball' }, 'Bronze muzzle-loading cannon.'],
  ['renaissance', 'mortar', 'Siege Mortar', 'artillery', 'mortar', { hp: 150, dmg: 48, range: 450, minRange: 150, splash: 36, cd: 6, cost: 118, proj: 'ball' }, 'High-arc explosive shells.'],
  ['renaissance', 'frigate', 'Frigate', 'naval', 'frigate', { hp: 650, dmg: 34, range: 310, speed: 28, splash: 14, cost: 170, proj: 'ball' }, 'Fast broadside warship.'],
  ['renaissance', 'galleon', 'Galleon', 'naval', 'galleon', { hp: 950, dmg: 40, range: 290, speed: 18, splash: 16, size: 44, cost: 235, proj: 'ball' }, 'Heavy multi-deck gunship.'],
  ['renaissance', 'barber_surgeon', 'Barber-Surgeon', 'support', 'healer', { hp: 85, heal: 8, cost: 48 }, 'Battlefield surgery.'],

  // ── Industrial ──────────────────────────────────────────
  ['industrial', 'rifleman', 'Rifleman', 'ranged', 'rifle', { hp: 112, dmg: 26, dmgType: 'bullet', range: 205, cd: 2, acc: 0.65, cost: 56, proj: 'tracer' }, 'Rifled-musket line infantry.'],
  ['industrial', 'grenadier', 'Grenadier', 'ranged', 'grenadier', { hp: 125, dmg: 34, dmgType: 'explosive', range: 75, cd: 3, acc: 0.7, splash: 16, armor: 4, cost: 62, proj: 'grenade' }, 'Grenade-throwing assault troops.'],
  ['industrial', 'hussar', 'Hussar', 'cavalry', 'horse', { hp: 225, dmg: 24, armor: 8, speed: 58, cost: 82 }, 'Elite light cavalry.'],
  ['industrial', 'lancer', 'Lancer', 'cavalry', 'lancer', { hp: 235, dmg: 22, armor: 8, dmgType: 'antiCav', range: 24, speed: 52, cost: 82 }, 'Lance cavalry; counters other horse.'],
  ['industrial', 'gatling_team', 'Gatling Team', 'ranged', 'gatling', { hp: 130, dmg: 9, dmgType: 'bullet', range: 195, cd: 0.35, acc: 0.5, speed: 14, mobility: 'wheeled', size: 14, cost: 92, proj: 'tracer' }, 'Hand-cranked rapid fire.'],
  ['industrial', 'field_gun', 'Field Gun', 'artillery', 'fieldgun', { hp: 210, dmg: 62, range: 430, minRange: 80, splash: 26, cd: 4, cost: 122, proj: 'shell' }, 'Breech-loading field artillery.'],
  ['industrial', 'ironclad', 'Ironclad', 'naval', 'ironclad', { hp: 1300, dmg: 60, armor: 40, range: 330, speed: 18, splash: 18, size: 40, cost: 285, proj: 'shell' }, 'Steam-powered armored warship.'],
  ['industrial', 'supply_wagon', 'Supply Wagon', 'support', 'wagon', { hp: 160, heal: 8, mobility: 'wheeled', size: 16, cost: 60 }, 'Resupplies and treats troops.'],

  // ── World War I ─────────────────────────────────────────
  ['ww1', 'trench_infantry', 'Trench Infantry', 'ranged', 'rifle', { hp: 122, dmg: 28, dmgType: 'bullet', range: 215, cd: 1.8, acc: 0.6, cost: 56, proj: 'tracer' }, 'Bolt-action riflemen.'],
  ['ww1', 'stormtrooper', 'Assault Trooper', 'ranged', 'smg', { hp: 135, dmg: 21, dmgType: 'bullet', range: 120, cd: 0.9, acc: 0.6, armor: 4, speed: 26, cost: 66, proj: 'tracer' }, 'Close-assault infiltration squad.'],
  ['ww1', 'mg_team_ww1', 'Machine Gun Team', 'ranged', 'mg', { hp: 120, dmg: 10, dmgType: 'bullet', range: 245, cd: 0.3, acc: 0.45, speed: 13, size: 13, cost: 92, proj: 'tracer' }, 'Suppressive heavy machine gun.'],
  ['ww1', 'early_tank', 'Early Tank', 'armor', 'tank_ww1', { hp: 720, dmg: 48, dmgType: 'explosive', armor: 35, range: 210, speed: 12, splash: 12, size: 24, cost: 220 }, 'Rhomboid trench-crosser.'],
  ['ww1', 'armored_car', 'Armored Car', 'armor', 'armoredcar', { hp: 390, dmg: 14, dmgType: 'bullet', cd: 0.5, armor: 18, range: 205, speed: 44, mobility: 'wheeled', size: 18, cost: 130, proj: 'tracer' }, 'Fast wheeled MG carrier.'],
  ['ww1', 'howitzer_ww1', 'Field Howitzer', 'artillery', 'howitzer', { hp: 230, dmg: 80, range: 530, minRange: 120, splash: 36, cd: 5, cost: 160 }, 'Heavy indirect fire.'],
  ['ww1', 'aa_gun_ww1', 'Anti-Aircraft Gun', 'artillery', 'aagun', { hp: 190, dmg: 32, dmgType: 'antiAir', range: 330, minRange: 0, splash: 0, cd: 1.4, acc: 0.45, cost: 110, proj: 'flak' }, 'Shoots down aircraft.'],
  ['ww1', 'biplane', 'Biplane Fighter', 'air', 'biplane', { hp: 150, dmg: 14, dmgType: 'antiAir', range: 150, cd: 0.45, armor: 2, speed: 85, cost: 120 }, 'Dogfighter; strafes lightly.'],
  ['ww1', 'biplane_bomber', 'Biplane Bomber', 'air', 'biplanebomber', { hp: 210, dmg: 60, dmgType: 'explosive', range: 60, cd: 4, splash: 30, speed: 68, size: 26, cost: 160, proj: 'bomb' }, 'Drops bombs on ground targets.'],
  ['ww1', 'dreadnought', 'Battleship', 'naval', 'battleship', { hp: 2200, dmg: 110, armor: 55, range: 490, cd: 5, speed: 18, splash: 30, size: 52, cost: 460 }, 'All-big-gun battleship.'],
  ['ww1', 'field_ambulance', 'Field Ambulance', 'support', 'ambulance', { hp: 200, heal: 9, mobility: 'wheeled', size: 16, speed: 34, cost: 70 }, 'Mobile medical unit.'],

  // ── World War II ────────────────────────────────────────
  ['ww2', 'rifle_infantry', 'Rifleman', 'ranged', 'rifle', { hp: 132, dmg: 30, dmgType: 'bullet', range: 225, cd: 1.6, acc: 0.62, cost: 60, proj: 'tracer' }, 'Standard infantry squad.'],
  ['ww2', 'mg_team', 'MG Team', 'ranged', 'mg', { hp: 132, dmg: 12, dmgType: 'bullet', range: 265, cd: 0.25, acc: 0.45, speed: 15, size: 13, cost: 100, proj: 'tracer' }, 'Belt-fed machine gun.'],
  ['ww2', 'at_team', 'Anti-Tank Team', 'ranged', 'bazooka', { hp: 112, dmg: 125, dmgType: 'antiArmor', range: 205, cd: 4, acc: 0.6, cost: 90, proj: 'rocket' }, 'Rocket launcher crew; kills tanks.'],
  ['ww2', 'medium_tank', 'Medium Tank', 'armor', 'tank_medium', { hp: 920, dmg: 88, armor: 40, range: 285, speed: 32, splash: 8, cost: 280 }, 'Reliable all-round tank.'],
  ['ww2', 'heavy_tank', 'Heavy Tank', 'armor', 'tank_heavy', { hp: 1550, dmg: 135, armor: 62, range: 330, speed: 19, cd: 3.2, size: 26, cost: 460 }, 'Thick armor, big gun, slow.'],
  ['ww2', 'howitzer_ww2', 'Howitzer', 'artillery', 'howitzer', { hp: 270, dmg: 95, range: 610, minRange: 140, splash: 40, cd: 5, cost: 200 }, 'Long-range artillery.'],
  ['ww2', 'flak_gun', 'Flak Gun', 'artillery', 'aagun', { hp: 250, dmg: 42, dmgType: 'antiAir', range: 390, minRange: 0, splash: 0, cd: 1, acc: 0.5, cost: 140, proj: 'flak' }, 'Rapid anti-aircraft cannon.'],
  ['ww2', 'fighter', 'Fighter', 'air', 'fighter', { hp: 270, dmg: 25, dmgType: 'antiAir', range: 190, cd: 0.35, armor: 6, speed: 110, cost: 200 }, 'Air superiority fighter.'],
  ['ww2', 'bomber', 'Bomber', 'air', 'bomber', { hp: 540, dmg: 180, dmgType: 'explosive', range: 70, cd: 6, splash: 50, armor: 10, speed: 72, size: 34, cost: 380, proj: 'bomb' }, 'Heavy bomber; needs escorts.'],
  ['ww2', 'destroyer', 'Destroyer', 'naval', 'destroyer', { hp: 1500, dmg: 60, armor: 30, range: 430, cd: 2, speed: 34, splash: 18, size: 42, cost: 320 }, 'Fast escort warship.'],
  ['ww2', 'submarine_ww2', 'Submarine', 'naval', 'submarine', { hp: 820, dmg: 260, dmgType: 'torpedo', range: 270, cd: 6, armor: 20, speed: 22, splash: 0, size: 34, cost: 300, proj: 'torpedo', tags: ['stealth'] }, 'Stealthy torpedo boat.'],
  ['ww2', 'carrier', 'Aircraft Carrier', 'naval', 'carrier', { hp: 3300, dmg: 75, dmgType: 'explosive', range: 720, cd: 7, acc: 0.6, armor: 40, speed: 18, splash: 40, size: 62, cost: 620, proj: 'strike' }, 'Launches long-range air strikes.'],
  ['ww2', 'medic', 'Medic', 'support', 'medic', { hp: 110, heal: 9, cost: 60 }, 'Heals infantry nearby.'],

  // ── Modern ──────────────────────────────────────────────
  ['modern', 'modern_infantry', 'Infantry Squad', 'ranged', 'modern_inf', { hp: 165, dmg: 26, dmgType: 'bullet', range: 265, cd: 1, acc: 0.65, armor: 8, cost: 72, proj: 'tracer' }, 'Body-armored rifle squad.'],
  ['modern', 'sniper', 'Sniper', 'ranged', 'sniper', { hp: 110, dmg: 115, dmgType: 'bullet', range: 430, cd: 4.5, acc: 0.85, vision: 440, cost: 110, proj: 'tracer', tags: ['stealth'] }, 'Long-range marksman.'],
  ['modern', 'atgm_team', 'ATGM Team', 'ranged', 'atgm', { hp: 135, dmg: 330, dmgType: 'antiArmor', range: 430, cd: 6, acc: 0.8, cost: 145, proj: 'missile' }, 'Guided anti-tank missiles.'],
  ['modern', 'manpads_team', 'MANPADS Team', 'ranged', 'manpads', { hp: 135, dmg: 170, dmgType: 'antiAir', range: 430, cd: 5, acc: 0.75, cost: 130, proj: 'missile' }, 'Shoulder-fired anti-air.'],
  ['modern', 'mbt', 'Main Battle Tank', 'armor', 'mbt', { hp: 2250, dmg: 215, armor: 75, range: 430, cd: 3, speed: 38, size: 26, cost: 560 }, 'Heavily armored frontline tank.'],
  ['modern', 'ifv', 'Infantry Fighting Vehicle', 'armor', 'ifv', { hp: 1150, dmg: 40, dmgType: 'bullet', cd: 0.6, armor: 45, range: 330, speed: 46, size: 22, cost: 320, proj: 'tracer' }, 'Autocannon carrier; shreds infantry.'],
  ['modern', 'mlrs', 'Rocket Artillery', 'artillery', 'mlrs', { hp: 520, dmg: 95, range: 780, minRange: 180, splash: 55, cd: 9, speed: 34, size: 22, cost: 430, proj: 'rocket' }, 'Saturation rocket barrages.'],
  ['modern', 'sam_launcher', 'SAM Launcher', 'artillery', 'sam', { hp: 520, dmg: 290, dmgType: 'antiAir', range: 680, minRange: 60, splash: 0, cd: 4, acc: 0.8, speed: 30, size: 22, cost: 400, proj: 'missile' }, 'Area air-defense.'],
  ['modern', 'fighter_jet', 'Fighter Jet', 'air', 'jet', { hp: 540, dmg: 270, dmgType: 'antiAir', range: 430, cd: 4, acc: 0.75, armor: 15, speed: 165, cost: 600, proj: 'missile' }, 'Supersonic air-superiority jet.'],
  ['modern', 'attack_heli', 'Attack Helicopter', 'air', 'heli', { hp: 720, dmg: 245, dmgType: 'antiArmor', range: 390, cd: 3.5, acc: 0.75, armor: 20, speed: 82, cost: 520, proj: 'missile' }, 'Tank hunter; vulnerable to AA.'],
  ['modern', 'destroyer_modern', 'Guided-Missile Destroyer', 'naval', 'destroyer_modern', { hp: 3000, dmg: 165, armor: 50, range: 660, cd: 3, speed: 40, splash: 22, size: 46, cost: 720, proj: 'missile' }, 'Multi-role missile warship.'],
  ['modern', 'submarine_modern', 'Attack Submarine', 'naval', 'submarine', { hp: 1650, dmg: 520, dmgType: 'torpedo', range: 420, cd: 7, armor: 30, speed: 30, splash: 0, size: 38, cost: 660, proj: 'torpedo', tags: ['stealth'] }, 'Silent hunter-killer.'],
  ['modern', 'combat_medic', 'Combat Medic', 'support', 'medic', { hp: 150, heal: 12, armor: 6, cost: 80 }, 'Keeps squads in the fight.'],

  // ── Futuristic ──────────────────────────────────────────
  ['future', 'cyber_infantry', 'Cyber Infantry', 'ranged', 'cyber_inf', { hp: 270, dmg: 40, dmgType: 'energy', range: 305, cd: 1, acc: 0.75, armor: 20, speed: 30, cost: 115, proj: 'laser' }, 'Exo-suited energy riflemen.'],
  ['future', 'plasma_lancer', 'Plasma Lancer', 'ranged', 'lancer_inf', { hp: 230, dmg: 390, dmgType: 'antiArmor', range: 390, cd: 5, acc: 0.8, armor: 15, cost: 205, proj: 'plasma' }, 'Anti-armor plasma lance.'],
  ['future', 'combat_robot', 'Combat Robot', 'armor', 'robot', { hp: 1250, dmg: 72, dmgType: 'energy', range: 305, cd: 1.2, armor: 45, speed: 32, mobility: 'foot', size: 18, cost: 390, proj: 'laser', tags: ['fearless'] }, 'Autonomous bipedal war machine.'],
  ['future', 'hover_tank', 'Hover Tank', 'armor', 'hovertank', { hp: 2700, dmg: 265, dmgType: 'antiArmor', armor: 70, range: 490, cd: 2.8, speed: 60, mobility: 'hover', size: 26, cost: 720, proj: 'plasma', tags: ['fearless'] }, 'Glides over water and land.'],
  ['future', 'assault_mech', 'Assault Mech', 'armor', 'mech', { hp: 4300, dmg: 360, armor: 90, range: 470, cd: 3, splash: 20, speed: 24, mobility: 'foot', size: 32, cost: 1050, proj: 'plasma', tags: ['fearless'] }, 'Walking fortress.'],
  ['future', 'drone_swarm', 'Drone Swarm', 'air', 'drone', { hp: 380, dmg: 26, dmgType: 'energy', range: 210, cd: 0.3, armor: 5, speed: 140, size: 20, cost: 350, proj: 'laser', tags: ['fearless'] }, 'Autonomous strike drones.'],
  ['future', 'interceptor', 'Interceptor', 'air', 'interceptor', { hp: 720, dmg: 330, dmgType: 'antiAir', range: 490, cd: 3, acc: 0.8, armor: 15, speed: 185, cost: 660, proj: 'missile', tags: ['fearless'] }, 'Orbital-capable air fighter.'],
  ['future', 'aegis_walker', 'Aegis Walker', 'artillery', 'aegis', { hp: 950, dmg: 230, dmgType: 'antiAir', range: 720, minRange: 0, splash: 0, cd: 1.6, acc: 0.75, armor: 30, speed: 28, mobility: 'foot', size: 22, cost: 520, proj: 'laser', tags: ['fearless'] }, 'Point-defense laser platform.'],
  ['future', 'plasma_artillery', 'Plasma Artillery', 'artillery', 'plasma_art', { hp: 720, dmg: 265, dmgType: 'energy', range: 920, minRange: 200, splash: 60, cd: 8, speed: 30, mobility: 'hover', size: 24, cost: 720, proj: 'plasma', tags: ['fearless'] }, 'Long-range plasma bombardment.'],
  ['future', 'space_cruiser', 'Space Cruiser', 'air', 'cruiser', { hp: 9000, dmg: 300, dmgType: 'energy', range: 700, cd: 3, acc: 0.7, armor: 90, splash: 40, speed: 24, size: 70, cost: 2500, proj: 'plasma', tags: ['fearless'] }, 'Low-orbit capital ship.'],
  ['future', 'nano_medic', 'Nano Medic', 'support', 'medic', { hp: 220, heal: 18, armor: 12, speed: 30, cost: 110 }, 'Nanite field repair.'],
];

function build([age, id, name, cls, sprite, o, desc]) {
  const d = DEFAULTS[cls];
  const u = { ...d, ...o, id, name, age, cls, sprite, desc };
  u.tags = [...(o.tags ?? d.tags ?? [])];
  u.armor = u.armor ?? 0;
  u.heal = u.heal ?? 0;
  u.dmg = u.dmg ?? 0;
  return Object.freeze(u);
}

export const UNITS = ROWS.map(build);
export const UNIT_BY_ID = Object.fromEntries(UNITS.map(u => [u.id, u]));

export function unitsForAge(ageId, includeEarlier, ages) {
  const tier = ages.find(a => a.id === ageId)?.tier ?? 0;
  const allowed = new Set(ages.filter(a => (includeEarlier ? a.tier <= tier : a.tier === tier)).map(a => a.id));
  return UNITS.filter(u => allowed.has(u.age));
}

// Validation helper used by tests and by the scenario loader.
export function validateUnitDefs() {
  const errs = [];
  for (const u of UNITS) {
    for (const k of ['hp', 'range', 'speed', 'vision', 'cd', 'cost', 'size']) {
      if (!(Number.isFinite(u[k]) && u[k] > 0)) errs.push(`${u.id}.${k}`);
    }
    if (u.cls !== 'support' && !(u.dmg > 0)) errs.push(`${u.id}.dmg`);
  }
  return errs;
}
