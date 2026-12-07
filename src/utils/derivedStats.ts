import { calculateLevelFromAttributes } from '../data/startingClasses';
import {
  ArmorAbsorptions,
  ArmorItem,
  Attributes,
  CalcCorrectGraphRow,
  EquipmentSlots,
  TalismanItem,
  WeaponItem,
} from '../types/character';

/**
 * Fallback Elden Ring Regulation 1.10 CalcCorrectGraph curves (extracted directly from ERDB CalcCorrectGraph.csv).
 * When live ERDB CalcCorrectGraph rows are fetched from /api/erdb/catalog, those take precedence.
 */
export const DEFAULT_CALC_GRAPHS: Record<number, CalcCorrectGraphRow> = {
  100: {
    id: 100,
    name: 'HP Scaling - Vigor',
    stageMaxVal: [1, 25, 40, 60, 99],
    stageMaxGrowVal: [300, 800, 1450, 1900, 2100],
    adjPtMaxGrowVal: [1.5, 1.1, -1.2, -1.2, 1],
  },
  101: {
    id: 101,
    name: 'FP Scaling - Mind',
    stageMaxVal: [1, 15, 35, 60, 99],
    stageMaxGrowVal: [50, 95, 200, 350, 450],
    adjPtMaxGrowVal: [1, 1, -1.2, 1, 1],
  },
  102: {
    id: 102,
    name: 'Soul Level - Defence',
    stageMaxVal: [1, 150, 170, 240, 792],
    stageMaxGrowVal: [40, 100, 120, 135, 155],
    adjPtMaxGrowVal: [1, 1, 1, 1, 1],
  },
  104: {
    id: 104,
    name: 'Stamina - Endurance',
    stageMaxVal: [1, 15, 30, 50, 99],
    stageMaxGrowVal: [80, 105, 130, 155, 170],
    adjPtMaxGrowVal: [1, 1, 1, 1, 1],
  },
  110: {
    id: 110,
    name: 'Resistance - Soul Level',
    stageMaxVal: [1, 150, 190, 240, 792],
    stageMaxGrowVal: [75, 105, 145, 160, 180],
    adjPtMaxGrowVal: [1, 1, 1, 1, 1],
  },
  120: {
    id: 120,
    name: 'Resistance: Immunity - Vigor',
    stageMaxVal: [0, 30, 40, 60, 99],
    stageMaxGrowVal: [0, 0, 30, 40, 50],
    adjPtMaxGrowVal: [1, 1, 1, 1, 1],
  },
  122: {
    id: 122,
    name: 'Resistance: Robustness - Endurance',
    stageMaxVal: [0, 30, 40, 60, 99],
    stageMaxGrowVal: [0, 0, 30, 40, 50],
    adjPtMaxGrowVal: [1, 1, 1, 1, 1],
  },
  124: {
    id: 124,
    name: 'Resistance: Focus - Mind',
    stageMaxVal: [0, 30, 40, 60, 99],
    stageMaxGrowVal: [0, 0, 30, 40, 50],
    adjPtMaxGrowVal: [1, 1, 1, 1, 1],
  },
  126: {
    id: 126,
    name: 'Resistance: Vitality - Arcane',
    stageMaxVal: [0, 15, 40, 60, 99],
    stageMaxGrowVal: [0, 15, 30, 40, 50],
    adjPtMaxGrowVal: [1, 1, 1, 1, 1],
  },
  130: {
    id: 130,
    name: 'Physical Defence - Strength',
    stageMaxVal: [0, 30, 40, 60, 99],
    stageMaxGrowVal: [0, 10, 15, 30, 40],
    adjPtMaxGrowVal: [1, 1, 1, 1, 1],
  },
  132: {
    id: 132,
    name: 'Magic Defence - Intelligence',
    stageMaxVal: [0, 20, 35, 60, 99],
    stageMaxGrowVal: [0, 40, 50, 60, 70],
    adjPtMaxGrowVal: [1, 1, 1, 1, 1],
  },
  133: {
    id: 133,
    name: 'Fire Defence - Vigor',
    stageMaxVal: [0, 30, 40, 60, 99],
    stageMaxGrowVal: [0, 20, 40, 60, 70],
    adjPtMaxGrowVal: [1, 1, 1, 1, 1],
  },
  134: {
    id: 134,
    name: 'Lightning Defence - Endurance',
    stageMaxVal: [0, 25, 40, 60, 99],
    stageMaxGrowVal: [0, 35, 50, 60, 70],
    adjPtMaxGrowVal: [1, 1, 1, 1, 1],
  },
  135: {
    id: 135,
    name: 'Holy Defence - Arcane',
    stageMaxVal: [0, 20, 35, 60, 99],
    stageMaxGrowVal: [0, 40, 50, 60, 70],
    adjPtMaxGrowVal: [1, 1, 1, 1, 1],
  },
  220: {
    id: 220,
    name: 'Equip Load - Endurance',
    stageMaxVal: [1, 8, 25, 60, 99],
    stageMaxGrowVal: [45, 45, 72, 120, 160],
    adjPtMaxGrowVal: [1, 1, 1.1, 1, 1],
  },
};

