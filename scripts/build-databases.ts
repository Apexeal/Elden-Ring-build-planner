import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';

const ROOT = process.cwd();
const EXT = path.join(ROOT, '.cache/ext');
const PUBLIC_DATA = path.join(ROOT, 'public/data');

function decodeXmlEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function parseCompassTsArray<T = any>(filePath: string): T[] {
  const txt = fs.readFileSync(filePath, 'utf8');
  const jp = txt.indexOf('JSON.parse(');
  if (jp !== -1) {
    const start = txt.indexOf('"', jp);
    const end = txt.indexOf('")', start);
    return JSON.parse(JSON.parse(txt.slice(start, end + 1)));
  }
  const eqIdx = txt.indexOf('= [');
  if (eqIdx === -1) throw new Error(`Cannot find array in ${filePath}`);
  const arrEnd = txt.indexOf('];', eqIdx);
  if (arrEnd === -1) throw new Error(`Cannot find closing ]; in ${filePath}`);
  const cleaned = txt.slice(eqIdx + 2, arrEnd + 1).replace(/,\s*([}\]])/g, '$1');
  return JSON.parse(cleaned);
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normalizeName(input: string): string {
  return input
    .toLowerCase()
    .replace(/\[boss\]/g, '')
    .replace(/\(.*?\)/g, '')
    .replace(/['’.,:;-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseNum(v: string | undefined): number | null {
  if (v === undefined || v === null) return null;
  const trimmed = String(v).trim().replace(/,/g, '');
  if (!trimmed || trimmed === '-' || /^immune$/i.test(trimmed)) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

function isImmuneCell(v: string | undefined): boolean {
  if (!v) return false;
  return /immune/i.test(String(v).trim());
}

interface XlsxEnemyRow {
  location: string;
  name: string;
  npcId: string;
  hp: number;
  isDlc: boolean;
  defense: number;
  defenseAll: Record<string, number>;
  negations: {
    standard: number;
    slash: number;
    strike: number;
    pierce: number;
    magic: number;
    fire: number;
    lightning: number;
    holy: number;
  };
  statusResistances: {
    poison: number | 'Immune' | null;
    scarletRot: number | 'Immune' | null;
    blood: number | 'Immune' | null;
    frost: number | 'Immune' | null;
    sleep: number | 'Immune' | null;
    madness: number | 'Immune' | null;
    deathBlight: number | 'Immune' | null;
  };
  poise: number | null;
  isBossTag: boolean;
}

async function parsePveSheetNg(xlsxPath: string): Promise<XlsxEnemyRow[]> {
  const zip = await JSZip.loadAsync(fs.readFileSync(xlsxPath));
  const sharedStrXml = await zip.file('xl/sharedStrings.xml')!.async('string');
  const strings = [...sharedStrXml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
    decodeXmlEntities(
      [...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('')
    )
  );
  const ngXml = await zip.file('xl/worksheets/sheet1.xml')!.async('string');
  const rows: XlsxEnemyRow[] = [];

  // Proper XML cell tokenizer that handles self-closing <c .../> cells.
  const rowRe = /<row[^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g;
  const cellRe = /<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;

  let rm: RegExpExecArray | null;
  while ((rm = rowRe.exec(ngXml)) !== null) {
    const rowNum = Number(rm[1]);
    if (rowNum <= 2) continue;

    const map: Record<string, string> = {};
    let cm: RegExpExecArray | null;
    cellRe.lastIndex = 0;
    while ((cm = cellRe.exec(rm[2])) !== null) {
      const attrs = cm[1];
      const inner = cm[2] || '';
      const colMatch = attrs.match(/r="([A-Z]+)\d+"/);
      if (!colMatch) continue;
      const vMatch = inner.match(/<v>([\s\S]*?)<\/v>/);
      if (!vMatch) continue;
      const tMatch = attrs.match(/t="([^"]+)"/);
      map[colMatch[1]] =
        tMatch && tMatch[1] === 's' ? (strings[Number(vMatch[1])] ?? '') : decodeXmlEntities(vMatch[1]);
    }

    const location = (map.A || '').trim();
    const name = (map.B || '').trim();
    const hp = parseNum(map.G);
    if (!name || hp === null || hp <= 0) continue;

    const defPhys = parseNum(map.J);
    const negPhys = parseNum(map.S);
    if (defPhys === null || negPhys === null) continue;

    const parseStatus = (v: string | undefined): number | 'Immune' | null => {
      if (isImmuneCell(v)) return 'Immune';
      const n = parseNum(v);
      return n !== null ? Math.round(n) : null;
    };

    const poiseRaw = parseNum(map.AS) ?? parseNum(map.AP);
    rows.push({
      location,
      name,
      npcId: map.C ? String(Math.round(Number(map.C))) : '',
      hp: Math.round(hp),
      isDlc: /\[DLC\]/i.test(location),
      defense: Math.round(defPhys),
      defenseAll: {
        standard: Math.round(defPhys),
        strike: Math.round(parseNum(map.K) ?? defPhys),
        slash: Math.round(parseNum(map.L) ?? defPhys),
        pierce: Math.round(parseNum(map.M) ?? defPhys),
        magic: Math.round(parseNum(map.N) ?? defPhys),
        fire: Math.round(parseNum(map.O) ?? defPhys),
        lightning: Math.round(parseNum(map.P) ?? defPhys),
        holy: Math.round(parseNum(map.Q) ?? defPhys),
      },
      negations: {
        standard: Number((parseNum(map.S) ?? 0).toFixed(1)),
        strike: Number((parseNum(map.T) ?? 0).toFixed(1)),
        slash: Number((parseNum(map.U) ?? 0).toFixed(1)),
        pierce: Number((parseNum(map.V) ?? 0).toFixed(1)),
        magic: Number((parseNum(map.W) ?? 0).toFixed(1)),
        fire: Number((parseNum(map.X) ?? 0).toFixed(1)),
        lightning: Number((parseNum(map.Y) ?? 0).toFixed(1)),
        holy: Number((parseNum(map.Z) ?? 0).toFixed(1)),
      },
      statusResistances: {
        poison: parseStatus(map.AB),
        scarletRot: parseStatus(map.AC),
        blood: parseStatus(map.AD),
        frost: parseStatus(map.AE),
        sleep: parseStatus(map.AF),
        madness: parseStatus(map.AG),
        deathBlight: parseStatus(map.AH),
      },
      poise: poiseRaw !== null ? Math.round(poiseRaw) : null,
      isBossTag: /\[Boss\]/i.test(name),
    });
  }
  return rows;
}

const REGION_NORMALIZE: Record<string, string> = {
  'Limgrave': 'Limgrave',
  'Weeping Peninsula': 'Weeping Peninsula',
  'Stormhill': 'Limgrave',
  'Stormveil Castle': 'Limgrave',
  'Liurnia': 'Liurnia of the Lakes',
  'Liurnia of the Lakes': 'Liurnia of the Lakes',
  'Academy of Raya Lucaria': 'Liurnia of the Lakes',
  'Bellum Highway': 'Liurnia of the Lakes',
  'Moonlight Altar': 'Liurnia of the Lakes',
  'Caelid': 'Caelid',
  'Greyoll\'s Dragonbarrow': 'Dragonbarrow',
  'Dragonbarrow': 'Dragonbarrow',
  'Altus Plateau': 'Altus Plateau',
  'Mt. Gelmir': 'Mt. Gelmir',
  'Volcano Manor': 'Mt. Gelmir',
  'Capital Outskirts': 'Capital Outskirts',
  'Leyndell, Royal Capital': 'Leyndell, Royal Capital',
  'Leyndell, Ashen Capital': 'Leyndell, Ashen Capital',
  'Subterranean Shunning-Grounds': 'Leyndell, Royal Capital',
  'Forbidden Lands': 'Forbidden Lands',
  'Mountaintops of the Giants': 'Mountaintops of the Giants',
  'Flame Peak': 'Mountaintops of the Giants',
  'Consecrated Snowfield': 'Consecrated Snowfield',
  'Miquella\'s Haligtree': "Miquella's Haligtree",
  'Elphael, Brace of the Haligtree': "Miquella's Haligtree",
  'Crumbling Farum Azula': 'Crumbling Farum Azula',
  'Siofra River': 'Siofra River',
  'Nokron, Eternal City': 'Nokron, Eternal City',
  'Ainsel River': 'Ainsel River',
  'Nokstella, Eternal City': 'Ainsel River',
  'Lake of Rot': 'Lake of Rot',
  'Deeproot Depths': 'Deeproot Depths',
  'Mohgwyn Palace': 'Mohgwyn Palace',
  'Gravesite Plain': 'Gravesite Plain (DLC)',
  'Belurat, Tower Settlement': 'Gravesite Plain (DLC)',
  'Castle Ensis': 'Gravesite Plain (DLC)',
  'Scadu Altus': 'Scadu Altus (DLC)',
  'Shadow Keep': 'Scadu Altus (DLC)',
  'Scaduview': 'Scaduview (DLC)',
  'Cerulean Coast': 'Cerulean Coast (DLC)',
  'Charo\'s Hidden Grave': 'Charo\'s Hidden Grave (DLC)',
  'Jagged Peak': 'Jagged Peak (DLC)',
  'Abyssal Woods': 'Abyssal Woods (DLC)',
  'Ancient Ruins of Rauh': 'Ancient Ruins of Rauh (DLC)',
  'Rauh Base': 'Ancient Ruins of Rauh (DLC)',
  'Enir-Ilim': 'Enir-Ilim (DLC)',
  'Finger Ruins of Miyr': 'Scadu Altus (DLC)',
  'Stone Coffin Fissure': 'Cerulean Coast (DLC)',
  'Hinterland': 'Scaduview (DLC)',
  'Foot of the Jagged Peak': 'Jagged Peak (DLC)',
  'Midra\'s Manse': 'Abyssal Woods (DLC)',
};

function cleanRegionName(raw: string, isDlc: boolean): string {
  const trimmed = raw.replace(/^\[DLC\]\s*/i, '').trim();
  if (REGION_NORMALIZE[trimmed]) return REGION_NORMALIZE[trimmed];
  for (const [k, v] of Object.entries(REGION_NORMALIZE)) {
    if (trimmed.toLowerCase().includes(k.toLowerCase())) return v;
  }
  if (isDlc && !/\(DLC\)/i.test(trimmed)) return `${trimmed} (DLC)`;
  return trimmed;
}

// Compass boss-meta flag tables (verified from apps/web/src/lib/boss-meta.ts)
const BOSS_REWARD_GOOD_BY_FLAG = new Map<number, number>([
  [10000800, 2950],
  [11000800, 2952],
  [11050800, 2957],
  [12030850, 2960],
  [12040800, 2964],
  [12050800, 2955],
  [12090800, 2962],
  [13000800, 2956],
  [13000830, 2958],
  [14000800, 2959],
  [15000800, 2954],
  [16000800, 2953],
  [19000800, 2963],
  [1052520800, 2961],
  [1252380800, 2951],
  [20000800, 2002905],
  [20010800, 2002907],
  [20020800, 2002902],
  [21010800, 2002901],
  [22000800, 2002910],
  [25000800, 2002909],
  [28000800, 2002908],
  [2044450800, 2002904],
  [2048440800, 2002903],
  [2049480800, 2002900],
  [2054390800, 2008011],
]);

const DEMIGOD_FLAGS = new Set([
  10000800, 11000800, 11050800, 12050800, 16000800, 15000800, 1252380800, 21010800, 20010800,
]);
const SHARDBEARER_FLAGS = new Set([
  10000800, 1252380800, 16000800, 11000800, 12050800, 15000800, 14000800,
]);

const REQUIRED_FLAGS = new Set([
  11000800, // Morgott
  1052520800, // Fire Giant
  13000800, // Maliketh
  11050800, // Godfrey / Hoarah Loux
  19000800, // Radagon / Elden Beast
  11000850, // Godfrey (Golden Shade)
  11050850, // Sir Gideon Ofnir
  13000850, // Godskin Duo
  12050800, // Mohg (optional individually, required for DLC access)
]);

function deriveCategory(flagId: number, mapId: string): string {
  if (flagId === 19000800) return 'Final Boss';
  if (SHARDBEARER_FLAGS.has(flagId)) return 'Shardbearer';
  if (DEMIGOD_FLAGS.has(flagId)) return 'Demigod';
  if (BOSS_REWARD_GOOD_BY_FLAG.has(flagId)) return 'Legend';
  const area = Number(/^m(\d+)_/.exec(mapId)?.[1] ?? -1);
  if (area === 60 || area === 61) return 'Field Boss';
  if ([30, 31, 32, 34, 39, 40, 41, 43].includes(area)) return 'Dungeon Boss';
  return 'Great Enemy';
}

function buildRegionBlockLookup(regions: any[]): Map<string, string> {
  const byBlock = new Map<string, Array<{ name: string; area: string | null }>>();
  for (const r of regions) {
    const area = Math.floor(r.id / 100000);
    const block = Math.floor((r.id % 100000) / 1000);
    const key = `${area}_${block}`;
    const arr = byBlock.get(key) || [];
    arr.push({ name: r.name, area: r.area });
    byBlock.set(key, arr);
  }
  const out = new Map<string, string>();
  for (const [key, list] of byBlock) {
    const names = new Set(list.map((x) => x.name).filter(Boolean));
    if (names.size === 1) {
      out.set(key, list[0].name);
      continue;
    }
    const counts = new Map<string, number>();
    for (const x of list) {
      if (x.area) counts.set(x.area, (counts.get(x.area) || 0) + 1);
    }
    let best = list[0]?.area || list[0]?.name || '';
    let bestN = 0;
    for (const [k, n] of counts) {
      if (n > bestN) {
        best = k;
        bestN = n;
      }
    }
    if (best) out.set(key, best);
  }
  return out;
}

function mapIdToBlockLabel(mapId: string, blockMap: Map<string, string>): string {
  const m = /^m(\d+)_(\d+)_/.exec(mapId);
  if (!m) return 'The Lands Between';
  const key = `${Number(m[1])}_${Number(m[2])}`;
  return blockMap.get(key) || `Region ${mapId}`;
}

function deriveStatusArrays(sr: XlsxEnemyRow['statusResistances']) {
  const labels: Record<keyof XlsxEnemyRow['statusResistances'], string> = {
    poison: 'Poison',
    scarletRot: 'Scarlet Rot',
    blood: 'Hemorrhage (Bleed)',
    frost: 'Frostbite',
    sleep: 'Sleep',
    madness: 'Madness',
    deathBlight: 'Death Blight',
  };
  const immunities: string[] = [];
  const lowRes: string[] = [];
  const highRes: string[] = [];

  for (const [k, label] of Object.entries(labels) as Array<[keyof typeof labels, string]>) {
    const val = sr[k];
    if (val === 'Immune') {
      immunities.push(label);
    } else if (typeof val === 'number') {
      if (val >= 700) {
        highRes.push(`${label} (${val})`);
      } else if (val <= 350 && k !== 'deathBlight') {
        lowRes.push(label);
      }
    }
  }
  return { immunities, lowRes, highRes };
}

function deriveElementalLists(neg: XlsxEnemyRow['negations']) {
  const labels: Record<keyof XlsxEnemyRow['negations'], string> = {
    standard: 'Standard',
    slash: 'Slash',
    strike: 'Strike',
    pierce: 'Pierce',
    magic: 'Magic',
    fire: 'Fire',
    lightning: 'Lightning',
    holy: 'Holy',
  };
  const weaknesses: string[] = [];
  const resistances: string[] = [];
  for (const [k, label] of Object.entries(labels) as Array<[keyof typeof labels, string]>) {
    const v = neg[k];
    if (v <= -10) weaknesses.push(`${label} (${v}%)`);
    else if (v >= 40) resistances.push(`${label} (${v}%)`);
  }
  return { weaknesses, resistances };
}

function matchXlsxBoss(
  bossName: string,
  subLocation: string,
  region: string,
  isDlc: boolean,
  xlsxBossRows: XlsxEnemyRow[],
  xlsxAllRows: XlsxEnemyRow[]
): XlsxEnemyRow | null {
  const normBoss = normalizeName(bossName);
  const normLoc = normalizeName(subLocation);
  const normReg = normalizeName(region.replace(/\(DLC\)/i, ''));

  const scoreRow = (row: XlsxEnemyRow): number => {
    const rn = normalizeName(row.name);
    const rl = normalizeName(row.location);
    let score = 0;

    if (row.isDlc !== isDlc) score -= 25;
    if (row.isBossTag) score += 15;

    if (rn === normBoss) score += 60;
    else if (rn.includes(normBoss) || normBoss.includes(rn)) score += 35;
    else {
      const bTokens = normBoss.split(' ').filter((t) => t.length > 2);
      const rTokens = new Set(rn.split(' ').filter((t) => t.length > 2));
      if (bTokens.length > 0) {
        const hit = bTokens.filter((t) => rTokens.has(t)).length;
        if (hit / bTokens.length < 0.65) return -999;
        score += Math.round((hit / bTokens.length) * 30);
      } else {
        return -999;
      }
    }

    if (normLoc && rl) {
      if (rl.includes(normLoc) || normLoc.includes(rl)) score += 30;
      else {
        const lTokens = normLoc.split(' ').filter((t) => t.length > 3);
        const hits = lTokens.filter((t) => rl.includes(t)).length;
        score += hits * 8;
      }
    }
    if (normReg && rl.includes(normReg)) score += 12;

    return score;
  };

  let best: XlsxEnemyRow | null = null;
  let bestScore = 30;

  for (const r of xlsxBossRows) {
    const s = scoreRow(r);
    if (s > bestScore) {
      bestScore = s;
      best = r;
    }
  }
  if (!best) {
    for (const r of xlsxAllRows) {
      const s = scoreRow(r);
      if (s > bestScore + 15) {
        bestScore = s;
        best = r;
      }
    }
  }
  return best;
}

function findJwofsEntry(bossName: string, jwofs: Record<string, any>): any | null {
  const norm = normalizeName(bossName);
  if (jwofs[bossName]) return jwofs[bossName];
  for (const [k, v] of Object.entries(jwofs)) {
    const nk = normalizeName(k);
    if (nk === norm || nk.startsWith(norm) || norm.startsWith(nk)) {
      return v;
    }
  }
  return null;
}

function findExistingBossMatch(
  compassBoss: any,
  existingById: Map<string, any>,
  existingList: any[],
  matchedExistingIds: Set<string>
): any | null {
  const normName = normalizeName(compassBoss.name);
  const flag = compassBoss.defeatFlagId;

  // Explicit high-confidence mappings for multi-encounter / alternate-name bosses
  const explicitFlagToExisting: Record<number, string> = {
    10000800: 'godrick-the-grafted',
    10000850: 'margit-the-fell-omen',
    14000800: 'rennala-queen-of-the-full-moon',
    1252380800: 'starscourge-radahn',
    16000800: 'rykard-lord-of-blasphemy',
    11000800: 'morgott-the-omen-king',
    12050800: 'mohg-lord-of-blood',
    15000800: 'malenia-blade-of-miquella',
    11050800: 'godfrey-first-elden-lord',
    13000800: 'maliketh-the-black-blade',
    13000830: 'dragonlord-placidusax',
    12040800: 'astel-naturalborn-of-the-void',
    12030850: 'lichdragon-fortissax',
    12090800: 'regal-ancestor-spirit',
    1052520800: 'fire-giant',
    11000850: 'godfrey-golden-shade',
    11050850: 'sir-gideon-ofnir',
    13000850: 'godskin-duo',
    14000850: 'red-wolf-of-radagon',
    1042360800: 'tree-sentinel-limgrave',
    32070800: 'magma-wyrm-gael-tunnel',
    35000800: 'mohg-the-omen',
    16000850: 'godskin-noble-volcano-manor',
    15000850: 'loretta-knight-of-the-haligtree',
    1035450800: 'royal-knight-loretta',
    1049430800: 'black-blade-kindred',
    1051520800: 'black-blade-kindred',
  };

  const mappedId = explicitFlagToExisting[flag];
  if (mappedId && existingById.has(mappedId)) {
    matchedExistingIds.add(mappedId);
    return existingById.get(mappedId);
  }

  for (const ex of existingList) {
    if (matchedExistingIds.has(ex.id)) continue;
    if (normalizeName(ex.name) === normName) {
      matchedExistingIds.add(ex.id);
      return ex;
    }
  }
  return null;
}

// Explicit verified mapping for the 2 Bell Bearings present in goods.ts but absent from placements.ts
const MANUAL_MATERIAL_PLACEMENTS: Record<
  string,
  Array<{
    mapId: string;
    region: string;
    subLocation: string;
    isDlc: boolean;
    source: 'boss' | 'map' | 'event';
    quantity: number;
    chance: number;
    note: string;
    coords3d: null;
  }>
> = {
  "Somberstone Miner's Bell Bearing [1]": [
    {
      mapId: 'm32_08_00_00',
      region: 'Caelid',
      subLocation: 'Sellia Crystal Tunnel',
      isDlc: false,
      source: 'boss',
      quantity: 1,
      chance: 1,
      note: 'Dropped by the Fallingstar Beast boss at the end of Sellia Crystal Tunnel. Unlocks Somber Smithing Stones [1] and [2] at the Twin Maiden Husks.',
      coords3d: null,
    },
  ],
  "Glovewort Picker's Bell Bearing [2]": [
    {
      mapId: 'm30_18_00_00',
      region: 'Mountaintops of the Giants',
      subLocation: "Giants' Mountaintop Catacombs",
      isDlc: false,
      source: 'boss',
      quantity: 1,
      chance: 1,
      note: "Dropped by the Ulcerated Tree Spirit boss in Giants' Mountaintop Catacombs. Unlocks Grave Gloveworts [4], [5], and [6] at the Twin Maiden Husks.",
      coords3d: null,
    },
  ],
};

function classifyMaterial(name: string): {
  category:
    | 'smithing_stone'
    | 'somber_stone'
    | 'miner_bell_bearing'
    | 'glovewort_bell_bearing'
    | 'other_bell_bearing';
  tier: number | null;
} {
  if (/^Ancient Dragon Smithing Stone$/i.test(name)) {
    return { category: 'smithing_stone', tier: 9 };
  }
  const sm = /^Smithing Stone \[(\d+)\]$/i.exec(name);
  if (sm) return { category: 'smithing_stone', tier: Number(sm[1]) };

  if (/^Somber Ancient Dragon Smithing Stone$/i.test(name)) {
    return { category: 'somber_stone', tier: 10 };
  }
  const som = /^Somber Smithing Stone \[(\d+)\]$/i.exec(name);
  if (som) return { category: 'somber_stone', tier: Number(som[1]) };

  const mm = /^(Smithing-Stone|Somberstone) Miner's Bell Bearing \[(\d+)\]$/i.exec(name);
  if (mm) return { category: 'miner_bell_bearing', tier: Number(mm[2]) };

  const gm = /^(Ghost-)?Glovewort Picker's Bell Bearing \[(\d+)\]$/i.exec(name);
  if (gm) return { category: 'glovewort_bell_bearing', tier: Number(gm[2]) };

  return { category: 'other_bell_bearing', tier: null };
}

function getBellBearingUnlockNote(name: string): string | null {
  const map: Record<string, string> = {
    "Smithing-Stone Miner's Bell Bearing [1]": 'Unlocks Smithing Stone [1] and [2] at the Twin Maiden Husks.',
    "Smithing-Stone Miner's Bell Bearing [2]": 'Unlocks Smithing Stone [3] and [4] at the Twin Maiden Husks.',
    "Smithing-Stone Miner's Bell Bearing [3]": 'Unlocks Smithing Stone [5] and [6] at the Twin Maiden Husks.',
    "Smithing-Stone Miner's Bell Bearing [4]": 'Unlocks Smithing Stone [7] and [8] at the Twin Maiden Husks.',
    "Somberstone Miner's Bell Bearing [1]": 'Unlocks Somber Smithing Stone [1] and [2] at the Twin Maiden Husks.',
    "Somberstone Miner's Bell Bearing [2]": 'Unlocks Somber Smithing Stone [3] and [4] at the Twin Maiden Husks.',
    "Somberstone Miner's Bell Bearing [3]": 'Unlocks Somber Smithing Stone [5] and [6] at the Twin Maiden Husks.',
    "Somberstone Miner's Bell Bearing [4]": 'Unlocks Somber Smithing Stone [7] and [8] at the Twin Maiden Husks.',
    "Somberstone Miner's Bell Bearing [5]": 'Unlocks Somber Smithing Stone [9] at the Twin Maiden Husks.',
    "Glovewort Picker's Bell Bearing [1]": 'Unlocks Grave Glovewort [1], [2], and [3] at the Twin Maiden Husks.',
    "Glovewort Picker's Bell Bearing [2]": 'Unlocks Grave Glovewort [4], [5], and [6] at the Twin Maiden Husks.',
    "Glovewort Picker's Bell Bearing [3]": 'Unlocks Grave Glovewort [7], [8], and [9] at the Twin Maiden Husks.',
    "Ghost-Glovewort Picker's Bell Bearing [1]": 'Unlocks Ghost Glovewort [1], [2], and [3] at the Twin Maiden Husks.',
    "Ghost-Glovewort Picker's Bell Bearing [2]": 'Unlocks Ghost Glovewort [4], [5], and [6] at the Twin Maiden Husks.',
    "Ghost-Glovewort Picker's Bell Bearing [3]": 'Unlocks Ghost Glovewort [7], [8], and [9] at the Twin Maiden Husks.',
  };
  return map[name] || null;
}

async function main() {
  console.log('Loading external datasets...');
  const compassBosses = parseCompassTsArray<any>(path.join(EXT, 'compass-bosses.ts'));
  const compassGoods = parseCompassTsArray<any>(path.join(EXT, 'compass-goods.ts'));
  const compassPlacements = parseCompassTsArray<any>(path.join(EXT, 'compass-placements.ts'));
  const compassRegions = parseCompassTsArray<any>(path.join(EXT, 'compass-regions.ts'));
  const buleetoRegions = JSON.parse(fs.readFileSync(path.join(EXT, 'buleeto-bosses.json'), 'utf8'));
  const jwofsBossData = JSON.parse(
    fs.readFileSync(path.join(EXT, 'jwofs-bossdata.json'), 'utf8').replace(/^\uFEFF/, '')
  );
  const existingBossDb = JSON.parse(
    fs.readFileSync(path.join(PUBLIC_DATA, 'er-bosses.json'), 'utf8')
  );
  const goodById = new Map<number, any>(compassGoods.map((g) => [g.id, g]));
  const blockMap = buildRegionBlockLookup(compassRegions);

  // Build BuLEEto defeatFlag -> { region, place, name }
  const buleetoByFlag = new Map<number, { region: string; place: string; name: string }>();
  for (const r of buleetoRegions) {
    for (const b of r.bosses || []) {
      buleetoByFlag.set(Number(b.flag_id), {
        region: r.region_name,
        place: b.place || r.region_name,
        name: b.boss,
      });
    }
  }

  console.log('Parsing pve-enemy-stats.xlsx (NG sheet)...');
  const xlsxAllRows = await parsePveSheetNg(path.join(EXT, 'pve-enemy-stats.xlsx'));
  const xlsxBossRows = xlsxAllRows.filter((r) => r.isBossTag);
  console.log(`Parsed ${xlsxAllRows.length} total enemy rows (${xlsxBossRows.length} [Boss] rows).`);

  // Build compass bosses by flag + map existing curated bosses
  const existingList: any[] = existingBossDb.bosses;
  const existingById = new Map<string, any>(existingList.map((b) => [b.id, b]));
  const matchedExistingIds = new Set<string>();
  const usedIds = new Set<string>(existingList.map((b) => b.id));
  const mergedBosses: any[] = [];
  const mergedById = new Map<string, any>();

  let statsMatched = 0;
  let jwofsMatched = 0;

  for (const cb of compassBosses) {
    const flagId = Number(cb.defeatFlagId);
    const bu = buleetoByFlag.get(flagId);
    const bossName: string = (cb.name || bu?.name || '').trim();
    if (!bossName) {
      console.log(`  Skipping unnamed compass flag ${flagId} (${cb.mapId}, ${cb.runes} runes)`);
      continue;
    }
    const blockLabel = mapIdToBlockLabel(cb.mapId, blockMap);
    const isDlc = Boolean(cb.isDlc);
    const rawRegion = bu?.region || blockLabel;
    const region = cleanRegionName(rawRegion, isDlc);
    const subLocation = bu?.place || blockLabel;

    const existing = findExistingBossMatch(
      { ...cb, name: bossName },
      existingById,
      existingList,
      matchedExistingIds
    );
    const jw = findJwofsEntry(bossName, jwofsBossData);
    if (jw) jwofsMatched++;

    // Handle multi-encounter existing boss (e.g. Black Blade Kindred matched twice)
    if (existing && mergedById.has(existing.id)) {
      const target = mergedById.get(existing.id);
      if (!target.defeatFlagId) target.defeatFlagId = flagId;
      continue;
    }

    const xlsxMatch = matchXlsxBoss(
      existing?.name || bossName,
      existing?.subLocation || subLocation,
      existing?.region || region,
      isDlc,
      xlsxBossRows,
      xlsxAllRows
    );
    if (xlsxMatch) statsMatched++;

    const rewardGoodId = BOSS_REWARD_GOOD_BY_FLAG.get(flagId);
    const rewardGood = rewardGoodId ? goodById.get(rewardGoodId) : null;
    const remembranceName =
      existing?.rewards?.remembrance ||
      (rewardGood && rewardGood.category === 'Remembrance' ? rewardGood.name : null);

    let id = existing?.id;
    if (!id) {
      const baseSlug = slugify(bossName);
      const locSlug = slugify(subLocation);
      id = usedIds.has(baseSlug) ? `${baseSlug}-${locSlug || flagId}` : baseSlug;
      if (usedIds.has(id)) id = `${baseSlug}-${flagId}`;
      usedIds.add(id);
    }

    const statusInfo = xlsxMatch ? deriveStatusArrays(xlsxMatch.statusResistances) : null;
    const elemInfo = xlsxMatch ? deriveElementalLists(xlsxMatch.negations) : null;

    const weaknesses = new Set<string>(existing?.weaknesses || []);
    const resistances = new Set<string>(existing?.resistances || []);
    const immunities = new Set<string>(existing?.immunities || []);

    if (elemInfo) {
      // Only populate concise damage type tags if existing list doesn't already cover them
      for (const w of elemInfo.weaknesses) {
        if (![...weaknesses].some((e) => e.toLowerCase().startsWith(w.split(' ')[0].toLowerCase()))) {
          weaknesses.add(w);
        }
      }
      for (const r of elemInfo.resistances) {
        if (![...resistances].some((e) => e.toLowerCase().startsWith(r.split(' ')[0].toLowerCase()))) {
          resistances.add(r);
        }
      }
    }
    if (statusInfo) {
      for (const im of statusInfo.immunities) immunities.add(im);
      for (const hr of statusInfo.highRes) {
        if (![...resistances].some((e) => e.toLowerCase().startsWith(hr.split(' ')[0].toLowerCase()))) {
          resistances.add(hr);
        }
      }
      for (const lr of statusInfo.lowRes) {
        if (![...weaknesses].some((e) => e.toLowerCase().includes(lr.split(' ')[0].toLowerCase()))) {
          weaknesses.add(lr);
        }
      }
    }
    if (jw?.weak) {
      for (const w of jw.weak) {
        const cleanW = String(w).trim();
        if (cleanW && ![...weaknesses].some((e) => e.toLowerCase().includes(cleanW.toLowerCase()))) {
          weaknesses.add(cleanW);
        }
      }
    }
    if (jw?.resist) {
      for (const r of jw.resist) {
        const cleanR = String(r).trim();
        if (cleanR && ![...resistances].some((e) => e.toLowerCase().includes(cleanR.toLowerCase()))) {
          resistances.add(cleanR);
        }
      }
    }

    const combatNotes: string[] = [...(existing?.combatNotes || [])];
    if (jw?.note && !combatNotes.some((n) => n.toLowerCase() === String(jw.note).toLowerCase())) {
      combatNotes.push(String(jw.note));
    }

    const otherDrops: string[] = [...(existing?.rewards?.otherDrops || [])];
    if (rewardGood && rewardGood.category !== 'Remembrance' && !otherDrops.includes(rewardGood.name)) {
      otherDrops.push(rewardGood.name);
    }

    const worldCoords = {
      mapId: cb.mapId,
      x: Number(cb.x.toFixed(1)),
      y: Number(cb.y.toFixed(1)),
      z: Number(cb.z.toFixed(1)),
    };

    const encounters = existing?.encounters?.length
      ? existing.encounters.map((enc: any, idx: number) =>
          idx === 0 ? { ...enc, worldCoords: enc.worldCoords || worldCoords } : enc
        )
      : [
          {
            id: `${id}-primary`,
            label: subLocation,
            region,
            subLocation,
            isPrimary: true,
            coordinates: null,
            worldCoords,
          },
        ];

    const mergedNegations = xlsxMatch
      ? {
          standard: existing?.negations?.standard ?? xlsxMatch.negations.standard,
          slash: existing?.negations?.slash ?? xlsxMatch.negations.slash,
          strike: existing?.negations?.strike ?? xlsxMatch.negations.strike,
          pierce: existing?.negations?.pierce ?? xlsxMatch.negations.pierce,
          magic: existing?.negations?.magic ?? xlsxMatch.negations.magic,
          fire: existing?.negations?.fire ?? xlsxMatch.negations.fire,
          lightning: existing?.negations?.lightning ?? xlsxMatch.negations.lightning,
          holy: existing?.negations?.holy ?? xlsxMatch.negations.holy,
        }
      : existing?.negations ?? null;

    const derivedTitle =
      existing?.title ||
      (bossName === 'Base Serpent Messmer'
        ? 'Messmer the Impaler'
        : bossName === 'Radahn, Consort of Miquella'
          ? 'Promised Consort Radahn'
          : undefined);

    const record: any = {
      id,
      name: existing?.name || bossName,
      ...(derivedTitle ? { title: derivedTitle } : {}),
      image: existing?.image ?? null,
      description:
        existing?.description ||
        `${isDlc ? 'Shadow of the Erdtree encounter' : 'Boss encounter'} located in ${subLocation} (${region}).`,
      category: existing?.category || deriveCategory(flagId, cb.mapId),
      region: existing?.region || region,
      subLocation: existing?.subLocation || subLocation,
      isDlc,
      defeatFlagId: flagId,
      mapId: cb.mapId,
      optional: existing ? existing.optional : !REQUIRED_FLAGS.has(flagId),
      ...(existing?.requirementNote ? { requirementNote: existing.requirementNote } : {}),
      prerequisites: existing?.prerequisites || [],
      encounters,
      health: {
        total: existing?.health?.total ?? xlsxMatch?.hp ?? null,
        ngCycle: 'NG',
        ...(existing?.health?.note ? { note: existing.health.note } : {}),
        ...(existing?.health?.phases ? { phases: existing.health.phases } : {}),
      },
      defense: existing?.defense ?? xlsxMatch?.defense ?? null,
      negations: mergedNegations,
      poise: xlsxMatch?.poise ?? null,
      statusResistances: xlsxMatch?.statusResistances ?? null,
      damageDealt: Array.isArray(jw?.deals) ? jw.deals : [],
      resistances: [...resistances],
      resistancesUnknown: resistances.size === 0,
      immunities: [...immunities],
      immunitiesUnknown: immunities.size === 0,
      weaknesses: [...weaknesses],
      weaknessesUnknown: weaknesses.size === 0,
      ...(existing?.damageCalcPresetId ? { damageCalcPresetId: existing.damageCalcPresetId } : {}),
      rewards: {
        runes: existing?.rewards?.runes ?? (Number.isFinite(cb.runes) && cb.runes > 0 ? cb.runes : null),
        remembrance: remembranceName,
        greatRune: existing?.rewards?.greatRune ?? null,
        otherDrops,
      },
      associatedEquipment: existing?.associatedEquipment || [],
      associatedSpells: existing?.associatedSpells || [],
      combatNotes,
      dataVerification: {
        statsSource: xlsxMatch ? 'verified_repo' : existing?.dataVerification?.statsSource || 'partial',
        notes: xlsxMatch
          ? 'HP, defense, damage negations, poise, and status resistances merged from datamined NG PvE Enemy Stats sheet; roster & 3D world coords from elden-ring-compass; regions from BuLEEto checklist.'
          : existing?.dataVerification?.notes ||
            'Roster, runes, and 3D world coordinates from elden-ring-compass; numeric stats pending match.',
      },
    };

    mergedBosses.push(record);
    mergedById.set(record.id, record);
  }

  // Keep any existing curated bosses not matched directly in compassBosses (e.g., Radagon, Elden Beast split entries!)
  for (const ex of existingList) {
    if (!matchedExistingIds.has(ex.id) && !mergedById.has(ex.id)) {
      const xlsxMatch = matchXlsxBoss(
        ex.name,
        ex.subLocation,
        ex.region,
        Boolean(ex.isDlc),
        xlsxBossRows,
        xlsxAllRows
      );
      if (xlsxMatch) statsMatched++;
      const statusInfo = xlsxMatch ? deriveStatusArrays(xlsxMatch.statusResistances) : null;
      const elemInfo = xlsxMatch ? deriveElementalLists(xlsxMatch.negations) : null;
      const jw = findJwofsEntry(ex.name, jwofsBossData);

      const weaknesses = new Set<string>(ex.weaknesses || []);
      const resistances = new Set<string>(ex.resistances || []);
      const immunities = new Set<string>(ex.immunities || []);
      if (elemInfo) {
        for (const w of elemInfo.weaknesses) {
          if (![...weaknesses].some((e) => e.toLowerCase().startsWith(w.split(' ')[0].toLowerCase()))) weaknesses.add(w);
        }
        for (const r of elemInfo.resistances) {
          if (![...resistances].some((e) => e.toLowerCase().startsWith(r.split(' ')[0].toLowerCase()))) resistances.add(r);
        }
      }
      if (statusInfo) {
        for (const im of statusInfo.immunities) immunities.add(im);
      }

      mergedBosses.push({
        ...ex,
        isDlc: Boolean(ex.isDlc),
        health: {
          ...ex.health,
          total: ex.health?.total ?? xlsxMatch?.hp ?? null,
        },
        defense: ex.defense ?? xlsxMatch?.defense ?? null,
        negations: ex.negations ?? xlsxMatch?.negations ?? null,
        poise: xlsxMatch?.poise ?? null,
        statusResistances: xlsxMatch?.statusResistances ?? null,
        damageDealt: Array.isArray(jw?.deals) ? jw.deals : [],
        resistances: [...resistances],
        resistancesUnknown: resistances.size === 0,
        immunities: [...immunities],
        immunitiesUnknown: immunities.size === 0,
        weaknesses: [...weaknesses],
        weaknessesUnknown: weaknesses.size === 0,
        dataVerification: {
          statsSource: xlsxMatch ? 'verified_repo' : ex.dataVerification?.statsSource || 'partial',
          notes: xlsxMatch
            ? 'Curated ERDB equipment links merged with datamined NG PvE Enemy Stats.'
            : ex.dataVerification?.notes || 'Curated record preserved.',
        },
      });
      mergedById.set(ex.id, ex);
    }
  }

  // Ensure consistent alphabetical sorting in JSON output
  mergedBosses.sort((a, b) => a.name.localeCompare(b.name) || a.subLocation.localeCompare(b.subLocation));

  const outBossDb = {
    version: '1.16.1-complete',
    schemaVersion: 2,
    updatedAt: new Date().toISOString().slice(0, 10),
    bosses: mergedBosses,
  };

  fs.writeFileSync(path.join(PUBLIC_DATA, 'er-bosses.json'), JSON.stringify(outBossDb, null, 2));
  console.log(
    `Wrote er-bosses.json: ${mergedBosses.length} bosses (${mergedBosses.filter((b) => b.isDlc).length} DLC), ${statsMatched} matched PvE stats, ${jwofsMatched} matched tactical notes.`
  );

  // --- BUILD er-materials.json ---
  const targetGoods = compassGoods.filter((g) => /smithing stone|bell bearing/i.test(g.name || ''));
  const placementsByItemId = new Map<number, any[]>();
  for (const p of compassPlacements) {
    const arr = placementsByItemId.get(p.itemId) || [];
    arr.push(p);
    placementsByItemId.set(p.itemId, arr);
  }

  // Build NPC name lookup from XLSX (npcId -> name) so enemy drops show readable enemy name!
  const npcNameById = new Map<number, string>();
  for (const r of xlsxAllRows) {
    const id = Number(r.npcId);
    if (id > 0 && !npcNameById.has(id)) {
      npcNameById.set(id, r.name.replace(/\s*\[Boss\]\s*/g, ' ').trim());
    }
  }

  const materials: any[] = [];
  let totalPlacements = 0;

  for (const g of targetGoods) {
    const { category, tier } = classifyMaterial(g.name);
    const rawPlacements = placementsByItemId.get(g.id) || [];

    const locations: any[] = rawPlacements.map((p) => {
      const subLocation = mapIdToBlockLabel(p.mapId, blockMap);
      const isDlc = Boolean(g.isDlc) || /^m(20|21|22|25|28|40|41|42|43|61)_/.test(p.mapId);
      const region = cleanRegionName(subLocation, isDlc);
      const enemyName =
        p.source === 'enemy' && p.npcParamId ? npcNameById.get(p.npcParamId) || null : null;
      return {
        mapId: p.mapId,
        region,
        subLocation,
        isDlc,
        source: p.source === 'event' ? 'event' : p.source === 'enemy' ? 'enemy' : 'map',
        quantity: p.quantity || 1,
        chance: typeof p.chance === 'number' ? Number(p.chance.toFixed(3)) : 1,
        ...(enemyName ? { enemyName } : {}),
        coords3d: {
          x: Number(p.x.toFixed(1)),
          y: Number(p.y.toFixed(1)),
          z: Number(p.z.toFixed(1)),
        },
      };
    });

    const manual = MANUAL_MATERIAL_PLACEMENTS[g.name] || [];
    for (const m of manual) {
      locations.push(m);
    }

    if (locations.length === 0) continue;
    totalPlacements += locations.length;

    const unlockNote = getBellBearingUnlockNote(g.name);
    materials.push({
      id: g.id,
      name: g.name,
      category,
      tier,
      isDlc: Boolean(g.isDlc),
      summary: unlockNote || g.summary || (g.description?.[0] ?? ''),
      description: (g.description || []).join(' ').trim(),
      locations: locations.sort((a, b) => a.region.localeCompare(b.region) || a.subLocation.localeCompare(b.subLocation)),
    });
  }

  const catOrder: Record<string, number> = {
    miner_bell_bearing: 0,
    glovewort_bell_bearing: 1,
    smithing_stone: 2,
    somber_stone: 3,
    other_bell_bearing: 4,
  };
  materials.sort(
    (a, b) =>
      catOrder[a.category] - catOrder[b.category] ||
      (a.tier ?? 99) - (b.tier ?? 99) ||
      a.name.localeCompare(b.name)
  );

  const outMaterialsDb = {
    version: '1.16.1-compass',
    updatedAt: new Date().toISOString().slice(0, 10),
    items: materials,
  };

  fs.writeFileSync(path.join(PUBLIC_DATA, 'er-materials.json'), JSON.stringify(outMaterialsDb, null, 2));
  console.log(`Wrote er-materials.json: ${materials.length} items, ${totalPlacements} total locations.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
