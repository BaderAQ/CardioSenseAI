import React, { useState, useEffect, useRef, useMemo } from 'react';
import { ArrowLeft, BrainCircuit, Share2, Play, Pause } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { Recording } from '../types';
import ECGChart from './ECGChart';
import { analyzeECG } from '../services/geminiService';

interface AnalysisViewProps {
  recording: Recording;
  onBack: () => void;
  onUpdateRecording: (updated: Recording) => void;
}

const AnalysisView: React.FC<AnalysisViewProps> = ({ recording, onBack, onUpdateRecording }) => {
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [gain, setGain] = useState<number>(1.0);
  const [speed, setSpeed] = useState<number>(4.0);

  const duration = recording.durationSeconds;
  const startTime = recording.data[0]?.time || 0;

  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackOffset, setPlaybackOffset] = useState(0);

  const isPlayingRef = useRef(isPlaying);
  const lastTimeRef = useRef<number | undefined>(undefined);
  const rafRef = useRef<number | undefined>(undefined);

  useEffect(() => {
      isPlayingRef.current = isPlaying;
      if (isPlaying) {
          if (playbackOffset >= duration) {
              setPlaybackOffset(0); // restart
          }
          lastTimeRef.current = performance.now();
          rafRef.current = requestAnimationFrame(animate);
      } else {
          if (rafRef.current) cancelAnimationFrame(rafRef.current);
      }
      return () => {
          if (rafRef.current) cancelAnimationFrame(rafRef.current);
      }
  }, [isPlaying, duration]);

  const animate = (time: number) => {
      if (!isPlayingRef.current) return;
      if (lastTimeRef.current !== undefined) {
          const delta = (time - lastTimeRef.current) / 1000;
          setPlaybackOffset(prev => {
              const next = prev + delta;
              if (next >= duration) {
                  isPlayingRef.current = false;
                  setIsPlaying(false);
                  return duration;
              }
              return next;
          });
      }
      lastTimeRef.current = time;
      rafRef.current = requestAnimationFrame(animate);
  }

  const currentPlaybackData = useMemo(() => {
      const targetTime = startTime + playbackOffset;
      // Optimize by finding the index or just filtering 
      // Filter is extremely fast and targetTime ensures we don't look ahead
      // Get the last 4 seconds for our sweep window so ECGChart can calculate maxTime properly
      const minTime = targetTime - 4;
      return recording.data.filter(d => d.time <= targetTime && d.time >= minTime);
  }, [recording.data, playbackOffset, startTime]);

  const handleAnalysis = async () => {
    setIsAnalyzing(true);
    const result = await analyzeECG(recording.data, recording.averageBpm);
    
    const updatedRecording = { ...recording, analysis: result };
    onUpdateRecording(updatedRecording);
    setIsAnalyzing(false);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
      setPlaybackOffset(parseFloat(e.target.value));
  };

  const formatTime = (seconds: number) => {
      const mins = Math.floor(seconds / 60);
      const secs = Math.floor(seconds % 60);
      return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="flex flex-col h-full bg-psmchs-bg animate-slide-in">
      <div className="p-4 border-b border-psmchs-dark flex items-center justify-between bg-psmchs-bg sticky top-0 z-20">
        <button onClick={onBack} className="p-2 -ml-2 text-psmchs-cream/70 hover:text-psmchs-gold">
          <ArrowLeft size={24} />
        </button>
        <h2 className="text-lg font-bold text-psmchs-cream">Session Detail</h2>
        <button className="p-2 -mr-2 text-psmchs-cream/70 hover:text-psmchs-gold">
          <Share2 size={20} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-6 pb-24">
        {/* Playback Control & Chart */}
        <div className="space-y-4">
            <h3 className="text-sm font-semibold text-psmchs-cream/50 uppercase tracking-wider">Playback</h3>
            
            <div className="w-full flex-shrink-0 h-64 border border-psmchs-green/40 rounded-lg overflow-hidden shadow-inner relative bg-[#0a120e]">
                {/* Notice we pass isHistory=false and isRunning=true so it displays the sweep exactly like real-time */}
                <ECGChart data={currentPlaybackData} isRunning={isPlaying} isHistory={false} gain={gain} speed={speed} />
            </div>
            
            <div className="bg-psmchs-dark p-4 rounded-xl border border-psmchs-green/20 space-y-4">
                <div className="flex items-center space-x-4">
                   <button 
                       onClick={() => setIsPlaying(!isPlaying)}
                       className="p-3 bg-psmchs-gold text-psmchs-bg rounded-full hover:bg-[#a68249] transition-colors shadow-lg"
                   >
                       {isPlaying ? <Pause size={20} /> : <Play size={20} className="ml-1" />}
                   </button>
                   
                   <div className="flex-1 space-y-1">
                       <input 
                          type="range"
                          min="0"
                          max={duration}
                          step="0.1"
                          value={playbackOffset}
                          onChange={handleSeek}
                          className="w-full h-2 bg-psmchs-bg rounded-lg appearance-none cursor-pointer accent-psmchs-gold"
                       />
                       <div className="flex justify-between items-center text-xs text-psmchs-cream/50 font-mono">
                           <span>{formatTime(playbackOffset)}</span>
                           <span>{formatTime(duration)}</span>
                       </div>
                   </div>
                </div>

                {/* Vertical Gain & Sweep Speed controllers under session seek bar */}
                <div className="pt-2 border-t border-psmchs-green/10 flex justify-between items-center text-xs text-psmchs-lightgold/60 font-mono">
                    <span className="text-[10px] uppercase font-bold text-psmchs-cream/30">Display Settings:</span>
                    <div className="flex space-x-2">
                        <select
                            value={speed}
                            onChange={(e) => setSpeed(Number(e.target.value))}
                            className="bg-slate-800 text-psmchs-green border border-psmchs-green/30 rounded px-1.5 py-0.5 text-xs outline-none cursor-pointer hover:border-psmchs-green transition-colors"
                            title="Sweep Speed (Horizontal Scale)"
                        >
                            <option value={8.0}>12.5 mm/s (8s)</option>
                            <option value={4.0}>25 mm/s (4s)</option>
                            <option value={2.0}>50 mm/s (2s)</option>
                        </select>

                        <select
                            value={gain}
                            onChange={(e) => setGain(Number(e.target.value))}
                            className="bg-slate-800 text-psmchs-green border border-psmchs-green/30 rounded px-1.5 py-0.5 text-xs outline-none cursor-pointer hover:border-psmchs-green transition-colors"
                            title="Vertical Gain Scale"
                        >
                            <option value={0.5}>5 mm/mV (0.5x)</option>
                            <option value={1.0}>10 mm/mV (1x)</option>
                            <option value={1.5}>15 mm/mV (1.5x)</option>
                            <option value={2.0}>20 mm/mV (2x)</option>
                            <option value={3.0}>30 mm/mV (3x)</option>
                            <option value={4.0}>40 mm/mV (4x)</option>
                        </select>
                    </div>
                </div>
            </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 gap-4">
            <div className="bg-psmchs-dark p-4 rounded-xl border border-psmchs-green/30">
                <div className="text-psmchs-cream/50 text-xs mb-1">Average Rate</div>
                <div className="text-2xl font-bold text-psmchs-cream">{recording.averageBpm} <span className="text-sm font-normal text-psmchs-gold/70">BPM</span></div>
            </div>
            <div className="bg-psmchs-dark p-4 rounded-xl border border-psmchs-green/30">
                <div className="text-psmchs-cream/50 text-xs mb-1">Duration</div>
                <div className="text-2xl font-bold text-psmchs-cream">{recording.durationSeconds} <span className="text-sm font-normal text-psmchs-gold/70">sec</span></div>
            </div>
        </div>

        {/* AI Analysis Section */}
        <div className="space-y-3">
            <div className="flex items-center justify-between">
                 <h3 className="text-sm font-semibold text-psmchs-cream/50 uppercase tracking-wider flex items-center gap-2">
                    <BrainCircuit size={16} className="text-psmchs-gold" />
                    AI Interpretation
                 </h3>
            </div>
           
            {recording.analysis ? (
                <div className="bg-psmchs-dark/80 rounded-xl p-5 border border-psmchs-gold/40 text-psmchs-cream prose prose-invert prose-sm max-w-none">
                    <ReactMarkdown>{recording.analysis}</ReactMarkdown>
                </div>
            ) : (
                <div className="bg-psmchs-dark rounded-xl p-8 border border-psmchs-green/30 flex flex-col items-center text-center space-y-4">
                    <p className="text-psmchs-cream/60 text-sm">Use Gemini AI to analyze this recording for potential rhythm irregularities.</p>
                    <button 
                        onClick={handleAnalysis}
                        disabled={isAnalyzing}
                        className="px-6 py-3 bg-psmchs-gold hover:bg-[#a68249] disabled:bg-psmchs-dark/50 disabled:text-psmchs-cream/30 text-psmchs-bg rounded-lg font-bold flex items-center space-x-2 transition-all shadow-lg shadow-psmchs-gold/20"
                    >
                        {isAnalyzing ? (
                            <>
                                <div className="w-4 h-4 border-2 border-psmchs-bg/30 border-t-psmchs-bg rounded-full animate-spin" />
                                <span>Analyzing...</span>
                            </>
                        ) : (
                            <>
                                <BrainCircuit size={18} />
                                <span>Generate Report</span>
                            </>
                        )}
                    </button>
                </div>
            )}
        </div>
      </div>
    </div>
  );
};

export default AnalysisView;