/**
 * Evaluates FromSoftware CalcCorrectGraph piecewise curve cleanly.
 */
export function evaluateCalcCorrectGraph(row: CalcCorrectGraphRow, inputVal: number): number {
  const { stageMaxVal, stageMaxGrowVal, adjPtMaxGrowVal } = row;
  if (inputVal <= stageMaxVal[0]) return stageMaxGrowVal[0];
  if (inputVal >= stageMaxVal[4]) return stageMaxGrowVal[4];

  for (let i = 0; i < 4; i++) {
    const left = stageMaxVal[i];
    const right = stageMaxVal[i + 1];
    if (inputVal <= right) {
      if (right === left) return stageMaxGrowVal[i + 1];
      const ratio = (inputVal - left) / (right - left);
      const adj = adjPtMaxGrowVal[i];
      const growth =
        adj > 0 ? Math.pow(ratio, adj) : 1 - Math.pow(1 - ratio, Math.abs(adj));
      return stageMaxGrowVal[i] + (stageMaxGrowVal[i + 1] - stageMaxGrowVal[i]) * growth;
    }
  }
  return stageMaxGrowVal[4];
}

export type EquipLoadTier = 'Light Load' | 'Med. Load' | 'Heavy Load' | 'Overloaded';

export interface DerivedCharacterStats {
  level: number;
  hp: number;
  fp: number;
  stamina: number;
  equipLoadCurrent: number;
  equipLoadMax: number;
  equipLoadRatio: number;
  equipLoadTier: EquipLoadTier;
  poise: number;
  discovery: number;
  baseMemorySlots: number;
  defense: {
    physical: number;
    magic: number;
    fire: number;
    lightning: number;
    holy: number;
  };
  negation: ArmorAbsorptions;
  resistance: {
    immunity: number;
    robustness: number;
    focus: number;
    vitality: number;
  };
}

function combineNegations(armorPieces: ArmorItem[]): ArmorAbsorptions {
  const keys: Array<keyof ArmorAbsorptions> = [
    'physical',
    'strike',
    'slash',
    'pierce',
    'magic',
    'fire',
    'lightning',
    'holy',
  ];
  const out = {} as ArmorAbsorptions;
  for (const key of keys) {
    // Elden Ring combines armor absorptions multiplicatively: 1 - prod(1 - abs_i / 100)
    let passThrough = 1;
    for (const piece of armorPieces) {
      const pct = Math.max(0, Math.min(100, piece.absorptions[key])) / 100;
      passThrough *= 1 - pct;
    }
    out[key] = Math.round((1 - passThrough) * 1000) / 10;
  }
  return out;
}

