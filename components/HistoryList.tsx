import React from 'react';
import { Calendar, ChevronRight, Activity, Trash2 } from 'lucide-react';
import { Recording } from '../types';

interface HistoryListProps {
  recordings: Recording[];
  onSelect: (recording: Recording) => void;
  onDelete: (id: string, e: React.MouseEvent) => void;
}

const HistoryList: React.FC<HistoryListProps> = ({ recordings, onSelect, onDelete }) => {
  if (recordings.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-psmchs-cream/50 p-8 bg-psmchs-bg">
        <Activity size={48} className="mb-4 opacity-30" />
        <h3 className="text-lg font-medium text-psmchs-cream">No Recordings Yet</h3>
        <p className="text-center text-sm mt-2 text-psmchs-cream/70">Connect a device and start recording to see your history here.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-psmchs-bg">
      <div className="p-4 border-b border-psmchs-dark bg-psmchs-bg/90 backdrop-blur sticky top-0 z-10">
        <h2 className="text-xl font-bold text-psmchs-cream">Recordings</h2>
      </div>
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {recordings.map((rec) => (
          <div
            key={rec.id}
            onClick={() => onSelect(rec)}
            className="group relative bg-psmchs-dark rounded-xl p-4 border border-psmchs-green/40 hover:border-psmchs-gold/70 transition-all cursor-pointer active:bg-psmchs-bg"
          >
            <div className="flex justify-between items-start mb-2">
              <div className="flex items-center space-x-2 text-psmchs-gold">
                <Calendar size={16} />
                <span className="text-xs font-mono">
                  {new Date(rec.timestamp).toLocaleString()}
                </span>
              </div>
              <button 
                onClick={(e) => onDelete(rec.id, e)}
                className="text-psmchs-cream/40 hover:text-red-400 p-1"
              >
                <Trash2 size={16} />
              </button>
            </div>

            <div className="flex justify-between items-end">
              <div>
                <div className="text-2xl font-bold text-white flex items-baseline space-x-1">
                   <span>{rec.averageBpm}</span>
                   <span className="text-xs font-normal text-psmchs-cream/60">BPM</span>
                </div>
                <div className="text-xs text-psmchs-cream/40 mt-1">
                  Duration: {rec.durationSeconds}s • Points: {rec.data.length}
                </div>
              </div>
              <div className="bg-psmchs-bg rounded-full p-2 group-hover:bg-psmchs-green/20 transition-colors border border-transparent group-hover:border-psmchs-gold/30">
                <ChevronRight size={20} className="text-psmchs-cream/50 group-hover:text-psmchs-gold" />
              </div>
            </div>
            
            {rec.analysis && (
                <div className="mt-3 pt-3 border-t border-psmchs-green/20 flex items-center space-x-2">
                    <div className="w-2 h-2 rounded-full bg-psmchs-lightgold"></div>
                    <span className="text-xs text-psmchs-lightgold font-medium">AI Analysis Available</span>
                </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export default HistoryList;