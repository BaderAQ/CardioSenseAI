import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Square, Heart, AlertCircle } from 'lucide-react';
import ECGChart from './components/ECGChart';
import Navigation from './components/Navigation';
import BluetoothPanel from './components/BluetoothPanel';
import HistoryList from './components/HistoryList';
import AnalysisView from './components/AnalysisView';
import { ecgSimulator } from './services/ecgSimulator';
import { bleService } from './services/bleService';
import { AppView, ConnectionStatus, ECGPoint, Recording } from './types';
import { FilterOptions, SignalProcessor } from './utils/SignalProcessor';

const MAX_POINTS = 1000; 

function App() {
  const [view, setView] = useState<AppView>(AppView.DEVICES);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>(ConnectionStatus.DISCONNECTED);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  
  // ECG State
  const [dataPoints, setDataPoints] = useState<ECGPoint[]>([]);
  const [bpm, setBpm] = useState(0);
  
  // Recording State
  const [isRecording, setIsRecording] = useState(false);
  const [recordingStartTime, setRecordingStartTime] = useState<number>(0);
  const [currentRecordingData, setCurrentRecordingData] = useState<ECGPoint[]>([]);
  const [recordings, setRecordings] = useState<Recording[]>([]);
  const [selectedRecording, setSelectedRecording] = useState<Recording | null>(null);

  // Simulation State
  const [isSimulating, setIsSimulating] = useState(false);
  const simulationRef = useRef<number | null>(null);

  const isRecordingRef = useRef(isRecording);
  useEffect(() => {
     isRecordingRef.current = isRecording;
  }, [isRecording]);

  // Filter & Processor State
  const [filters, setFilters] = useState<FilterOptions>({
    lowPassHz: 30,
    highPassHz: 0.1,
    notchHz: 60
  });
  const [gain, setGain] = useState<number>(1.0);
  const [speed, setSpeed] = useState<number>(4.0);
  const processorRef = useRef<SignalProcessor>(new SignalProcessor());

  useEffect(() => {
      processorRef.current.setFilters(filters);
  }, [filters]);

  // Load recordings
  useEffect(() => {
      const saved = localStorage.getItem('ecg_recordings');
      if (saved) {
          try {
              setRecordings(JSON.parse(saved));
          } catch (e) {
              console.error("Failed to load recordings", e);
          }
      }
  }, []);

  useEffect(() => {
      localStorage.setItem('ecg_recordings', JSON.stringify(recordings));
  }, [recordings]);

  // Clean up BLE on unmount
  useEffect(() => {
      return () => {
          bleService.disconnect();
          if (simulationRef.current) clearInterval(simulationRef.current);
      };
  }, []);

  // --- Real Bluetooth Logic ---
  const handleBluetoothConnect = async () => {
      setErrorMsg(null);
      setConnectionStatus(ConnectionStatus.SCANNING);
      setStatusMessage('Waiting for device selection...');

      // Setup callbacks early so we catch initialization status updates
      bleService.onStatusChange = (status) => {
          setStatusMessage(status);
          if (status === 'Connected') {
              setConnectionStatus(ConnectionStatus.CONNECTED);
              // Small delay to ensure the UI transition feels smooth
              setTimeout(() => setView(AppView.MONITOR), 500);
          } else if (status === 'Disconnected' || status === 'Connection Failed') {
              setConnectionStatus(ConnectionStatus.DISCONNECTED);
          }
      };

      bleService.onBPM = (newBpm) => setBpm(newBpm);
      
      // Real ECG Data
      bleService.onECGData = (points) => {
          const processedPoints = points.map(pt => {
              const result = processorRef.current.processPoint(pt.voltage, pt.time);
              if (result.newBpm !== null) {
                  setBpm(result.newBpm);
              }
              return { ...pt, voltage: result.filteredVoltage, label: result.label };
          });

          setDataPoints(prev => {
              const newData = [...prev, ...processedPoints];
              return newData.slice(-MAX_POINTS);
          });
          if (isRecordingRef.current) {
              setCurrentRecordingData(prev => [...prev, ...processedPoints]);
          }
      };
      
      try {
          const { name } = await bleService.connect();
          setConnectionStatus(ConnectionStatus.CONNECTING);
          processorRef.current.reset(); // Reset filter state
          
          await bleService.startStreaming();
          setIsSimulating(false);

      } catch (e: any) {
          console.error(e);
          setConnectionStatus(ConnectionStatus.DISCONNECTED);
          setStatusMessage(null);
          
          let msg = e.message || "Connection failed";
          if (msg.toLowerCase().includes("user cancelled") || msg.toLowerCase().includes("device selection cancelled")) {
             setErrorMsg(null);
          } else if (msg.toLowerCase().includes("connection attempt failed")) {
             setErrorMsg("Connection failed. Ensure the device is powered on, in range, and NOT already connected to another app or your phone's system Bluetooth menu.");
          } else {
             setErrorMsg(msg);
          }
      }
  };

  // --- Simulation Logic ---
  const startSimulation = useCallback((useRealBpm = false) => {
    if (simulationRef.current) clearInterval(simulationRef.current);
    
    setIsSimulating(true);
    processorRef.current.reset(); // Reset filter state for clean start

    // Initial random BPM if not using real
    if (!useRealBpm) {
        setBpm(72);
        ecgSimulator.setHeartRate(72);
    }

    // Run at 25Hz and calculate 10 points per tick
    // This reduces React re-renders on mobile devices while maintaining 250Hz visual speed.
    const TICK_RATE_MS = 40; 
    const POINTS_PER_TICK = 10;

    simulationRef.current = window.setInterval(() => {
      // If using real BPM, update simulator target
      if (useRealBpm) {
          // bpm state is updated by BLE callback
          ecgSimulator.setHeartRate(bpm || 70); 
      } else {
          // Random fluctuation for pure demo
           if (Math.random() > 0.98) {
             const newBpm = 60 + Math.random() * 40;
             ecgSimulator.setHeartRate(newBpm);
             setBpm(Math.round(newBpm));
           }
      }

      const newPointsBatch: ECGPoint[] = [];
      
      for (let i = 0; i < POINTS_PER_TICK; i++) {
          let point = ecgSimulator.next();
          
          // Inject some fake high-frequency noise into the simulation so the filter is visibly doing something!
          if (!useRealBpm) {
             point.voltage += (Math.random() - 0.5) * 0.15; // standard noise addition
          }

          // Apply Filter
          const result = processorRef.current.processPoint(point.voltage, point.time);
          point = { ...point, voltage: result.filteredVoltage, label: result.label as any };
          
          if (!useRealBpm && result.newBpm !== null) {
              // Optionally log or sync simulation UI BPM here, but it's set randomly for Demo
              // setBpm(result.newBpm); 
          }
          newPointsBatch.push(point);
      }
      
      setDataPoints(prev => {
        const newData = [...prev, ...newPointsBatch];
        // Only keep a specific trailing window to preserve memory and render speed on Android
        return newData.slice(-MAX_POINTS);
      });

      if (isRecordingRef.current) {
        setCurrentRecordingData(prev => [...prev, ...newPointsBatch]);
      }
    }, TICK_RATE_MS); 
  }, [bpm]);

  const handleDemoConnect = () => {
      setErrorMsg(null);
      setConnectionStatus(ConnectionStatus.CONNECTED);
      startSimulation(false); // Pure simulation
      setView(AppView.MONITOR);
  };

  const handleDisconnect = () => {
    bleService.disconnect();
    if (simulationRef.current) {
        clearInterval(simulationRef.current);
        simulationRef.current = null;
    }
    setConnectionStatus(ConnectionStatus.DISCONNECTED);
    setIsRecording(false);
    setIsSimulating(false);
    setDataPoints([]);
    setBpm(0);
  };

  // --- Recording Logic ---
  const toggleRecording = () => {
    if (isRecording) {
      // Stop Recording
      setIsRecording(false);
      const duration = (Date.now() - recordingStartTime) / 1000;
      
      const newRecording: Recording = {
        id: typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15),
        timestamp: recordingStartTime,
        durationSeconds: Math.round(duration * 10) / 10,
        data: currentRecordingData,
        averageBpm: bpm
      };

      setRecordings(prev => [newRecording, ...prev]);
      setCurrentRecordingData([]);
    } else {
      // Start Recording
      setRecordingStartTime(Date.now());
      setCurrentRecordingData([]);
      setIsRecording(true);
    }
  };

  const handleDeleteRecording = (id: string, e: React.MouseEvent) => {
      e.stopPropagation();
      setRecordings(prev => prev.filter(r => r.id !== id));
  };

  const handleUpdateRecording = (updated: Recording) => {
      setRecordings(prev => prev.map(r => r.id === updated.id ? updated : r));
      setSelectedRecording(updated);
  };

  // --- Render ---
  const renderMonitor = () => (
    <div className="flex flex-col h-full bg-psmchs-bg p-4 space-y-6">
      <div className="flex justify-between items-center bg-psmchs-dark p-4 rounded-xl shadow-lg border border-psmchs-green/30">
        <div className="flex items-center space-x-3">
            <div className={`w-3 h-3 rounded-full ${connectionStatus === ConnectionStatus.CONNECTED ? 'bg-psmchs-lightgold animate-pulse' : 'bg-red-500'}`} />
            <span className="text-psmchs-cream font-medium">
                {connectionStatus === ConnectionStatus.CONNECTING && statusMessage ? statusMessage : connectionStatus}
            </span>
        </div>
        <div className="flex items-center space-x-2">
            <Heart className={`text-red-500 ${connectionStatus === ConnectionStatus.CONNECTED && bpm > 0 ? 'animate-bounce' : ''}`} fill="currentColor" size={20} />
            <span className="text-2xl font-bold text-white tabular-nums">{bpm || '--'}</span>
            <span className="text-xs text-psmchs-lightgold opacity-80">BPM</span>
        </div>
      </div>
      
      {errorMsg && connectionStatus === ConnectionStatus.CONNECTED && (
          <div className="text-xs text-psmchs-bg bg-psmchs-lightgold p-2 rounded text-center font-bold">
              {errorMsg}
          </div>
      )}

      <div className="flex-1 flex flex-col justify-center min-h-[300px]">
         <ECGChart data={dataPoints} isRunning={connectionStatus === ConnectionStatus.CONNECTED} gain={gain} speed={speed} />
         <div className="flex justify-between items-center text-xs text-psmchs-lightgold/60 mt-2 px-1 font-mono">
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
                <span className="self-center font-medium opacity-80 pl-1">Lead II</span>
            </div>
            
            <div className="flex space-x-2">
                <select
                    value={filters.lowPassHz || ''}
                    onChange={(e) => setFilters(f => ({ ...f, lowPassHz: e.target.value ? Number(e.target.value) : null }))}
                    className="bg-slate-800 text-psmchs-green border border-psmchs-green/30 rounded px-2 py-0.5 text-xs outline-none cursor-pointer"
                    title="Low-Pass Filter"
                >
                    <option value="">LP: Off</option>
                    <option value="40">LP: 40Hz</option>
                    <option value="35">LP: 35Hz</option>
                    <option value="30">LP: 30Hz</option>
                    <option value="25">LP: 25Hz</option>
                    <option value="20">LP: 20Hz</option>
                    <option value="15">LP: 15Hz</option>
                    <option value="10">LP: 10Hz</option>
                </select>
                
                <select
                    value={filters.highPassHz || ''}
                    onChange={(e) => setFilters(f => ({ ...f, highPassHz: e.target.value ? Number(e.target.value) : null }))}
                    className="bg-slate-800 text-psmchs-green border border-psmchs-green/30 rounded px-2 py-0.5 text-xs outline-none cursor-pointer"
                    title="High-Pass Filter"
                >
                    <option value="">HP: Off</option>
                    <option value="0.1">HP: 0.1Hz</option>
                    <option value="0.5">HP: 0.5Hz</option>
                    <option value="1">HP: 1.0Hz</option>
                    <option value="5">HP: 5.0Hz</option>
                </select>
                
                <select
                    value={filters.notchHz || ''}
                    onChange={(e) => setFilters(f => ({ ...f, notchHz: e.target.value ? Number(e.target.value) : null }))}
                    className="bg-slate-800 text-psmchs-green border border-psmchs-green/30 rounded px-2 py-0.5 text-xs outline-none cursor-pointer"
                    title="Notch Filter"
                >
                    <option value="">Notch: Off</option>
                    <option value="50">Notch: 50Hz</option>
                    <option value="60">Notch: 60Hz</option>
                </select>
            </div>
         </div>
      </div>

      <div className="pb-4">
        {connectionStatus === ConnectionStatus.CONNECTED ? (
             <button
                onClick={toggleRecording}
                className={`w-full py-5 rounded-2xl flex items-center justify-center space-x-3 transition-all shadow-xl font-bold text-lg ${
                    isRecording 
                    ? 'bg-red-600 hover:bg-red-500 text-white shadow-red-900/40 ring-4 ring-red-900/20' 
                    : 'bg-psmchs-green hover:bg-[#004a2c] text-psmchs-cream shadow-psmchs-green/40'
                }`}
             >
                {isRecording ? (
                    <>
                        <Square fill="currentColor" size={24} />
                        <span>Stop Recording</span>
                    </>
                ) : (
                    <>
                        <div className="w-4 h-4 rounded-full bg-psmchs-cream animate-pulse" />
                        <span>Record ECG</span>
                    </>
                )}
             </button>
        ) : (
             <button
                onClick={() => setView(AppView.DEVICES)}
                className="w-full py-5 bg-psmchs-dark text-psmchs-cream/70 border border-psmchs-green/30 rounded-2xl flex items-center justify-center space-x-2 font-medium"
             >
                <AlertCircle size={20} />
                <span>Device Disconnected</span>
             </button>
        )}
      </div>
    </div>
  );

  const renderContent = () => {
    if (view === AppView.ANALYSIS && selectedRecording) {
        return <AnalysisView recording={selectedRecording} onBack={() => setView(AppView.HISTORY)} onUpdateRecording={handleUpdateRecording} />;
    }

    switch (view) {
      case AppView.DEVICES:
        return (
            <BluetoothPanel 
                status={connectionStatus} 
                statusMessage={statusMessage}
                onConnect={handleBluetoothConnect} 
                onDemo={handleDemoConnect}
                onDisconnect={handleDisconnect}
                error={errorMsg}
            />
        );
      case AppView.HISTORY:
        return <HistoryList recordings={recordings} onSelect={(rec) => { setSelectedRecording(rec); setView(AppView.ANALYSIS); }} onDelete={handleDeleteRecording} />;
      case AppView.MONITOR:
      default:
        return renderMonitor();
    }
  };

  return (
    <div className="h-full w-full flex flex-col bg-psmchs-bg text-psmchs-cream overflow-hidden max-w-md mx-auto shadow-2xl relative">
      <header className="bg-psmchs-dark border-b border-psmchs-gold/30 p-3 flex justify-between items-center shadow-md z-10">
          <div className="flex items-center space-x-3">
            <div className="bg-white/90 p-1 rounded shadow-sm">
               <img 
                 src="/logo.png" 
                 alt="PSMCHS Logo"
                 className="h-10 w-10 object-contain rounded-full bg-white p-0.5"
                 onError={(e) => { 
                   e.currentTarget.style.display = 'none'; 
                   e.currentTarget.parentElement!.innerHTML = '<span class="text-psmchs-green font-bold px-1">PSMCHS</span>';
                 }}
               />
            </div>
            <div className="flex flex-col">
              <span className="text-psmchs-gold font-bold text-sm tracking-tight leading-none">PSMCHS</span>
              <span className="text-psmchs-cream text-[10px] opacity-70 mt-1 uppercase tracking-wider">CardioSense AI</span>
            </div>
          </div>
      </header>

      <main className="flex-1 overflow-hidden relative">
        {renderContent()}
      </main>
      
      {view !== AppView.ANALYSIS && (
          <Navigation currentView={view} setView={setView} />
      )}
    </div>
  );
}

export default App;