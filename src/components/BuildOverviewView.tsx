import React, { useMemo, useState } from 'react';
import { ArrowRight, BookmarkPlus, Check, History, Plus, Trash2, X } from 'lucide-react';
import {
  ATTRIBUTE_KEYS,
  ATTRIBUTE_METADATA,
  calculateCumulativeRuneCost,
  calculateLevelFromAttributes,
  getStartingClass,
} from '../data/startingClasses';
import {
  AmmoItem,
  ArmorItem,
  Attributes,
  CalcCorrectGraphRow,
  CharacterProfile,
  ProgressionMilestone,
  ProgressionPlan,
  QuickItem,
  SpellItem,
  TalismanItem,
  WeaponItem,
} from '../types/character';
import { calculateDerivedStats } from '../utils/derivedStats';
import {
  buildProgressionPlanFromCurrent,
  getSpellRequirementStatus,
  getWeaponRequirementStatus,
} from '../utils/validation';

interface BuildOverviewViewProps {
  character: CharacterProfile;
  weapons: WeaponItem[];
  armor: ArmorItem[];
  talismans: TalismanItem[];
  ammo: AmmoItem[];
  spells: SpellItem[];
  tools: QuickItem[];
  calcGraphs: Record<number, CalcCorrectGraphRow>;
  twoHandingStrength: boolean;
  onUpdateNotesAndTags: (updates: { goals: string; notes: string; tags: string[] }) => void;
  onRecordMilestone: (milestone: ProgressionMilestone, applyToCurrent: boolean) => void;
  onUpdateMilestoneNote: (milestoneId: string, note: string) => void;
  onSavePlan: (plan: ProgressionPlan) => void;
  onLoadPlan: (plan: ProgressionPlan) => void;
  onDeletePlan: (planId: string) => void;
  onOpenEquipment: () => void;
}

interface ComparableConfig {
  id: string;
  label: string;
  attributes: Attributes;
  level: number;
}

