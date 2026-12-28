import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calculator,
  ChevronDown,
  ChevronRight,
  Compass,
  Info,
  MapPin,
  Shield,
  Sparkles,
  Swords,
  Trophy,
} from 'lucide-react';
import {
  BossDamageNegations,
  BossRecord,
  ErItemLocationsData,
} from '../types/character';
import {
  BOSS_CATEGORY_STYLES,
  BOSS_RELATION_LABELS,
  ErdbCatalogMaps,
  ResolvedBossItem,
  formatHealth,
  formatRunes,
  mapBossKindToSlotIconKind,
  resolveBossEquipmentRef,
} from '../utils/bossIndex';
import { BossPortrait } from './BossPortrait';
import { ItemSilhouetteIcon } from './ItemSilhouetteIcon';

interface BossDetailViewProps {
  boss: BossRecord;
  catalogMaps: ErdbCatalogMaps;
  locationsData: ErItemLocationsData | null;
  onBack: () => void;
  onLocateItem?: (itemKey: string) => void;
  onOpenDamageCalc?: (presetId: string) => void;
}

type SectionKey =
  | 'overview'
  | 'location'
  | 'stats'
  | 'rewards'
  | 'equipment'
  | 'combat';

const NEGATION_LABELS: Array<{ key: keyof BossDamageNegations; label: string; group: 'physical' | 'elemental' }> = [
  { key: 'standard', label: 'Standard / Physical', group: 'physical' },
  { key: 'slash', label: 'Slash', group: 'physical' },
  { key: 'strike', label: 'Strike', group: 'physical' },
  { key: 'pierce', label: 'Pierce', group: 'physical' },
  { key: 'magic', label: 'Magic', group: 'elemental' },
  { key: 'fire', label: 'Fire', group: 'elemental' },
  { key: 'lightning', label: 'Lightning', group: 'elemental' },
  { key: 'holy', label: 'Holy', group: 'elemental' },
];

interface CollapsibleSectionProps {
  id: SectionKey;
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  open: boolean;
  onToggle: (id: SectionKey) => void;
  children: React.ReactNode;
}

const CollapsibleSection: React.FC<CollapsibleSectionProps> = ({
  id,
  title,
  subtitle,
  icon,
  open,
  onToggle,
  children,
}) => (
  <section className="er-panel">
    <button
      type="button"
      onClick={() => onToggle(id)}
      aria-expanded={open}
      className="w-full px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#34383A]/35 transition-colors cursor-pointer"
    >
      <div className="flex items-center gap-3 min-w-0">
        <span className="text-[#B49A62] shrink-0">{icon}</span>
        <div className="min-w-0">
          <h2 className="font-display text-sm sm:text-base text-[#B49A62] tracking-wide">
            {title}
          </h2>
          {subtitle && (
            <div className="text-[11px] text-[#969A98] truncate">{subtitle}</div>
          )}
        </div>
      </div>
      {open ? (
        <ChevronDown className="w-4 h-4 text-[#81745A] shrink-0" />
      ) : (
        <ChevronRight className="w-4 h-4 text-[#81745A] shrink-0" />
      )}
    </button>
    {open && (
      <div className="px-4 sm:px-6 pb-5 pt-3 border-t er-divider">
        {children}
      </div>
    )}
  </section>
);

