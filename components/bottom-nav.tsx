'use client';

import { Home, Bookmark, Settings } from 'lucide-react';

type Tab = 'feed' | 'saved' | 'manage';

interface BottomNavProps {
  activeTab: Tab;
  onTabChange: (tab: Tab) => void;
}

export function BottomNav({ activeTab, onTabChange }: BottomNavProps) {
  const tabs: { id: Tab; label: string; icon: typeof Home }[] = [
    { id: 'feed', label: 'Feed', icon: Home },
    { id: 'saved', label: 'Saved', icon: Bookmark },
    { id: 'manage', label: 'Manage', icon: Settings },
  ];

  return (
    <div className='fixed bottom-6 left-1/2 -translate-x-1/2 z-40'>
      <div className='flex items-center gap-1 px-4 h-16 bg-[#111111] border border-zinc-800 rounded-full shadow-2xl backdrop-blur-xl'>
        {tabs.map(({ id, icon: Icon, label }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              onClick={() => onTabChange(id)}
              className='flex flex-col items-center justify-center gap-1 py-2 w-[64px] rounded-full transition-all cursor-pointer'
            >
              <Icon
                size={20}
                className={`transition-colors ${
                  isActive ? 'text-blue-500' : 'text-zinc-500'
                }`}
              />
              <span
                className={`text-[10px] font-medium transition-colors ${
                  isActive ? 'text-blue-500' : 'text-zinc-500'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
