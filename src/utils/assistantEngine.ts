import { calculateLevelFromAttributes, getStartingClass } from '../data/startingClasses';
import {
  AmmoItem,
  ArmorItem,
  BossRecord,
  CharacterProfile,
  ErItemLocationsData,
  MaterialRecord,
  QuestlineRecord,
  QuickItem,
  SpellItem,
  TalismanItem,
  WeaponItem,
} from '../types/character';
import { getSpellRequirementStatus, getWeaponRequirementStatus } from './validation';

export const ASSISTANT_NAME = 'Aurell';

export interface AssistantDatasets {
  bosses: BossRecord[];
  materials: MaterialRecord[];
  questlines: QuestlineRecord[];
  weapons: WeaponItem[];
  armor: ArmorItem[];
  talismans: TalismanItem[];
  spells: SpellItem[];
  ammo: AmmoItem[];
  tools: QuickItem[];
  locationsData: ErItemLocationsData | null;
}

export type FocusKind =
  | 'boss'
  | 'material'
  | 'questline'
  | 'weapon'
  | 'spell'
  | 'talisman'
  | 'armor'
  | 'build';

export type QueryIntent =
  | 'identity'
  | 'greeting'
  | 'recap'
  | 'weakness'
  | 'phase2'
  | 'strategy'
  | 'drops'
  | 'location'
  | 'stats'
  | 'lore'
  | 'requirements'
  | 'quest_next'
  | 'quest_missable'
  | 'quest_overview'
  | 'build_review'
  | 'build_recommend'
  | 'compare'
  | 'general';

export interface ConversationMemory {
  bossId: string | null;
  materialId: number | null;
  questlineId: string | null;
  questStepIndex: number;
  weaponId: number | null;
  spellId: number | null;
  talismanId: number | null;
  armorId: number | null;
  primaryFocus: FocusKind | null;
  lastTopicLabel: string | null;
  lastIntent: QueryIntent | null;
  recentTopics: string[];
}

export const EMPTY_CONVERSATION_MEMORY: ConversationMemory = {
  bossId: null,
  materialId: null,
  questlineId: null,
  questStepIndex: 0,
  weaponId: null,
  spellId: null,
  talismanId: null,
  armorId: null,
  primaryFocus: null,
  lastTopicLabel: null,
  lastIntent: null,
  recentTopics: [],
};

export interface RetrievedSnippet {
  sourceLabel: string;
  text: string;
}

export interface RetrievalResult {
  snippets: RetrievedSnippet[];
  contextText: string;
  sources: string[];
  intent: QueryIntent;
  usedPriorContext: boolean;
  focusKind: FocusKind | null;
  matchedBosses: BossRecord[];
  matchedMaterials: MaterialRecord[];
  matchedQuestlines: QuestlineRecord[];
  matchedWeapons: WeaponItem[];
  matchedSpells: SpellItem[];
  matchedOtherGear: Array<{ name: string; kind: string; detail: string; locationHint?: string }>;
  includesBuildContext: boolean;
  nextMemory: ConversationMemory;
}

export type RelevanceDecision =
  | { allowed: true; reason: 'elden_ring_match' | 'followup_continuity' | 'greeting' | 'identity' }
  | { allowed: false; reason: 'off_topic' | 'empty'; refusal: string };

export const STRICT_REFUSAL_MESSAGE =
  "I'm Aurell, and I can only help with Elden Ring (including Shadow of the Erdtree) — bosses, stats and weaknesses, build advice for your active character, item/Smithing Stone/Bell Bearing locations, lore, and NPC questlines.";

export const GREETING_MESSAGE =
  "I'm Aurell, your Elden Ring companion. Ask me about boss fights and weaknesses, Smithing Stone or Bell Bearing locations, NPC questlines, lore, or how your active build holds up — I'll keep track of our conversation as we go.";

export const IDENTITY_MESSAGE =
  "I'm Aurell — your Elden Ring-only companion built into ERG. I know the bosses, stats, negations, Smithing Stones, Bell Bearings, gear, NPC questlines, and your active character build, and I keep context across our chat so you can ask natural follow-ups.";

const OFF_TOPIC_PATTERNS: RegExp[] = [
  /\b(python|javascript|typescript|java|c\+\+|rust|golang|html|css|sql|react|node\.js|coding|programming|algorithm|regex|api key|debug|compile|git commit)\b/i,
  /\b(write a (?:script|program|code|function|email|essay|resume|cover letter|poem|song|story))\b/i,
  /\b(weather|forecast|temperature outside|stock price|stocks|bitcoin|crypto|ethereum|mortgage|tax|taxes|investment|salary)\b/i,
  /\b(recipe|bake|cook|ingredients for|pasta|chicken|calories|workout routine|diet plan|medical advice|diagnosis|symptom)\b/i,
  /\b(president|election|politics|senate|congress|prime minister|capital of|world war|napoleon|shakespeare|physics homework|calculus|algebra|solve for x)\b/i,
  /\b(dark souls|bloodborne|sekiro|demon'?s souls|armored core|skyrim|fallout|witcher|zelda|breath of the wild|tears of the kingdom|minecraft|fortnite|valorant|league of legends|overwatch|call of duty|gta|grand theft auto|baldur'?s gate|diablo|path of exile|hollow knight|silksong|monster hunter|world of warcraft|genshin|star wars|harry potter|lord of the rings)\b/i,
  /\b(translate this|summarize this article|tell me a joke|horoscope|astrology|dating advice|football|basketball|soccer|baseball|nfl|nba|fifa)\b/i,
];

const CORE_ER_LEXICON: string[] = [
  'elden ring',
  'shadow of the erdtree',
  'lands between',
  'shadow realm',
  'land of shadow',
  'erdtree',
  'scadutree',
  'revered spirit ash',
  'tarnished',
  'marika',
  'radagon',
  'miquella',
  'malenia',
  'melina',
  'godwyn',
  'godrick',
  'morgott',
  'margit',
  'mohg',
  'rykard',
  'radahn',
  'rennala',
  'ranni',
  'godfrey',
  'hoarah loux',
  'maliketh',
  'placidusax',
  'fortissax',
  'messmer',
  'bayle',
  'midra',
  'metyr',
  'romina',
  'rellana',
  'gaius',
  'putrescent',
  'elden beast',
  'greater will',
  'outer god',
  'frenzied flame',
  'golden order',
  'two fingers',
  'three fingers',
  'shardbearer',
  'demigod',
  'great rune',
  'rune arc',
  'remembrance',
  'smithing stone',
  'somber smithing stone',
  'somber stone',
  'ancient dragon smithing',
  'bell bearing',
  'twin maiden husks',
  'glovewort',
  'ghost glovewort',
  'grave glovewort',
  'site of grace',
  'grace',
  'roundtable hold',
  'hewg',
  'roderika',
  'enía',
  'enia',
  'larval tear',
  'golden seed',
  'sacred tear',
  'crystal tear',
  'physick',
  'wondrous physick',
  'ash of war',
  'ashes of war',
  'spirit ash',
  'spirit ashes',
  'mimic tear',
  'black knife tiche',
  'whetblade',
  'affinity',
  'heavy',
  'keen',
  'quality',
  'occult',
  'flame art',
  'sorcery',
  'sorceries',
  'incantation',
  'incantations',
  'glintstone',
  'carian',
  'dragon communion',
  'dragon cult',
  'talisman',
  'talismans',
  'katana',
  'greatsword',
  'colossal sword',
  'straight sword',
  'halberd',
  'stave',
  'staff',
  'sacred seal',
  'poise',
  'stance',
  'guard boost',
  'equip load',
  'fat roll',
  'light roll',
  'med roll',
  'vigor',
  'endurance',
  'mind',
  'strength',
  'dexterity',
  'intelligence',
  'faith',
  'arcane',
  'soft cap',
  'level up',
  'rune',
  'runes',
  'bleed',
  'hemorrhage',
  'frostbite',
  'scarlet rot',
  'poison',
  'madness',
  'death blight',
  'sleep',
  'ng+',
  'new game plus',
  'limgrave',
  'liurnia',
  'caelid',
  'dragonbarrow',
  'altus plateau',
  'mt. gelmir',
  'volcano manor',
  'leyndell',
  'mountaintops',
  'consecrated snowfield',
  'haligtree',
  'elphael',
  'farum azula',
  'siofra',
  'nokron',
  'nokstella',
  'ainsel',
  'lake of rot',
  'deeproot',
  'mohgwyn',
  'gravesite plain',
  'scadu altus',
  'belurat',
  'castle ensis',
  'shadow keep',
  'cerulean coast',
  'jagged peak',
  'abyssal woods',
  'rauh',
  'enir-ilim',
  'weeping peninsula',
  'stormveil',
  'raya lucaria',
  'sellia',
  'quest',
  'questline',
  'lore',
  'ending',
  'age of stars',
  'frenzied flame ending',
  'duskborn',
  'dung eater',
  'goldmask',
  'my build',
  'my character',
  'my stats',
  'my loadout',
  'my weapon',
  'my armor',
  'should i level',
  'what should i use',
  'what should i upgrade',
  'boss',
  'bosses',
  'weakness',
  'weaknesses',
  'resistances',
  'negation',
  'immunities',
  'build',
  'stats',
  'drops',
  'where is',
  'where can i find',
  'how do i beat',
  'how to beat',
];