export const BossDetailView: React.FC<BossDetailViewProps> = ({
  boss,
  catalogMaps,
  locationsData,
  onBack,
  onLocateItem,
  onOpenDamageCalc,
}) => {
  const [openSections, setOpenSections] = useState<Record<SectionKey, boolean>>({
    overview: true,
    location: true,
    stats: true,
    rewards: true,
    equipment: true,
    combat: true,
  });

  const toggleSection = (key: SectionKey) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const categoryStyle = BOSS_CATEGORY_STYLES[boss.category];

  const resolvedEquipment = useMemo<ResolvedBossItem[]>(
    () =>
      boss.associatedEquipment.map((ref) =>
        resolveBossEquipmentRef(ref, catalogMaps, locationsData)
      ),
    [boss.associatedEquipment, catalogMaps, locationsData]
  );

  const resolvedSpells = useMemo<ResolvedBossItem[]>(
    () =>
      boss.associatedSpells.map((ref) =>
        resolveBossEquipmentRef(ref, catalogMaps, locationsData)
      ),
    [boss.associatedSpells, catalogMaps, locationsData]
  );

  const totalLinkedItems = resolvedEquipment.length + resolvedSpells.length;
  const hasAnyKnownNegation =
    boss.negations !== null &&
    NEGATION_LABELS.some(({ key }) => boss.negations?.[key] !== null && boss.negations?.[key] !== undefined);

  const negationTone = (val: number | null) => {
    if (val === null) return 'text-[#81745A]';
    if (val < 0) return 'text-[#c9b78f]';
    if (val >= 60) return 'text-[#c47a74]';
    if (val >= 40) return 'text-[#969A98]';
    if (val === 0) return 'text-[#B49A62]';
    return 'text-[#DDD9CC]';
  };

  const renderItemCard = (entry: ResolvedBossItem) => (
    <div
      key={`${entry.ref.itemKey}-${entry.ref.relation}`}
      className="er-panel-secondary p-3 flex items-start justify-between gap-3 hover:border-[#B49A62]/70 transition-colors"
    >
      <div className="flex items-start gap-3 min-w-0">
        <div className="w-11 h-11 er-slot p-1 flex items-center justify-center shrink-0">
          <ItemSilhouetteIcon
            kind={mapBossKindToSlotIconKind(entry.ref.kind)}
            category={entry.categoryLabel}
            equipped
            imageUrl={entry.image}
            alt={entry.name}
            className="w-full h-full"
          />
        </div>
        <div className="min-w-0 space-y-0.5">
          <div className="text-sm text-[#DDD9CC] font-medium truncate">
            {entry.name}
          </div>
          <div className="text-[11px] text-[#969A98] flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span>{entry.categoryLabel}</span>
            <span className="text-[#665D4B]">·</span>
            <span className="text-[#B49A62]">
              {BOSS_RELATION_LABELS[entry.ref.relation]}
            </span>
          </div>
          <div className="text-[11px] font-mono-num text-[#969A98]">
            {entry.statSummary}
          </div>
          {entry.ref.acquisitionNote && (
            <div className="text-[11px] text-[#81745A] leading-snug pt-0.5">
              {entry.ref.acquisitionNote}
            </div>
          )}
        </div>
      </div>

      {onLocateItem && entry.hasMapLocation && (
        <button
          type="button"
          onClick={() => onLocateItem(entry.canonicalKey)}
          title={`Locate ${entry.name} on the World Map`}
          className="inline-flex items-center gap-1 px-2 py-1 border border-[#665D4B] bg-[#111315] hover:border-[#B49A62] text-[11px] text-[#B49A62] transition-colors cursor-pointer shrink-0"
        >
          <MapPin className="w-3 h-3" />
          <span className="hidden sm:inline">Map</span>
        </button>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Top Return & Actions Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-3 py-1.5 border border-[#665D4B] bg-[#202326] hover:border-[#B49A62] text-xs text-[#DDD9CC] hover:text-[#B49A62] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-[#B49A62]" />
          Back to Boss Directory
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {boss.isDlc && (
            <span className="px-2.5 py-1 border border-[#B49A62]/70 bg-[#2a261c] text-[11px] font-display uppercase tracking-wider text-[#B49A62]">
              Shadow of the Erdtree
            </span>
          )}
          <span
            className={`px-2.5 py-1 border text-[11px] tracking-wider uppercase font-display ${categoryStyle.badgeBgClass} ${categoryStyle.accentTextClass}`}
          >
            {boss.category}
          </span>
          <span
            className={`px-2.5 py-1 border text-[11px] tracking-wide ${
              boss.optional
                ? 'border-[#665D4B]/70 bg-[#1a1d1f] text-[#969A98]'
                : 'border-[#B49A62]/70 bg-[#2a261c] text-[#DDD9CC]'
            }`}
          >
            {boss.optional ? 'Optional Boss' : 'Required Boss'}
          </span>
          {boss.damageCalcPresetId && onOpenDamageCalc && (
            <button
              type="button"
              onClick={() => onOpenDamageCalc(boss.damageCalcPresetId!)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-[#665D4B] bg-[#34383A]/70 hover:border-[#B49A62] text-xs text-[#DDD9CC] hover:text-[#B49A62] transition-colors cursor-pointer"
            >
              <Calculator className="w-3.5 h-3.5 text-[#B49A62]" />
              Open Damage Calc
            </button>
          )}
        </div>
      </div>

      {/* Hero Banner */}
      <div className={`er-panel overflow-hidden border ${categoryStyle.borderClass}`}>
        <div className="grid grid-cols-1 md:grid-cols-12">
          <div className="md:col-span-5 lg:col-span-4 aspect-[16/10] md:aspect-auto md:min-h-[250px] border-b md:border-b-0 md:border-r er-divider bg-[#111315]">
            <BossPortrait
              name={boss.name}
              category={boss.category}
              imageUrl={boss.image}
              className="w-full h-full"
              imgClassName="object-cover object-center"
              eager
            />
          </div>

          <div className="md:col-span-7 lg:col-span-8 p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div className="space-y-2">
              {boss.title && (
                <div className={`text-xs uppercase tracking-[0.16em] ${categoryStyle.accentTextClass}`}>
                  {boss.title}
                </div>
              )}
              <h1 className="font-display text-2xl sm:text-3xl text-[#DDD9CC] tracking-wide leading-tight">
                {boss.name}
              </h1>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[#969A98]">
                <MapPin className="w-3.5 h-3.5 text-[#B49A62] shrink-0" />
                <span className="text-[#DDD9CC]">{boss.region}</span>
                <span className="text-[#665D4B]">·</span>
                <span>{boss.subLocation}</span>
              </div>
              <p className="text-sm text-[#969A98] leading-relaxed pt-1 max-w-3xl">
                {boss.description}
              </p>
            </div>

            {/* Key Stat Summary Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t er-divider">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[#81745A]">
                  Health ({boss.health.ngCycle})
                </div>
                <div className="font-mono-num text-sm sm:text-base text-[#DDD9CC] mt-0.5">
                  {formatHealth(boss.health.total)}
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[#81745A]">
                  Runes
                </div>
                <div className="font-mono-num text-sm sm:text-base text-[#B49A62] mt-0.5">
                  {formatRunes(boss.rewards.runes)}
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[#81745A]">
                  Encounters
                </div>
                <div className="font-mono-num text-sm sm:text-base text-[#DDD9CC] mt-0.5">
                  {boss.encounters.length}
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[#81745A]">
                  Linked Gear
                </div>
                <div className="font-mono-num text-sm sm:text-base text-[#DDD9CC] mt-0.5">
                  {totalLinkedItems}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Collapsible Detail Sections */}
      <div className="space-y-3">
        {/* 1. Overview */}
        <CollapsibleSection
          id="overview"
          title="Overview"
          subtitle="Classification, prerequisites, and data verification status"
          icon={<Info className="w-4 h-4" />}
          open={openSections.overview}
          onToggle={toggleSection}
        >
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-sm">
            <div className="space-y-3">
              <div>
                <div className="text-xs uppercase tracking-wider text-[#B49A62] mb-1">
                  Progression Classification
                </div>
                <div className="text-[#DDD9CC]">
                  {boss.optional ? 'Optional Encounter' : 'Required Main Progression'}
                </div>
                {boss.requirementNote && (
                  <p className="text-xs text-[#969A98] mt-1 leading-relaxed">
                    {boss.requirementNote}
                  </p>
                )}
              </div>

              <div>
                <div className="text-xs uppercase tracking-wider text-[#B49A62] mb-1">
                  Prerequisites
                </div>
                {boss.prerequisites.length > 0 ? (
                  <ul className="space-y-1 text-xs text-[#DDD9CC] list-disc list-inside leading-relaxed">
                    {boss.prerequisites.map((req, idx) => (
                      <li key={idx}>{req}</li>
                    ))}
                  </ul>
                ) : (
                  <div className="text-xs text-[#969A98]">
                    No mandatory prerequisites recorded.
                  </div>
                )}
              </div>
            </div>

            <div className="er-panel-secondary p-3.5 space-y-2 h-fit">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="uppercase tracking-wider text-[#B49A62]">
                  Record Verification
                </span>
                <span className="font-mono-num text-[11px] text-[#969A98]">
                  {boss.dataVerification.statsSource === 'verified_repo'
                    ? 'Repo Preset Verified'
                    : boss.dataVerification.statsSource === 'partial'
                      ? 'Partial / Verified Links'
                      : 'Pending Verification'}
                </span>
              </div>
              <p className="text-xs text-[#969A98] leading-relaxed">
                {boss.dataVerification.notes ||
                  'Unverified numeric statistics are intentionally marked as Unknown rather than fabricated.'}
              </p>
            </div>
          </div>
        </CollapsibleSection>

        {/* 2. Location Architecture */}
        <CollapsibleSection
          id="location"
          title="Location & Encounters"
          subtitle={`${boss.encounters.length} recorded encounter${boss.encounters.length === 1 ? '' : 's'} · Structured for future world-map pins`}
          icon={<Compass className="w-4 h-4" />}
          open={openSections.location}
          onToggle={toggleSection}
        >
          <div className="space-y-2.5">
            {boss.encounters.map((enc) => (
              <div
                key={enc.id}
                className="er-panel-secondary p-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-sm text-[#DDD9CC]">
                      {enc.label}
                    </span>
                    <span
                      className={`text-[10px] uppercase tracking-wider px-1.5 py-0.5 border ${
                        enc.isPrimary
                          ? 'border-[#B49A62]/60 text-[#B49A62]'
                          : 'border-[#665D4B]/60 text-[#969A98]'
                      }`}
                    >
                      {enc.isPrimary ? 'Primary' : 'Secondary'}
                    </span>
                  </div>
                  <div className="text-xs text-[#969A98]">
                    <span className="text-[#DDD9CC]">{enc.region}</span>
                    <span className="mx-1.5 text-[#665D4B]">·</span>
                    <span>{enc.subLocation}</span>
                  </div>
                  {enc.nearestGrace && (
                    <div className="text-xs text-[#81745A]">
                      Nearest Site of Grace:{' '}
                      <span className="text-[#DDD9CC]">{enc.nearestGrace}</span>
                    </div>
                  )}
                  {enc.notes && (
                    <p className="text-xs text-[#969A98] pt-0.5 leading-relaxed">
                      {enc.notes}
                    </p>
                  )}
                </div>

                <div className="sm:text-right shrink-0 text-[11px] font-mono-num space-y-1">
                  <div className="uppercase tracking-wider text-[#81745A]">
                    Map Coordinates
                  </div>
                  {enc.coordinates ? (
                    <div className="text-[#B49A62]">
                      {enc.coordinates.master} ({Math.round(enc.coordinates.px)},{' '}
                      {Math.round(enc.coordinates.py)})
                    </div>
                  ) : null}
                  {enc.worldCoords ? (
                    <div className="text-[#969A98]">
                      {enc.worldCoords.mapId} ({enc.worldCoords.x}, {enc.worldCoords.y},{' '}
                      {enc.worldCoords.z})
                    </div>
                  ) : null}
                  {!enc.coordinates && !enc.worldCoords && (
                    <div className="text-[#81745A]">Unknown / Unmapped</div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </CollapsibleSection>

        {/* 3. Stats & Resistances */}
        <CollapsibleSection
          id="stats"
          title="Stats & Resistances"
          subtitle="Health, defense, damage negations, weaknesses, and immunities"
          icon={<Shield className="w-4 h-4" />}
          open={openSections.stats}
          onToggle={toggleSection}
        >
          <div className="space-y-5">
            {/* Health, Base Defense & Poise */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="er-panel-secondary p-3.5 space-y-2">
                <div className="text-xs uppercase tracking-wider text-[#B49A62]">
                  Health Pool ({boss.health.ngCycle})
                </div>
                <div className="font-mono-num text-lg text-[#DDD9CC]">
                  {formatHealth(boss.health.total)}
                </div>
                {boss.health.phases && boss.health.phases.length > 0 && (
                  <div className="space-y-1 pt-2 border-t er-divider text-xs">
                    {boss.health.phases.map((p) => (
                      <div key={p.phase} className="flex items-center justify-between gap-3">
                        <span className="text-[#969A98]">{p.phase}</span>
                        <span className="font-mono-num text-[#DDD9CC]">
                          {formatHealth(p.hp)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                {boss.health.note && (
                  <p className="text-xs text-[#969A98] leading-relaxed">
                    {boss.health.note}
                  </p>
                )}
              </div>

              <div className="er-panel-secondary p-3.5 space-y-2">
                <div className="text-xs uppercase tracking-wider text-[#B49A62]">
                  Base Defense
                </div>
                <div className="font-mono-num text-lg text-[#DDD9CC]">
                  {boss.defense !== null ? boss.defense : 'Unknown'}
                </div>
                <p className="text-xs text-[#969A98] leading-relaxed">
                  {boss.defense !== null
                    ? 'NG area-scaled defense rating from datamined PvE params.'
                    : 'Not yet recorded from a verified datamine source.'}
                </p>
              </div>

              <div className="er-panel-secondary p-3.5 space-y-2">
                <div className="text-xs uppercase tracking-wider text-[#B49A62]">
                  Poise / Stance
                </div>
                <div className="font-mono-num text-lg text-[#DDD9CC]">
                  {boss.poise !== undefined && boss.poise !== null ? boss.poise : 'Unknown'}
                </div>
                <p className="text-xs text-[#969A98] leading-relaxed">
                  {boss.poise !== undefined && boss.poise !== null
                    ? 'Effective stance threshold before a critical stagger.'
                    : 'Not yet recorded from a verified datamine source.'}
                </p>
              </div>
            </div>

            {/* Damage Negation Table */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs uppercase tracking-wider text-[#B49A62]">
                  Damage Negation (%)
                </div>
                {!hasAnyKnownNegation && (
                  <span className="text-[11px] text-[#81745A]">Unknown</span>
                )}
              </div>

              {hasAnyKnownNegation ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {NEGATION_LABELS.map(({ key, label }) => {
                    const value = boss.negations ? boss.negations[key] : null;
                    return (
                      <div
                        key={key}
                        className="er-panel-secondary px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="text-[#969A98]">{label}</span>
                        <span className={`font-mono-num ${negationTone(value)}`}>
                          {value !== null ? `${value}%` : 'Unknown'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="er-panel-secondary p-3 text-xs text-[#969A98]">
                  Exact numeric damage negation percentages are currently marked as Unknown for this boss.
                </div>
              )}
            </div>

            {/* Status Buildup Thresholds */}
            {boss.statusResistances && (
              <div className="space-y-2">
                <div className="text-xs uppercase tracking-wider text-[#B49A62]">
                  Status Resistances (NG Buildup Threshold)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                  {(
                    [
                      ['poison', 'Poison'],
                      ['scarletRot', 'Scarlet Rot'],
                      ['blood', 'Bleed'],
                      ['frost', 'Frostbite'],
                      ['sleep', 'Sleep'],
                      ['madness', 'Madness'],
                      ['deathBlight', 'Death Blight'],
                    ] as const
                  ).map(([key, label]) => {
                    const val = boss.statusResistances?.[key] ?? null;
                    const tone =
                      val === 'Immune'
                        ? 'text-[#c47a74]'
                        : typeof val === 'number' && val <= 350
                          ? 'text-[#c9b78f]'
                          : typeof val === 'number' && val >= 700
                            ? 'text-[#969A98]'
                            : 'text-[#DDD9CC]';
                    return (
                      <div
                        key={key}
                        className="er-panel-secondary px-2.5 py-2 text-center space-y-0.5 text-xs"
                      >
                        <div className="text-[10px] uppercase tracking-wider text-[#81745A]">
                          {label}
                        </div>
                        <div className={`font-mono-num ${tone}`}>
                          {val === null ? 'Unknown' : val}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Weaknesses, Resistances, Immunities */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="er-panel-secondary p-3.5 space-y-2">
                <div className="text-xs uppercase tracking-wider text-[#B49A62]">
                  Weaknesses
                </div>
                {boss.weaknesses.length > 0 ? (
                  <ul className="space-y-1 text-xs text-[#DDD9CC]">
                    {boss.weaknesses.map((w) => (
                      <li key={w} className="flex items-center gap-2">
                        <span className="w-1.5 h-1.5 bg-[#B49A62] shrink-0" />
                        <span>{w}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="text-xs text-[#81745A]">Unknown</div>
                )}
              </div>

              <div className="er-panel-secondary p-3.5 space-y-2">
                <div className="text-xs uppercase tracking-wider text-[#969A98]">
                  Resistances
                </div>
                {boss.resistances.length > 0 ? (
                  <ul className="space-y-1 text-xs text-[#DDD9CC]">
                    {boss.resistances.map((r) => (
                      <li key={r} className="flex items-center gap-2">
                        <span className="w-1.5 h-1.5 bg-[#81745A] shrink-0" />
                        <span>{r}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="text-xs text-[#81745A]">Unknown</div>
                )}
              </div>

              <div className="er-panel-secondary p-3.5 space-y-2">
                <div className="text-xs uppercase tracking-wider text-[#c47a74]">
                  Immunities
                </div>
                {boss.immunities.length > 0 ? (
                  <ul className="space-y-1 text-xs text-[#DDD9CC]">
                    {boss.immunities.map((im) => (
                      <li key={im} className="flex items-center gap-2">
                        <span className="w-1.5 h-1.5 bg-[#c47a74] shrink-0" />
                        <span>{im}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="text-xs text-[#81745A]">Unknown</div>
                )}
              </div>
            </div>
          </div>
        </CollapsibleSection>

        {/* 4. Rewards */}
        <CollapsibleSection
          id="rewards"
          title="Rewards & Drops"
          subtitle="Runes, Remembrances, Great Runes, and key non-equipment rewards"
          icon={<Trophy className="w-4 h-4" />}
          open={openSections.rewards}
          onToggle={toggleSection}
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="er-panel-secondary p-3.5">
              <div className="text-[11px] uppercase tracking-wider text-[#81745A]">
                Runes Awarded
              </div>
              <div className="font-mono-num text-base text-[#B49A62] mt-1">
                {formatRunes(boss.rewards.runes)}
              </div>
            </div>

            <div className="er-panel-secondary p-3.5">
              <div className="text-[11px] uppercase tracking-wider text-[#81745A]">
                Remembrance
              </div>
              <div className="text-sm text-[#DDD9CC] mt-1">
                {boss.rewards.remembrance || 'None'}
              </div>
            </div>

            <div className="er-panel-secondary p-3.5">
              <div className="text-[11px] uppercase tracking-wider text-[#81745A]">
                Great Rune
              </div>
              <div className="text-sm text-[#DDD9CC] mt-1">
                {boss.rewards.greatRune || 'None'}
              </div>
            </div>
          </div>

          {boss.rewards.otherDrops.length > 0 && (
            <div className="mt-3 er-panel-secondary p-3.5 space-y-1.5">
              <div className="text-xs uppercase tracking-wider text-[#B49A62]">
                Additional Drops / Unlocks
              </div>
              <ul className="list-disc list-inside text-xs text-[#DDD9CC] space-y-1">
                {boss.rewards.otherDrops.map((drop) => (
                  <li key={drop}>{drop}</li>
                ))}
              </ul>
            </div>
          )}
        </CollapsibleSection>

        {/* 5. Associated Equipment & Spells */}
        <CollapsibleSection
          id="equipment"
          title="Associated Equipment & Spells"
          subtitle={`${resolvedEquipment.length} equipment item${resolvedEquipment.length === 1 ? '' : 's'} · ${resolvedSpells.length} spell${resolvedSpells.length === 1 ? '' : 's'} linked directly from ERDB`}
          icon={<Swords className="w-4 h-4" />}
          open={openSections.equipment}
          onToggle={toggleSection}
        >
          {totalLinkedItems === 0 ? (
            <div className="text-xs text-[#969A98]">
              No equipment or spell records are currently linked to this boss in the database.
            </div>
          ) : (
            <div className="space-y-4">
              {resolvedEquipment.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs uppercase tracking-wider text-[#B49A62]">
                    Armaments, Armor, Talismans & Gear
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {resolvedEquipment.map(renderItemCard)}
                  </div>
                </div>
              )}

              {resolvedSpells.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs uppercase tracking-wider text-[#B49A62]">
                    Sorceries & Incantations
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {resolvedSpells.map(renderItemCard)}
                  </div>
                </div>
              )}
            </div>
          )}
        </CollapsibleSection>

        {/* 6. Combat Information */}
        <CollapsibleSection
          id="combat"
          title="Combat Information"
          subtitle="High-level encounter notes and key item interactions"
          icon={<Sparkles className="w-4 h-4" />}
          open={openSections.combat}
          onToggle={toggleSection}
        >
          {boss.damageDealt && boss.damageDealt.length > 0 && (
            <div className="mb-4 pb-3 border-b er-divider flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
              <span className="uppercase tracking-wider text-[#81745A]">Damage Dealt:</span>
              <span className="text-[#DDD9CC]">{boss.damageDealt.join(' · ')}</span>
            </div>
          )}

          {boss.combatNotes.length > 0 ? (
            <ul className="space-y-2 text-sm text-[#DDD9CC] leading-relaxed">
              {boss.combatNotes.map((note, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span className="w-1.5 h-1.5 bg-[#B49A62] mt-2 shrink-0" />
                  <span>{note}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="text-xs text-[#969A98]">
              No high-level combat notes recorded yet for this encounter.
            </div>
          )}

          <div className="mt-4 pt-3 border-t er-divider text-[11px] text-[#81745A]">
            Detailed attack encyclopedias and frame-by-frame guides are planned for a future phase.
          </div>
        </CollapsibleSection>
      </div>
    </div>
  );
};
