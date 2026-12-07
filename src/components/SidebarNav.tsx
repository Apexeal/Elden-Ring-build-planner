import React, { useState } from 'react';
import {
  BookOpen,
  Compass,
  Menu,
  Plus,
  Settings,
  Shield,
  Sliders,
  Sparkles,
  Swords,
  Users,
  X,
} from 'lucide-react';
import { calculateLevelFromAttributes, getStartingClass } from '../data/startingClasses';
import { AppSection, CharacterProfile } from '../types/character';
import { getAvailableAttributePoints } from '../utils/validation';

interface SidebarNavProps {
  activeSection: AppSection;
  onSelectSection: (section: AppSection) => void;
  activeCharacter: CharacterProfile | null;
  characterCount: number;
}

interface NavItem {
  id: AppSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  requiresCharacter?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'profiles', label: 'Character Profiles', icon: Users },
  { id: 'create', label: 'Character Creation', icon: Plus },
  { id: 'attributes', label: 'Attributes', icon: Sliders, requiresCharacter: true },
  { id: 'progression', label: 'Progression Planner', icon: Compass, requiresCharacter: true },
  { id: 'weapons', label: 'Weapons Armory', icon: Swords },
  { id: 'spells', label: 'Spells & Incantations', icon: Sparkles },
  { id: 'notes', label: 'Notes', icon: BookOpen, requiresCharacter: true },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const SidebarNav: React.FC<SidebarNavProps> = ({
  activeSection,
  onSelectSection,
  activeCharacter,
  characterCount,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [emblemFailed, setEmblemFailed] = useState(false);

  const currentLevel = activeCharacter
    ? calculateLevelFromAttributes(activeCharacter.currentAttributes)
    : null;
  const plannedLevel = activeCharacter
    ? calculateLevelFromAttributes(activeCharacter.plannedAttributes)
    : null;
  const availablePoints = activeCharacter
    ? getAvailableAttributePoints(activeCharacter.plannedAttributes, activeCharacter.targetLevel)
    : null;
  const startingClass = activeCharacter
    ? getStartingClass(activeCharacter.startingClassId)
    : null;

  const handleSelect = (section: AppSection, disabled: boolean) => {
    if (disabled) return;
    onSelectSection(section);
    setMobileOpen(false);
  };

  const navContent = (
    <div className="flex flex-col h-full bg-[#110f0c] border-r border-[#2b241b] select-none">
      {/* Brand Identity */}
      <div className="px-5 py-5 border-b border-[#2b241b] flex items-center gap-3.5">
        <div className="w-10 h-10 rounded-md overflow-hidden border border-[#3a3022] bg-[#1a1611] shrink-0 flex items-center justify-center">
          {!emblemFailed ? (
            <img
              src="/src/assets/images/er_emblem_grace_1796612031745.jpg"
              alt="Tarnished Ledger Sigil"
              referrerPolicy="no-referrer"
              onError={() => setEmblemFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <Shield className="w-5 h-5 text-[#c8a25a]" />
          )}
        </div>
        <div className="min-w-0">
          <div className="font-display text-base font-semibold tracking-wide text-[#eae0cc] truncate">
            Tarnished Ledger
          </div>
          <div className="text-xs text-[#8d826e] truncate">
            Character Builder
          </div>
        </div>
      </div>

      {/* Active Character Quick Summary */}
      <div className="px-5 py-4 border-b border-[#2b241b] bg-[#14120f]">
        {activeCharacter && startingClass ? (
          <div className="space-y-2">
            <div className="text-[11px] font-medium text-[#8d826e]">Active Character</div>
            <div className="font-display text-sm font-semibold text-[#eae0cc] truncate">
              {activeCharacter.name}
            </div>
            <div className="text-xs text-[#b7aa92] flex items-center gap-1.5 truncate">
              <span>{startingClass.name}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">
                Lv {currentLevel}
                {plannedLevel !== currentLevel ? ` → ${plannedLevel}` : ''}
              </span>
            </div>
            <div className="pt-1 flex items-center justify-between text-xs border-t border-[#262018]">
              <span className="text-[#8d826e]">Target Lv {activeCharacter.targetLevel}</span>
              <span
                className={`font-mono-num font-medium ${
                  availablePoints !== null && availablePoints < 0
                    ? 'text-[#d96b62]'
                    : 'text-[#c8a25a]'
                }`}
              >
                {availablePoints !== null
                  ? availablePoints >= 0
                    ? `${availablePoints} pts left`
                    : `${Math.abs(availablePoints)} over`
                  : ''}
              </span>
            </div>
          </div>
        ) : (
          <div className="space-y-1.5">
            <div className="text-xs text-[#8d826e]">No active character</div>
            <button
              type="button"
              onClick={() => handleSelect('create', false)}
              className="text-xs font-medium text-[#c8a25a] hover:text-[#e3c17a] transition-colors cursor-pointer"
            >
              Create your first character →
            </button>
          </div>
        )}
      </div>

      {/* Navigation Links */}
      <nav aria-label="Primary navigation" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          const disabled = Boolean(item.requiresCharacter && !activeCharacter);
          return (
            <button
              key={item.id}
              type="button"
              disabled={disabled}
              onClick={() => handleSelect(item.id, disabled)}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c8a25a] ${
                disabled
                  ? 'text-[#5a5245] cursor-not-allowed'
                  : isActive
                    ? 'bg-[#221d16] text-[#f0d8a8] border border-[#3c3123]'
                    : 'text-[#b7aa92] hover:text-[#eae0cc] hover:bg-[#191612] border border-transparent cursor-pointer'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-[#c8a25a]' : disabled ? 'text-[#4c453a]' : 'text-[#8d826e]'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'profiles' && (
                <span className="font-mono-num text-xs text-[#8d826e] ml-2">
                  {characterCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer Reference */}
      <div className="px-5 py-3.5 border-t border-[#2b241b] text-xs text-[#736958] flex items-center justify-between">
        <span>ERDB Reg. 1.10.0</span>
        <span>Local Storage</span>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Drawer Toggle Button */}
      <div className="lg:hidden fixed top-0 left-0 right-0 z-30 h-14 px-4 bg-[#110f0c]/95 backdrop-blur-sm border-b border-[#2b241b] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="font-display text-sm font-semibold text-[#eae0cc]">
            Tarnished Ledger
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="p-2 rounded-md border border-[#352d22] text-[#eae0cc] hover:bg-[#1c1813] cursor-pointer"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Overlay Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-68 max-w-[82vw] h-full z-50">{navContent}</div>
        </div>
      )}

      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0">{navContent}</aside>
    </>
  );
};
