import React from 'react';
import { CalendarDays, BookOpen, ClipboardCheck, Settings } from 'lucide-react';
import type { AppTab } from '../types/database';

interface BottomNavProps {
  activeTab: AppTab;
  onChange: (tab: AppTab) => void;
}

const ITEMS: { id: AppTab; label: string; icon: React.ComponentType<{ size?: string | number }> }[] = [
  { id: 'schedule', label: 'Расписание', icon: CalendarDays },
  { id: 'homework', label: 'ДЗ', icon: BookOpen },
  { id: 'attendance', label: 'Журнал', icon: ClipboardCheck },
  { id: 'settings', label: 'Настройки', icon: Settings },
];

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onChange }) => {
  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-30 bg-bg-surface border-t border-line"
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
              className={`touch-target flex flex-col items-center justify-center py-2 px-1 gap-1 text-xs font-medium ${
                isActive
                  ? 'text-accent-bright border-t-2 border-accent-bright bg-bg-elevated'
                  : 'text-ink-secondary border-t-2 border-transparent'
              }`}
            >
              <Icon size={20} />
              <span className="truncate max-w-full">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
