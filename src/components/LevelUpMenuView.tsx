import React, { useMemo, useState } from 'react';
import { BookmarkPlus, Check, Minus, Plus, RotateCcw } from 'lucide-react';
import {
  ATTRIBUTE_KEYS,
  ATTRIBUTE_METADATA,
  MAX_CHARACTER_LEVEL,
  calculateCumulativeRuneCost,
  calculateLevelFromAttributes,
  calculateNextLevelRuneCost,
  getStartingClass,
} from '../data/startingClasses';
import {
  ArmorItem,
  AttributeKey,
  Attributes,
  CalcCorrectGraphRow,
  CharacterProfile,
  ProgressionPlan,
  SpellItem,
  TalismanItem,
  WeaponItem,
} from '../types/character';
import { calculateDerivedStats } from '../utils/derivedStats';
import {
  buildProgressionPlanFromCurrent,
  canAdjustAttribute,
  getAvailableAttributePoints,
  getSpellRequirementStatus,
  getWeaponRequirementStatus,
} from '../utils/validation';

interface LevelUpMenuViewProps {
  character: CharacterProfile;
  weapons: WeaponItem[];
  armor: ArmorItem[];
  talismans: TalismanItem[];
  spells: SpellItem[];
  calcGraphs: Record<number, CalcCorrectGraphRow>;
  twoHandingStrength: boolean;
  onUpdateAttributes: (
    nextCurrent: Attributes,
    nextPlanned: Attributes,
    nextTargetLevel: number
  ) => void;
  onCommitLevelUp: (label: string, note: string) => void;
  onSavePlan: (plan: ProgressionPlan) => void;
}

const TARGET_PRESETS = [90, 125, 138, 150, 200];