export const BuildOverviewView: React.FC<BuildOverviewViewProps> = ({
  character,
  weapons,
  armor,
  talismans,
  ammo,
  spells,
  tools,
  calcGraphs,
  twoHandingStrength,
  onUpdateNotesAndTags,
  onRecordMilestone,
  onUpdateMilestoneNote,
  onSavePlan,
  onLoadPlan,
  onDeletePlan,
  onOpenEquipment,
}) => {
  const [tagInput, setTagInput] = useState('');
  const [planName, setPlanName] = useState('');
  const [planNotes, setPlanNotes] = useState('');
  const [editingMilestoneId, setEditingMilestoneId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const startingClass = getStartingClass(character.startingClassId);
  const currentLevel = calculateLevelFromAttributes(character.currentAttributes);
  const plannedLevel = calculateLevelFromAttributes(character.plannedAttributes);

  const weaponsById = useMemo(() => new Map(weapons.map((w) => [w.id, w])), [weapons]);
  const armorById = useMemo(() => new Map(armor.map((a) => [a.id, a])), [armor]);
  const talismansById = useMemo(() => new Map(talismans.map((t) => [t.id, t])), [talismans]);
  const ammoById = useMemo(() => new Map(ammo.map((a) => [a.id, a])), [ammo]);
  const spellsById = useMemo(() => new Map(spells.map((s) => [s.id, s])), [spells]);
  const toolsById = useMemo(() => new Map(tools.map((q) => [q.id, q])), [tools]);

  const derived = useMemo(
    () =>
      calculateDerivedStats({
        attributes: character.currentAttributes,
        slots: character.equipmentSlots,
        weaponsById,
        armorById,
        talismansById,
        calcGraphs,
      }),
    [character.currentAttributes, character.equipmentSlots, weaponsById, armorById, talismansById, calcGraphs]
  );

  // Build validation warnings
  const warnings = useMemo(() => {
    const list: string[] = [];
    if (derived.equipLoadTier === 'Heavy Load') {
      list.push(
        `Heavy Load (${derived.equipLoadCurrent.toFixed(1)} / ${derived.equipLoadMax.toFixed(1)}): Dodge rolls suffer longer recovery.`
      );
    } else if (derived.equipLoadTier === 'Overloaded') {
      list.push(
        `Overloaded (${derived.equipLoadCurrent.toFixed(1)} / ${derived.equipLoadMax.toFixed(1)}): Character cannot dodge or sprint.`
      );
    }

    const weaponIds = [
      ...character.equipmentSlots.rightHand,
      ...character.equipmentSlots.leftHand,
    ].filter((id): id is number => id !== null);
    for (const id of weaponIds) {
      const w = weaponsById.get(id);
      if (!w) continue;
      const req = getWeaponRequirementStatus(w, character.currentAttributes, twoHandingStrength);
      if (!req.met) {
        list.push(
          `${w.name}: Unmet attributes (${req.missing.map((m) => `${m.label} ${m.current}/${m.required}`).join(', ')}).`
        );
      }
    }

    for (const id of character.equipmentSlots.spells) {
      if (id === null) continue;
      const s = spellsById.get(id);
      if (!s) continue;
      const req = getSpellRequirementStatus(s, character.currentAttributes);
      if (!req.met) {
        list.push(
          `${s.name}: Unmet spell requirements (${req.missing.map((m) => `${m.label} ${m.current}/${m.required}`).join(', ')}).`
        );
      }
    }
    return list;
  }, [derived, character.equipmentSlots, character.currentAttributes, weaponsById, spellsById, twoHandingStrength]);

  const comparableConfigs = useMemo<ComparableConfig[]>(() => {
    const list: ComparableConfig[] = [
      {
        id: 'base',
        label: `Origin: ${startingClass.name} (Lv ${startingClass.startingLevel})`,
        attributes: startingClass.baseAttributes,
        level: startingClass.startingLevel,
      },
      {
        id: 'current',
        label: `Current Attributes (Lv ${currentLevel})`,
        attributes: character.currentAttributes,
        level: currentLevel,
      },
      {
        id: 'planned',
        label: `Planned Attributes (Lv ${plannedLevel})`,
        attributes: character.plannedAttributes,
        level: plannedLevel,
      },
    ];
    character.savedPlans.forEach((p) => {
      list.push({
        id: `plan:${p.id}`,
        label: `Plan: ${p.name} (Lv ${calculateLevelFromAttributes(p.attributes)})`,
        attributes: p.attributes,
        level: calculateLevelFromAttributes(p.attributes),
      });
    });
    character.progressionHistory.forEach((m) => {
      list.push({
        id: `ms:${m.id}`,
        label: `Milestone: ${m.label} (Lv ${m.level})`,
        attributes: m.attributes,
        level: m.level,
      });
    });
    return list;
  }, [character, currentLevel, plannedLevel, startingClass]);

  const [compareAId, setCompareAId] = useState('current');
  const [compareBId, setCompareBId] = useState('planned');
  const configA = comparableConfigs.find((c) => c.id === compareAId) || comparableConfigs[1];
  const configB = comparableConfigs.find((c) => c.id === compareBId) || comparableConfigs[2];
  const runeCostAB =
    configB.level > configA.level
      ? calculateCumulativeRuneCost(configA.level, configB.level)
      : 0;

  const handleAddTag = () => {
    const clean = tagInput.trim();
    if (!clean || character.tags.includes(clean)) {
      setTagInput('');
      return;
    }
    onUpdateNotesAndTags({
      goals: character.goals,
      notes: character.notes,
      tags: [...character.tags, clean],
    });
    setTagInput('');
  };

  const handleSavePlan = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = planName.trim();
    if (!clean) return;
    const plan = buildProgressionPlanFromCurrent(character, clean, planNotes.trim());
    onSavePlan(plan);
    setPlanName('');
    setPlanNotes('');
    setStatusMessage(`Saved plan "${plan.name}".`);
  };

  const handleSnapshotMilestone = () => {
    const milestone: ProgressionMilestone = {
      id: `ms_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label: `Future Target RL ${plannedLevel}`,
      level: plannedLevel,
      attributes: { ...character.plannedAttributes },
      note: 'Saved from Build Overview.',
      recordedAt: new Date().toISOString(),
      kind: 'planned',
    };
    onRecordMilestone(milestone, false);
    setStatusMessage(`Logged future milestone target at RL ${plannedLevel}.`);
  };

  const slots = character.equipmentSlots;
  const equippedArmorList = [
    { label: 'Head', item: slots.head !== null ? armorById.get(slots.head) : undefined },
    { label: 'Chest', item: slots.chest !== null ? armorById.get(slots.chest) : undefined },
    { label: 'Arms', item: slots.arms !== null ? armorById.get(slots.arms) : undefined },
    { label: 'Legs', item: slots.legs !== null ? armorById.get(slots.legs) : undefined },
  ];

  return (
    <div className="er-panel p-5 sm:p-6 space-y-6">
      {statusMessage && (
        <div
          role="status"
          className="px-4 py-2 border border-[#665D4B] bg-[#111315] text-xs text-[#B49A62]"
        >
          {statusMessage}
        </div>
      )}

      {/* Warnings Banner if any */}
      {warnings.length > 0 && (
        <div className="border border-[#8c4a45] bg-[#111315] p-3.5 space-y-1 text-xs text-[#DDD9CC]">
          <div className="uppercase tracking-wider text-[#c47a74] font-semibold">
            Build Requirement & Load Notices
          </div>
          <ul className="list-disc list-inside space-y-0.5 text-[#c47a74]">
            {warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Character Attributes & Vital Summary */}
      <section className="space-y-3 border-b er-divider pb-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-3">
            <h2 className="font-display text-sm sm:text-base text-[#B49A62] uppercase tracking-wider">
              Character Attributes
            </h2>
            <span className="text-xs text-[#969A98] font-mono-num">
              {character.name} · {startingClass.name} · RL {currentLevel}
              {plannedLevel > currentLevel ? ` → Planned RL ${plannedLevel}` : ''} · Cap RL{' '}
              {character.targetLevel}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs font-mono-num">
            <span>
              <span className="text-[#969A98]">HP </span>
              <span className="text-[#DDD9CC]">{derived.hp}</span>
            </span>
            <span>
              <span className="text-[#969A98]">FP </span>
              <span className="text-[#DDD9CC]">{derived.fp}</span>
            </span>
            <span>
              <span className="text-[#969A98]">Stamina </span>
              <span className="text-[#DDD9CC]">{derived.stamina}</span>
            </span>
            <span>
              <span className="text-[#969A98]">Load </span>
              <span
                className={
                  derived.equipLoadTier === 'Overloaded'
                    ? 'text-[#c47a74]'
                    : derived.equipLoadTier === 'Heavy Load'
                      ? 'text-[#B49A62]'
                      : 'text-[#DDD9CC]'
                }
              >
                {derived.equipLoadCurrent.toFixed(1)}/{derived.equipLoadMax.toFixed(1)} (
                {derived.equipLoadTier})
              </span>
            </span>
            <span>
              <span className="text-[#969A98]">Poise </span>
              <span className="text-[#DDD9CC]">{derived.poise}</span>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
          {ATTRIBUTE_KEYS.map((key) => {
            const cur = character.currentAttributes[key];
            const plan = character.plannedAttributes[key];
            const hasDiff = plan > cur;
            return (
              <div
                key={key}
                className="border border-[#665D4B]/60 bg-[#111315] px-2.5 py-2 text-center font-mono-num"
              >
                <div className="text-[10px] uppercase tracking-wider text-[#969A98]">
                  {ATTRIBUTE_METADATA[key].shortLabel}
                </div>
                <div className="text-sm text-[#DDD9CC] mt-0.5">
                  {cur}
                  {hasDiff && <span className="text-[#B49A62] text-xs ml-1">→{plan}</span>}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Middle Row: Equipped Loadout + Build Goals & Journal */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Loadout Digest */}
        <section className="lg:col-span-7 space-y-3 border-b lg:border-b-0 border-[#665D4B]/40 pb-6 lg:pb-0">
          <div className="flex items-center justify-between border-b er-divider pb-2">
            <h2 className="font-display text-sm sm:text-base text-[#B49A62] uppercase tracking-wider">
              Equipped Loadout
            </h2>
            <button
              type="button"
              onClick={onOpenEquipment}
              className="text-xs text-[#B49A62] hover:text-[#DDD9CC] hover:underline cursor-pointer"
            >
              Edit in Equipment
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
            <div className="space-y-1.5">
              <div className="text-[#81745A] uppercase tracking-wider">Armaments & Ammo</div>
              {slots.rightHand.map((id, i) => (
                <div key={`rh-${i}`} className="flex justify-between gap-2">
                  <span className="text-[#969A98]">Right {i + 1}</span>
                  <span className="text-[#DDD9CC] truncate">
                    {id !== null ? weaponsById.get(id)?.name ?? `#${id}` : '-'}
                  </span>
                </div>
              ))}
              {slots.leftHand.map((id, i) => (
                <div key={`lh-${i}`} className="flex justify-between gap-2">
                  <span className="text-[#969A98]">Left {i + 1}</span>
                  <span className="text-[#DDD9CC] truncate">
                    {id !== null ? weaponsById.get(id)?.name ?? `#${id}` : '-'}
                  </span>
                </div>
              ))}
              {slots.arrows.map((id, i) =>
                id !== null ? (
                  <div key={`ar-${i}`} className="flex justify-between gap-2">
                    <span className="text-[#969A98]">Arrow {i + 1}</span>
                    <span className="text-[#DDD9CC] truncate">
                      {ammoById.get(id)?.name ?? `#${id}`}
                    </span>
                  </div>
                ) : null
              )}
              {slots.bolts.map((id, i) =>
                id !== null ? (
                  <div key={`bo-${i}`} className="flex justify-between gap-2">
                    <span className="text-[#969A98]">Bolt {i + 1}</span>
                    <span className="text-[#DDD9CC] truncate">
                      {ammoById.get(id)?.name ?? `#${id}`}
                    </span>
                  </div>
                ) : null
              )}
            </div>

            <div className="space-y-1.5">
              <div className="text-[#81745A] uppercase tracking-wider">Armor & Talismans</div>
              {equippedArmorList.map((a) => (
                <div key={a.label} className="flex justify-between gap-2">
                  <span className="text-[#969A98]">{a.label}</span>
                  <span className="text-[#DDD9CC] truncate">{a.item?.name ?? '-'}</span>
                </div>
              ))}
              {slots.talismans.map((id, i) => (
                <div key={`tal-${i}`} className="flex justify-between gap-2">
                  <span className="text-[#969A98]">Talisman {i + 1}</span>
                  <span className="text-[#B49A62] truncate">
                    {id !== null ? talismansById.get(id)?.name ?? `#${id}` : '-'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Spells & Quick Items row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-3 border-t er-divider text-xs">
            <div>
              <div className="text-[#81745A] uppercase tracking-wider mb-1">
                Memorized Spells
              </div>
              {slots.spells.every((id) => id === null) ? (
                <div className="text-[#969A98]">None memorized</div>
              ) : (
                <div className="space-y-0.5 text-[#DDD9CC]">
                  {slots.spells.map((id, i) =>
                    id !== null ? (
                      <div key={`sp-${i}`}>
                        {spellsById.get(id)?.name ?? `#${id}`}
                      </div>
                    ) : null
                  )}
                </div>
              )}
            </div>
            <div>
              <div className="text-[#81745A] uppercase tracking-wider mb-1">Quick Items</div>
              {slots.quickItems.every((id) => id === null) ? (
                <div className="text-[#969A98]">None equipped</div>
              ) : (
                <div className="space-y-0.5 text-[#DDD9CC]">
                  {slots.quickItems.map((id, i) =>
                    id !== null ? (
                      <div key={`qi-${i}`}>
                        {toolsById.get(id)?.name ?? `#${id}`}
                      </div>
                    ) : null
                  )}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Notes, Goals, and Custom Tags */}
        <section className="lg:col-span-5 lg:border-l lg:border-[#665D4B]/50 lg:pl-8 space-y-4">
          <div className="border-b er-divider pb-2">
            <h2 className="font-display text-sm sm:text-base text-[#B49A62] uppercase tracking-wider">
              Build Goals & Journal
            </h2>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="overview-goals" className="block text-xs text-[#969A98]">
              Primary Build Goal
            </label>
            <input
              id="overview-goals"
              type="text"
              value={character.goals}
              onChange={(e) =>
                onUpdateNotesAndTags({
                  goals: e.target.value,
                  notes: character.notes,
                  tags: character.tags,
                })
              }
              placeholder="e.g. Reach 60 Vigor and 80 Faith..."
              className="w-full px-3 py-1.5 bg-[#111315] border border-[#665D4B] text-sm text-[#DDD9CC] placeholder:text-[#81745A] focus:outline-none focus:border-[#B49A62]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="overview-notes" className="block text-xs text-[#969A98]">
              Notes & Checklist
            </label>
            <textarea
              id="overview-notes"
              rows={5}
              value={character.notes}
              onChange={(e) =>
                onUpdateNotesAndTags({
                  goals: character.goals,
                  notes: e.target.value,
                  tags: character.tags,
                })
              }
              placeholder="Talismans, upgrade materials, quest routes..."
              className="w-full px-3 py-2 bg-[#111315] border border-[#665D4B] text-xs text-[#DDD9CC] placeholder:text-[#81745A] leading-relaxed focus:outline-none focus:border-[#B49A62] resize-y"
            />
          </div>

          <div className="space-y-2">
            <div className="text-xs text-[#969A98]">Tags</div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddTag();
                  }
                }}
                placeholder="Add tag..."
                className="flex-1 px-2.5 py-1 bg-[#111315] border border-[#665D4B] text-xs text-[#DDD9CC] placeholder:text-[#81745A] focus:outline-none focus:border-[#B49A62]"
              />
              <button
                type="button"
                onClick={handleAddTag}
                aria-label="Add tag"
                className="px-2.5 py-1 border border-[#665D4B] bg-[#34383A] text-xs text-[#DDD9CC] hover:border-[#B49A62] hover:text-[#B49A62] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
            {character.tags.length > 0 && (
              <div className="flex flex-wrap gap-2 text-xs">
                {character.tags.map((t) => (
                  <span
                    key={t}
                    className="inline-flex items-center gap-1 px-2 py-0.5 border border-[#665D4B]/70 bg-[#111315] text-[#B49A62]"
                  >
                    {t}
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateNotesAndTags({
                          goals: character.goals,
                          notes: character.notes,
                          tags: character.tags.filter((x) => x !== t),
                        })
                      }
                      aria-label={`Remove tag ${t}`}
                      className="text-[#81745A] hover:text-[#c47a74] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Progression Plans + Comparison */}
      <div className="border-t er-divider pt-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Saved Plans */}
        <section className="lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between border-b er-divider pb-2 gap-2">
            <h2 className="font-display text-sm sm:text-base text-[#B49A62] uppercase tracking-wider">
              Saved Plans ({character.savedPlans.length})
            </h2>
            <button
              type="button"
              onClick={handleSnapshotMilestone}
              className="text-xs text-[#969A98] hover:text-[#B49A62] cursor-pointer"
            >
              + Log Future Milestone
            </button>
          </div>

          <form onSubmit={handleSavePlan} className="space-y-2 border border-[#665D4B]/70 bg-[#111315] p-3">
            <input
              type="text"
              value={planName}
              onChange={(e) => setPlanName(e.target.value)}
              placeholder={`Save Planned Spread (RL ${plannedLevel}) as...`}
              className="w-full px-2.5 py-1.5 bg-[#202326] border border-[#665D4B] text-xs text-[#DDD9CC] placeholder:text-[#81745A] focus:outline-none focus:border-[#B49A62]"
            />
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={planNotes}
                onChange={(e) => setPlanNotes(e.target.value)}
                placeholder="Optional plan note..."
                className="flex-1 min-w-0 px-2.5 py-1.5 bg-[#202326] border border-[#665D4B] text-xs text-[#DDD9CC] placeholder:text-[#81745A] focus:outline-none focus:border-[#B49A62]"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#B49A62] text-[#111315] text-xs font-semibold cursor-pointer shrink-0"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                Save
              </button>
            </div>
          </form>

          {character.savedPlans.length === 0 ? (
            <p className="text-xs text-[#969A98]">No saved progression plans yet.</p>
          ) : (
            <div className="space-y-2.5">
              {character.savedPlans.map((plan) => {
                const lvl = calculateLevelFromAttributes(plan.attributes);
                return (
                  <div
                    key={plan.id}
                    className={`p-3 border space-y-2 ${
                      character.activePlanId === plan.id
                        ? 'border-[#B49A62] bg-[#34383A]/55'
                        : 'border-[#665D4B]/70 bg-[#111315]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-display text-sm text-[#DDD9CC]">{plan.name}</span>
                      <span className="font-mono-num text-[#B49A62]">RL {lvl}</span>
                    </div>
                    {plan.notes && <p className="text-xs text-[#969A98]">{plan.notes}</p>}
                    <div className="grid grid-cols-8 gap-1 text-center font-mono-num text-[11px] pt-1 border-t er-divider">
                      {ATTRIBUTE_KEYS.map((k) => (
                        <div key={k}>
                          <div className="text-[#969A98]">{ATTRIBUTE_METADATA[k].shortLabel}</div>
                          <div className="text-[#DDD9CC]">{plan.attributes[k]}</div>
                        </div>
                      ))}
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          onLoadPlan(plan);
                          setStatusMessage(`Loaded "${plan.name}" into Planned Attributes.`);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#665D4B] bg-[#34383A]/70 hover:border-[#B49A62] text-xs text-[#B49A62] cursor-pointer"
                      >
                        Load Plan
                        <ArrowRight className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeletePlan(plan.id)}
                        aria-label={`Delete plan ${plan.name}`}
                        className="p-1 text-[#81745A] hover:text-[#c47a74] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Side-by-Side Comparison */}
        <section className="lg:col-span-7 lg:border-l lg:border-[#665D4B]/50 lg:pl-8 space-y-4">
          <div className="border-b er-divider pb-2">
            <h2 className="font-display text-sm sm:text-base text-[#B49A62] uppercase tracking-wider">
              Compare Attribute Configurations
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label htmlFor="ov-comp-a" className="block text-[#969A98] mb-1">
                Configuration A
              </label>
              <select
                id="ov-comp-a"
                value={configA.id}
                onChange={(e) => setCompareAId(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-[#111315] border border-[#665D4B] text-xs text-[#DDD9CC] focus:outline-none focus:border-[#B49A62]"
              >
                {comparableConfigs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="ov-comp-b" className="block text-[#969A98] mb-1">
                Configuration B
              </label>
              <select
                id="ov-comp-b"
                value={configB.id}
                onChange={(e) => setCompareBId(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-[#111315] border border-[#665D4B] text-xs text-[#DDD9CC] focus:outline-none focus:border-[#B49A62]"
              >
                {comparableConfigs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs border border-[#665D4B]/70">
              <thead>
                <tr className="bg-[#111315] border-b er-divider text-[#969A98]">
                  <th className="py-2 px-3">Attribute</th>
                  <th className="py-2 px-3 text-right">Config A (Lv {configA.level})</th>
                  <th className="py-2 px-3 text-right">Config B (Lv {configB.level})</th>
                  <th className="py-2 px-3 text-right">Delta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#665D4B]/25">
                {ATTRIBUTE_KEYS.map((key) => {
                  const a = configA.attributes[key];
                  const b = configB.attributes[key];
                  const d = b - a;
                  return (
                    <tr key={key}>
                      <td className="py-1.5 px-3 text-[#DDD9CC]">{ATTRIBUTE_METADATA[key].label}</td>
                      <td className="py-1.5 px-3 text-right font-mono-num text-[#969A98]">{a}</td>
                      <td className="py-1.5 px-3 text-right font-mono-num text-[#DDD9CC]">{b}</td>
                      <td
                        className={`py-1.5 px-3 text-right font-mono-num ${
                          d > 0
                            ? 'text-[#B49A62] font-semibold'
                            : d < 0
                              ? 'text-[#c47a74]'
                              : 'text-[#81745A]'
                        }`}
                      >
                        {d > 0 ? `+${d}` : d}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {runeCostAB > 0 && (
            <div className="text-xs text-[#969A98] font-mono-num">
              Runes from Level {configA.level} to {configB.level}:{' '}
              <span className="text-[#B49A62]">{runeCostAB.toLocaleString()}</span>
            </div>
          )}
        </section>
      </div>

      {/* Progression History */}
      <section className="border-t er-divider pt-6 space-y-3">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-[#B49A62]" />
          <h2 className="font-display text-sm sm:text-base text-[#B49A62] uppercase tracking-wider">
            Progression History ({character.progressionHistory.length})
          </h2>
        </div>

        <div className="divide-y divide-[#665D4B]/30">
          {[...character.progressionHistory].reverse().map((ms) => {
            const editing = editingMilestoneId === ms.id;
            return (
              <div key={ms.id} className="py-3 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[#DDD9CC] font-medium">{ms.label}</span>
                    <span className="text-[#969A98] ml-2 font-mono-num">
                      RL {ms.level} · {ms.kind === 'recorded' ? 'Recorded' : 'Planned'} ·{' '}
                      {new Date(ms.recordedAt).toLocaleDateString()}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingMilestoneId(editing ? null : ms.id);
                      setNoteDraft(ms.note);
                    }}
                    className="text-[#969A98] hover:text-[#B49A62] cursor-pointer"
                  >
                    {editing ? 'Cancel' : ms.note ? 'Edit Note' : 'Add Note'}
                  </button>
                </div>

                <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 font-mono-num bg-[#111315] border border-[#665D4B]/60 px-3 py-1.5">
                  {ATTRIBUTE_KEYS.map((k) => (
                    <div key={k} className="flex justify-between sm:justify-center gap-1">
                      <span className="text-[#969A98]">{ATTRIBUTE_METADATA[k].shortLabel}</span>
                      <span className="text-[#DDD9CC]">{ms.attributes[k]}</span>
                    </div>
                  ))}
                </div>

                {editing ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      className="flex-1 px-2.5 py-1 bg-[#111315] border border-[#B49A62] text-xs text-[#DDD9CC]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateMilestoneNote(ms.id, noteDraft.trim());
                        setEditingMilestoneId(null);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#B49A62] text-[#111315] font-semibold cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                      Save
                    </button>
                  </div>
                ) : (
                  ms.note && <p className="text-[#969A98]">{ms.note}</p>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
