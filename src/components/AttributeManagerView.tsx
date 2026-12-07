import React, { useState } from 'react';
import { ArrowUpRight, CheckCircle2, Minus, Plus, RotateCcw, Sparkles, Swords } from 'lucide-react';
import {
  ATTRIBUTE_KEYS,
  ATTRIBUTE_METADATA,
  MAX_ATTRIBUTE_VALUE,
  MAX_CHARACTER_LEVEL,
  calculateCumulativeRuneCost,
  calculateLevelFromAttributes,
  calculateNextLevelRuneCost,
  getStartingClass,
} from '../data/startingClasses';
import { AttributeKey, Attributes, CharacterProfile, SpellItem, WeaponItem } from '../types/character';
import {
  canAdjustAttribute,
  getAvailableAttributePoints,
  getSpellRequirementStatus,
  getWeaponRequirementStatus,
  validatePlannedAttributes,
} from '../utils/validation';

interface AttributeManagerViewProps {
  character: CharacterProfile;
  weapons: WeaponItem[];
  spells: SpellItem[];
  twoHandingStrength: boolean;
  onToggleTwoHanding: () => void;
  onUpdateAttributes: (
    nextCurrent: Attributes,
    nextPlanned: Attributes,
    nextTargetLevel: number
  ) => void;
  onCommitLevelUp: (milestoneLabel: string, milestoneNote: string) => void;
  onOpenWeapons: () => void;
  onOpenSpells: () => void;
}

