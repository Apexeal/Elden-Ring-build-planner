import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';
import { createServer as createViteServer } from 'vite';
import type {
  AmmoCategory,
  AmmoItem,
  ArmorCategory,
  ArmorItem,
  AttackElementCorrectRow,
  CalcCorrectGraphRow,
  QuickItem,
  ReinforceLevelRow,
  SpellCategory,
  SpellItem,
  StatusBuildupValues,
  TalismanItem,
  WeaponAffinityId,
  WeaponAffinityVariant,
  WeaponCorrectTypes,
  WeaponItem,
} from './src/types/character.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const ERDB_REPO_URL = 'https://github.com/EldenRingDatabase/erdb';
const ERDB_GAMEDATA_URL =
  'https://raw.githubusercontent.com/EldenRingDatabase/erdb/master/src/erdb/data/gamedata/1.10.0.zip';
const CACHE_DIR = path.resolve(__dirname, '.cache');
const CACHE_FILE = path.join(CACHE_DIR, 'erdb-full-1.10.0-v3.json');
const FANAPI_BASE_URL = 'https://eldenring.fanapis.com/api';
const FANAPI_ICON_CACHE_FILE = path.join(CACHE_DIR, 'fanapi-icons-v1.json');

const ARMAMENT_CATEGORY_BY_WEP_TYPE: Record<number, string> = {
  1: 'Dagger',
  3: 'Straight Sword',
  5: 'Greatsword',
  7: 'Colossal Sword',
  9: 'Curved Sword',
  11: 'Curved Greatsword',
  13: 'Katana',
  14: 'Twinblade',
  15: 'Thrusting Sword',
  16: 'Heavy Thrusting Sword',
  17: 'Axe',
  19: 'Greataxe',
  21: 'Hammer',
  23: 'Great Hammer',
  24: 'Flail',
  25: 'Spear',
  28: 'Great Spear',
  29: 'Halberd',
  31: 'Reaper',
  35: 'Fist',
  37: 'Claw',
  39: 'Whip',
  41: 'Colossal Weapon',
  50: 'Light Bow',
  51: 'Bow',
  53: 'Greatbow',
  55: 'Crossbow',
  56: 'Ballista',
  57: 'Glintstone Staff',
  61: 'Sacred Seal',
  65: 'Small Shield',
  67: 'Medium Shield',
  69: 'Greatshield',
  87: 'Torch',
};

const AMMO_CATEGORY_BY_WEP_TYPE: Record<number, AmmoCategory> = {
  81: 'Arrow',
  83: 'Greatarrow',
  85: 'Bolt',
  86: 'Greatbolt',
};

const ARMOR_CATEGORY_BY_PROTECTOR_CAT: Record<number, ArmorCategory> = {
  0: 'Head',
  1: 'Body',
  2: 'Arms',
  3: 'Legs',
};

const ATTACK_ATTRIBUTE_LABELS: Record<number, string> = {
  0: 'Standard',
  1: 'Strike',
  2: 'Slash',
  3: 'Pierce',
  253: 'Standard',
};

const AFFINITY_BY_OFFSET: Record<number, WeaponAffinityId> = {
  0: 'standard',
  100: 'heavy',
  200: 'keen',
  300: 'quality',
  400: 'fire',
  500: 'flameArt',
  600: 'lightning',
  700: 'sacred',
  800: 'magic',
  900: 'cold',
  1000: 'poison',
  1100: 'blood',
  1200: 'occult',
};

interface CachedErdbPayload {
  sourceRepo: string;
  sourceZipUrl: string;
  regulationVersion: string;
  fetchedAt: string;
  weapons: WeaponItem[];
  spells: SpellItem[];
  armor: ArmorItem[];
  talismans: TalismanItem[];
  ammo: AmmoItem[];
  tools: QuickItem[];
  calcGraphs: Record<number, CalcCorrectGraphRow>;
  reinforceParams: Record<number, ReinforceLevelRow>;
  attackElementCorrect: Record<number, AttackElementCorrectRow>;
  statusEffects: Record<number, StatusBuildupValues>;
}

let memoryCache: CachedErdbPayload | null = null;
let inflightFetch: Promise<CachedErdbPayload> | null = null;

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&#xA;|&#10;/gi, '\n')
    .replace(/&#xD;|&#13;/gi, '')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&quot;|&#34;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function parseFmgXml(xml: string): Map<number, string> {
  const map = new Map<number, string>();
  const regex = /<text\s+id="(\d+)">([\s\S]*?)<\/text>/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(xml)) !== null) {
    const id = Number(match[1]);
    const rawVal = decodeXmlEntities(match[2]).trim();
    if (rawVal && rawVal !== '%null%' && rawVal !== '[ERROR]') {
      map.set(id, rawVal);
    }
  }
  return map;
}

function parseSemicolonCsv(csvText: string): { headers: string[]; rows: string[][] } {
  const lines = csvText.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length === 0) return { headers: [], rows: [] };
  const headers = lines[0].split(';').map((h) => h.trim());
  const rows = lines.slice(1).map((line) => line.split(';'));
  return { headers, rows };
}

function toInt(val: string | undefined, fallback = 0): number {
  if (val === undefined || val === '') return fallback;
  const n = Number.parseInt(val, 10);
  return Number.isFinite(n) ? n : fallback;
}

function toFloat(val: string | undefined, fallback = 0): number {
  if (val === undefined || val === '') return fallback;
  const n = Number.parseFloat(val);
  return Number.isFinite(n) ? n : fallback;
}

function determineUpgradeMaterial(
  reinforceTypeId: number,
  reinforceIds: Set<number>
): WeaponItem['upgradeMaterial'] {
  if (reinforceIds.has(reinforceTypeId + 25)) return 'Smithing Stone';
  if (reinforceIds.has(reinforceTypeId + 10)) return 'Somber Smithing Stone';
  return 'None';
}

function parseAttackAttributes(attr1: number, attr2: number): string[] {
  const set = new Set<string>();
  const label1 = ATTACK_ATTRIBUTE_LABELS[attr1];
  const label2 = ATTACK_ATTRIBUTE_LABELS[attr2];
  if (label1) set.add(label1);
  if (label2) set.add(label2);
  return Array.from(set);
}

interface FanApiIconMaps {
  weapons: Record<string, string>;
  armor: Record<string, string>;
  talismans: Record<string, string>;
  spells: Record<string, string>;
  ammo: Record<string, string>;
  tools: Record<string, string>;
  all: Record<string, string>;
}

function normalizeItemNameKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/\(altered\)/g, '')
    .replace(/[^a-z0-9+]+/g, ' ')
    .trim();
}

