import React from 'react';
import { Activity, Bluetooth, List, User } from 'lucide-react';
import { AppView } from '../types';

interface NavigationProps {
  currentView: AppView;
  setView: (view: AppView) => void;
}

const Navigation: React.FC<NavigationProps> = ({ currentView, setView }) => {
  const navItems = [
    { view: AppView.MONITOR, icon: Activity, label: 'Monitor' },
    { view: AppView.DEVICES, icon: Bluetooth, label: 'Devices' },
    { view: AppView.HISTORY, icon: List, label: 'History' },
  ];

  return (
    <div className="h-16 bg-psmchs-bg border-t border-psmchs-green/30 flex items-center justify-around px-2 pb-safe sticky bottom-0 z-50">
      {navItems.map((item) => {
        const isActive = currentView === item.view || (currentView === AppView.ANALYSIS && item.view === AppView.HISTORY);
        return (
          <button
            key={item.view}
            onClick={() => setView(item.view)}
            className={`flex flex-col items-center justify-center w-full h-full space-y-1 ${
              isActive ? 'text-psmchs-gold' : 'text-psmchs-cream/60 hover:text-psmchs-cream'
            }`}
          >
            <item.icon size={24} strokeWidth={isActive ? 2.5 : 2} />
            <span className="text-xs font-medium">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
};

export default Navigation;