import React, { useEffect, useState } from 'react';
import { CalendarDays, BookOpen, ClipboardCheck, Settings } from 'lucide-react';
import type { AppTab } from '../types/database';
import { loadUiSettings, subscribeUiSettings, type NavStyleMode } from '../lib/theme';

interface BottomNavProps {
  activeTab: AppTab;
  onChange: (tab: AppTab) => void;
}

const ITEMS: {
  id: AppTab;
  label: string;
  icon: React.ComponentType<{ size?: string | number }>;
}[] = [
  { id: 'schedule', label: 'Расписание', icon: CalendarDays },
  { id: 'homework', label: 'ДЗ', icon: BookOpen },
  { id: 'attendance', label: 'Журнал', icon: ClipboardCheck },
  { id: 'settings', label: 'Настройки', icon: Settings },
];

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onChange }) => {
  const [navStyle, setNavStyle] = useState<NavStyleMode>(() => loadUiSettings().navStyle);

  useEffect(
    () => subscribeUiSettings((s) => setNavStyle(s.navStyle)),
    [],
  );

  if (navStyle === 'island') {
    return (
      <nav
        className="fixed bottom-0 left-0 right-0 z-30 pointer-events-none px-3"
        style={{ paddingBottom: 'calc(var(--safe-bottom) + 10px)' }}
        aria-label="Основная навигация"
      >
        <div className="max-w-md mx-auto pointer-events-auto rounded-2xl bg-bg-surface border border-line shadow-2xl p-1.5 grid grid-cols-4 gap-1 nav-glass-surface">
          {ITEMS.map(({ id, label, icon: Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onChange(id)}
                className={`touch-target flex flex-col items-center justify-center py-2 px-1 gap-0.5 rounded-xl text-[11px] font-semibold ${
                  isActive
                    ? 'bg-accent text-white'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                <Icon size={19} />
                <span className="truncate max-w-full">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    );
  }

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-30 bg-bg-surface border-t border-line nav-glass-surface"
      style={{ paddingBottom: 'var(--safe-bottom)' }}
      aria-label="Основная навигация"
    >
      <div className="max-w-2xl mx-auto grid grid-cols-4">
        {ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChange(id)}
              aria-label={label}
              className={`touch-target flex flex-col items-center justify-center ${
                navStyle === 'compact' ? 'py-2.5' : 'py-2'
              } px-1 gap-1 text-xs font-medium ${
                isActive
                  ? 'text-accent-bright border-t-2 border-accent-bright bg-bg-elevated'
                  : 'text-ink-secondary border-t-2 border-transparent'
              }`}
            >
              <Icon size={navStyle === 'compact' ? 22 : 20} />
              {navStyle !== 'compact' && (
                <span className="truncate max-w-full">{label}</span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
};
