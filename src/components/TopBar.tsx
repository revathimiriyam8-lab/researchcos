import React from 'react';
import type { WorkspaceTab } from '../types/studio.ts';

interface TopBarProps {
  activeTab: WorkspaceTab;
  onTabChange: (tab: WorkspaceTab) => void;
  onPrimaryAction: () => void;
}

const NAV_ITEMS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'studio', label: 'Color' },
  { id: 'media', label: 'Media' },
  { id: 'scopes', label: 'Scopes' },
  { id: 'export', label: 'Deliver' },
];

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  onTabChange,
  onPrimaryAction,
}) => {
  const isHome = activeTab === 'home';

  return (
    <header className="sticky top-0 z-40 w-full flex items-center justify-between gap-8 px-4 sm:px-6 h-13 border-b border-[#25252A] bg-[#141417]/95 backdrop-blur-sm shrink-0">
      <button
        type="button"
        onClick={() => onTabChange('home')}
        className="font-display text-[17px] font-semibold tracking-tight text-[#EDEDEA] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D98A2B] rounded-sm"
      >
        ColorGrade
      </button>

      <nav
        aria-label="Workspace pages"
        className="flex items-center gap-5 sm:gap-7 text-sm font-medium overflow-x-auto"
      >
        {NAV_ITEMS.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              className={`relative py-3.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:text-[#EDEDEA] ${
                active
                  ? 'text-[#EDEDEA]'
                  : 'text-[#8E8E89] hover:text-[#D4D4CE]'
              }`}
            >
              {item.label}
              {active && (
                <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#D98A2B]" />
              )}
            </button>
          );
        })}
      </nav>

      <div className="shrink-0">
        <button
          type="button"
          onClick={onPrimaryAction}
          className="px-4 py-1.5 text-xs font-semibold rounded-md bg-[#D98A2B] text-[#111113] hover:bg-[#E59A3E] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A3E] focus-visible:ring-offset-2 focus-visible:ring-offset-[#141417]"
        >
          {isHome ? 'Open Studio' : 'Export Video'}
        </button>
      </div>
    </header>
  );
};
