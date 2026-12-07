import React, { useMemo, useState } from 'react';
import { ArrowRight, BookmarkPlus, Check, History, Plus, Trash2 } from 'lucide-react';
import {
  ATTRIBUTE_KEYS,
  ATTRIBUTE_METADATA,
  calculateCumulativeRuneCost,
  calculateLevelFromAttributes,
  getStartingClass,
} from '../data/startingClasses';
import {
  Attributes,
  CharacterProfile,
  ProgressionMilestone,
  ProgressionPlan,
} from '../types/character';
import { buildProgressionPlanFromCurrent } from '../utils/validation';

interface ProgressionPlannerViewProps {
  character: CharacterProfile;
  onRecordMilestone: (milestone: ProgressionMilestone, applyToCurrent: boolean) => void;
  onUpdateMilestoneNote: (milestoneId: string, note: string) => void;
  onSavePlan: (plan: ProgressionPlan) => void;
  onLoadPlan: (plan: ProgressionPlan) => void;
  onDeletePlan: (planId: string) => void;
}

interface ComparableConfig {
  id: string;
  label: string;
  attributes: Attributes;
  level: number;
}

export const ProgressionPlannerView: React.FC<ProgressionPlannerViewProps> = ({
  character,
  onRecordMilestone,
  onUpdateMilestoneNote,
  onSavePlan,
  onLoadPlan,
  onDeletePlan,
}) => {
  const [planName, setPlanName] = useState('');
  const [planNotes, setPlanNotes] = useState('');
  const [milestoneLabel, setMilestoneLabel] = useState('');
  const [milestoneNote, setMilestoneNote] = useState('');
  const [milestoneKind, setMilestoneKind] = useState<'recorded' | 'planned'>('recorded');
  const [editingMilestoneId, setEditingMilestoneId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const startingClass = getStartingClass(character.startingClassId);
  const currentLevel = calculateLevelFromAttributes(character.currentAttributes);
  const plannedLevel = calculateLevelFromAttributes(character.plannedAttributes);

  const comparableConfigs = useMemo<ComparableConfig[]>(() => {
    const list: ComparableConfig[] = [
      {
        id: 'base',
        label: `Starting Class (${startingClass.name}, Lv ${startingClass.startingLevel})`,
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

  const [compareAId, setCompareAId] = useState<string>('current');
  const [compareBId, setCompareBId] = useState<string>('planned');

  const configA = comparableConfigs.find((c) => c.id === compareAId) || comparableConfigs[1];
  const configB = comparableConfigs.find((c) => c.id === compareBId) || comparableConfigs[2];

  const handleSavePlan = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = planName.trim();
    if (!cleanName) {
      setStatusMessage('Enter a name for the progression plan.');
      return;
    }
    const newPlan = buildProgressionPlanFromCurrent(character, cleanName, planNotes.trim());
    onSavePlan(newPlan);
    setPlanName('');
    setPlanNotes('');
    setStatusMessage(`Saved progression plan "${newPlan.name}" (RL ${calculateLevelFromAttributes(newPlan.attributes)}).`);
  };

  const handleAddMilestone = (e: React.FormEvent) => {
    e.preventDefault();
    const attrs =
      milestoneKind === 'recorded' ? character.plannedAttributes : character.plannedAttributes;
    const lvl = calculateLevelFromAttributes(attrs);
    const label = milestoneLabel.trim() || `Checkpoint RL ${lvl}`;
    const milestone: ProgressionMilestone = {
      id: `ms_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label,
      level: lvl,
      attributes: { ...attrs },
      note: milestoneNote.trim(),
      recordedAt: new Date().toISOString(),
      kind: milestoneKind,
    };
    onRecordMilestone(milestone, milestoneKind === 'recorded');
    setMilestoneLabel('');
    setMilestoneNote('');
    setStatusMessage(
      milestoneKind === 'recorded'
        ? `Recorded level-up milestone "${label}" at RL ${lvl}.`
        : `Added future milestone "${label}" at RL ${lvl}.`
    );
  };

  const runeCostAB =
    configB.level > configA.level
      ? calculateCumulativeRuneCost(configA.level, configB.level)
      : 0;

  return (
    <div className="space-y-8">
      <div className="border-b border-[#262018] pb-5">
        <div className="text-xs text-[#9e927c]">
          {character.name} · Current Lv {currentLevel} · Planned Lv {plannedLevel}
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#f3ead6] mt-1">
          Progression Planner
        </h1>
        <p className="text-sm text-[#a89b84] mt-1">
          Save multiple build branches, record level-up milestones with notes, and compare any two
          attribute configurations side by side.
        </p>
      </div>

      {statusMessage && (
        <div className="rounded-md border border-[#4a3c29] bg-[#1c1711] px-4 py-2.5 text-xs text-[#e3c17a]">
          {statusMessage}
        </div>
      )}

      {/* Top Grid: Save Progression Plan + Record Milestone */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Save Multiple Progression Plans */}
        <form
          onSubmit={handleSavePlan}
          className="rounded-lg border border-[#2b241b] bg-[#14120f] p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-[#eae0cc]">
              Save Current Planned Spread as Plan
            </h2>
            <span className="font-mono-num text-xs text-[#c8a25a]">RL {plannedLevel}</span>
          </div>
          <p className="text-xs text-[#8d826e]">
            Snapshot your current Planned Attributes as a reusable build branch (e.g., Midgame Lv
            80, Endgame Lv 150, NG+ Lv 200).
          </p>
          <div className="space-y-3">
            <div>
              <label htmlFor="plan-name" className="block text-xs text-[#b7aa92] mb-1">
                Plan Name
              </label>
              <input
                id="plan-name"
                type="text"
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
                placeholder="e.g. RL 150 Endgame Faith/Str"
                className="w-full px-3 py-2 rounded-md bg-[#0d0c0a] border border-[#352d22] text-sm text-[#eae0cc] focus:outline-none focus:border-[#c8a25a]"
              />
            </div>
            <div>
              <label htmlFor="plan-notes" className="block text-xs text-[#b7aa92] mb-1">
                Plan Notes (optional)
              </label>
              <input
                id="plan-notes"
                type="text"
                value={planNotes}
                onChange={(e) => setPlanNotes(e.target.value)}
                placeholder="e.g. Optimized for Blasphemous Blade + Flame Grant Me Strength"
                className="w-full px-3 py-2 rounded-md bg-[#0d0c0a] border border-[#352d22] text-sm text-[#eae0cc] focus:outline-none focus:border-[#c8a25a]"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#c8a25a] hover:bg-[#d6b46e] text-[#110f0c] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <BookmarkPlus className="w-4 h-4" />
              Save Progression Plan
            </button>
          </div>
        </form>

        {/* Record Milestone / Future Level Plan */}
        <form
          onSubmit={handleAddMilestone}
          className="rounded-lg border border-[#2b241b] bg-[#14120f] p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h2 className="font-display text-lg font-semibold text-[#eae0cc]">
              Record Progression Milestone
            </h2>
            <div className="flex items-center gap-1 p-0.5 rounded bg-[#0d0c0a] border border-[#2b241b]">
              <button
                type="button"
                onClick={() => setMilestoneKind('recorded')}
                className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                  milestoneKind === 'recorded'
                    ? 'bg-[#251f17] text-[#f0d8a8]'
                    : 'text-[#8d826e] hover:text-[#eae0cc]'
                }`}
              >
                Record Level-Up
              </button>
              <button
                type="button"
                onClick={() => setMilestoneKind('planned')}
                className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                  milestoneKind === 'planned'
                    ? 'bg-[#251f17] text-[#f0d8a8]'
                    : 'text-[#8d826e] hover:text-[#eae0cc]'
                }`}
              >
                Future Target
              </button>
            </div>
          </div>
          <p className="text-xs text-[#8d826e]">
            {milestoneKind === 'recorded'
              ? 'Commits Planned Attributes to Current Attributes and logs the configuration in history.'
              : 'Logs Planned Attributes as a future milestone target without changing Current Attributes.'}
          </p>
          <div className="space-y-3">
            <div>
              <label htmlFor="ms-title" className="block text-xs text-[#b7aa92] mb-1">
                Milestone Label
              </label>
              <input
                id="ms-title"
                type="text"
                value={milestoneLabel}
                onChange={(e) => setMilestoneLabel(e.target.value)}
                placeholder={`Checkpoint RL ${plannedLevel}`}
                className="w-full px-3 py-2 rounded-md bg-[#0d0c0a] border border-[#352d22] text-sm text-[#eae0cc] focus:outline-none focus:border-[#c8a25a]"
              />
            </div>
            <div>
              <label htmlFor="ms-note-input" className="block text-xs text-[#b7aa92] mb-1">
                Milestone Note
              </label>
              <input
                id="ms-note-input"
                type="text"
                value={milestoneNote}
                onChange={(e) => setMilestoneNote(e.target.value)}
                placeholder="Boss cleared, weapon unlocked, or stat breakpoint reached..."
                className="w-full px-3 py-2 rounded-md bg-[#0d0c0a] border border-[#352d22] text-sm text-[#eae0cc] focus:outline-none focus:border-[#c8a25a]"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-[#5a472d] bg-[#221c14] hover:bg-[#2d251a] text-[#f0d8a8] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              {milestoneKind === 'recorded' ? 'Commit & Log Milestone' : 'Add Future Milestone'}
            </button>
          </div>
        </form>
      </div>

      {/* Saved Progression Plans List */}
      <section className="rounded-lg border border-[#2b241b] bg-[#14120f] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-[#eae0cc]">
            Saved Progression Plans ({character.savedPlans.length})
          </h2>
        </div>

        {character.savedPlans.length === 0 ? (
          <p className="text-xs text-[#8d826e] py-2">
            No saved plans yet. Stage attributes in the Attributes tab and save a plan above to
            store alternate builds.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {character.savedPlans.map((plan) => {
              const lvl = calculateLevelFromAttributes(plan.attributes);
              const isActivePlan = character.activePlanId === plan.id;
              return (
                <div
                  key={plan.id}
                  className={`p-4 rounded-md border flex flex-col justify-between gap-3 ${
                    isActivePlan
                      ? 'bg-[#1a1611] border-[#6b5635]'
                      : 'bg-[#0f0d0b] border-[#262018]'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-semibold text-[#eae0cc]">
                        {plan.name}
                      </span>
                      <span className="font-mono-num text-xs text-[#c8a25a]">RL {lvl}</span>
                    </div>
                    {plan.notes && <p className="text-xs text-[#b7aa92]">{plan.notes}</p>}
                    <div className="grid grid-cols-8 gap-1 pt-2 border-t border-[#221c15] text-center">
                      {ATTRIBUTE_KEYS.map((k) => (
                        <div key={k}>
                          <div className="text-[10px] text-[#7c7160]">
                            {ATTRIBUTE_METADATA[k].shortLabel}
                          </div>
                          <div className="font-mono-num text-xs text-[#eae0cc]">
                            {plan.attributes[k]}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[#221c15]">
                    <button
                      type="button"
                      onClick={() => {
                        onLoadPlan(plan);
                        setStatusMessage(`Loaded plan "${plan.name}" into Planned Attributes.`);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#231d15] hover:bg-[#2f271c] border border-[#3d3224] text-xs font-medium text-[#f0d8a8] cursor-pointer"
                    >
                      Load into Planned
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePlan(plan.id)}
                      aria-label={`Delete plan ${plan.name}`}
                      className="p-1.5 rounded text-[#8d826e] hover:text-[#d96b62] hover:bg-[#1a1612] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Side-by-Side Configuration Comparison */}
      <section className="rounded-lg border border-[#2b241b] bg-[#14120f] p-5 space-y-5">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#eae0cc]">
            Compare Two Attribute Configurations
          </h2>
          <p className="text-xs text-[#8d826e] mt-0.5">
            Select any two saved plans, checkpoints, current stats, or starting spread to inspect
            attribute deltas and rune costs.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="compare-a" className="block text-xs text-[#b7aa92] mb-1">
              Configuration A (Baseline)
            </label>
            <select
              id="compare-a"
              value={configA.id}
              onChange={(e) => setCompareAId(e.target.value)}
              className="w-full px-3 py-2 rounded-md bg-[#0d0c0a] border border-[#352d22] text-sm text-[#eae0cc] focus:outline-none focus:border-[#c8a25a]"
            >
              {comparableConfigs.map((cfg) => (
                <option key={cfg.id} value={cfg.id}>
                  {cfg.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="compare-b" className="block text-xs text-[#b7aa92] mb-1">
              Configuration B (Target)
            </label>
            <select
              id="compare-b"
              value={configB.id}
              onChange={(e) => setCompareBId(e.target.value)}
              className="w-full px-3 py-2 rounded-md bg-[#0d0c0a] border border-[#352d22] text-sm text-[#eae0cc] focus:outline-none focus:border-[#c8a25a]"
            >
              {comparableConfigs.map((cfg) => (
                <option key={cfg.id} value={cfg.id}>
                  {cfg.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto border border-[#262018] rounded-md">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#110f0c] border-b border-[#262018] text-xs text-[#8d826e]">
                <th className="py-2.5 px-4">Attribute</th>
                <th className="py-2.5 px-4 text-right">Config A (Lv {configA.level})</th>
                <th className="py-2.5 px-4 text-right">Config B (Lv {configB.level})</th>
                <th className="py-2.5 px-4 text-right">Difference</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#221c15] text-sm">
              {ATTRIBUTE_KEYS.map((key) => {
                const a = configA.attributes[key];
                const b = configB.attributes[key];
                const diff = b - a;
                return (
                  <tr key={key} className="hover:bg-[#181511]">
                    <td className="py-2.5 px-4 text-[#eae0cc]">{ATTRIBUTE_METADATA[key].label}</td>
                    <td className="py-2.5 px-4 text-right font-mono-num text-[#c4b89f]">{a}</td>
                    <td className="py-2.5 px-4 text-right font-mono-num text-[#eae0cc]">{b}</td>
                    <td
                      className={`py-2.5 px-4 text-right font-mono-num font-medium ${
                        diff > 0
                          ? 'text-[#c8a25a]'
                          : diff < 0
                            ? 'text-[#d96b62]'
                            : 'text-[#6e6454]'
                      }`}
                    >
                      {diff > 0 ? `+${diff}` : diff}
                    </td>
                  </tr>
                );
              })}
              <tr className="bg-[#110f0c] font-semibold">
                <td className="py-2.5 px-4 text-[#f0d8a8]">Rune Level</td>
                <td className="py-2.5 px-4 text-right font-mono-num text-[#c4b89f]">
                  {configA.level}
                </td>
                <td className="py-2.5 px-4 text-right font-mono-num text-[#eae0cc]">
                  {configB.level}
                </td>
                <td className="py-2.5 px-4 text-right font-mono-num text-[#c8a25a]">
                  {configB.level - configA.level >= 0
                    ? `+${configB.level - configA.level}`
                    : configB.level - configA.level}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        {runeCostAB > 0 && (
          <div className="text-xs text-[#9e927c] font-mono-num">
            Runes required from Level {configA.level} to {configB.level}:{' '}
            <span className="text-[#c8a25a] font-semibold">{runeCostAB.toLocaleString()}</span>
          </div>
        )}
      </section>

      {/* Chronological Progression History */}
      <section className="rounded-lg border border-[#2b241b] bg-[#14120f] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-[#c8a25a]" />
          <h2 className="font-display text-lg font-semibold text-[#eae0cc]">
            Progression History ({character.progressionHistory.length})
          </h2>
        </div>

        <div className="divide-y divide-[#262018]">
          {[...character.progressionHistory].reverse().map((ms) => {
            const isEditingNote = editingMilestoneId === ms.id;
            return (
              <div key={ms.id} className="py-4 first:pt-1 last:pb-1 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="font-medium text-sm text-[#eae0cc]">{ms.label}</span>
                    <span className="text-xs text-[#8d826e] ml-2">
                      · {ms.kind === 'recorded' ? 'Recorded' : 'Planned'} ·{' '}
                      <span className="font-mono-num text-[#c8a25a]">RL {ms.level}</span> ·{' '}
                      {new Date(ms.recordedAt).toLocaleDateString()}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingMilestoneId(isEditingNote ? null : ms.id);
                      setNoteDraft(ms.note);
                    }}
                    className="text-xs text-[#9e927c] hover:text-[#e3c17a] self-start sm:self-auto cursor-pointer"
                  >
                    {isEditingNote ? 'Cancel' : ms.note ? 'Edit Note' : 'Add Note'}
                  </button>
                </div>

                <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 text-xs font-mono-num bg-[#0f0d0b] border border-[#221c15] rounded px-3 py-2">
                  {ATTRIBUTE_KEYS.map((k) => (
                    <div key={k} className="flex items-center justify-between sm:justify-center gap-1">
                      <span className="text-[#7c7160]">{ATTRIBUTE_METADATA[k].shortLabel}</span>
                      <span className="text-[#eae0cc]">{ms.attributes[k]}</span>
                    </div>
                  ))}
                </div>

                {isEditingNote ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      placeholder="Milestone note..."
                      className="flex-1 px-3 py-1.5 rounded bg-[#0d0c0a] border border-[#c8a25a] text-xs text-[#eae0cc] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateMilestoneNote(ms.id, noteDraft.trim());
                        setEditingMilestoneId(null);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#c8a25a] text-[#110f0c] text-xs font-semibold cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Save
                    </button>
                  </div>
                ) : (
                  ms.note && <p className="text-xs text-[#b7aa92]">{ms.note}</p>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