function resolveFanApiIcon(
  name: string,
  primaryMap: Record<string, string>,
  fallbackMap: Record<string, string>
): string | undefined {
  const exactNorm = normalizeItemNameKey(name);
  if (primaryMap[exactNorm]) return primaryMap[exactNorm];
  const noAlter = normalizeItemNameKey(name.replace(/\s*\(Altered\)\s*/gi, ''));
  if (primaryMap[noAlter]) return primaryMap[noAlter];
  // Check without numeric upgrade/tier suffix if needed (e.g. "+1" -> base icon)
  const noTier = normalizeItemNameKey(name.replace(/\s*\+\d+\s*$/g, ''));
  if (primaryMap[noTier]) return primaryMap[noTier];
  return fallbackMap[exactNorm] || fallbackMap[noAlter] || undefined;
}

async function fetchFanApiEndpoint(endpoint: string): Promise<Array<{ name: string; image: string }>> {
  const entries: Array<{ name: string; image: string }> = [];
  for (let page = 0; page < 15; page++) {
    const res = await fetch(`${FANAPI_BASE_URL}/${endpoint}?limit=100&page=${page}`, {
      headers: { 'User-Agent': 'Tarnished-Ledger-Builder/1.0' },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) break;
    const json = (await res.json()) as {
      success?: boolean;
      count?: number;
      data?: Array<{ name?: string; image?: string }>;
    };
    const batch = Array.isArray(json.data) ? json.data : [];
    for (const item of batch) {
      if (item.name && item.image && item.image.startsWith('http')) {
        entries.push({ name: item.name, image: item.image });
      }
    }
    if (batch.length < 100) break;
  }
  return entries;
}

async function fetchFanApiIcons(forceRefresh = false): Promise<FanApiIconMaps> {
  if (!forceRefresh && fs.existsSync(FANAPI_ICON_CACHE_FILE)) {
    try {
      const cached = JSON.parse(fs.readFileSync(FANAPI_ICON_CACHE_FILE, 'utf-8')) as FanApiIconMaps;
      if (cached && cached.weapons && cached.armor && cached.spells) {
        return cached;
      }
    } catch {
      // Re-fetch if icon cache is unreadable
    }
  }

  const maps: FanApiIconMaps = {
    weapons: {},
    armor: {},
    talismans: {},
    spells: {},
    ammo: {},
    tools: {},
    all: {},
  };

  try {
    const [weapons, shields, armors, talismans, sorceries, incantations, ammos, items] =
      await Promise.all([
        fetchFanApiEndpoint('weapons'),
        fetchFanApiEndpoint('shields'),
        fetchFanApiEndpoint('armors'),
        fetchFanApiEndpoint('talismans'),
        fetchFanApiEndpoint('sorceries'),
        fetchFanApiEndpoint('incantations'),
        fetchFanApiEndpoint('ammos'),
        fetchFanApiEndpoint('items'),
      ]);

    const addTo = (
      target: Record<string, string>,
      list: Array<{ name: string; image: string }>
    ) => {
      for (const entry of list) {
        const k = normalizeItemNameKey(entry.name);
        if (k && !target[k]) target[k] = entry.image;
        if (k && !maps.all[k]) maps.all[k] = entry.image;
      }
    };

    addTo(maps.weapons, [...weapons, ...shields]);
    addTo(maps.armor, armors);
    addTo(maps.talismans, talismans);
    addTo(maps.spells, [...sorceries, ...incantations]);
    addTo(maps.ammo, ammos);
    addTo(maps.tools, items);

    try {
      fs.mkdirSync(CACHE_DIR, { recursive: true });
      fs.writeFileSync(FANAPI_ICON_CACHE_FILE, JSON.stringify(maps), 'utf-8');
    } catch {
      // Non-fatal
    }
  } catch {
    // Non-fatal: UI gracefully falls back to SVG silhouettes if FanAPI is unavailable
  }

  return maps;
}

async function fetchAndParseErdbData(forceRefresh = false): Promise<CachedErdbPayload> {
  if (!forceRefresh && memoryCache) {
    return memoryCache;
  }

  if (!forceRefresh && fs.existsSync(CACHE_FILE)) {
    try {
      const diskData = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf-8')) as CachedErdbPayload;
      if (
        Array.isArray(diskData.weapons) &&
        diskData.weapons.length > 100 &&
        Array.isArray(diskData.spells) &&
        Array.isArray(diskData.armor) &&
        Array.isArray(diskData.talismans) &&
        Array.isArray(diskData.ammo) &&
        Array.isArray(diskData.tools)
      ) {
        memoryCache = diskData;
        return diskData;
      }
    } catch {
      // Re-fetch from ERDB if cache is corrupt or outdated
    }
  }

  if (inflightFetch) {
    return inflightFetch;
  }

  inflightFetch = (async () => {
    const response = await fetch(ERDB_GAMEDATA_URL, {
      headers: { 'User-Agent': 'Tarnished-Ledger-Builder/1.0' },
    });
    if (!response.ok) {
      throw new Error(`ERDB GitHub request failed with HTTP ${response.status}`);
    }

    const arrayBuffer = await response.arrayBuffer();
    const zip = await JSZip.loadAsync(arrayBuffer);

    const readText = async (name: string, required = false): Promise<string> => {
      const f = zip.file(name);
      if (!f) {
        if (required) throw new Error(`ERDB archive missing required file: ${name}`);
        return '';
      }
      return f.async('string');
    };

    const [
      weaponCsv,
      reinforceCsv,
      attackElementCorrectCsv,
      spEffectCsv,
      swordArtsCsv,
      weaponNameXml,
      weaponCaptionXml,
      goodsCsv,
      magicCsv,
      goodsNameXml,
      goodsInfoXml,
      goodsCaptionXml,
      protectorCsv,
      protectorNameXml,
      protectorCaptionXml,
      accessoryCsv,
      accessoryNameXml,
      accessoryInfoXml,
      accessoryCaptionXml,
      calcGraphCsv,
    ] = await Promise.all([
      readText('EquipParamWeapon.csv', true),
      readText('ReinforceParamWeapon.csv', true),
      readText('AttackElementCorrectParam.csv', true),
      readText('SpEffectParam.csv', true),
      readText('SwordArtsParam.csv'),
      readText('WeaponName.fmg.xml', true),
      readText('WeaponCaption.fmg.xml'),
      readText('EquipParamGoods.csv', true),
      readText('Magic.csv', true),
      readText('GoodsName.fmg.xml', true),
      readText('GoodsInfo.fmg.xml'),
      readText('GoodsCaption.fmg.xml'),
      readText('EquipParamProtector.csv', true),
      readText('ProtectorName.fmg.xml', true),
      readText('ProtectorCaption.fmg.xml'),
      readText('EquipParamAccessory.csv', true),
      readText('AccessoryName.fmg.xml', true),
      readText('AccessoryInfo.fmg.xml'),
      readText('AccessoryCaption.fmg.xml'),
      readText('CalcCorrectGraph.csv'),
    ]);

    const weaponNames = parseFmgXml(weaponNameXml);
    const weaponCaptions = parseFmgXml(weaponCaptionXml);
    const goodsNames = parseFmgXml(goodsNameXml);
    const goodsSummaries = parseFmgXml(goodsInfoXml);
    const goodsCaptions = parseFmgXml(goodsCaptionXml);
    const protectorNames = parseFmgXml(protectorNameXml);
    const protectorCaptions = parseFmgXml(protectorCaptionXml);
    const accessoryNames = parseFmgXml(accessoryNameXml);
    const accessorySummaries = parseFmgXml(accessoryInfoXml);
    const accessoryCaptions = parseFmgXml(accessoryCaptionXml);

    // Parse SwordArtsParam (Skill names & FP cost)
    const skillById = new Map<number, { name: string; fpCost: number }>();
    if (swordArtsCsv) {
      const saParsed = parseSemicolonCsv(swordArtsCsv);
      const saIdx = (col: string) => saParsed.headers.indexOf(col);
      const colSaId = saIdx('Row ID');
      const colSaName = saIdx('Row Name');
      const colSaFp = saIdx('useMagicPoint_L2');
      for (const r of saParsed.rows) {
        const saId = toInt(r[colSaId], -1);
        const saName = (r[colSaName] || '').trim();
        if (saId >= 0 && saName && saName !== '%null%') {
          skillById.set(saId, {
            name: saName,
            fpCost: Math.max(0, toInt(r[colSaFp], 0)),
          });
        }
      }
    }

    // Parse ReinforceParamWeapon rows
    const reinforceParsed = parseSemicolonCsv(reinforceCsv);
    const rIdx = (col: string) => reinforceParsed.headers.indexOf(col);
    const reinforceIds = new Set<number>();
    const allReinforceRows = new Map<number, ReinforceLevelRow>();
    const colRId = rIdx('Row ID');
    const colRPhysAtk = rIdx('physicsAtkRate');
    const colRMagAtk = rIdx('magicAtkRate');
    const colRFireAtk = rIdx('fireAtkRate');
    const colRLightAtk = rIdx('thunderAtkRate');
    const colRDarkAtk = rIdx('darkAtkRate');
    const colRStr = rIdx('correctStrengthRate');
    const colRDex = rIdx('correctAgilityRate');
    const colRInt = rIdx('correctMagicRate');
    const colRFai = rIdx('correctFaithRate');
    const colRArc = rIdx('correctLuckRate');
    const colRSp1 = rIdx('spEffectId1');
    const colRSp2 = rIdx('spEffectId2');
    const colRSp3 = rIdx('spEffectId3');
    for (const r of reinforceParsed.rows) {
      const id = toInt(r[colRId], -1);
      if (id < 0) continue;
      reinforceIds.add(id);
      allReinforceRows.set(id, {
        physicsAtkRate: toFloat(r[colRPhysAtk], 1),
        magicAtkRate: toFloat(r[colRMagAtk], 1),
        fireAtkRate: toFloat(r[colRFireAtk], 1),
        thunderAtkRate: toFloat(r[colRLightAtk], 1),
        darkAtkRate: toFloat(r[colRDarkAtk], 1),
        correctStrengthRate: toFloat(r[colRStr], 1),
        correctAgilityRate: toFloat(r[colRDex], 1),
        correctMagicRate: toFloat(r[colRInt], 1),
        correctFaithRate: toFloat(r[colRFai], 1),
        correctLuckRate: toFloat(r[colRArc], 1),
        spEffectId1: toInt(r[colRSp1], 0),
        spEffectId2: toInt(r[colRSp2], 0),
        spEffectId3: toInt(r[colRSp3], 0),
      });
    }

    // Parse AttackElementCorrectParam rows
    const aecParsed = parseSemicolonCsv(attackElementCorrectCsv);
    const aecIdx = (col: string) => aecParsed.headers.indexOf(col);
    const allAecRows = new Map<number, AttackElementCorrectRow>();
    const ELEM_NAMES = ['Physics', 'Magic', 'Fire', 'Thunder', 'Dark'] as const;
    const parseAecBoolTuple = (row: string[], statName: string): [boolean, boolean, boolean, boolean, boolean] => [
      toInt(row[aecIdx(`is${statName}Correct_by${ELEM_NAMES[0]}`)], 0) === 1,
      toInt(row[aecIdx(`is${statName}Correct_by${ELEM_NAMES[1]}`)], 0) === 1,
      toInt(row[aecIdx(`is${statName}Correct_by${ELEM_NAMES[2]}`)], 0) === 1,
      toInt(row[aecIdx(`is${statName}Correct_by${ELEM_NAMES[3]}`)], 0) === 1,
      toInt(row[aecIdx(`is${statName}Correct_by${ELEM_NAMES[4]}`)], 0) === 1,
    ];
    const parseAecNumTuple = (
      row: string[],
      prefix: string,
      statName: string,
      defaultVal: number
    ): [number, number, number, number, number] | undefined => {
      const tuple: [number, number, number, number, number] = [
        toFloat(row[aecIdx(`${prefix}${statName}CorrectRate_by${ELEM_NAMES[0]}`)], defaultVal),
        toFloat(row[aecIdx(`${prefix}${statName}CorrectRate_by${ELEM_NAMES[1]}`)], defaultVal),
        toFloat(row[aecIdx(`${prefix}${statName}CorrectRate_by${ELEM_NAMES[2]}`)], defaultVal),
        toFloat(row[aecIdx(`${prefix}${statName}CorrectRate_by${ELEM_NAMES[3]}`)], defaultVal),
        toFloat(row[aecIdx(`${prefix}${statName}CorrectRate_by${ELEM_NAMES[4]}`)], defaultVal),
      ];
      return tuple.some((v) => v !== defaultVal) ? tuple : undefined;
    };
    const colAecId = aecIdx('Row ID');
    for (const r of aecParsed.rows) {
      const id = toInt(r[colAecId], -1);
      if (id < 0) continue;
      const entry: AttackElementCorrectRow = {
        id,
        isStrength: parseAecBoolTuple(r, 'Strength'),
        isDexterity: parseAecBoolTuple(r, 'Dexterity'),
        isIntelligence: parseAecBoolTuple(r, 'Magic'),
        isFaith: parseAecBoolTuple(r, 'Faith'),
        isArcane: parseAecBoolTuple(r, 'Luck'),
      };
      const owStr = parseAecNumTuple(r, 'overwrite', 'Strength', -1);
      const owDex = parseAecNumTuple(r, 'overwrite', 'Dexterity', -1);
      const owInt = parseAecNumTuple(r, 'overwrite', 'Magic', -1);
      const owFai = parseAecNumTuple(r, 'overwrite', 'Faith', -1);
      const owArc = parseAecNumTuple(r, 'overwrite', 'Luck', -1);
      if (owStr) entry.overwriteStrength = owStr;
      if (owDex) entry.overwriteDexterity = owDex;
      if (owInt) entry.overwriteIntelligence = owInt;
      if (owFai) entry.overwriteFaith = owFai;
      if (owArc) entry.overwriteArcane = owArc;
      const infStr = parseAecNumTuple(r, 'Influence', 'Strength', 100);
      const infDex = parseAecNumTuple(r, 'Influence', 'Dexterity', 100);
      const infInt = parseAecNumTuple(r, 'Influence', 'Magic', 100);
      const infFai = parseAecNumTuple(r, 'Influence', 'Faith', 100);
      const infArc = parseAecNumTuple(r, 'Influence', 'Luck', 100);
      if (infStr) entry.influenceStrength = infStr;
      if (infDex) entry.influenceDexterity = infDex;
      if (infInt) entry.influenceIntelligence = infInt;
      if (infFai) entry.influenceFaith = infFai;
      if (infArc) entry.influenceArcane = infArc;
      allAecRows.set(id, entry);
    }

    // Parse SpEffectParam status buildup values
    const spParsed = parseSemicolonCsv(spEffectCsv);
    const spIdx = (col: string) => spParsed.headers.indexOf(col);
    const allStatusEffects = new Map<number, StatusBuildupValues>();
    const colSpId = spIdx('Row ID');
    const colSpPoison = spIdx('poizonAttackPower');
    const colSpRot = spIdx('diseaseAttackPower');
    const colSpBlood = spIdx('bloodAttackPower');
    const colSpFrost = spIdx('freezeAttackPower');
    const colSpSleep = spIdx('sleepAttackPower');
    const colSpMadness = spIdx('madnessAttackPower');
    for (const r of spParsed.rows) {
      const id = toInt(r[colSpId], -1);
      if (id < 0) continue;
      const poison = toInt(r[colSpPoison], 0);
      const scarletRot = toInt(r[colSpRot], 0);
      const blood = toInt(r[colSpBlood], 0);
      const frost = toInt(r[colSpFrost], 0);
      const sleep = toInt(r[colSpSleep], 0);
      const madness = toInt(r[colSpMadness], 0);
      if (poison > 0 || scarletRot > 0 || blood > 0 || frost > 0 || sleep > 0 || madness > 0) {
        const val: StatusBuildupValues = {};
        if (poison > 0) val.poison = poison;
        if (scarletRot > 0) val.scarletRot = scarletRot;
        if (blood > 0) val.blood = blood;
        if (frost > 0) val.frost = frost;
        if (sleep > 0) val.sleep = sleep;
        if (madness > 0) val.madness = madness;
        allStatusEffects.set(id, val);
      }
    }

    // Parse Weapons & Ammo from EquipParamWeapon.csv
    const weaponParsed = parseSemicolonCsv(weaponCsv);
    const wIdx = (col: string) => weaponParsed.headers.indexOf(col);
    const colWRowId = wIdx('Row ID');
    const colWSortId = wIdx('sortId');
    const colWWepType = wIdx('wepType');
    const colWDualBlade = wIdx('isDualBlade');
    const colWWeight = wIdx('weight');
    const colWGemMount = wIdx('gemMountType');
    const colWReinforce = wIdx('reinforceTypeId');
    const colWAecId = wIdx('attackElementCorrectId');
    const colWSwordArts = wIdx('swordArtsParamId');
    const colWThrowRate = wIdx('throwAtkRate');
    const colWAtkAttr1 = wIdx('atkAttribute');
    const colWAtkAttr2 = wIdx('atkAttribute2');
    const colWReqStr = wIdx('properStrength');
    const colWReqDex = wIdx('properAgility');
    const colWReqInt = wIdx('properMagic');
    const colWReqFai = wIdx('properFaith');
    const colWReqArc = wIdx('properLuck');
    const colWScaleStr = wIdx('correctStrength');
    const colWScaleDex = wIdx('correctAgility');
    const colWScaleInt = wIdx('correctMagic');
    const colWScaleFai = wIdx('correctFaith');
    const colWScaleArc = wIdx('correctLuck');
    const colWDmgPhys = wIdx('attackBasePhysics');
    const colWDmgMag = wIdx('attackBaseMagic');
    const colWDmgFire = wIdx('attackBaseFire');
    const colWDmgLight = wIdx('attackBaseThunder');
    const colWDmgHoly = wIdx('attackBaseDark');
    const colWGuardPhys = wIdx('physGuardCutRate');
    const colWGuardMag = wIdx('magGuardCutRate');
    const colWGuardFire = wIdx('fireGuardCutRate');
    const colWGuardLight = wIdx('thunGuardCutRate');
    const colWGuardHoly = wIdx('darkGuardCutRate');
    const colWGuardBoost = wIdx('staminaGuardDef');
    const colWCtPhys = wIdx('correctType_Physics');
    const colWCtMag = wIdx('correctType_Magic');
    const colWCtFire = wIdx('correctType_Fire');
    const colWCtLight = wIdx('correctType_Thunder');
    const colWCtHoly = wIdx('correctType_Dark');
    const colWCtPoison = wIdx('correctType_Poison');
    const colWCtBlood = wIdx('correctType_Blood');
    const colWCtSleep = wIdx('correctType_Sleep');
    const colWCtMadness = wIdx('correctType_Madness');
    const colWSp0 = wIdx('spEffectBehaviorId0');
    const colWSp1 = wIdx('spEffectBehaviorId1');
    const colWSp2 = wIdx('spEffectBehaviorId2');

    const weapons: WeaponItem[] = [];
    const weaponsByBaseId = new Map<number, WeaponItem>();
    const affinitiesByBaseId = new Map<number, WeaponAffinityVariant[]>();
    const ammo: AmmoItem[] = [];
    const seenWeaponNames = new Set<string>();
    const seenAmmoNames = new Set<string>();
    const usedReinforceTypeIds = new Set<number>();
    const usedAecIds = new Set<number>();

    const extractCorrectTypes = (row: string[]): WeaponCorrectTypes => ({
      physical: toInt(row[colWCtPhys], 0),
      magic: toInt(row[colWCtMag], 0),
      fire: toInt(row[colWCtFire], 0),
      lightning: toInt(row[colWCtLight], 0),
      holy: toInt(row[colWCtHoly], 0),
      poison: toInt(row[colWCtPoison], 6),
      blood: toInt(row[colWCtBlood], 6),
      sleep: toInt(row[colWCtSleep], 6),
      madness: toInt(row[colWCtMadness], 6),
    });

    const extractSpEffects = (row: string[]): [number, number, number] | undefined => {
      const s0 = toInt(row[colWSp0], -1);
      const s1 = toInt(row[colWSp1], -1);
      const s2 = toInt(row[colWSp2], -1);
      if (s0 <= 0 && s1 <= 0 && s2 <= 0) return undefined;
      return [s0, s1, s2];
    };

    for (const row of weaponParsed.rows) {
      const id = toInt(row[colWRowId], -1);
      const wepType = toInt(row[colWWepType], -1);
      const sortId = toInt(row[colWSortId], 0);

      // Ammo (Arrows, Greatarrows, Bolts, Greatbolts)
      const ammoCat = AMMO_CATEGORY_BY_WEP_TYPE[wepType];
      if (ammoCat && sortId >= 1 && sortId < 9999999) {
        const name = weaponNames.get(id);
        if (name && !seenAmmoNames.has(name)) {
          seenAmmoNames.add(name);
          ammo.push({
            id,
            name,
            category: ammoCat,
            damage: {
              physical: toInt(row[colWDmgPhys], 0),
              magic: toInt(row[colWDmgMag], 0),
              fire: toInt(row[colWDmgFire], 0),
              lightning: toInt(row[colWDmgLight], 0),
              holy: toInt(row[colWDmgHoly], 0),
            },
            attackAttributes: parseAttackAttributes(
              toInt(row[colWAtkAttr1], 0),
              toInt(row[colWAtkAttr2], 253)
            ),
            description: (weaponCaptions.get(id) || '').replace(/\n+/g, ' ').trim(),
          });
        }
        continue;
      }

      if (id < 1000000 || id > 49000000) continue;

      const offset = id % 10000;
      const baseId = id - offset;
      const reinforceTypeId = toInt(row[colWReinforce], 0);
      const attackElementCorrectId = toInt(row[colWAecId], 10000);
      const correctTypes = extractCorrectTypes(row);
      const spEffectIds = extractSpEffects(row);
      const damage = {
        physical: toInt(row[colWDmgPhys], 0),
        magic: toInt(row[colWDmgMag], 0),
        fire: toInt(row[colWDmgFire], 0),
        lightning: toInt(row[colWDmgLight], 0),
        holy: toInt(row[colWDmgHoly], 0),
      };
      const scaling = {
        strength: Math.round(toFloat(row[colWScaleStr], 0)) / 100,
        dexterity: Math.round(toFloat(row[colWScaleDex], 0)) / 100,
        intelligence: Math.round(toFloat(row[colWScaleInt], 0)) / 100,
        faith: Math.round(toFloat(row[colWScaleFai], 0)) / 100,
        arcane: Math.round(toFloat(row[colWScaleArc], 0)) / 100,
      };

      // Base Armament (offset === 0)
      if (offset === 0) {
        const category = ARMAMENT_CATEGORY_BY_WEP_TYPE[wepType];
        if (!category) continue;

        const name = weaponNames.get(id);
        if (!name || seenWeaponNames.has(name)) continue;
        seenWeaponNames.add(name);

        usedReinforceTypeIds.add(reinforceTypeId);
        usedAecIds.add(attackElementCorrectId);

        const gemMountType = toInt(row[colWGemMount], 0);
        const skillId = toInt(row[colWSwordArts], -1);
        const skillInfo = skillById.get(skillId);

        const weapon: WeaponItem = {
          id,
          name,
          category,
          wepType,
          isDualBlade: toInt(row[colWDualBlade], 0) === 1,
          weight: Math.round(toFloat(row[colWWeight], 0) * 10) / 10,
          requirements: {
            strength: toInt(row[colWReqStr], 0),
            dexterity: toInt(row[colWReqDex], 0),
            intelligence: toInt(row[colWReqInt], 0),
            faith: toInt(row[colWReqFai], 0),
            arcane: toInt(row[colWReqArc], 0),
          },
          scaling,
          damage,
          guard: {
            physical: Math.round(toFloat(row[colWGuardPhys], 0) * 10) / 10,
            magic: Math.round(toFloat(row[colWGuardMag], 0) * 10) / 10,
            fire: Math.round(toFloat(row[colWGuardFire], 0) * 10) / 10,
            lightning: Math.round(toFloat(row[colWGuardLight], 0) * 10) / 10,
            holy: Math.round(toFloat(row[colWGuardHoly], 0) * 10) / 10,
            guardBoost: toInt(row[colWGuardBoost], 0),
          },
          critical: 100 + toInt(row[colWThrowRate], 0),
          attackAttributes: parseAttackAttributes(
            toInt(row[colWAtkAttr1], 0),
            toInt(row[colWAtkAttr2], 253)
          ),
          skillName: skillInfo?.name,
          skillFpCost: skillInfo?.fpCost,
          upgradeMaterial: determineUpgradeMaterial(reinforceTypeId, reinforceIds),
          allowAshOfWar: gemMountType === 2,
          reinforceTypeId,
          attackElementCorrectId,
          correctTypes,
          spEffectIds,
          description: (weaponCaptions.get(id) || '').replace(/\n+/g, ' ').trim(),
        };
        weapons.push(weapon);
        weaponsByBaseId.set(id, weapon);
      } else {
        const affinity = AFFINITY_BY_OFFSET[offset];
        if (!affinity) continue;
        usedReinforceTypeIds.add(reinforceTypeId);
        usedAecIds.add(attackElementCorrectId);
        const list = affinitiesByBaseId.get(baseId) ?? [];
        list.push({
          id,
          affinity,
          reinforceTypeId,
          attackElementCorrectId,
          damage,
          scaling,
          correctTypes,
          spEffectIds,
        });
        affinitiesByBaseId.set(baseId, list);
      }
    }

    // Attach affinities & collect used Reinforce, AEC, and StatusEffect rows
    const reinforceParams: Record<number, ReinforceLevelRow> = {};
    const attackElementCorrect: Record<number, AttackElementCorrectRow> = {};
    const statusEffects: Record<number, StatusBuildupValues> = {};

    const collectVariantSpEffects = (
      spEffectIds: [number, number, number] | undefined,
      reinforceTypeId: number,
      maxUpg: number
    ) => {
      for (let u = 0; u <= maxUpg; u++) {
        const rId = reinforceTypeId + u;
        const rRow = allReinforceRows.get(rId);
        if (!rRow) continue;
        reinforceParams[rId] = rRow;
        if (!spEffectIds) continue;
        const candidates = [
          spEffectIds[0] > 0 ? spEffectIds[0] + rRow.spEffectId1 : -1,
          spEffectIds[1] > 0 ? spEffectIds[1] + rRow.spEffectId2 : -1,
          spEffectIds[2] > 0 ? spEffectIds[2] + rRow.spEffectId3 : -1,
        ];
        for (const sid of candidates) {
          if (sid > 0 && allStatusEffects.has(sid)) {
            statusEffects[sid] = allStatusEffects.get(sid)!;
          }
        }
      }
    };

    for (const w of weapons) {
      const maxUpg =
        w.upgradeMaterial === 'Smithing Stone'
          ? 25
          : w.upgradeMaterial === 'Somber Smithing Stone'
            ? 10
            : 0;
      collectVariantSpEffects(w.spEffectIds, w.reinforceTypeId ?? 0, maxUpg);
      if (w.allowAshOfWar) {
        const variants = affinitiesByBaseId.get(w.id);
        if (variants && variants.length > 0) {
          w.affinities = variants;
          for (const v of variants) {
            collectVariantSpEffects(v.spEffectIds, v.reinforceTypeId, maxUpg);
          }
        }
      }
    }

    for (const aecId of usedAecIds) {
      const row = allAecRows.get(aecId);
      if (row) attackElementCorrect[aecId] = row;
    }

    weapons.sort((a, b) => a.name.localeCompare(b.name));
    ammo.sort((a, b) => a.name.localeCompare(b.name));

    // Parse Spells & Quick Items from EquipParamGoods.csv + Magic.csv
    const magicParsed = parseSemicolonCsv(magicCsv);
    const mIdx = (col: string) => magicParsed.headers.indexOf(col);
    const mColId = mIdx('Row ID');
    const mColBehaviorType = mIdx('ezStateBehaviorType');
    const mColMp = mIdx('mp');
    const mColMpCharge = mIdx('mp_charge');
    const mColStamina = mIdx('stamina');
    const mColLoopMp = mIdx('consumeLoopMP_forMenu');
    const mColSlots = mIdx('slotLength');
    const mColReqInt = mIdx('requirementIntellect');
    const mColReqFai = mIdx('requirementFaith');
    const mColReqArc = mIdx('requirementLuck');
    const mColIsEnchant = mIdx('isEnchant');
    const mColIsShieldEnchant = mIdx('isShieldEnchant');
    const mColEnableRiding = mIdx('enableRiding');

    const magicById = new Map<number, string[]>();
    for (const r of magicParsed.rows) {
      const mId = toInt(r[mColId], -1);
      if (mId >= 0) magicById.set(mId, r);
    }

    const goodsParsed = parseSemicolonCsv(goodsCsv);
    const gIdx = (col: string) => goodsParsed.headers.indexOf(col);
    const gColId = gIdx('Row ID');
    const gColSortId = gIdx('sortId');
    const gColSortGroupId = gIdx('sortGroupId');
    const gColGoodsType = gIdx('goodsType');
    const gColConsumeMp = gIdx('consumeMP');
    const gColIsConsume = gIdx('isConsume');
    const gColQuickMatch = gIdx('enable_live');
    const gColDisableOffline = gIdx('disable_offline');

    const SPELL_GOODS_TYPES = new Set([5, 16, 17, 18]);
    const spells: SpellItem[] = [];
    const tools: QuickItem[] = [];
    const seenSpellNames = new Set<string>();
    const seenToolNames = new Set<string>();

    for (const row of goodsParsed.rows) {
      const id = toInt(row[gColId], -1);
      const sortId = toInt(row[gColSortId], 0);
      const sortGroupId = toInt(row[gColSortGroupId], 0);
      const goodsType = toInt(row[gColGoodsType], -1);

      if (id < 0 || sortId < 1 || sortId >= 999999) continue;

      if (SPELL_GOODS_TYPES.has(goodsType)) {
        const magicRow = magicById.get(id);
        if (!magicRow) continue;
        const behaviorType = toInt(magicRow[mColBehaviorType], -1);
        const spellCategory: SpellCategory | null =
          behaviorType === 0 ? 'Sorcery' : behaviorType === 1 ? 'Incantation' : null;
        if (!spellCategory) continue;

        const name = goodsNames.get(id);
        if (!name || seenSpellNames.has(name)) continue;
        seenSpellNames.add(name);

        const fpCost = toInt(magicRow[mColMp], 0);
        const fpCharge = toInt(magicRow[mColMpCharge], 0);
        const loopMp = toInt(magicRow[mColLoopMp], 0);
        const holdAction: SpellItem['holdAction'] =
          loopMp > 0 ? 'Continuous' : fpCharge > 0 ? 'Charge' : 'None';

        spells.push({
          id,
          name,
          category: spellCategory,
          fpCost,
          fpExtra: holdAction === 'Charge' ? Math.max(0, fpCharge - fpCost) : fpCharge,
          spCost: toInt(magicRow[mColStamina], 0),
          slotsUsed: Math.max(1, toInt(magicRow[mColSlots], 1)),
          holdAction,
          isWeaponBuff: toInt(magicRow[mColIsEnchant], 0) === 1,
          isShieldBuff: toInt(magicRow[mColIsShieldEnchant], 0) === 1,
          isHorsebackCastable: toInt(magicRow[mColEnableRiding], 0) === 1,
          requirements: {
            intelligence: toInt(magicRow[mColReqInt], 0),
            faith: toInt(magicRow[mColReqFai], 0),
            arcane: toInt(magicRow[mColReqArc], 0),
          },
          summary: (goodsSummaries.get(id) || '').replace(/\n+/g, ' ').trim(),
          description: (goodsCaptions.get(id) || '').replace(/\n+/g, ' ').trim(),
        });
      } else if (goodsType === 0 && sortGroupId !== 250) {
        // Equippable Quick Items (Normal Items excluding Gestures & Notes)
        const name = goodsNames.get(id);
        if (
          !name ||
          name.startsWith('Note: ') ||
          name === 'Weathered Map' ||
          seenToolNames.has(name)
        ) {
          continue;
        }
        // Filter to equippable pouch/quick-slot consumables & tools (skip pure multiplayer-disabled debug items)
        if (toInt(row[gColQuickMatch], 1) === 0 && toInt(row[gColDisableOffline], 0) === 1) {
          continue;
        }
        seenToolNames.add(name);

        let toolCat = 'Consumable';
        if (name.includes('Flask')) toolCat = 'Flask';
        else if (name.includes('Pot')) toolCat = 'Pot';
        else if (name.includes('Aromatic')) toolCat = 'Aromatic';
        else if (name.includes('Grease')) toolCat = 'Grease';
        else if (name.includes('Boluses')) toolCat = 'Boluses';
        else if (sortGroupId === 100) toolCat = 'Rune';
        else if (sortGroupId === 120) toolCat = 'Multiplayer';

        tools.push({
          id,
          name,
          category: toolCat,
          fpCost: Math.max(0, toInt(row[gColConsumeMp], 0)),
          isConsumed: toInt(row[gColIsConsume], 0) === 1,
          summary: (goodsSummaries.get(id) || '').replace(/\n+/g, ' ').trim(),
          description: (goodsCaptions.get(id) || '').replace(/\n+/g, ' ').trim(),
        });
      }
    }

    spells.sort((a, b) => a.name.localeCompare(b.name));
    tools.sort((a, b) => a.name.localeCompare(b.name));

    // Parse Armor from EquipParamProtector.csv
    const protParsed = parseSemicolonCsv(protectorCsv);
    const pIdx = (col: string) => protParsed.headers.indexOf(col);
    const colPRowId = pIdx('Row ID');
    const colPCat = pIdx('protectorCategory');
    const colPWeight = pIdx('weight');
    const colPNeutral = pIdx('neutralDamageCutRate');
    const colPBlow = pIdx('blowDamageCutRate');
    const colPSlash = pIdx('slashDamageCutRate');
    const colPThrust = pIdx('thrustDamageCutRate');
    const colPMagic = pIdx('magicDamageCutRate');
    const colPFire = pIdx('fireDamageCutRate');
    const colPThunder = pIdx('thunderDamageCutRate');
    const colPDark = pIdx('darkDamageCutRate');
    const colPImmunity = pIdx('resistDisease');
    const colPRobust = pIdx('resistBlood');
    const colPFocus = pIdx('resistMadness');
    const colPVitality = pIdx('resistCurse');
    const colPPoise = pIdx('toughnessCorrectRate');

    const armor: ArmorItem[] = [];
    const seenArmorNames = new Set<string>();
    const parseAbs = (cutRate: number) => Math.round((1 - cutRate) * 1000) / 10;

    for (const row of protParsed.rows) {
      const id = toInt(row[colPRowId], -1);
      if (id < 40000) continue;
      const cat = ARMOR_CATEGORY_BY_PROTECTOR_CAT[toInt(row[colPCat], -1)];
      if (!cat) continue;
      const name = protectorNames.get(id);
      if (!name || seenArmorNames.has(name)) continue;
      seenArmorNames.add(name);

      armor.push({
        id,
        name,
        category: cat,
        weight: Math.round(toFloat(row[colPWeight], 0) * 10) / 10,
        absorptions: {
          physical: parseAbs(toFloat(row[colPNeutral], 1)),
          strike: parseAbs(toFloat(row[colPBlow], 1)),
          slash: parseAbs(toFloat(row[colPSlash], 1)),
          pierce: parseAbs(toFloat(row[colPThrust], 1)),
          magic: parseAbs(toFloat(row[colPMagic], 1)),
          fire: parseAbs(toFloat(row[colPFire], 1)),
          lightning: parseAbs(toFloat(row[colPThunder], 1)),
          holy: parseAbs(toFloat(row[colPDark], 1)),
        },
        resistances: {
          immunity: toInt(row[colPImmunity], 0),
          robustness: toInt(row[colPRobust], 0),
          focus: toInt(row[colPFocus], 0),
          vitality: toInt(row[colPVitality], 0),
          poise: Math.round(toFloat(row[colPPoise], 0) * 1000),
        },
        description: (protectorCaptions.get(id) || '').replace(/\n+/g, ' ').trim(),
      });
    }

    armor.sort((a, b) => a.name.localeCompare(b.name));

    // Parse Talismans from EquipParamAccessory.csv
    const accParsed = parseSemicolonCsv(accessoryCsv);
    const aIdx = (col: string) => accParsed.headers.indexOf(col);
    const colARowId = aIdx('Row ID');
    const colAWeight = aIdx('weight');
    const colAGroup = aIdx('accessoryGroup');

    const talismans: TalismanItem[] = [];
    const seenTalismanNames = new Set<string>();

    for (const row of accParsed.rows) {
      const id = toInt(row[colARowId], -1);
      if (id < 1000 || id >= 999999) continue;
      const name = accessoryNames.get(id);
      if (!name || seenTalismanNames.has(name)) continue;
      seenTalismanNames.add(name);

      talismans.push({
        id,
        name,
        weight: Math.round(toFloat(row[colAWeight], 0) * 10) / 10,
        conflictGroup: toInt(row[colAGroup], -1),
        summary: (accessorySummaries.get(id) || '').replace(/\n+/g, ' ').trim(),
        description: (accessoryCaptions.get(id) || '').replace(/\n+/g, ' ').trim(),
      });
    }

    talismans.sort((a, b) => a.name.localeCompare(b.name));

    // Parse CalcCorrectGraph.csv player stat curves
    const calcGraphs: Record<number, CalcCorrectGraphRow> = {};
    if (calcGraphCsv) {
      const cgParsed = parseSemicolonCsv(calcGraphCsv);
      const cgIdx = (col: string) => cgParsed.headers.indexOf(col);
      const colCgId = cgIdx('Row ID');
      const colCgName = cgIdx('Row Name');
      for (const row of cgParsed.rows) {
        const id = toInt(row[colCgId], -1);
        if (id < 0) continue;
        calcGraphs[id] = {
          id,
          name: (row[colCgName] || '').trim(),
          stageMaxVal: [
            toFloat(row[cgIdx('stageMaxVal0')]),
            toFloat(row[cgIdx('stageMaxVal1')]),
            toFloat(row[cgIdx('stageMaxVal2')]),
            toFloat(row[cgIdx('stageMaxVal3')]),
            toFloat(row[cgIdx('stageMaxVal4')]),
          ],
          stageMaxGrowVal: [
            toFloat(row[cgIdx('stageMaxGrowVal0')]),
            toFloat(row[cgIdx('stageMaxGrowVal1')]),
            toFloat(row[cgIdx('stageMaxGrowVal2')]),
            toFloat(row[cgIdx('stageMaxGrowVal3')]),
            toFloat(row[cgIdx('stageMaxGrowVal4')]),
          ],
          adjPtMaxGrowVal: [
            toFloat(row[cgIdx('adjPt_maxGrowVal0')], 1),
            toFloat(row[cgIdx('adjPt_maxGrowVal1')], 1),
            toFloat(row[cgIdx('adjPt_maxGrowVal2')], 1),
            toFloat(row[cgIdx('adjPt_maxGrowVal3')], 1),
            toFloat(row[cgIdx('adjPt_maxGrowVal4')], 1),
          ],
        };
      }
    }

    const iconMaps = await fetchFanApiIcons(forceRefresh);

    for (const w of weapons) {
      w.image = resolveFanApiIcon(w.name, iconMaps.weapons, iconMaps.all);
    }
    for (const s of spells) {
      s.image = resolveFanApiIcon(s.name, iconMaps.spells, iconMaps.all);
    }
    for (const a of armor) {
      a.image = resolveFanApiIcon(a.name, iconMaps.armor, iconMaps.all);
    }
    for (const t of talismans) {
      t.image = resolveFanApiIcon(t.name, iconMaps.talismans, iconMaps.all);
    }
    for (const am of ammo) {
      am.image = resolveFanApiIcon(am.name, iconMaps.ammo, iconMaps.all);
    }
    for (const tool of tools) {
      tool.image = resolveFanApiIcon(tool.name, iconMaps.tools, iconMaps.all);
    }

    const payload: CachedErdbPayload = {
      sourceRepo: ERDB_REPO_URL,
      sourceZipUrl: ERDB_GAMEDATA_URL,
      regulationVersion: '1.10.0',
      fetchedAt: new Date().toISOString(),
      weapons,
      spells,
      armor,
      talismans,
      ammo,
      tools,
      calcGraphs,
      reinforceParams,
      attackElementCorrect,
      statusEffects,
    };

    try {
      fs.mkdirSync(CACHE_DIR, { recursive: true });
      fs.writeFileSync(CACHE_FILE, JSON.stringify(payload), 'utf-8');
    } catch {
      // Cache write failure is non-fatal
    }

    memoryCache = payload;
    return payload;
  })();

  try {
    return await inflightFetch;
  } finally {
    inflightFetch = null;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/erdb/status', async (_req, res) => {
    try {
      const payload = await fetchAndParseErdbData(false);
      res.json({
        ok: true,
        sourceRepo: payload.sourceRepo,
        regulationVersion: payload.regulationVersion,
        weaponCount: payload.weapons.length,
        spellCount: payload.spells.length,
        armorCount: payload.armor.length,
        talismanCount: payload.talismans.length,
        ammoCount: payload.ammo.length,
        toolCount: payload.tools.length,
        fetchedAt: payload.fetchedAt,
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        sourceRepo: ERDB_REPO_URL,
        error: err instanceof Error ? err.message : 'Unable to reach ERDB repository.',
      });
    }
  });

  app.get('/api/erdb/catalog', async (req, res) => {
    try {
      const refresh = req.query.refresh === '1';
      const payload = await fetchAndParseErdbData(refresh);
      res.json({
        ok: true,
        sourceRepo: payload.sourceRepo,
        regulationVersion: payload.regulationVersion,
        fetchedAt: payload.fetchedAt,
        weapons: payload.weapons,
        spells: payload.spells,
        armor: payload.armor,
        talismans: payload.talismans,
        ammo: payload.ammo,
        tools: payload.tools,
        calcGraphs: payload.calcGraphs,
        reinforceParams: payload.reinforceParams,
        attackElementCorrect: payload.attackElementCorrect,
        statusEffects: payload.statusEffects,
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        sourceRepo: ERDB_REPO_URL,
        error: err instanceof Error ? err.message : 'Failed to fetch ERDB catalog.',
      });
    }
  });

  app.get('/api/erdb/weapons', async (req, res) => {
    try {
      const refresh = req.query.refresh === '1';
      const payload = await fetchAndParseErdbData(refresh);
      const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
      const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';

      let results = payload.weapons;
      if (category && category !== 'All') {
        results = results.filter((w) => w.category === category);
      }
      if (q) {
        results = results.filter(
          (w) =>
            w.name.toLowerCase().includes(q) ||
            w.category.toLowerCase().includes(q)
        );
      }

      const categories = Array.from(new Set(payload.weapons.map((w) => w.category))).sort();

      res.json({
        ok: true,
        sourceRepo: payload.sourceRepo,
        regulationVersion: payload.regulationVersion,
        fetchedAt: payload.fetchedAt,
        totalCount: payload.weapons.length,
        categories,
        weapons: results,
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        sourceRepo: ERDB_REPO_URL,
        error: err instanceof Error ? err.message : 'Failed to fetch weapon data from ERDB.',
        weapons: [],
      });
    }
  });

  app.get('/api/erdb/spells', async (req, res) => {
    try {
      const refresh = req.query.refresh === '1';
      const payload = await fetchAndParseErdbData(refresh);
      const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
      const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';

      let results = payload.spells;
      if (category && category !== 'All') {
        results = results.filter((s) => s.category === category);
      }
      if (q) {
        results = results.filter(
          (s) =>
            s.name.toLowerCase().includes(q) ||
            s.category.toLowerCase().includes(q) ||
            s.summary.toLowerCase().includes(q)
        );
      }

      res.json({
        ok: true,
        sourceRepo: payload.sourceRepo,
        regulationVersion: payload.regulationVersion,
        fetchedAt: payload.fetchedAt,
        totalCount: payload.spells.length,
        categories: ['Sorcery', 'Incantation'],
        spells: results,
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        sourceRepo: ERDB_REPO_URL,
        error: err instanceof Error ? err.message : 'Failed to fetch spell data from ERDB.',
        spells: [],
      });
    }
  });

  app.get('/api/erdb/armor', async (req, res) => {
    try {
      const payload = await fetchAndParseErdbData(req.query.refresh === '1');
      res.json({ ok: true, armor: payload.armor });
    } catch (err) {
      res.status(502).json({ ok: false, armor: [], error: String(err) });
    }
  });

  app.get('/api/erdb/talismans', async (req, res) => {
    try {
      const payload = await fetchAndParseErdbData(req.query.refresh === '1');
      res.json({ ok: true, talismans: payload.talismans });
    } catch (err) {
      res.status(502).json({ ok: false, talismans: [], error: String(err) });
    }
  });

  app.get('/api/erdb/ammo', async (req, res) => {
    try {
      const payload = await fetchAndParseErdbData(req.query.refresh === '1');
      res.json({ ok: true, ammo: payload.ammo });
    } catch (err) {
      res.status(502).json({ ok: false, ammo: [], error: String(err) });
    }
  });

  app.get('/api/erdb/tools', async (req, res) => {
    try {
      const payload = await fetchAndParseErdbData(req.query.refresh === '1');
      res.json({ ok: true, tools: payload.tools });
    } catch (err) {
      res.status(502).json({ ok: false, tools: [], error: String(err) });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Tarnished Ledger server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