const IDENTITY_PATTERN =
  /^(?:who are you|what(?:'s| is) your name|what are you called|introduce yourself|hello aurell|hi aurell|hey aurell|aurell|thanks aurell|thank you aurell)[!.?\s]*$/i;

const PURE_GREETING_PATTERN =
  /^(?:hi|hello|hey|greetings|yo|sup|help|what can you do|good morning|good evening|good afternoon|thanks|thank you)[!.?\s]*$/i;

const FOLLOW_UP_PATTERN =
  /(?:^(?:what about|and\b|how about|tell me more|more detail|more details|explain more|why|where next|then what|after that|next step|what(?:'s| is) next|phase 2|phase two|second phase|what else|anything else|missable|can i miss|is (?:it|he|she|they|that|this)|does (?:it|he|she|they|that|this)|do (?:it|they)|how (?:much|many|hard|strong|do i get there|do i beat|should i fight|about)|where (?:is|are|do i find|can i find) (?:it|he|she|they|that|this|her|him|them)|what (?:does|do) (?:it|he|she|they|that|this) (?:drop|do|give|scale|need|require|cost|mean)|what (?:is|are) (?:its|his|her|their) |what (?:should|can) i (?:use|do|level|equip|upgrade)|best weapon against|weak to|compare|which (?:one )?is better|instead|also\b|elaborate|go on|continue|keep going|recap|what (?:were we|was i|did i) (?:talking|ask|asking))|\b(?:phase 2|phase two|second phase|she|her|he|him|his|its|them|they|that boss|that weapon|that stone|that item|that quest|this boss|this weapon|this quest|this one|that one)\b)/i;

const RECAP_PATTERN =
  /\b(what (?:were we|are we|did we|was i|did i) (?:just )?(?:talking|talk|ask|asking|discuss|discussing)|remind me what|where were we|recap|summary of our chat|previous topic)\b/i;

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'from',
  'that',
  'this',
  'what',
  'where',
  'when',
  'which',
  'who',
  'how',
  'does',
  'can',
  'should',
  'would',
  'could',
  'into',
  'about',
  'best',
  'find',
  'get',
  'need',
  'have',
  'will',
  'your',
  'mine',
  'their',
  'there',
  'them',
  'tell',
  'give',
  'show',
  'explain',
  'beat',
  'fight',
  'defeat',
  'kill',
  'located',
  'location',
  'locations',
  'use',
  'using',
  'aurell',
  'good',
  'much',
  'many',
  'more',
  'also',
  'just',
  'really',
  'actually',
  'think',
  'know',
  'weak',
  'drop',
  'drops',
  'phase',
  'step',
  'next',
  'after',
  'then',
  'here',
  'item',
  'stone',
]);

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/['’]s\b/g, '')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\[\]\s+]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeQuery(text: string): string[] {
  return normalize(text)
    .split(' ')
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

export interface AssistantKnowledgeIndex {
  entityPhrases: Set<string>;
}

export function buildKnowledgeIndex(
  datasets: AssistantDatasets,
  activeCharacter: CharacterProfile | null
): AssistantKnowledgeIndex {
  const phrases = new Set<string>();
  for (const term of CORE_ER_LEXICON) {
    phrases.add(normalize(term));
  }
  for (const b of datasets.bosses) {
    const n = normalize(b.name);
    if (n.length >= 4) phrases.add(n);
    const primary = normalize(b.name.split(',')[0].split('(')[0]);
    if (primary.length >= 4) phrases.add(primary);
    if (b.title) {
      const t = normalize(b.title);
      if (t.length >= 4) phrases.add(t);
    }
  }
  for (const m of datasets.materials) {
    phrases.add(normalize(m.name));
  }
  for (const q of datasets.questlines) {
    phrases.add(normalize(q.name));
    const firstPart = normalize(q.name.split(',')[0].split('(')[0]);
    if (firstPart.length >= 4) phrases.add(firstPart);
  }
  for (const w of datasets.weapons) {
    const n = normalize(w.name);
    if (n.length >= 4) phrases.add(n);
  }
  for (const s of datasets.spells) {
    const n = normalize(s.name);
    if (n.length >= 4) phrases.add(n);
  }
  for (const t of datasets.talismans) {
    const n = normalize(t.name);
    if (n.length >= 4) phrases.add(n);
  }
  if (activeCharacter) {
    phrases.add(normalize(activeCharacter.name));
    const cls = getStartingClass(activeCharacter.startingClassId);
    phrases.add(normalize(cls.name));
  }
  return { entityPhrases: phrases };
}

function containsWholeTerm(normQuery: string, term: string): boolean {
  if (!term) return false;
  if (normQuery === term) return true;
  if (term.includes(' ')) return normQuery.includes(term);
  const re = new RegExp(`(?:^|\\s)${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:$|\\s)`);
  return re.test(normQuery);
}

export function checkEldenRingRelevance(
  rawQuery: string,
  datasets: AssistantDatasets,
  activeCharacter: CharacterProfile | null,
  hasPriorValidTurn: boolean,
  precomputedIndex?: AssistantKnowledgeIndex
): RelevanceDecision {
  const trimmed = rawQuery.trim();
  if (!trimmed) {
    return { allowed: false, reason: 'empty', refusal: STRICT_REFUSAL_MESSAGE };
  }

  // Always block explicit off-topic domains first (even if wrapped in a greeting or follow-up).
  for (const pattern of OFF_TOPIC_PATTERNS) {
    if (pattern.test(trimmed)) {
      return { allowed: false, reason: 'off_topic', refusal: STRICT_REFUSAL_MESSAGE };
    }
  }

  if (IDENTITY_PATTERN.test(trimmed)) {
    return { allowed: true, reason: 'identity' };
  }

  if (PURE_GREETING_PATTERN.test(trimmed)) {
    return { allowed: true, reason: 'greeting' };
  }

  if (hasPriorValidTurn && RECAP_PATTERN.test(trimmed)) {
    return { allowed: true, reason: 'followup_continuity' };
  }

  const normQuery = normalize(trimmed);
  const index = precomputedIndex ?? buildKnowledgeIndex(datasets, activeCharacter);

  // Direct lexicon or exact entity match.
  for (const phrase of index.entityPhrases) {
    if (phrase.length >= 3 && containsWholeTerm(normQuery, phrase)) {
      return { allowed: true, reason: 'elden_ring_match' };
    }
  }

  // Partial strong token match against boss / questline / material / weapon / spell / talisman names.
  const tokens = tokenizeQuery(trimmed);
  if (tokens.length > 0) {
    const entityHit =
      datasets.bosses.some((b) =>
        tokens.some((tok) => tok.length >= 5 && normalize(b.name).includes(tok))
      ) ||
      datasets.questlines.some((q) =>
        tokens.some((tok) => tok.length >= 4 && normalize(q.name).includes(tok))
      ) ||
      datasets.materials.some((m) =>
        tokens.some((tok) => tok.length >= 6 && normalize(m.name).includes(tok))
      ) ||
      datasets.weapons.some((w) =>
        tokens.some((tok) => tok.length >= 6 && normalize(w.name).includes(tok))
      ) ||
      datasets.spells.some((s) =>
        tokens.some((tok) => tok.length >= 6 && normalize(s.name).includes(tok))
      ) ||
      datasets.talismans.some((t) =>
        tokens.some((tok) => tok.length >= 6 && normalize(t.name).includes(tok))
      );

    if (entityHit) {
      return { allowed: true, reason: 'elden_ring_match' };
    }
  }

  // Natural conversational follow-up only when previous turn was valid Elden Ring.
  if (hasPriorValidTurn && trimmed.length <= 160 && FOLLOW_UP_PATTERN.test(trimmed)) {
    return { allowed: true, reason: 'followup_continuity' };
  }

  return { allowed: false, reason: 'off_topic', refusal: STRICT_REFUSAL_MESSAGE };
}

export function detectQueryIntent(query: string): QueryIntent {
  const q = query.trim().toLowerCase();
  if (IDENTITY_PATTERN.test(q) || /\b(what(?:'s| is) your name|who are you)\b/.test(q)) {
    return 'identity';
  }
  if (PURE_GREETING_PATTERN.test(q)) return 'greeting';
  if (RECAP_PATTERN.test(q)) return 'recap';
  if (/\b(compare|versus|\bvs\.?\b|better than|worse than|which (?:one )?is better|difference between)\b/.test(q)) {
    return 'compare';
  }
  if (/\b(phase\s*(?:2|two|ii)|second phase|2nd phase|after transformation|half health)\b/.test(q)) {
    return 'phase2';
  }
  if (/\b(weak|weakness|weaknesses|resistant|resistance|resistances|immune|immunity|immunities|negation|negations|bleed|frost|rot|poison|sleep|madness|element|damage type)\b/.test(q)) {
    return 'weakness';
  }
  if (/\b(missable|can i miss|lock me out|fail the quest|point of no return|prereq|prerequisite|warning)\b/.test(q)) {
    return 'quest_missable';
  }
  if (/\b(next step|what(?:'s| is) next|then what|after that|where next|continue|keep going|step \d+)\b/.test(q)) {
    return 'quest_next';
  }
  if (/\b(drop|drops|reward|rewards|remembrance|great rune|runes? does|what do i get|loot)\b/.test(q)) {
    return 'drops';
  }
  if (/\b(where|location|locations|located|find|farm|get to|how do i reach|how to get|which dungeon|which cave|which tunnel|which grace)\b/.test(q)) {
    return 'location';
  }
  if (/\b(lore|story|who is|backstory|history|meaning|why did|relationship|family|demigod)\b/.test(q)) {
    return 'lore';
  }
  if (/\b(req|requirement|requirements|can i wield|can i use|can i cast|enough stats|deficit|scaling|fp cost|slots|upgrade material|weight)\b/.test(q)) {
    return 'requirements';
  }
  if (/\b(hp|health|poise|stance|defense|stat|stats|how much hp|how hard|tough)\b/.test(q) && !/\b(my stats|my build|my character)\b/.test(q)) {
    return 'stats';
  }
  if (/\b(how do i beat|how to beat|strategy|tips|advice|help me (?:beat|fight)|how should i fight|fight him|fight her|fight it|trick|counter|cheese|dodge)\b/.test(q)) {
    return 'strategy';
  }
  if (/\b(what should i level|level next|upgrade next|what should i use|recommend|suggestion|good weapon|good spell|what works with)\b/.test(q)) {
    return 'build_recommend';
  }
  if (/\b(my build|my character|my stats|my loadout|my weapon|my gear|my armor|my talisman|check my|review my|rate my)\b/.test(q)) {
    return 'build_review';
  }
  if (/\b(quest|questline|finish|complete|walkthrough)\b/.test(q)) {
    return 'quest_overview';
  }
  return 'general';
}

function scoreNameMatch(normQuery: string, tokens: string[], candidate: string, alt?: string): number {
  const nc = normalize(candidate);
  const na = alt ? normalize(alt) : '';
  if (!nc) return 0;

  const primary = normalize(candidate.split(',')[0].split('(')[0]);
  let score = 0;
  if (normQuery.includes(nc) && nc.length >= 4) score += 100 + nc.length;
  else if (primary && primary.length >= 4 && containsWholeTerm(normQuery, primary)) {
    score += 80 + primary.length;
  } else if (na && normQuery.includes(na) && na.length >= 4) {
    score += 95 + na.length;
  }

  const cTokens = nc.split(' ').filter((t) => t.length >= 3 && !STOP_WORDS.has(t));
  if (cTokens.length > 0 && tokens.length > 0) {
    let hits = 0;
    for (const ct of cTokens) {
      if (tokens.includes(ct)) hits++;
    }
    if (hits > 0) {
      score += hits * 18 + Math.round((hits / cTokens.length) * 20);
    }
  }
  return score;
}

function pushUniqueTopic(existing: string[], label: string | null): string[] {
  if (!label) return existing;
  const filtered = existing.filter((t) => t !== label);
  return [...filtered, label].slice(-6);
}

function formatBossSnippet(boss: BossRecord): RetrievedSnippet {
  const lines: string[] = [
    `Boss: ${boss.name}${boss.title ? ` (${boss.title})` : ''} | ${boss.category}${boss.isDlc ? ' [DLC]' : ''} | ${boss.optional ? 'Optional' : 'Required'}`,
    `Location: ${boss.subLocation}, ${boss.region}`,
    `HP (NG): ${boss.health.total !== null ? boss.health.total.toLocaleString('en-US') : 'Unknown'} | Defense: ${boss.defense ?? 'Unknown'} | Poise: ${boss.poise ?? 'Unknown'} | Runes: ${boss.rewards.runes !== null ? boss.rewards.runes.toLocaleString('en-US') : 'Unknown'}`,
  ];
  if (boss.negations) {
    const n = boss.negations;
    lines.push(
      `Negation %: Phys ${n.standard ?? '?'} / Strike ${n.strike ?? '?'} / Slash ${n.slash ?? '?'} / Pierce ${n.pierce ?? '?'} / Magic ${n.magic ?? '?'} / Fire ${n.fire ?? '?'} / Ltng ${n.lightning ?? '?'} / Holy ${n.holy ?? '?'}`
    );
  }
  if (boss.statusResistances) {
    const s = boss.statusResistances;
    lines.push(
      `Status Resist: Poison ${s.poison ?? '?'} / Rot ${s.scarletRot ?? '?'} / Bleed ${s.blood ?? '?'} / Frost ${s.frost ?? '?'} / Sleep ${s.sleep ?? '?'} / Madness ${s.madness ?? '?'} / Death ${s.deathBlight ?? '?'}`
    );
  }
  if (boss.weaknesses.length > 0) lines.push(`Weaknesses: ${boss.weaknesses.slice(0, 6).join(', ')}`);
  if (boss.immunities.length > 0) lines.push(`Immunities: ${boss.immunities.join(', ')}`);
  if (boss.rewards.remembrance) lines.push(`Remembrance: ${boss.rewards.remembrance}`);
  if (boss.rewards.greatRune) lines.push(`Great Rune: ${boss.rewards.greatRune}`);
  if (boss.rewards.otherDrops.length > 0) {
    lines.push(`Other Drops: ${boss.rewards.otherDrops.slice(0, 5).join(', ')}`);
  }
  if (boss.combatNotes.length > 0) lines.push(`Notes: ${boss.combatNotes.slice(0, 4).join(' ')}`);
  if (boss.description) lines.push(`Lore: ${boss.description.slice(0, 260)}`);
  return {
    sourceLabel: boss.name,
    text: lines.join('\n'),
  };
}

function formatMaterialSnippet(mat: MaterialRecord): RetrievedSnippet {
  const topLocs = mat.locations.slice(0, 6).map((loc) => {
    const extra = loc.enemyName
      ? ` (dropped by ${loc.enemyName}${loc.chance < 1 ? `, ${Math.round(loc.chance * 1000) / 10}%` : ''})`
      : loc.note
        ? ` (${loc.note})`
        : '';
    return `- ${loc.subLocation}, ${loc.region}${loc.isDlc ? ' [DLC]' : ''} [${loc.source}${loc.quantity > 1 ? ` x${loc.quantity}` : ''}]${extra}`;
  });
  const more = mat.locations.length > 6 ? `\n(+${mat.locations.length - 6} more locations)` : '';
  return {
    sourceLabel: mat.name,
    text: [`Item: ${mat.name}`, mat.summary ? `Effect: ${mat.summary}` : '', `Locations (${mat.locations.length}):`, ...topLocs]
      .filter(Boolean)
      .join('\n') + more,
  };
}

function formatQuestSnippet(q: QuestlineRecord, focusStepIndex: number): RetrievedSnippet {
  const start = Math.max(0, Math.min(focusStepIndex, Math.max(0, q.steps.length - 1)));
  const stepLines = q.steps.slice(0, Math.max(10, start + 4)).map((s, i) => {
    const loc = s.near ? ` [${s.near}]` : '';
    const rew = s.reward ? ` -> Reward: ${s.reward}` : '';
    const warn = s.warn ? ` (Warning: ${s.warn})` : '';
    return `${i + 1}. ${s.title}${loc}: ${s.desc}${rew}${warn}`;
  });
  const more = q.steps.length > stepLines.length ? `\n(+${q.steps.length - stepLines.length} more steps)` : '';
  return {
    sourceLabel: q.name,
    text: [
      `NPC Questline: ${q.name}${q.isDlc ? ' [DLC]' : ''}`,
      q.overview ? `Overview: ${q.overview}` : '',
      q.prereq ? `Missable / Prerequisite: ${q.prereq}` : '',
      ...stepLines,
    ]
      .filter(Boolean)
      .join('\n') + more,
  };
}

function getEquippedGear(char: CharacterProfile, datasets: AssistantDatasets) {
  const weaponsById = new Map(datasets.weapons.map((w) => [w.id, w]));
  const spellsById = new Map(datasets.spells.map((s) => [s.id, s]));
  const talismansById = new Map(datasets.talismans.map((t) => [t.id, t]));

  const weapons = [...char.equipmentSlots.rightHand, ...char.equipmentSlots.leftHand]
    .filter((id): id is number => id !== null)
    .map((id) => weaponsById.get(id))
    .filter((w): w is WeaponItem => Boolean(w));

  const spells = char.equipmentSlots.spells
    .filter((id): id is number => id !== null)
    .map((id) => spellsById.get(id))
    .filter((s): s is SpellItem => Boolean(s));

  const talismans = char.equipmentSlots.talismans
    .filter((id): id is number => id !== null)
    .map((id) => talismansById.get(id))
    .filter((t): t is TalismanItem => Boolean(t));

  return { weapons, spells, talismans };
}

function formatActiveBuildSnippet(
  char: CharacterProfile,
  datasets: AssistantDatasets
): RetrievedSnippet {
  const cls = getStartingClass(char.startingClassId);
  const lv = calculateLevelFromAttributes(char.currentAttributes);
  const a = char.currentAttributes;
  const { weapons, spells, talismans } = getEquippedGear(char, datasets);

  const unmetNotes: string[] = [];
  for (const w of weapons) {
    const status = getWeaponRequirementStatus(w, a, false);
    if (!status.met) {
      unmetNotes.push(`${w.name} needs ${status.missing.map((m) => `+${m.deficit} ${m.label}`).join(', ')}`);
    }
  }
  for (const s of spells) {
    const status = getSpellRequirementStatus(s, a);
    if (!status.met) {
      unmetNotes.push(`${s.name} needs ${status.missing.map((m) => `+${m.deficit} ${m.label}`).join(', ')}`);
    }
  }

  const lines = [
    `Active Build: ${char.name} (${cls.name}, Lv ${lv}, Target Lv ${char.targetLevel})`,
    `Stats: VIG ${a.vigor} | MND ${a.mind} | END ${a.endurance} | STR ${a.strength} | DEX ${a.dexterity} | INT ${a.intelligence} | FAI ${a.faith} | ARC ${a.arcane}`,
  ];
  if (weapons.length) lines.push(`Weapons: ${weapons.map((w) => w.name).join(', ')}`);
  if (spells.length) lines.push(`Spells: ${spells.map((s) => s.name).join(', ')}`);
  if (talismans.length) lines.push(`Talismans: ${talismans.map((t) => t.name).join(', ')}`);
  if (unmetNotes.length) lines.push(`Unmet Requirements: ${unmetNotes.join('; ')}`);
  if (char.goals) lines.push(`Goal: ${char.goals}`);

  return {
    sourceLabel: `${char.name} (Lv ${lv})`,
    text: lines.join('\n'),
  };
}

export function retrieveEldenRingContext(
  query: string,
  datasets: AssistantDatasets,
  activeCharacter: CharacterProfile | null,
  priorMemory?: ConversationMemory | null
): RetrievalResult {
  const prev = priorMemory ?? EMPTY_CONVERSATION_MEMORY;
  const intent = detectQueryIntent(query);
  const normQuery = normalize(query);
  const tokens = tokenizeQuery(query);
  const snippets: RetrievedSnippet[] = [];
  const sources: string[] = [];

  const bossScored = datasets.bosses
    .map((b) => ({ b, score: scoreNameMatch(normQuery, tokens, b.name, b.title) }))
    .filter((x) => x.score >= 30)
    .sort((a, b) => b.score - a.score);
  let matchedBosses = bossScored.slice(0, intent === 'compare' ? 2 : 1).map((x) => x.b);
  let topBossScore = bossScored[0]?.score ?? 0;

  const tierMatch = normQuery.match(/\[?([1-9]|10)\]?/);
  const requestedTier = tierMatch ? Number(tierMatch[1]) : null;
  const materialScored = datasets.materials
    .map((m) => {
      let score = scoreNameMatch(normQuery, tokens, m.name);
      if (requestedTier !== null && m.tier === requestedTier && score > 0) score += 60;
      if (requestedTier !== null && m.tier !== null && m.tier !== requestedTier) score -= 25;
      if (/somber/i.test(normQuery) && /somber/i.test(m.name)) score += 30;
      if (/somber/i.test(normQuery) && !/somber/i.test(m.name) && /smithing stone/i.test(m.name)) {
        score -= 30;
      }
      if (/bell bearing/i.test(normQuery) && /bell bearing/i.test(m.name)) score += 25;
      if (/glovewort/i.test(normQuery) && /glovewort/i.test(m.name)) score += 25;
      return { m, score };
    })
    .filter((x) => x.score >= 35)
    .sort((a, b) => b.score - a.score);
  let matchedMaterials = materialScored.slice(0, 2).map((x) => x.m);
  const topMaterialScore = materialScored[0]?.score ?? 0;

  // Do not let "Bell Bearing Hunter" hijack queries for Miner's / Glovewort / other Bell Bearing items.
  if (topMaterialScore >= 80 && !/\bhunter\b/i.test(normQuery)) {
    const filteredBosses = bossScored.filter((x) => !/bell bearing hunter/i.test(x.b.name));
    matchedBosses = filteredBosses.slice(0, intent === 'compare' ? 2 : 1).map((x) => x.b);
    topBossScore = filteredBosses[0]?.score ?? 0;
  }

  const questScored = datasets.questlines
    .map((q) => ({
      q,
      score: scoreNameMatch(normQuery, tokens, q.name, q.id.replace(/[-_]/g, ' ')),
    }))
    .filter((x) => x.score >= 28)
    .sort((a, b) => b.score - a.score);
  let matchedQuestlines = questScored.slice(0, 1).map((x) => x.q);
  const topQuestScore = questScored[0]?.score ?? 0;

  let matchedWeapons = datasets.weapons
    .map((w) => ({ w, score: scoreNameMatch(normQuery, tokens, w.name) }))
    .filter((x) => x.score >= 52)
    .sort((a, b) => b.score - a.score)
    .slice(0, intent === 'compare' ? 2 : 1)
    .map((x) => x.w);

  let matchedSpells = datasets.spells
    .map((s) => ({ s, score: scoreNameMatch(normQuery, tokens, s.name) }))
    .filter((x) => x.score >= 52)
    .sort((a, b) => b.score - a.score)
    .slice(0, 1)
    .map((x) => x.s);

  const matchedTalismans = datasets.talismans
    .map((t) => ({ t, score: scoreNameMatch(normQuery, tokens, t.name) }))
    .filter((x) => x.score >= 60)
    .sort((a, b) => b.score - a.score)
    .slice(0, 1)
    .map((x) => x.t);

  const matchedArmor = datasets.armor
    .map((ar) => ({ ar, score: scoreNameMatch(normQuery, tokens, ar.name) }))
    .filter((x) => x.score >= 65)
    .sort((a, b) => b.score - a.score)
    .slice(0, 1)
    .map((x) => x.ar);

  const explicitEntityCount =
    matchedBosses.length +
    matchedMaterials.length +
    matchedQuestlines.length +
    matchedWeapons.length +
    matchedSpells.length +
    matchedTalismans.length +
    matchedArmor.length;

  let usedPriorContext = false;
  let questStepIndex = 0;

  // For compare queries with only one newly named weapon/boss, pull in the previously discussed one!
  if (intent === 'compare') {
    if (matchedWeapons.length === 1 && prev.weaponId && matchedWeapons[0].id !== prev.weaponId) {
      const prevW = datasets.weapons.find((w) => w.id === prev.weaponId);
      if (prevW) {
        matchedWeapons = [prevW, matchedWeapons[0]];
        usedPriorContext = true;
      }
    }
    if (matchedBosses.length === 1 && prev.bossId && matchedBosses[0].id !== prev.bossId) {
      const prevB = datasets.bosses.find((b) => b.id === prev.bossId);
      if (prevB) {
        matchedBosses = [prevB, matchedBosses[0]];
        usedPriorContext = true;
      }
    }
  }

  // If no explicit entity matched and it's a conversational follow-up, carry forward the active topic!
  const isBuildOnlyQuestion =
    (intent === 'build_review' || intent === 'build_recommend') &&
    !/\b(she|he|it|her|him|them|this boss|that boss)\b/i.test(query);

  if (explicitEntityCount === 0 && !isBuildOnlyQuestion && intent !== 'recap' && prev.primaryFocus) {
    if (
      (intent === 'quest_next' || intent === 'quest_missable') &&
      prev.questlineId
    ) {
      const q = datasets.questlines.find((x) => x.id === prev.questlineId);
      if (q) {
        matchedQuestlines = [q];
        questStepIndex = intent === 'quest_next' ? prev.questStepIndex : prev.questStepIndex;
        usedPriorContext = true;
      }
    } else if (prev.primaryFocus === 'boss' && prev.bossId) {
      const b = datasets.bosses.find((x) => x.id === prev.bossId);
      if (b) {
        matchedBosses = [b];
        usedPriorContext = true;
      }
    } else if (prev.primaryFocus === 'material' && prev.materialId !== null) {
      const m = datasets.materials.find((x) => x.id === prev.materialId);
      if (m) {
        matchedMaterials = [m];
        usedPriorContext = true;
      }
    } else if (prev.primaryFocus === 'questline' && prev.questlineId) {
      const q = datasets.questlines.find((x) => x.id === prev.questlineId);
      if (q) {
        matchedQuestlines = [q];
        questStepIndex = prev.questStepIndex;
        usedPriorContext = true;
      }
    } else if (prev.primaryFocus === 'weapon' && prev.weaponId !== null) {
      const w = datasets.weapons.find((x) => x.id === prev.weaponId);
      if (w) {
        matchedWeapons = [w];
        usedPriorContext = true;
      }
    } else if (prev.primaryFocus === 'spell' && prev.spellId !== null) {
      const s = datasets.spells.find((x) => x.id === prev.spellId);
      if (s) {
        matchedSpells = [s];
        usedPriorContext = true;
      }
    } else if (prev.primaryFocus === 'talisman' && prev.talismanId !== null) {
      const t = datasets.talismans.find((x) => x.id === prev.talismanId);
      if (t) {
        matchedTalismans.push(t);
        usedPriorContext = true;
      }
    } else if (prev.primaryFocus === 'armor' && prev.armorId !== null) {
      const ar = datasets.armor.find((x) => x.id === prev.armorId);
      if (ar) {
        matchedArmor.push(ar);
        usedPriorContext = true;
      }
    }
  } else if (matchedQuestlines.length > 0 && matchedQuestlines[0].id === prev.questlineId) {
    questStepIndex = prev.questStepIndex;
  }

  // Decide dominant focus for this turn
  let focusKind: FocusKind | null = null;
  if (matchedQuestlines.length > 0 && (intent.startsWith('quest_') || topQuestScore >= topBossScore)) {
    focusKind = 'questline';
  }
  if (matchedMaterials.length > 0 && topMaterialScore >= topBossScore && topMaterialScore >= topQuestScore) {
    focusKind = 'material';
  }
  if (matchedBosses.length > 0 && (!focusKind || (topBossScore > topMaterialScore && !(intent.startsWith('quest_') && matchedQuestlines.length > 0)))) {
    focusKind = 'boss';
  }
  if (!focusKind && matchedWeapons.length > 0) focusKind = 'weapon';
  if (!focusKind && matchedSpells.length > 0) focusKind = 'spell';
  if (!focusKind && matchedTalismans.length > 0) focusKind = 'talisman';
  if (!focusKind && matchedArmor.length > 0) focusKind = 'armor';
  if (isBuildOnlyQuestion) focusKind = 'build';
  if (!focusKind && prev.primaryFocus && intent === 'recap') focusKind = prev.primaryFocus;

  const matchedOtherGear: Array<{ name: string; kind: string; detail: string; locationHint?: string }> = [];
  for (const t of matchedTalismans) {
    const locs = datasets.locationsData?.items[`talisman:${t.id}`];
    const hint = locs?.[0] ? `${locs[0].area}${locs[0].grace ? ` (near ${locs[0].grace})` : ''}` : undefined;
    matchedOtherGear.push({
      name: t.name,
      kind: 'Talisman',
      detail: `${t.summary || `Wt ${t.weight}`}${t.description ? ` — ${t.description.slice(0, 180)}` : ''}`,
      locationHint: hint,
    });
  }
  for (const ar of matchedArmor) {
    matchedOtherGear.push({
      name: ar.name,
      kind: `${ar.category} Armor`,
      detail: `Wt ${ar.weight} · Poise ${ar.resistances.poise} · Physical Negation ${ar.absorptions.physical}%`,
    });
  }

  const wantsBuild =
    Boolean(activeCharacter) &&
    (isBuildOnlyQuestion ||
      intent === 'strategy' ||
      intent === 'requirements' ||
      intent === 'compare' ||
      /\b(my build|my character|my stats|my loadout|my weapon|with my|level next|should i level|recommend|advice|upgrade|can i beat|how should i fight)\b/i.test(
        query
      ));
  const includesBuildContext = Boolean(activeCharacter && (wantsBuild || matchedBosses.length > 0));

  for (const b of matchedBosses) {
    const sn = formatBossSnippet(b);
    snippets.push(sn);
    sources.push(sn.sourceLabel);
  }
  for (const m of matchedMaterials) {
    const sn = formatMaterialSnippet(m);
    snippets.push(sn);
    sources.push(sn.sourceLabel);
  }
  for (const q of matchedQuestlines) {
    const sn = formatQuestSnippet(q, questStepIndex);
    snippets.push(sn);
    sources.push(sn.sourceLabel);
  }
  for (const w of matchedWeapons) {
    const locs = datasets.locationsData?.items[`weapon:${w.id}`];
    const locLine = locs?.[0]
      ? `\nLocation: ${locs[0].area}${locs[0].grace ? ` (near ${locs[0].grace})` : ''} — ${locs[0].note || locs[0].source}`
      : '';
    const sn: RetrievedSnippet = {
      sourceLabel: w.name,
      text: `Weapon: ${w.name} (${w.category}) | Wt ${w.weight} | Req STR ${w.requirements.strength} DEX ${w.requirements.dexterity} INT ${w.requirements.intelligence} FAI ${w.requirements.faith} ARC ${w.requirements.arcane} | Upgrade: ${w.upgradeMaterial}${w.skillName ? ` | Skill: ${w.skillName}` : ''}${locLine}\nDescription: ${w.description.slice(0, 220)}`,
    };
    snippets.push(sn);
    sources.push(sn.sourceLabel);
  }
  for (const s of matchedSpells) {
    const locs = datasets.locationsData?.items[`spell:${s.id}`];
    const locLine = locs?.[0]
      ? `\nLocation: ${locs[0].area}${locs[0].grace ? ` (near ${locs[0].grace})` : ''}`
      : '';
    const sn: RetrievedSnippet = {
      sourceLabel: s.name,
      text: `${s.category}: ${s.name} | ${s.fpCost} FP | ${s.slotsUsed} slot(s) | Req INT ${s.requirements.intelligence} FAI ${s.requirements.faith} ARC ${s.requirements.arcane}${locLine}\n${s.summary || s.description.slice(0, 200)}`,
    };
    snippets.push(sn);
    sources.push(sn.sourceLabel);
  }
  for (const og of matchedOtherGear.slice(0, 2)) {
    const sn: RetrievedSnippet = {
      sourceLabel: og.name,
      text: `${og.kind}: ${og.name} — ${og.detail}${og.locationHint ? `\nLocation: ${og.locationHint}` : ''}`,
    };
    snippets.push(sn);
    sources.push(sn.sourceLabel);
  }

  if (includesBuildContext && activeCharacter) {
    const buildSn = formatActiveBuildSnippet(activeCharacter, datasets);
    snippets.push(buildSn);
    sources.push(buildSn.sourceLabel);
  }

  // Build updated conversation memory for the next turn
  const nextBossId = matchedBosses[0]?.id ?? prev.bossId;
  const nextMaterialId = matchedMaterials[0]?.id ?? prev.materialId;
  const nextQuestlineId = matchedQuestlines[0]?.id ?? prev.questlineId;
  const nextWeaponId = matchedWeapons[matchedWeapons.length - 1]?.id ?? prev.weaponId;
  const nextSpellId = matchedSpells[0]?.id ?? prev.spellId;
  const nextTalismanId = matchedTalismans[0]?.id ?? prev.talismanId;
  const nextArmorId = matchedArmor[0]?.id ?? prev.armorId;

  let nextQuestStepIndex = prev.questStepIndex;
  if (matchedQuestlines.length > 0) {
    const q = matchedQuestlines[0];
    if (q.id !== prev.questlineId) {
      nextQuestStepIndex = intent === 'quest_next' ? Math.min(3, Math.max(0, q.steps.length - 1)) : Math.min(2, q.steps.length - 1);
    } else if (intent === 'quest_next') {
      nextQuestStepIndex = Math.min(q.steps.length - 1, prev.questStepIndex + 1);
    }
  }

  let lastTopicLabel = prev.lastTopicLabel;
  if (focusKind === 'boss' && matchedBosses[0]) lastTopicLabel = matchedBosses[0].name;
  else if (focusKind === 'material' && matchedMaterials[0]) lastTopicLabel = matchedMaterials[0].name;
  else if (focusKind === 'questline' && matchedQuestlines[0]) lastTopicLabel = matchedQuestlines[0].name;
  else if (focusKind === 'weapon' && matchedWeapons[matchedWeapons.length - 1]) {
    lastTopicLabel = matchedWeapons[matchedWeapons.length - 1].name;
  } else if (focusKind === 'spell' && matchedSpells[0]) lastTopicLabel = matchedSpells[0].name;
  else if (focusKind === 'talisman' && matchedTalismans[0]) lastTopicLabel = matchedTalismans[0].name;
  else if (focusKind === 'armor' && matchedArmor[0]) lastTopicLabel = matchedArmor[0].name;
  else if (focusKind === 'build' && activeCharacter) lastTopicLabel = `${activeCharacter.name}'s build`;

  const nextMemory: ConversationMemory = {
    bossId: nextBossId,
    materialId: nextMaterialId,
    questlineId: nextQuestlineId,
    questStepIndex: nextQuestStepIndex,
    weaponId: nextWeaponId,
    spellId: nextSpellId,
    talismanId: nextTalismanId,
    armorId: nextArmorId,
    primaryFocus: focusKind ?? prev.primaryFocus,
    lastTopicLabel,
    lastIntent: intent,
    recentTopics: pushUniqueTopic(prev.recentTopics, lastTopicLabel),
  };

  return {
    snippets,
    contextText: snippets.map((s) => s.text).join('\n\n'),
    sources: Array.from(new Set(sources)),
    intent,
    usedPriorContext,
    focusKind,
    matchedBosses,
    matchedMaterials,
    matchedQuestlines,
    matchedWeapons,
    matchedSpells,
    matchedOtherGear,
    includesBuildContext,
    nextMemory,
  };
}

export function buildSystemPrompt(
  contextText: string,
  memory?: ConversationMemory | null
): string {
  const topicNote = memory?.lastTopicLabel
    ? `Active conversation topic: ${memory.lastTopicLabel}${memory.recentTopics.length > 1 ? ` (earlier in this chat: ${memory.recentTopics.slice(0, -1).join(', ')})` : ''}.`
    : 'No prior active topic yet.';

  return [
    `You are ${ASSISTANT_NAME}, a sharp, conversational, knowledgeable companion strictly dedicated to the video game Elden Ring (including Shadow of the Erdtree).`,
    'STRICT RULES:',
    '1. ONLY answer questions about Elden Ring (bosses, combat, builds, weapons, armor, spells, talismans, Smithing Stones, Bell Bearings, locations, NPC questlines, and lore).',
    '2. If the user asks about anything unrelated to Elden Ring (coding, math, real-world facts, other games, recipes, weather, etc.), strictly refuse in one short sentence as Aurell.',
    '3. Keep track of the ongoing conversation history and respond directly to the user’s exact question — do NOT just dump raw database tables.',
    '4. Treat the VERIFIED CONTEXT block below as ground truth for all numbers (HP, defense, negations, poise, status thresholds, stat requirements, and locations). Never invent numbers that are not in the context.',
    '5. Speak naturally and concisely, tailoring strategy and recommendations to the active character when provided.',
    topicNote,
    contextText
      ? `\nVERIFIED CONTEXT:\n${contextText}`
      : '\nVERIFIED CONTEXT: No exact database entry matched; answer strictly using general Elden Ring knowledge and flag uncertainty.',
  ].join('\n');
}

// --- Conversational response builders ---

function analyzeBossNegations(boss: BossRecord): {
  weakest: Array<{ label: string; value: number }>;
  strongest: Array<{ label: string; value: number }>;
} {
  if (!boss.negations) return { weakest: [], strongest: [] };
  const entries = [
    { label: 'Physical', value: boss.negations.standard },
    { label: 'Strike', value: boss.negations.strike },
    { label: 'Slash', value: boss.negations.slash },
    { label: 'Pierce', value: boss.negations.pierce },
    { label: 'Magic', value: boss.negations.magic },
    { label: 'Fire', value: boss.negations.fire },
    { label: 'Lightning', value: boss.negations.lightning },
    { label: 'Holy', value: boss.negations.holy },
  ].filter((e): e is { label: string; value: number } => typeof e.value === 'number');

  const sorted = [...entries].sort((a, b) => a.value - b.value);
  return {
    weakest: sorted.slice(0, 2),
    strongest: sorted.slice(-2).reverse(),
  };
}

function analyzeBossStatuses(boss: BossRecord): Array<{ label: string; value: number }> {
  if (!boss.statusResistances) return [];
  const entries = [
    { label: 'Bleed', value: boss.statusResistances.blood },
    { label: 'Frostbite', value: boss.statusResistances.frost },
    { label: 'Scarlet Rot', value: boss.statusResistances.scarletRot },
    { label: 'Poison', value: boss.statusResistances.poison },
    { label: 'Sleep', value: boss.statusResistances.sleep },
    { label: 'Madness', value: boss.statusResistances.madness },
  ].filter((e): e is { label: string; value: number } => typeof e.value === 'number' && e.value > 0 && e.value < 9999);
  return entries.sort((a, b) => a.value - b.value).slice(0, 3);
}

function getBuildReadinessNote(
  char: CharacterProfile,
  datasets: AssistantDatasets,
  boss?: BossRecord
): string {
  const a = char.currentAttributes;
  const lv = calculateLevelFromAttributes(a);
  const { weapons, spells } = getEquippedGear(char, datasets);
  const notes: string[] = [];

  if (weapons.length > 0) {
    const unmetW = weapons
      .map((w) => ({ w, st: getWeaponRequirementStatus(w, a, false) }))
      .filter((x) => !x.st.met);
    if (unmetW.length > 0) {
      notes.push(
        `Right now ${char.name} doesn't meet the requirements for ${unmetW
          .map((x) => `${x.w.name} (short ${x.st.missing.map((m) => `+${m.deficit} ${m.label}`).join(', ')})`)
          .join('; ')}, so fix that first.`
      );
    } else if (boss?.negations) {
      const lead = weapons[0];
      const dmgParts: Array<{ type: string; neg: number | null }> = [];
      if (lead.damage.magic > 0) dmgParts.push({ type: 'Magic', neg: boss.negations.magic });
      if (lead.damage.fire > 0) dmgParts.push({ type: 'Fire', neg: boss.negations.fire });
      if (lead.damage.lightning > 0) dmgParts.push({ type: 'Lightning', neg: boss.negations.lightning });
      if (lead.damage.holy > 0) dmgParts.push({ type: 'Holy', neg: boss.negations.holy });
      const toughSplit = dmgParts.find((d) => d.neg !== null && d.neg >= 50);
      const greatSplit = dmgParts.find((d) => d.neg !== null && d.neg <= 15);
      if (toughSplit) {
        notes.push(
          `Heads up with ${lead.name}: ${boss.name} has ${toughSplit.neg}% ${toughSplit.type} negation, so a backup physical or lower-resistance infusion will hit harder.`
        );
      } else if (greatSplit) {
        notes.push(
          `${lead.name} lines up nicely here — ${boss.name} only has ${greatSplit.neg}% ${greatSplit.type} negation.`
        );
      } else {
        notes.push(
          `${char.name} (Lv ${lv}) meets the requirements for ${lead.name} and can take it straight into this fight.`
        );
      }
    }
  }

  const unmetS = spells
    .map((s) => ({ s, st: getSpellRequirementStatus(s, a) }))
    .filter((x) => !x.st.met);
  if (unmetS.length > 0 && unmetS.length <= 2) {
    notes.push(
      `Your equipped spell ${unmetS.map((x) => `${x.s.name} needs ${x.st.missing.map((m) => `+${m.deficit} ${m.label}`).join(', ')}`).join(', ')}.`
    );
  }

  if (boss && boss.health.total !== null) {
    if (boss.health.total >= 20000 && a.vigor < 40) {
      notes.push(
        `Your Vigor is ${a.vigor} — for an endgame fight with ${boss.health.total.toLocaleString('en-US')} HP, bumping Vigor toward 40–60 will save you from getting one-shot.`
      );
    } else if (boss.health.total >= 10000 && a.vigor < 30) {
      notes.push(`With Vigor at ${a.vigor}, expect big chunks of damage — consider investing a few levels into Vigor first.`);
    }
  }

  return notes.join(' ');
}

function answerBoss(
  boss: BossRecord,
  intent: QueryIntent,
  usedPriorContext: boolean,
  activeCharacter: CharacterProfile | null,
  datasets: AssistantDatasets
): string {
  const { weakest, strongest } = analyzeBossNegations(boss);
  const statuses = analyzeBossStatuses(boss);
  const lead = usedPriorContext ? `Still talking about ${boss.name} — ` : '';

  if (intent === 'weakness') {
    const bits: string[] = [];
    if (weakest.length > 0) {
      bits.push(
        `${lead}your best damage types against ${boss.name} are ${weakest.map((e) => `${e.label} (${e.value}% negation)`).join(' and ')}.`
      );
    } else if (boss.weaknesses.length > 0) {
      bits.push(`${lead}${boss.name} is weak to ${boss.weaknesses.slice(0, 5).join(', ')}.`);
    } else {
      bits.push(`${lead}I don't have exact damage negation splits recorded for ${boss.name}.`);
    }
    if (strongest.length > 0) {
      bits.push(
        `Avoid leaning on ${strongest.map((e) => `${e.label} (${e.value}%)`).join(' or ')}, since ${boss.name} shrugs those off best.`
      );
    }
    if (statuses.length > 0) {
      bits.push(
        `For status procs, the lowest thresholds are ${statuses.map((s) => `${s.label} (${s.value})`).join(', ')}.`
      );
    }
    if (boss.immunities.length > 0) {
      bits.push(`Immune to: ${boss.immunities.join(', ')}.`);
    }
    if (activeCharacter) {
      const bNote = getBuildReadinessNote(activeCharacter, datasets, boss);
      if (bNote) bits.push(bNote);
    }
    return bits.join('\n\n');
  }

  if (intent === 'phase2') {
    const phaseNotes = boss.combatNotes.filter((n) => /phase\s*2|second phase|transition|half|rot|bloom|serpent|radahn|goddess|flame/i.test(n));
    const lines: string[] = [];
    if (boss.title) {
      lines.push(`${lead}the phase 2 / alternate form on record is ${boss.title}.`);
    } else if (boss.health.phases && boss.health.phases.length > 1) {
      const pList = boss.health.phases
        .map((p) => `${p.phase}: ${p.hp !== null ? `${p.hp.toLocaleString('en-US')} HP` : 'shared/unknown HP'}`)
        .join(' · ');
      lines.push(`${lead}${boss.name} has multiple phases (${pList}).`);
    } else {
      lines.push(
        `${lead}I don't have a separate phase 2 HP bar listed for ${boss.name} (total NG HP is ${boss.health.total !== null ? boss.health.total.toLocaleString('en-US') : 'unknown'}).`
      );
    }
    if (phaseNotes.length > 0) {
      lines.push(phaseNotes.slice(0, 2).join(' '));
    } else if (boss.combatNotes[0]) {
      lines.push(`Key fight note: ${boss.combatNotes[0]}`);
    }
    if (weakest.length > 0) {
      lines.push(`Stick with ${weakest.map((w) => w.label).join(' / ')} damage and keep your defensive spacing tighter once aggression ramps up.`);
    }
    return lines.join('\n\n');
  }

  if (intent === 'drops') {
    const items: string[] = [];
    if (boss.rewards.runes !== null) items.push(`${boss.rewards.runes.toLocaleString('en-US')} runes`);
    if (boss.rewards.remembrance) items.push(boss.rewards.remembrance);
    if (boss.rewards.greatRune) items.push(boss.rewards.greatRune);
    items.push(...boss.rewards.otherDrops.slice(0, 6));
    if (items.length === 0) {
      return `${lead}I don't have specific item drops logged for ${boss.name} beyond the victory flag.`;
    }
    return `${lead}defeating ${boss.name} gives you ${items.join(', ')}.`;
  }

  if (intent === 'location') {
    const reqText = boss.optional ? 'optional' : 'required';
    let reply = `${lead}you'll find ${boss.name} in ${boss.subLocation}, ${boss.region}${boss.isDlc ? ' (Shadow of the Erdtree)' : ''}. This fight is ${reqText}.`;
    if (boss.prerequisites.length > 0) {
      reply += `\n\nPrerequisite: ${boss.prerequisites.join(' ')}`;
    }
    if (boss.encounters.length > 1) {
      const others = boss.encounters
        .slice(1, 3)
        .map((e) => `${e.subLocation} (${e.region})`)
        .join(', ');
      reply += `\n\nAlso encountered at: ${others}.`;
    }
    return reply;
  }

  if (intent === 'stats') {
    const negParts = boss.negations
      ? `Physical ${boss.negations.standard ?? '?'}% · Strike ${boss.negations.strike ?? '?'}% · Slash ${boss.negations.slash ?? '?'}% · Pierce ${boss.negations.pierce ?? '?'}% · Magic ${boss.negations.magic ?? '?'}% · Fire ${boss.negations.fire ?? '?'}% · Lightning ${boss.negations.lightning ?? '?'}% · Holy ${boss.negations.holy ?? '?'}%`
      : 'Not verified yet.';
    const parts = [
      `${lead}${boss.name} has ${boss.health.total !== null ? boss.health.total.toLocaleString('en-US') : 'unknown'} HP on NG, ${boss.defense ?? 'unknown'} defense, and ${boss.poise ?? 'unknown'} poise/stance.`,
      `Negations: ${negParts}`,
    ];
    if (statuses.length > 0) {
      parts.push(`Lowest status thresholds: ${statuses.map((s) => `${s.label} ${s.value}`).join(' · ')}`);
    }
    return parts.join('\n\n');
  }

  if (intent === 'lore') {
    const desc = boss.description
      ? boss.description
      : `${boss.name} is a ${boss.category} encountered in ${boss.subLocation}, ${boss.region}${boss.isDlc ? ' in the Land of Shadow' : ''}.`;
    let reply = `${lead}${desc}`;
    if (boss.rewards.remembrance) {
      reply += `\n\nTheir remembrance is the ${boss.rewards.remembrance}, which you can turn in at Roundtable Hold (or duplicate at a Walking Mausoleum).`;
    }
    return reply;
  }

  // 'strategy' or 'general' — conversational tailored breakdown!
  const opener = usedPriorContext
    ? `For ${boss.name} (${boss.subLocation}, ${boss.region}):`
    : `${boss.name} (${boss.category}${boss.isDlc ? ', DLC' : ''}) awaits in ${boss.subLocation}, ${boss.region} with ${boss.health.total !== null ? `${boss.health.total.toLocaleString('en-US')} HP` : 'unknown HP'} and ${boss.poise ?? 'unknown'} poise.`;

  const paragraphs: string[] = [opener];
  if (weakest.length > 0 || statuses.length > 0) {
    const tipBits: string[] = [];
    if (weakest.length > 0) {
      tipBits.push(`hit them with ${weakest.map((e) => `${e.label} (${e.value}% neg)`).join(' or ')}`);
    }
    if (statuses.length > 0) {
      tipBits.push(`consider ${statuses.slice(0, 2).map((s) => s.label).join(' or ')} (lowest buildup thresholds)`);
    }
    if (strongest.length > 0) {
      tipBits.push(`don't rely on ${strongest[0].label} (${strongest[0].value}% neg)`);
    }
    paragraphs.push(`Best angle: ${tipBits.join('; ')}.`);
  }
  if (boss.combatNotes.length > 0) {
    paragraphs.push(boss.combatNotes[0]);
  }
  if (activeCharacter) {
    const bNote = getBuildReadinessNote(activeCharacter, datasets, boss);
    if (bNote) paragraphs.push(bNote);
  }
  paragraphs.push(`Ask me if you want phase 2 tips, drops, lore, or full stats.`);
  return paragraphs.join('\n\n');
}

function findMatchingBellBearing(mat: MaterialRecord, datasets: AssistantDatasets): MaterialRecord | null {
  if (mat.tier === null) return null;
  if (mat.category === 'smithing_stone') {
    const bbTier = Math.ceil(mat.tier / 2);
    if (bbTier >= 1 && bbTier <= 4) {
      return (
        datasets.materials.find(
          (m) => m.category === 'miner_bell_bearing' && /smithing-stone miner/i.test(m.name) && m.tier === bbTier
        ) ?? null
      );
    }
  }
  if (mat.category === 'somber_stone') {
    const bbTier = Math.ceil(mat.tier / 2);
    if (bbTier >= 1 && bbTier <= 5) {
      return (
        datasets.materials.find(
          (m) => m.category === 'miner_bell_bearing' && /somberstone miner/i.test(m.name) && m.tier === bbTier
        ) ?? null
      );
    }
  }
  return null;
}

function answerMaterial(
  mat: MaterialRecord,
  usedPriorContext: boolean,
  datasets: AssistantDatasets
): string {
  const lead = usedPriorContext ? `Still on ${mat.name} — ` : '';
  const locs = mat.locations;
  if (locs.length === 0) {
    return `${lead}I don't have exact pickup spots logged for ${mat.name} yet, check the Materials tab for updates.`;
  }

  const bestLoc = locs[0];
  const sourceDetail = bestLoc.enemyName
    ? `dropped by ${bestLoc.enemyName}${bestLoc.chance < 1 ? ` (${Math.round(bestLoc.chance * 1000) / 10}% chance)` : ''}`
    : bestLoc.note
      ? bestLoc.note
      : `found as a ${bestLoc.source} pickup${bestLoc.quantity > 1 ? ` (×${bestLoc.quantity})` : ''}`;

  const lines: string[] = [
    `${lead}the best spot I have for ${mat.name} is ${bestLoc.subLocation}, ${bestLoc.region}${bestLoc.isDlc ? ' (DLC)' : ''} — ${sourceDetail}.`,
  ];

  if (locs.length > 1) {
    const more = locs
      .slice(1, 4)
      .map((l) => `${l.subLocation}, ${l.region}${l.isDlc ? ' [DLC]' : ''}${l.enemyName ? ` (${l.enemyName})` : ''}`)
      .join('; ');
    lines.push(`Other nearby/reliable spots: ${more}${locs.length > 4 ? ` (+${locs.length - 4} more in the Materials tab)` : ''}.`);
  }

  const bb = findMatchingBellBearing(mat, datasets);
  if (bb && bb.locations[0]) {
    lines.push(
      `Want unlimited copies? Grab ${bb.name} at ${bb.locations[0].subLocation}, ${bb.locations[0].region} and turn it in to the Twin Maiden Husks.`
    );
  }
  return lines.join('\n\n');
}

function answerQuestline(
  q: QuestlineRecord,
  intent: QueryIntent,
  priorStepIndex: number,
  usedPriorContext: boolean
): string {
  const lead = usedPriorContext ? `Continuing ${q.name} — ` : '';

  if (intent === 'quest_missable') {
    const warns = q.steps
      .filter((s) => s.warn)
      .map((s) => `${s.title}: ${s.warn}`);
    const parts: string[] = [];
    if (q.prereq) {
      parts.push(`${lead}watch out for this before progressing too far: ${q.prereq}`);
    } else {
      parts.push(`${lead}no hard lock-out prerequisite is flagged at the top of ${q.name}, though advancing late-game story triggers can still alter NPC positions.`);
    }
    if (warns.length > 0) {
      parts.push(`Step warnings:\n${warns.slice(0, 3).map((w) => `• ${w}`).join('\n')}`);
    }
    return parts.join('\n\n');
  }

  if (intent === 'quest_next') {
    const idx = Math.min(Math.max(0, priorStepIndex), q.steps.length - 1);
    const step = q.steps[idx];
    const nextStep = q.steps[idx + 1];
    if (!step) return `${lead}you've reached the end of the tracked steps for ${q.name}.`;
    const parts = [
      `${lead}step ${idx + 1} of ${q.steps.length}: **${step.title}**${step.near ? ` (${step.near})` : ''}\n${step.desc}`,
    ];
    if (step.reward) parts.push(`Reward here: ${step.reward}.`);
    if (step.warn) parts.push(`Watch out: ${step.warn}`);
    if (nextStep) {
      parts.push(`Ask "what's next?" when you're ready for step ${idx + 2} (${nextStep.title}).`);
    } else {
      parts.push(`That's the final step in ${q.name}!`);
    }
    return parts.join('\n\n');
  }

  // Overview / general
  const firstSteps = q.steps.slice(0, 3).map((s, i) => `${i + 1}. ${s.title}${s.near ? ` (${s.near})` : ''} — ${s.desc}`);
  const parts = [
    q.overview ? `${lead}${q.overview}` : `${lead}here's how to start ${q.name} (${q.steps.length} steps total).`,
  ];
  if (q.prereq) parts.push(`Head's up: ${q.prereq}`);
  if (firstSteps.length > 0) parts.push(firstSteps.join('\n'));
  if (q.steps.length > 3) {
    parts.push(`Say "what's next?" and I'll walk you through step 4 onward one at a time, or ask if it's missable.`);
  }
  return parts.join('\n\n');
}

function answerWeapon(
  w: WeaponItem,
  intent: QueryIntent,
  usedPriorContext: boolean,
  activeCharacter: CharacterProfile | null,
  datasets: AssistantDatasets
): string {
  const lead = usedPriorContext ? `About ${w.name} — ` : '';
  const locs = datasets.locationsData?.items[`weapon:${w.id}`];

  if (intent === 'location') {
    if (locs?.[0]) {
      return `${lead}you can find ${w.name} in ${locs[0].area}${locs[0].grace ? ` (near ${locs[0].grace})` : ''}${locs[0].note ? ` — ${locs[0].note}` : ''}.`;
    }
    return `${lead}I don't have an exact pickup coordinate mapped for ${w.name} yet, check the Equipment tab for linked boss drops.`;
  }

  if (intent === 'lore') {
    return `${lead}${w.description || `${w.name} is a ${w.category} upgraded with ${w.upgradeMaterial}.`}`;
  }

  const reqs = `STR ${w.requirements.strength}, DEX ${w.requirements.dexterity}, INT ${w.requirements.intelligence}, FAI ${w.requirements.faith}, ARC ${w.requirements.arcane}`;
  const reqNote = activeCharacter
    ? (() => {
        const st = getWeaponRequirementStatus(w, activeCharacter.currentAttributes, false);
        return st.met
          ? `${activeCharacter.name} can wield it right now.`
          : `${activeCharacter.name} is short ${st.missing.map((m) => `+${m.deficit} ${m.label}`).join(', ')}.`;
      })()
    : '';

  if (intent === 'requirements') {
    return `${lead}${w.name} (${w.category}) requires ${reqs}, weighs ${w.weight}, and upgrades with ${w.upgradeMaterial}.${reqNote ? ` ${reqNote}` : ''}`;
  }

  const parts = [
    `${lead}${w.name} is a ${w.category} weighing ${w.weight} (${w.upgradeMaterial}${w.skillName ? `, skill: ${w.skillName}` : ''}).`,
    `Requirements: ${reqs}.${reqNote ? ` ${reqNote}` : ''}`,
  ];
  if (locs?.[0]) {
    parts.push(`Found in ${locs[0].area}${locs[0].grace ? ` (near ${locs[0].grace})` : ''}.`);
  }
  return parts.join('\n\n');
}

function answerWeaponCompare(
  a: WeaponItem,
  b: WeaponItem,
  activeCharacter: CharacterProfile | null
): string {
  const baseA = a.damage.physical + a.damage.magic + a.damage.fire + a.damage.lightning + a.damage.holy;
  const baseB = b.damage.physical + b.damage.magic + b.damage.fire + b.damage.lightning + b.damage.holy;
  const lines = [
    `Comparing ${a.name} vs ${b.name}:`,
    `• ${a.name} (${a.category}): base total ${baseA} damage · Wt ${a.weight} · ${a.upgradeMaterial}${a.skillName ? ` · ${a.skillName}` : ''}`,
    `• ${b.name} (${b.category}): base total ${baseB} damage · Wt ${b.weight} · ${b.upgradeMaterial}${b.skillName ? ` · ${b.skillName}` : ''}`,
  ];
  if (activeCharacter) {
    const stA = getWeaponRequirementStatus(a, activeCharacter.currentAttributes, false);
    const stB = getWeaponRequirementStatus(b, activeCharacter.currentAttributes, false);
    if (stA.met && !stB.met) {
      lines.push(`For ${activeCharacter.name} right now, ${a.name} is ready to use while ${b.name} is missing ${stB.missing.map((m) => `+${m.deficit} ${m.label}`).join(', ')}.`);
    } else if (stB.met && !stA.met) {
      lines.push(`For ${activeCharacter.name} right now, ${b.name} is ready to use while ${a.name} is missing ${stA.missing.map((m) => `+${m.deficit} ${m.label}`).join(', ')}.`);
    } else {
      lines.push(`Both compare on your current stats — check the Damage Calculator tab if you want exact scaling at your upgrade level.`);
    }
  }
  return lines.join('\n\n');
}

function answerBuildReview(
  char: CharacterProfile,
  intent: QueryIntent,
  datasets: AssistantDatasets
): string {
  const cls = getStartingClass(char.startingClassId);
  const a = char.currentAttributes;
  const lv = calculateLevelFromAttributes(a);
  const { weapons, spells, talismans } = getEquippedGear(char, datasets);

  const offensive = [
    { label: 'Strength', value: a.strength },
    { label: 'Dexterity', value: a.dexterity },
    { label: 'Intelligence', value: a.intelligence },
    { label: 'Faith', value: a.faith },
    { label: 'Arcane', value: a.arcane },
  ].sort((x, y) => y.value - x.value);

  const primaryStat = offensive[0];
  const parts = [
    `${char.name} is currently a Lv ${lv} ${cls.name} (target Lv ${char.targetLevel}) leaning toward ${primaryStat.label} (${primaryStat.value}).`,
    `Stats: VIG ${a.vigor} · MND ${a.mind} · END ${a.endurance} · STR ${a.strength} · DEX ${a.dexterity} · INT ${a.intelligence} · FAI ${a.faith} · ARC ${a.arcane}.`,
  ];

  const advice: string[] = [];
  if (a.vigor < 25 && lv >= 35) advice.push(`Vigor (${a.vigor}) is a bit thin for Lv ${lv} — putting your next levels into Vigor toward 40 will give the biggest survivability jump.`);
  else if (a.vigor < 40 && lv >= 70) advice.push(`Bringing Vigor from ${a.vigor} up to 40–60 is your safest late-game upgrade.`);
  if (primaryStat.value < 50 && a.vigor >= 40) advice.push(`Your main damage stat (${primaryStat.label} ${primaryStat.value}) still has solid room before the 60/80 soft caps.`);
  if (weapons.length === 0) advice.push(`Equip a weapon in the Equipment tab so I can check exact requirements and boss matchups for you.`);

  const readiness = getBuildReadinessNote(char, datasets);
  if (readiness) advice.push(readiness);

  if (weapons.length || spells.length || talismans.length) {
    const loadout = [
      weapons.length ? `Weapons: ${weapons.map((w) => w.name).join(', ')}` : '',
      spells.length ? `Spells: ${spells.map((s) => s.name).join(', ')}` : '',
      talismans.length ? `Talismans: ${talismans.map((t) => t.name).join(', ')}` : '',
    ]
      .filter(Boolean)
      .join(' · ');
    parts.push(loadout);
  }

  if (intent === 'build_recommend' && advice.length === 0) {
    advice.push(`Your stats are balanced for Lv ${lv}. Focus on upgrading your main weapon to match your area and pushing ${primaryStat.label} toward 60 or 80.`);
  }
  if (advice.length > 0) parts.push(advice.join(' '));
  return parts.join('\n\n');
}

export function generateInstantAnswer(
  query: string,
  retrieval: RetrievalResult,
  activeCharacter: CharacterProfile | null,
  datasets: AssistantDatasets,
  priorMemory?: ConversationMemory | null
): { content: string; sources: string[] } {
  const { intent, usedPriorContext } = retrieval;

  if (intent === 'identity') {
    return { content: IDENTITY_MESSAGE, sources: [] };
  }
  if (intent === 'greeting') {
    return { content: GREETING_MESSAGE, sources: [] };
  }
  if (intent === 'recap') {
    const topics = priorMemory?.recentTopics ?? [];
    if (topics.length === 0) {
      return {
        content: "We haven't dug into a specific topic yet — ask me about any Elden Ring boss, Smithing Stone, Bell Bearing, NPC questline, or your active build.",
        sources: [],
      };
    }
    const last = priorMemory?.lastTopicLabel ?? topics[topics.length - 1];
    return {
      content: `We were most recently talking about ${last}${topics.length > 1 ? `. Earlier in this chat we also touched on: ${topics.slice(0, -1).join(', ')}.` : '.'} Want to keep going with ${last}, or switch to something else?`,
      sources: [],
    };
  }

  if (intent === 'compare' && retrieval.matchedWeapons.length >= 2) {
    return {
      content: answerWeaponCompare(
        retrieval.matchedWeapons[0],
        retrieval.matchedWeapons[1],
        activeCharacter
      ),
      sources: retrieval.sources,
    };
  }

  if (retrieval.focusKind === 'boss' && retrieval.matchedBosses[0]) {
    return {
      content: answerBoss(
        retrieval.matchedBosses[0],
        intent,
        usedPriorContext,
        activeCharacter,
        datasets
      ),
      sources: retrieval.sources,
    };
  }

  if (retrieval.focusKind === 'material' && retrieval.matchedMaterials[0]) {
    return {
      content: answerMaterial(retrieval.matchedMaterials[0], usedPriorContext, datasets),
      sources: retrieval.sources,
    };
  }

  if (retrieval.focusKind === 'questline' && retrieval.matchedQuestlines[0]) {
    const stepIdx = priorMemory?.questlineId === retrieval.matchedQuestlines[0].id
      ? intent === 'quest_next'
        ? Math.min(retrieval.matchedQuestlines[0].steps.length - 1, priorMemory.questStepIndex + 1)
        : priorMemory.questStepIndex
      : 0;
    return {
      content: answerQuestline(
        retrieval.matchedQuestlines[0],
        intent,
        stepIdx,
        usedPriorContext
      ),
      sources: retrieval.sources,
    };
  }

  if (retrieval.focusKind === 'weapon' && retrieval.matchedWeapons[0]) {
    return {
      content: answerWeapon(
        retrieval.matchedWeapons[0],
        intent,
        usedPriorContext,
        activeCharacter,
        datasets
      ),
      sources: retrieval.sources,
    };
  }

  if (retrieval.focusKind === 'spell' && retrieval.matchedSpells[0]) {
    const s = retrieval.matchedSpells[0];
    const locs = datasets.locationsData?.items[`spell:${s.id}`];
    const reqNote = activeCharacter
      ? (() => {
          const st = getSpellRequirementStatus(s, activeCharacter.currentAttributes);
          return st.met
            ? `${activeCharacter.name} can cast it right now.`
            : `${activeCharacter.name} needs ${st.missing.map((m) => `+${m.deficit} ${m.label}`).join(', ')}.`;
        })()
      : '';
    if (intent === 'location' && locs?.[0]) {
      return {
        content: `${usedPriorContext ? `For ${s.name} — ` : ''}${s.name} is found at ${locs[0].area}${locs[0].grace ? ` (near ${locs[0].grace})` : ''}.`,
        sources: retrieval.sources,
      };
    }
    return {
      content: [
        `${usedPriorContext ? `Still on ${s.name} — ` : ''}${s.name} is a ${s.category} (${s.fpCost} FP, ${s.slotsUsed} slot${s.slotsUsed === 1 ? '' : 's'}) requiring INT ${s.requirements.intelligence}, FAI ${s.requirements.faith}, ARC ${s.requirements.arcane}.${reqNote ? ` ${reqNote}` : ''}`,
        s.summary || s.description.slice(0, 180),
        locs?.[0] ? `Found in ${locs[0].area}${locs[0].grace ? ` (near ${locs[0].grace})` : ''}.` : '',
      ]
        .filter(Boolean)
        .join('\n\n'),
      sources: retrieval.sources,
    };
  }

  if (retrieval.matchedOtherGear[0]) {
    const og = retrieval.matchedOtherGear[0];
    return {
      content: `${usedPriorContext ? `About ${og.name} — ` : ''}${og.name} (${og.kind}): ${og.detail}${og.locationHint ? `\n\nFound in ${og.locationHint}.` : ''}`,
      sources: retrieval.sources,
    };
  }

  if (activeCharacter && (intent === 'build_review' || intent === 'build_recommend' || retrieval.includesBuildContext)) {
    return {
      content: answerBuildReview(activeCharacter, intent, datasets),
      sources: retrieval.sources,
    };
  }

  return {
    content:
      "I didn't recognize a specific boss, item, stone, Bell Bearing, or NPC questline in that question yet. Name one — like Malenia, Moonveil, Somberstone Miner's Bell Bearing [1], or Ranni's questline — and I'll answer directly and remember it for follow-ups. You can also turn on my local AI model from the chip button in the header for free-form chat.",
    sources: [],
  };
}