export const LevelUpMenuView: React.FC<LevelUpMenuViewProps> = ({
  character,
  weapons,
  armor,
  talismans,
  spells,
  calcGraphs,
  twoHandingStrength,
  onUpdateAttributes,
  onCommitLevelUp,
  onSavePlan,
}) => {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [milestoneLabel, setMilestoneLabel] = useState('');
  const [milestoneNote, setMilestoneNote] = useState('');
  const [planNameInput, setPlanNameInput] = useState('');
  const [showPlanSave, setShowPlanSave] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const startingClass = getStartingClass(character.startingClassId);
  const currentLevel = calculateLevelFromAttributes(character.currentAttributes);
  const plannedLevel = calculateLevelFromAttributes(character.plannedAttributes);
  const levelGain = plannedLevel - currentLevel;
  const availablePoints = getAvailableAttributePoints(
    character.plannedAttributes,
    character.targetLevel
  );
  const cumulativeRunes = calculateCumulativeRuneCost(currentLevel, plannedLevel);
  const nextLevelRunes = calculateNextLevelRuneCost(plannedLevel);

  const weaponsById = useMemo(() => new Map(weapons.map((w) => [w.id, w])), [weapons]);
  const armorById = useMemo(() => new Map(armor.map((a) => [a.id, a])), [armor]);
  const talismansById = useMemo(() => new Map(talismans.map((t) => [t.id, t])), [talismans]);
  const spellsById = useMemo(() => new Map(spells.map((s) => [s.id, s])), [spells]);

  const currentDerived = useMemo(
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

  const plannedDerived = useMemo(
    () =>
      calculateDerivedStats({
        attributes: character.plannedAttributes,
        slots: character.equipmentSlots,
        weaponsById,
        armorById,
        talismansById,
        calcGraphs,
      }),
    [character.plannedAttributes, character.equipmentSlots, weaponsById, armorById, talismansById, calcGraphs]
  );

  const adjustPlanned = (key: AttributeKey, delta: number) => {
    setFeedback(null);
    const check = canAdjustAttribute(
      character.startingClassId,
      character.currentAttributes,
      character.plannedAttributes,
      'planned',
      key,
      delta,
      character.targetLevel
    );
    if (!check.allowed) {
      setFeedback(check.reason || 'Cannot adjust attribute further.');
      return;
    }
    const nextPlanned = {
      ...character.plannedAttributes,
      [key]: check.nextValue,
    };
    onUpdateAttributes(character.currentAttributes, nextPlanned, character.targetLevel);
  };

  const handleTargetLevelChange = (nextTarget: number) => {
    const clamped = Math.max(plannedLevel, Math.min(MAX_CHARACTER_LEVEL, nextTarget));
    onUpdateAttributes(character.currentAttributes, character.plannedAttributes, clamped);
  };

  const handleResetPlanned = () => {
    onUpdateAttributes(
      character.currentAttributes,
      { ...character.currentAttributes },
      Math.max(currentLevel, character.targetLevel)
    );
    setConfirmOpen(false);
    setFeedback('Reverted staged level-up changes to current attributes.');
  };

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (levelGain <= 0) return;
    const label = milestoneLabel.trim() || `Reached Level ${plannedLevel}`;
    onCommitLevelUp(label, milestoneNote.trim());
    setMilestoneLabel('');
    setMilestoneNote('');
    setConfirmOpen(false);
    setFeedback(`Confirmed level up to Level ${plannedLevel}.`);
  };

  const handleSaveAsPlan = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = planNameInput.trim() || `RL ${plannedLevel} Spread`;
    const plan = buildProgressionPlanFromCurrent(character, clean, '');
    onSavePlan(plan);
    setPlanNameInput('');
    setShowPlanSave(false);
    setFeedback(`Saved progression plan "${plan.name}".`);
  };

  const equippedWeapons = useMemo(() => {
    const ids = Array.from(
      new Set(
        [...character.equipmentSlots.rightHand, ...character.equipmentSlots.leftHand].filter(
          (id): id is number => id !== null
        )
      )
    );
    return ids.map((id) => weaponsById.get(id)).filter((w): w is WeaponItem => Boolean(w));
  }, [character.equipmentSlots, weaponsById]);

  const equippedSpells = useMemo(() => {
    const ids = Array.from(
      new Set(character.equipmentSlots.spells.filter((id): id is number => id !== null))
    );
    return ids.map((id) => spellsById.get(id)).filter((s): s is SpellItem => Boolean(s));
  }, [character.equipmentSlots.spells, spellsById]);

  const renderStatCompare = (
    label: string,
    before: number | string,
    after: number | string,
    changed: boolean
  ) => (
    <div className="flex items-center justify-between py-0.5 text-sm">
      <span className="text-[#DDD9CC]">{label}</span>
      <div className="font-mono-num flex items-center gap-2">
        <span className="text-[#969A98]">{before}</span>
        {changed && (
          <>
            <span className="text-[#81745A]">→</span>
            <span className="text-[#B49A62] font-semibold">{after}</span>
          </>
        )}
      </div>
    </div>
  );

  return (
    <div className="er-panel p-5 sm:p-6 space-y-5">
      {feedback && (
        <div
          role="status"
          className="px-4 py-2 border border-[#665D4B] bg-[#111315] text-xs text-[#B49A62]"
        >
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        {/* LEFT COLUMN: Level, Runes, Attribute Allocation */}
        <div className="lg:col-span-6 space-y-5">
          {/* Top Summary */}
          <div className="space-y-1.5 border-b er-divider pb-4">
            <div className="flex items-center justify-between text-[15px]">
              <span className="text-[#DDD9CC]">Level</span>
              <div className="font-mono-num flex items-center gap-2">
                <span className="text-[#DDD9CC]">{currentLevel}</span>
                {levelGain > 0 && (
                  <>
                    <span className="text-[#81745A]">→</span>
                    <span className="text-[#B49A62] font-semibold">{plannedLevel}</span>
                  </>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between text-xs sm:text-sm">
              <span className="text-[#969A98]">Runes Needed (Total)</span>
              <span className="font-mono-num text-[#B49A62]">
                {cumulativeRunes.toLocaleString()}
              </span>
            </div>

            <div className="flex items-center justify-between text-xs sm:text-sm">
              <span className="text-[#969A98]">Runes for Next Single Level</span>
              <span className="font-mono-num text-[#DDD9CC]">
                {nextLevelRunes.toLocaleString()}
              </span>
            </div>

            {/* Target Level Cap */}
            <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[#969A98] mr-1">Target Cap:</span>
                <input
                  type="number"
                  min={plannedLevel}
                  max={MAX_CHARACTER_LEVEL}
                  value={character.targetLevel}
                  onChange={(e) => {
                    const val = Number.parseInt(e.target.value, 10);
                    if (!Number.isNaN(val)) handleTargetLevelChange(val);
                  }}
                  aria-label="Target level cap"
                  className="w-16 px-2 py-0.5 bg-[#111315] border border-[#665D4B] font-mono-num text-[#DDD9CC] focus:outline-none focus:border-[#B49A62]"
                />
                {TARGET_PRESETS.filter((p) => p >= plannedLevel).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => handleTargetLevelChange(p)}
                    className={`px-2 py-0.5 border font-mono-num cursor-pointer transition-colors ${
                      character.targetLevel === p
                        ? 'border-[#B49A62] bg-[#34383A] text-[#B49A62]'
                        : 'border-[#665D4B]/70 bg-[#111315] text-[#81745A] hover:text-[#DDD9CC]'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
              <span className="font-mono-num text-[#B49A62]">
                Available Points: {availablePoints}
              </span>
            </div>
          </div>

          {/* Attribute Allocation Table */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs uppercase tracking-wider text-[#B49A62] pb-1">
              <span>Attribute Points ({startingClass.name})</span>
              <span className="text-[#969A98]">Current / Adjust / Planned</span>
            </div>

            <div className="divide-y divide-[#665D4B]/30">
              {ATTRIBUTE_KEYS.map((key) => {
                const meta = ATTRIBUTE_METADATA[key];
                const curr = character.currentAttributes[key];
                const plan = character.plannedAttributes[key];
                const delta = plan - curr;
                const canDec = canAdjustAttribute(
                  character.startingClassId,
                  character.currentAttributes,
                  character.plannedAttributes,
                  'planned',
                  key,
                  -1,
                  character.targetLevel
                ).allowed;
                const canInc = canAdjustAttribute(
                  character.startingClassId,
                  character.currentAttributes,
                  character.plannedAttributes,
                  'planned',
                  key,
                  1,
                  character.targetLevel
                ).allowed;
                const canInc5 = canAdjustAttribute(
                  character.startingClassId,
                  character.currentAttributes,
                  character.plannedAttributes,
                  'planned',
                  key,
                  5,
                  character.targetLevel
                ).allowed;

                return (
                  <div
                    key={key}
                    className="py-2 flex items-center justify-between gap-2 sm:gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm sm:text-[15px] text-[#DDD9CC] truncate">
                        {meta.label}
                      </div>
                      <div className="text-[11px] text-[#969A98]">
                        Soft caps: {meta.softCaps.join(' / ')}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                      <span className="font-mono-num text-sm text-[#969A98] w-6 sm:w-7 text-right">
                        {curr}
                      </span>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={!canDec}
                          onClick={() => adjustPlanned(key, -1)}
                          aria-label={`Decrease ${meta.label}`}
                          className="w-7 h-7 border border-[#665D4B] bg-[#111315] hover:bg-[#34383A] hover:border-[#B49A62] disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center text-[#DDD9CC] cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={!canInc}
                          onClick={() => adjustPlanned(key, 1)}
                          aria-label={`Increase ${meta.label}`}
                          className="w-7 h-7 border border-[#665D4B] bg-[#111315] hover:bg-[#34383A] hover:border-[#B49A62] disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center text-[#DDD9CC] cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={!canInc5}
                          onClick={() => adjustPlanned(key, 5)}
                          title={`Add +5 to ${meta.label}`}
                          className="px-2 h-7 border border-[#665D4B] bg-[#111315] hover:bg-[#34383A] hover:border-[#B49A62] disabled:opacity-30 disabled:cursor-not-allowed font-mono-num text-[11px] text-[#B49A62] cursor-pointer"
                        >
                          +5
                        </button>
                      </div>

                      <div className="w-14 sm:w-16 text-right font-mono-num">
                        <span
                          className={`text-sm sm:text-base font-medium ${
                            delta > 0 ? 'text-[#B49A62] font-semibold' : 'text-[#DDD9CC]'
                          }`}
                        >
                          {plan}
                        </span>
                        {delta > 0 && (
                          <span className="text-xs text-[#81745A] ml-1">+{delta}</span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Action Controls */}
          <div className="pt-3 border-t er-divider space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={levelGain <= 0}
                onClick={handleResetPlanned}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#665D4B] bg-[#111315] hover:bg-[#34383A] hover:border-[#B49A62] disabled:opacity-35 disabled:cursor-not-allowed text-xs text-[#DDD9CC] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowPlanSave((v) => !v);
                  setConfirmOpen(false);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#665D4B] bg-[#34383A]/70 hover:border-[#B49A62] text-xs text-[#B49A62] cursor-pointer"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                Save as Plan
              </button>

              <button
                type="button"
                disabled={levelGain <= 0}
                onClick={() => {
                  setConfirmOpen((v) => !v);
                  setShowPlanSave(false);
                }}
                className="ml-auto inline-flex items-center gap-1.5 px-5 py-2 bg-[#B49A62] hover:bg-[#c5ab73] disabled:opacity-35 disabled:cursor-not-allowed text-[#111315] text-xs font-semibold cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                Confirm Level Up
              </button>
            </div>

            {confirmOpen && levelGain > 0 && (
              <form
                onSubmit={handleConfirm}
                className="p-4 border border-[#665D4B] bg-[#111315] space-y-3"
              >
                <div className="text-xs text-[#B49A62]">
                  Commit +{levelGain} level{levelGain === 1 ? '' : 's'} (RL {currentLevel} → RL{' '}
                  {plannedLevel}) and record in Progression History:
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={milestoneLabel}
                    onChange={(e) => setMilestoneLabel(e.target.value)}
                    placeholder={`Reached Level ${plannedLevel}`}
                    className="px-3 py-1.5 bg-[#202326] border border-[#665D4B] text-xs text-[#DDD9CC] placeholder:text-[#81745A] focus:outline-none focus:border-[#B49A62]"
                  />
                  <input
                    type="text"
                    value={milestoneNote}
                    onChange={(e) => setMilestoneNote(e.target.value)}
                    placeholder="Optional milestone note..."
                    className="px-3 py-1.5 bg-[#202326] border border-[#665D4B] text-xs text-[#DDD9CC] placeholder:text-[#81745A] focus:outline-none focus:border-[#B49A62]"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmOpen(false)}
                    className="px-3 py-1.5 border border-[#665D4B] text-xs text-[#969A98] hover:text-[#DDD9CC] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 bg-[#B49A62] text-[#111315] text-xs font-semibold cursor-pointer"
                  >
                    Confirm & Record
                  </button>
                </div>
              </form>
            )}

            {showPlanSave && (
              <form
                onSubmit={handleSaveAsPlan}
                className="p-4 border border-[#665D4B] bg-[#111315] flex flex-wrap sm:flex-nowrap items-center gap-2"
              >
                <input
                  type="text"
                  value={planNameInput}
                  onChange={(e) => setPlanNameInput(e.target.value)}
                  placeholder={`Plan name (e.g. RL ${plannedLevel} Build)`}
                  className="flex-1 min-w-0 px-3 py-1.5 bg-[#202326] border border-[#665D4B] text-xs text-[#DDD9CC] placeholder:text-[#81745A] focus:outline-none focus:border-[#B49A62]"
                />
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#B49A62] text-[#111315] text-xs font-semibold cursor-pointer shrink-0"
                >
                  Save
                </button>
              </form>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Live Before -> After Derived Status Preview */}
        <div className="lg:col-span-6 lg:border-l lg:border-[#665D4B]/50 lg:pl-8 space-y-5">
          {/* Base Stats */}
          <div className="space-y-1 border-b er-divider pb-4">
            <div className="text-xs uppercase tracking-wider text-[#B49A62] pb-1">
              Base Stats Preview
            </div>
            {renderStatCompare(
              'HP',
              currentDerived.hp,
              plannedDerived.hp,
              plannedDerived.hp !== currentDerived.hp
            )}
            {renderStatCompare(
              'FP',
              currentDerived.fp,
              plannedDerived.fp,
              plannedDerived.fp !== currentDerived.fp
            )}
            {renderStatCompare(
              'Stamina',
              currentDerived.stamina,
              plannedDerived.stamina,
              plannedDerived.stamina !== currentDerived.stamina
            )}
            {renderStatCompare(
              'Max Equip Load',
              currentDerived.equipLoadMax.toFixed(1),
              plannedDerived.equipLoadMax.toFixed(1),
              plannedDerived.equipLoadMax !== currentDerived.equipLoadMax
            )}
            {currentDerived.equipLoadTier !== plannedDerived.equipLoadTier && (
              <div className="flex justify-between text-xs pt-0.5">
                <span className="text-[#969A98]">Load Tier Shift</span>
                <span className="text-[#B49A62]">
                  {currentDerived.equipLoadTier} → {plannedDerived.equipLoadTier}
                </span>
              </div>
            )}
            {renderStatCompare(
              'Discovery',
              currentDerived.discovery.toFixed(1),
              plannedDerived.discovery.toFixed(1),
              plannedDerived.discovery !== currentDerived.discovery
            )}
          </div>

          {/* Defense Preview */}
          <div className="space-y-1 border-b er-divider pb-4">
            <div className="text-xs uppercase tracking-wider text-[#B49A62] pb-1">
              Base Defense
            </div>
            {renderStatCompare(
              'Physical',
              currentDerived.defense.physical,
              plannedDerived.defense.physical,
              plannedDerived.defense.physical !== currentDerived.defense.physical
            )}
            {renderStatCompare(
              'Magic',
              currentDerived.defense.magic,
              plannedDerived.defense.magic,
              plannedDerived.defense.magic !== currentDerived.defense.magic
            )}
            {renderStatCompare(
              'Fire',
              currentDerived.defense.fire,
              plannedDerived.defense.fire,
              plannedDerived.defense.fire !== currentDerived.defense.fire
            )}
            {renderStatCompare(
              'Lightning',
              currentDerived.defense.lightning,
              plannedDerived.defense.lightning,
              plannedDerived.defense.lightning !== currentDerived.defense.lightning
            )}
            {renderStatCompare(
              'Holy',
              currentDerived.defense.holy,
              plannedDerived.defense.holy,
              plannedDerived.defense.holy !== currentDerived.defense.holy
            )}
          </div>

          {/* Resistance Preview */}
          <div className="space-y-1 border-b er-divider pb-4">
            <div className="text-xs uppercase tracking-wider text-[#B49A62] pb-1">
              Resistance
            </div>
            {renderStatCompare(
              'Immunity',
              currentDerived.resistance.immunity,
              plannedDerived.resistance.immunity,
              plannedDerived.resistance.immunity !== currentDerived.resistance.immunity
            )}
            {renderStatCompare(
              'Robustness',
              currentDerived.resistance.robustness,
              plannedDerived.resistance.robustness,
              plannedDerived.resistance.robustness !== currentDerived.resistance.robustness
            )}
            {renderStatCompare(
              'Focus',
              currentDerived.resistance.focus,
              plannedDerived.resistance.focus,
              plannedDerived.resistance.focus !== currentDerived.resistance.focus
            )}
            {renderStatCompare(
              'Vitality',
              currentDerived.resistance.vitality,
              plannedDerived.resistance.vitality,
              plannedDerived.resistance.vitality !== currentDerived.resistance.vitality
            )}
          </div>

          {/* Equipped Requirements Readiness */}
          {(equippedWeapons.length > 0 || equippedSpells.length > 0) && (
            <div className="space-y-2 text-xs">
              <div className="text-xs uppercase tracking-wider text-[#B49A62]">
                Equipped Requirement Check
              </div>
              <div className="space-y-1">
                {equippedWeapons.map((w) => {
                  const nowReq = getWeaponRequirementStatus(
                    w,
                    character.currentAttributes,
                    twoHandingStrength
                  );
                  const planReq = getWeaponRequirementStatus(
                    w,
                    character.plannedAttributes,
                    twoHandingStrength
                  );
                  return (
                    <div key={w.id} className="flex items-center justify-between gap-4">
                      <span className="text-[#DDD9CC] truncate">{w.name}</span>
                      <span
                        className={
                          planReq.met
                            ? !nowReq.met
                              ? 'text-[#B49A62] font-medium'
                              : 'text-[#969A98]'
                            : 'text-[#c47a74]'
                        }
                      >
                        {planReq.met
                          ? !nowReq.met
                            ? 'Unlocked at Planned'
                            : 'Met'
                          : `Needs ${planReq.missing.map((m) => `${m.label} ${m.required}`).join(', ')}`}
                      </span>
                    </div>
                  );
                })}
                {equippedSpells.map((s) => {
                  const nowReq = getSpellRequirementStatus(s, character.currentAttributes);
                  const planReq = getSpellRequirementStatus(s, character.plannedAttributes);
                  return (
                    <div key={s.id} className="flex items-center justify-between gap-4">
                      <span className="text-[#DDD9CC] truncate">{s.name}</span>
                      <span
                        className={
                          planReq.met
                            ? !nowReq.met
                              ? 'text-[#B49A62] font-medium'
                              : 'text-[#969A98]'
                            : 'text-[#c47a74]'
                        }
                      >
                        {planReq.met
                          ? !nowReq.met
                            ? 'Unlocked at Planned'
                            : 'Met'
                          : `Needs ${planReq.missing.map((m) => `${m.label} ${m.required}`).join(', ')}`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