export function calculateDerivedStats(params: {
  attributes: Attributes;
  slots?: EquipmentSlots;
  weaponsById?: Map<number, WeaponItem>;
  armorById?: Map<number, ArmorItem>;
  talismansById?: Map<number, TalismanItem>;
  calcGraphs?: Record<number, CalcCorrectGraphRow>;
}): DerivedCharacterStats {
  const {
    attributes,
    slots,
    weaponsById = new Map(),
    armorById = new Map(),
    talismansById = new Map(),
    calcGraphs = DEFAULT_CALC_GRAPHS,
  } = params;

  const getGraph = (id: number) => calcGraphs[id] ?? DEFAULT_CALC_GRAPHS[id];
  const level = calculateLevelFromAttributes(attributes);

  const hp = Math.floor(evaluateCalcCorrectGraph(getGraph(100), attributes.vigor));
  const fp = Math.floor(evaluateCalcCorrectGraph(getGraph(101), attributes.mind));
  const stamina = Math.floor(evaluateCalcCorrectGraph(getGraph(104), attributes.endurance));
  const equipLoadMax =
    Math.round(evaluateCalcCorrectGraph(getGraph(220), attributes.endurance) * 10) / 10;

  let equipLoadCurrent = 0;
  const equippedArmor: ArmorItem[] = [];

  if (slots) {
    for (const wId of [...slots.rightHand, ...slots.leftHand]) {
      if (wId !== null) {
        const w = weaponsById.get(wId);
        if (w) equipLoadCurrent += w.weight;
      }
    }
    for (const aId of [slots.head, slots.chest, slots.arms, slots.legs]) {
      if (aId !== null) {
        const a = armorById.get(aId);
        if (a) {
          equipLoadCurrent += a.weight;
          equippedArmor.push(a);
        }
      }
    }
    for (const tId of slots.talismans) {
      if (tId !== null) {
        const t = talismansById.get(tId);
        if (t) equipLoadCurrent += t.weight;
      }
    }
  }

  equipLoadCurrent = Math.round(equipLoadCurrent * 10) / 10;
  const equipLoadRatio = equipLoadMax > 0 ? equipLoadCurrent / equipLoadMax : 0;

  let equipLoadTier: EquipLoadTier = 'Light Load';
  if (equipLoadRatio > 1) equipLoadTier = 'Overloaded';
  else if (equipLoadRatio > 0.7) equipLoadTier = 'Heavy Load';
  else if (equipLoadRatio >= 0.3) equipLoadTier = 'Med. Load';

  const armorPoise = equippedArmor.reduce((sum, a) => sum + a.resistances.poise, 0);
  const discovery = Math.round((100 + attributes.arcane) * 10) / 10;

  // Base Defense = Soul Level curve (row 102) + governing stat curve (rows 130, 132-135)
  const levelDef = evaluateCalcCorrectGraph(getGraph(102), level);
  const defense = {
    physical: Math.floor(levelDef + evaluateCalcCorrectGraph(getGraph(130), attributes.strength)),
    magic: Math.floor(levelDef + evaluateCalcCorrectGraph(getGraph(132), attributes.intelligence)),
    fire: Math.floor(levelDef + evaluateCalcCorrectGraph(getGraph(133), attributes.vigor)),
    lightning: Math.floor(levelDef + evaluateCalcCorrectGraph(getGraph(134), attributes.endurance)),
    holy: Math.floor(levelDef + evaluateCalcCorrectGraph(getGraph(135), attributes.arcane)),
  };

  // Base Resistance = Soul Level curve (row 110) + stat curve + armor resistances
  const levelRes = evaluateCalcCorrectGraph(getGraph(110), level);
  const armorImmunity = equippedArmor.reduce((s, a) => s + a.resistances.immunity, 0);
  const armorRobustness = equippedArmor.reduce((s, a) => s + a.resistances.robustness, 0);
  const armorFocus = equippedArmor.reduce((s, a) => s + a.resistances.focus, 0);
  const armorVitality = equippedArmor.reduce((s, a) => s + a.resistances.vitality, 0);

  const resistance = {
    immunity: Math.floor(
      levelRes + evaluateCalcCorrectGraph(getGraph(120), attributes.vigor) + armorImmunity
    ),
    robustness: Math.floor(
      levelRes + evaluateCalcCorrectGraph(getGraph(122), attributes.endurance) + armorRobustness
    ),
    focus: Math.floor(
      levelRes + evaluateCalcCorrectGraph(getGraph(124), attributes.mind) + armorFocus
    ),
    vitality: Math.floor(
      levelRes + evaluateCalcCorrectGraph(getGraph(126), attributes.arcane) + armorVitality
    ),
  };

  return {
    level,
    hp,
    fp,
    stamina,
    equipLoadCurrent,
    equipLoadMax,
    equipLoadRatio,
    equipLoadTier,
    poise: armorPoise,
    discovery,
    baseMemorySlots: 2,
    defense,
    negation: combineNegations(equippedArmor),
    resistance,
  };
}