export const AttributeManagerView: React.FC<AttributeManagerViewProps> = ({
  character,
  weapons,
  spells,
  twoHandingStrength,
  onToggleTwoHanding,
  onUpdateAttributes,
  onCommitLevelUp,
  onOpenWeapons,
  onOpenSpells,
}) => {
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [milestoneLabel, setMilestoneLabel] = useState('');
  const [milestoneNote, setMilestoneNote] = useState('');
  const [showCommitForm, setShowCommitForm] = useState(false);

  const startingClass = getStartingClass(character.startingClassId);
  const currentLevel = calculateLevelFromAttributes(character.currentAttributes);
  const plannedLevel = calculateLevelFromAttributes(character.plannedAttributes);
  const availablePoints = getAvailableAttributePoints(
    character.plannedAttributes,
    character.targetLevel
  );
  const nextLevelRunes = calculateNextLevelRuneCost(currentLevel);
  const totalPlannedRunes = calculateCumulativeRuneCost(currentLevel, plannedLevel);
  const plannedDeltaTotal = plannedLevel - currentLevel;

  const validation = validatePlannedAttributes(
    character.startingClassId,
    character.currentAttributes,
    character.plannedAttributes,
    character.targetLevel
  );

  const equippedWeapons = weapons.filter((w) => character.equippedWeaponIds.includes(w.id));
  const memorizedSpells = spells.filter((s) => character.equippedSpellIds.includes(s.id));
  const totalSpellSlots = memorizedSpells.reduce((sum, s) => sum + s.slotsUsed, 0);

  const adjustStat = (mode: 'current' | 'planned', key: AttributeKey, delta: number) => {
    const check = canAdjustAttribute(
      character.startingClassId,
      character.currentAttributes,
      character.plannedAttributes,
      mode,
      key,
      delta,
      mode === 'planned' ? character.targetLevel : undefined
    );

    if (!check.allowed) {
      setFeedbackMessage(check.reason || 'Adjustment blocked by Elden Ring leveling rules.');
      return;
    }

    setFeedbackMessage(null);

    if (mode === 'current') {
      const nextCurrent = { ...character.currentAttributes, [key]: check.nextValue };
      // Keep planned >= current automatically when advancing current stats
      const nextPlanned = {
        ...character.plannedAttributes,
        [key]: Math.max(character.plannedAttributes[key], check.nextValue),
      };
      const nextPlannedLvl = calculateLevelFromAttributes(nextPlanned);
      const nextTarget = Math.max(character.targetLevel, nextPlannedLvl);
      onUpdateAttributes(nextCurrent, nextPlanned, nextTarget);
    } else {
      const nextPlanned = { ...character.plannedAttributes, [key]: check.nextValue };
      onUpdateAttributes(character.currentAttributes, nextPlanned, character.targetLevel);
    }
  };

  const handleDirectInput = (mode: 'current' | 'planned', key: AttributeKey, raw: string) => {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isNaN(parsed)) return;
    const currentSource = mode === 'current' ? character.currentAttributes : character.plannedAttributes;
    const delta = parsed - currentSource[key];
    if (delta !== 0) {
      adjustStat(mode, key, delta);
    }
  };

  const handleTargetLevelChange = (raw: string) => {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isNaN(parsed)) return;
    const minValid = Math.max(startingClass.startingLevel, currentLevel);
    const clamped = Math.min(MAX_CHARACTER_LEVEL, Math.max(minValid, parsed));
    setFeedbackMessage(null);
    onUpdateAttributes(character.currentAttributes, character.plannedAttributes, clamped);
  };

  const handleResetPlanned = () => {
    setFeedbackMessage(null);
    onUpdateAttributes(
      character.currentAttributes,
      { ...character.currentAttributes },
      Math.max(character.targetLevel, currentLevel)
    );
  };

  const handleConfirmCommit = (e: React.FormEvent) => {
    e.preventDefault();
    if (plannedDeltaTotal <= 0) return;
    const label =
      milestoneLabel.trim() || `Level Up to RL ${plannedLevel}`;
    onCommitLevelUp(label, milestoneNote.trim());
    setMilestoneLabel('');
    setMilestoneNote('');
    setShowCommitForm(false);
    setFeedbackMessage(`Recorded progression milestone: ${label}`);
  };

  return (
    <div className="space-y-8">
      {/* Header & Top Metrics */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#262018] pb-5">
        <div>
          <div className="text-xs text-[#9e927c]">
            {character.name} · {startingClass.name} Origin (Base Lv {startingClass.startingLevel})
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#f3ead6] mt-1">
            Attribute Allocation
          </h1>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          {plannedDeltaTotal > 0 && (
            <>
              <button
                type="button"
                onClick={handleResetPlanned}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[#3a3124] text-xs font-medium text-[#b7aa92] hover:text-[#eae0cc] hover:bg-[#1b1712] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Planned
              </button>
              <button
                type="button"
                onClick={() => setShowCommitForm((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#c8a25a] hover:bg-[#d6b46e] text-[#110f0c] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <ArrowUpRight className="w-4 h-4" />
                Record Level-Up (+{plannedDeltaTotal})
              </button>
            </>
          )}
        </div>
      </div>

      {/* Commit Level-Up Inline Panel */}
      {showCommitForm && plannedDeltaTotal > 0 && (
        <form
          onSubmit={handleConfirmCommit}
          className="rounded-lg border border-[#5d4a2f] bg-[#18140f] p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#f0d8a8]">
              Commit Planned Attributes to Current (Lv {currentLevel} → Lv {plannedLevel})
            </h2>
            <span className="font-mono-num text-xs text-[#c8a25a]">
              Cost: {totalPlannedRunes.toLocaleString()} Runes
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="ms-label" className="block text-xs text-[#b7aa92] mb-1">
                Milestone Title
              </label>
              <input
                id="ms-label"
                type="text"
                value={milestoneLabel}
                onChange={(e) => setMilestoneLabel(e.target.value)}
                placeholder={`Level Up to RL ${plannedLevel}`}
                className="w-full px-3 py-2 rounded bg-[#0d0c0a] border border-[#352d22] text-sm text-[#eae0cc] focus:outline-none focus:border-[#c8a25a]"
              />
            </div>
            <div>
              <label htmlFor="ms-note" className="block text-xs text-[#b7aa92] mb-1">
                Milestone Note (optional)
              </label>
              <input
                id="ms-note"
                type="text"
                value={milestoneNote}
                onChange={(e) => setMilestoneNote(e.target.value)}
                placeholder="e.g. Met Moonveil requirements before Radahn"
                className="w-full px-3 py-2 rounded bg-[#0d0c0a] border border-[#352d22] text-sm text-[#eae0cc] focus:outline-none focus:border-[#c8a25a]"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCommitForm(false)}
              className="px-3.5 py-1.5 rounded border border-[#352d22] text-xs text-[#b7aa92] hover:text-[#eae0cc] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded bg-[#c8a25a] hover:bg-[#d6b46e] text-[#110f0c] text-xs font-semibold cursor-pointer"
            >
              Confirm Level-Up
            </button>
          </div>
        </form>
      )}

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="rounded-lg border border-[#2b241b] bg-[#14120f] p-4">
          <div className="text-xs text-[#8d826e]">Current Level</div>
          <div className="font-mono-num text-2xl font-semibold text-[#eae0cc] mt-1">
            {currentLevel}
          </div>
          <div className="font-mono-num text-[11px] text-[#7c7160] mt-0.5">
            Next Lv: {nextLevelRunes.toLocaleString()} Runes
          </div>
        </div>

        <div className="rounded-lg border border-[#2b241b] bg-[#14120f] p-4">
          <div className="text-xs text-[#8d826e]">Planned Level</div>
          <div className="font-mono-num text-2xl font-semibold text-[#d6b46e] mt-1">
            {plannedLevel}
          </div>
          <div className="font-mono-num text-[11px] text-[#8d826e] mt-0.5">
            {plannedDeltaTotal > 0 ? `+${plannedDeltaTotal} planned levels` : 'Matches current'}
          </div>
        </div>

        <div className="rounded-lg border border-[#2b241b] bg-[#14120f] p-4">
          <label htmlFor="attr-target-level" className="block text-xs text-[#8d826e]">
            Target Level Cap
          </label>
          <input
            id="attr-target-level"
            type="number"
            min={Math.max(startingClass.startingLevel, currentLevel)}
            max={MAX_CHARACTER_LEVEL}
            value={character.targetLevel}
            onChange={(e) => handleTargetLevelChange(e.target.value)}
            className="mt-1 w-full bg-transparent font-mono-num text-2xl font-semibold text-[#eae0cc] border-b border-[#382f23] focus:outline-none focus:border-[#c8a25a]"
          />
          <div className="text-[11px] text-[#7c7160] mt-0.5">Max {MAX_CHARACTER_LEVEL}</div>
        </div>

        <div className="rounded-lg border border-[#2b241b] bg-[#14120f] p-4">
          <div className="text-xs text-[#8d826e]">Available Points</div>
          <div
            className={`font-mono-num text-2xl font-semibold mt-1 ${
              availablePoints < 0 ? 'text-[#d96b62]' : 'text-[#c8a25a]'
            }`}
          >
            {availablePoints}
          </div>
          <div className="text-[11px] text-[#7c7160] mt-0.5">
            {availablePoints >= 0 ? 'Remaining to Target' : 'Exceeds Target Cap'}
          </div>
        </div>

        <div className="rounded-lg border border-[#2b241b] bg-[#14120f] p-4 col-span-2 md:col-span-1">
          <div className="text-xs text-[#8d826e]">Planned Rune Cost</div>
          <div className="font-mono-num text-2xl font-semibold text-[#eae0cc] mt-1">
            {totalPlannedRunes.toLocaleString()}
          </div>
          <div className="text-[11px] text-[#7c7160] mt-0.5">
            Runes from Lv {currentLevel} → {plannedLevel}
          </div>
        </div>
      </div>

      {/* Validation or Action Feedback */}
      {(feedbackMessage || !validation.valid) && (
        <div
          role="status"
          className={`rounded-md border px-4 py-3 text-xs ${
            !validation.valid
              ? 'border-[#7c352f] bg-[#2a1412] text-[#f0b4ae]'
              : 'border-[#4a3c29] bg-[#1c1711] text-[#e3c17a]'
          }`}
        >
          {!validation.valid ? validation.errors.join(' ') : feedbackMessage}
        </div>
      )}

      {/* Attribute Ledger Table */}
      <div className="rounded-lg border border-[#2b241b] bg-[#14120f] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#262018] flex items-center justify-between flex-wrap gap-2">
          <div className="text-xs text-[#b7aa92]">
            <span className="text-[#eae0cc] font-medium">Current</span> represents your active
            character state; <span className="text-[#d6b46e] font-medium">Planned</span> stages
            future level-ups within your target cap.
          </div>
          <div className="text-xs text-[#8d826e]">Cap: 99 per attribute</div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#262018] bg-[#110f0c] text-xs font-medium text-[#8d826e]">
                <th className="py-3 px-5">Attribute</th>
                <th className="py-3 px-3 text-right">Base</th>
                <th className="py-3 px-4 text-center">Current</th>
                <th className="py-3 px-4 text-center">Planned</th>
                <th className="py-3 px-3 text-right">Delta</th>
                <th className="py-3 px-5 hidden md:table-cell">Soft Caps & Allocation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#221c15]">
              {ATTRIBUTE_KEYS.map((key) => {
                const meta = ATTRIBUTE_METADATA[key];
                const base = startingClass.baseAttributes[key];
                const curr = character.currentAttributes[key];
                const plan = character.plannedAttributes[key];
                const delta = plan - curr;

                return (
                  <tr key={key} className="hover:bg-[#191612] transition-colors">
                    {/* Attribute Name & Governing Stats */}
                    <td className="py-3.5 px-5">
                      <div className="font-medium text-sm text-[#eae0cc]">{meta.label}</div>
                      <div className="text-xs text-[#8d826e]">{meta.governingSummary}</div>
                    </td>

                    {/* Class Base */}
                    <td className="py-3.5 px-3 text-right font-mono-num text-sm text-[#7c7160]">
                      {base}
                    </td>

                    {/* Current Controls */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => adjustStat('current', key, -1)}
                          disabled={curr <= base}
                          aria-label={`Decrease current ${meta.label}`}
                          className="w-7 h-7 rounded border border-[#332a1e] flex items-center justify-center text-[#b7aa92] hover:text-[#eae0cc] hover:bg-[#231d15] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <input
                          type="number"
                          min={base}
                          max={MAX_ATTRIBUTE_VALUE}
                          value={curr}
                          onChange={(e) => handleDirectInput('current', key, e.target.value)}
                          aria-label={`Current ${meta.label} value`}
                          className="w-12 py-1 text-center rounded bg-[#0d0c0a] border border-[#2d251b] font-mono-num text-sm font-semibold text-[#eae0cc] focus:outline-none focus:border-[#c8a25a]"
                        />
                        <button
                          type="button"
                          onClick={() => adjustStat('current', key, 1)}
                          disabled={curr >= MAX_ATTRIBUTE_VALUE}
                          aria-label={`Increase current ${meta.label}`}
                          className="w-7 h-7 rounded border border-[#332a1e] flex items-center justify-center text-[#b7aa92] hover:text-[#eae0cc] hover:bg-[#231d15] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>

                    {/* Planned Controls */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => adjustStat('planned', key, -1)}
                          disabled={plan <= curr}
                          aria-label={`Decrease planned ${meta.label}`}
                          className="w-7 h-7 rounded border border-[#3d3121] flex items-center justify-center text-[#c8a25a] hover:bg-[#261f15] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <input
                          type="number"
                          min={curr}
                          max={MAX_ATTRIBUTE_VALUE}
                          value={plan}
                          onChange={(e) => handleDirectInput('planned', key, e.target.value)}
                          aria-label={`Planned ${meta.label} value`}
                          className="w-12 py-1 text-center rounded bg-[#0d0c0a] border border-[#4a3b26] font-mono-num text-sm font-semibold text-[#e3c17a] focus:outline-none focus:border-[#c8a25a]"
                        />
                        <button
                          type="button"
                          onClick={() => adjustStat('planned', key, 1)}
                          disabled={plan >= MAX_ATTRIBUTE_VALUE || availablePoints <= 0}
                          aria-label={`Increase planned ${meta.label}`}
                          className="w-7 h-7 rounded border border-[#3d3121] flex items-center justify-center text-[#c8a25a] hover:bg-[#261f15] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => adjustStat('planned', key, 5)}
                          disabled={plan + 5 > MAX_ATTRIBUTE_VALUE || availablePoints < 5}
                          title={`Add +5 planned ${meta.label}`}
                          className="px-1.5 h-7 rounded border border-[#332a1e] font-mono-num text-[11px] text-[#9e927c] hover:text-[#e3c17a] hover:border-[#4a3b26] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                        >
                          +5
                        </button>
                      </div>
                    </td>

                    {/* Planned Delta */}
                    <td className="py-3.5 px-3 text-right font-mono-num text-sm">
                      {delta > 0 ? (
                        <span className="text-[#c8a25a] font-semibold">+{delta}</span>
                      ) : (
                        <span className="text-[#5e5548]">0</span>
                      )}
                    </td>

                    {/* Visual Progress Bar & Soft Caps */}
                    <td className="py-3.5 px-5 hidden md:table-cell w-64">
                      <div className="space-y-1.5">
                        <div className="h-2 w-full rounded-sm bg-[#0d0c0a] border border-[#262018] overflow-hidden relative">
                          {/* Planned bar */}
                          <div
                            className="absolute inset-y-0 left-0 bg-[#c8a25a]/45"
                            style={{ width: `${(plan / MAX_ATTRIBUTE_VALUE) * 100}%` }}
                          />
                          {/* Current bar */}
                          <div
                            className="absolute inset-y-0 left-0 bg-[#d8ccb5]"
                            style={{ width: `${(curr / MAX_ATTRIBUTE_VALUE) * 100}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-[#7c7160] font-mono-num">
                          <span>Soft caps: {meta.softCaps.join(' / ')}</span>
                          <span>{plan}/99</span>
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Equipped Weapons Readiness Check */}
      <section className="rounded-lg border border-[#2b241b] bg-[#14120f] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#eae0cc]">
              Equipped Weapon Readiness
            </h2>
            <p className="text-xs text-[#8d826e]">
              Verifies armament requirements against your current and planned attribute spreads.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onToggleTwoHanding}
              className={`px-3 py-1.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                twoHandingStrength
                  ? 'bg-[#251f17] border-[#c8a25a] text-[#f0d8a8]'
                  : 'bg-[#110f0c] border-[#332a1e] text-[#9e927c] hover:text-[#eae0cc]'
              }`}
            >
              Two-Handing (1.5x STR): {twoHandingStrength ? 'On' : 'Off'}
            </button>
            <button
              type="button"
              onClick={onOpenWeapons}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#3d3224] text-xs font-medium text-[#c8a25a] hover:bg-[#1f1a13] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Swords className="w-3.5 h-3.5" />
              Browse Armory
            </button>
          </div>
        </div>

        {equippedWeapons.length === 0 ? (
          <div className="py-4 text-xs text-[#8d826e] border-t border-[#262018]">
            No weapons are currently tracked for this character. Open the Weapons Armory to equip
            armaments and check stat requirements live.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-[#262018]">
            {equippedWeapons.map((weapon) => {
              const currentStatus = getWeaponRequirementStatus(
                weapon,
                character.currentAttributes,
                twoHandingStrength
              );
              const plannedStatus = getWeaponRequirementStatus(
                weapon,
                character.plannedAttributes,
                twoHandingStrength
              );

              return (
                <div
                  key={weapon.id}
                  className="p-3.5 rounded-md bg-[#0f0d0b] border border-[#262018] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#eae0cc] truncate">
                      {weapon.name}
                    </div>
                    <div className="text-xs text-[#8d826e] font-mono-num">
                      {weapon.category} · Req STR {weapon.requirements.strength} / DEX{' '}
                      {weapon.requirements.dexterity} / INT {weapon.requirements.intelligence} / FAI{' '}
                      {weapon.requirements.faith} / ARC {weapon.requirements.arcane}
                    </div>
                  </div>
                  <div className="text-right shrink-0 text-xs">
                    {currentStatus.met ? (
                      <span className="inline-flex items-center gap-1 text-[#78b878] font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Ready Now
                      </span>
                    ) : plannedStatus.met ? (
                      <span className="text-[#d6b46e] font-medium">Ready at Planned</span>
                    ) : (
                      <span className="text-[#d96b62]">
                        Need {plannedStatus.missing.map((m) => `+${m.deficit} ${m.label}`).join(', ')}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Memorized Spells Readiness Check */}
      <section className="rounded-lg border border-[#2b241b] bg-[#14120f] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#eae0cc]">
              Memorized Spells Readiness
            </h2>
            <p className="text-xs text-[#8d826e]">
              Verifies Intelligence, Faith, and Arcane requirements for memorized sorceries and
              incantations ({totalSpellSlots} memory slots used).
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenSpells}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#3d3224] text-xs font-medium text-[#c8a25a] hover:bg-[#1f1a13] whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Browse Spells
          </button>
        </div>

        {memorizedSpells.length === 0 ? (
          <div className="py-4 text-xs text-[#8d826e] border-t border-[#262018]">
            No spells are currently memorized for this character. Open Spells & Incantations to
            memorize sorceries or incantations and verify stat requirements live.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-[#262018]">
            {memorizedSpells.map((spell) => {
              const currentStatus = getSpellRequirementStatus(spell, character.currentAttributes);
              const plannedStatus = getSpellRequirementStatus(spell, character.plannedAttributes);

              return (
                <div
                  key={spell.id}
                  className="p-3.5 rounded-md bg-[#0f0d0b] border border-[#262018] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#eae0cc] truncate">
                      {spell.name}
                    </div>
                    <div className="text-xs text-[#8d826e] font-mono-num">
                      {spell.category} · {spell.slotsUsed}{' '}
                      {spell.slotsUsed === 1 ? 'slot' : 'slots'} · Req INT{' '}
                      {spell.requirements.intelligence} / FAI {spell.requirements.faith} / ARC{' '}
                      {spell.requirements.arcane}
                    </div>
                  </div>
                  <div className="text-right shrink-0 text-xs">
                    {currentStatus.met ? (
                      <span className="inline-flex items-center gap-1 text-[#78b878] font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Ready Now
                      </span>
                    ) : plannedStatus.met ? (
                      <span className="text-[#d6b46e] font-medium">Ready at Planned</span>
                    ) : (
                      <span className="text-[#d96b62]">
                        Need {plannedStatus.missing.map((m) => `+${m.deficit} ${m.label}`).join(', ')}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
