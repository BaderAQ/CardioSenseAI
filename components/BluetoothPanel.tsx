import React, { useState } from 'react';
import { Bluetooth, Smartphone, CheckCircle, WifiOff, PlayCircle, AlertTriangle } from 'lucide-react';
import { ConnectionStatus } from '../types';

interface BluetoothPanelProps {
  status: ConnectionStatus;
  statusMessage?: string | null;
  onConnect: () => void;
  onDemo: () => void;
  onDisconnect: () => void;
  error?: string | null;
}

const BluetoothPanel: React.FC<BluetoothPanelProps> = ({ status, statusMessage, onConnect, onDemo, onDisconnect, error }) => {
  const isBluetoothSupported = typeof navigator !== 'undefined' && !!navigator.bluetooth;

  const isConnecting = status === ConnectionStatus.SCANNING || status === ConnectionStatus.CONNECTING;

  return (
    <div className="flex flex-col h-full p-6 space-y-6 animate-fade-in">
      <div className="text-center space-y-2 mt-8">
        <div className="w-20 h-20 bg-psmchs-green/10 rounded-full flex items-center justify-center mx-auto mb-6 animate-pulse border border-psmchs-green/30">
           <Bluetooth size={40} className={isBluetoothSupported ? "text-psmchs-gold" : "text-slate-500"} />
        </div>
        <h2 className="text-2xl font-bold text-psmchs-cream">Connect Device</h2>
        <p className="text-psmchs-cream/60 max-w-xs mx-auto">
          {isBluetoothSupported 
            ? "Pair your Polar H10 or other hardware via Bluetooth." 
            : "Bluetooth is not supported in this environment."}
        </p>
      </div>

      <div className="flex-1 flex flex-col items-center justify-start space-y-4 mt-4">
        
        {/* Environment Support Warning */}
        {!isBluetoothSupported && (
             <div className="w-full bg-amber-900/40 border border-amber-500/50 rounded-xl p-4 flex items-start space-x-3">
                <AlertTriangle className="text-amber-400 shrink-0" />
                <div className="space-y-2">
                    <p className="text-sm font-bold text-amber-200 uppercase tracking-tighter">Compatibility Issue</p>
                    <p className="text-xs text-amber-100 leading-relaxed">
                        This browser or APK wrapper does not support <strong>Web Bluetooth</strong>. 
                        To use wireless hardware, open this app in <strong>Chrome</strong> and "Add to Home Screen".
                    </p>
                </div>
             </div>
        )}

        {/* Connection Status / Error Display */}
        {error ? (
             <div className="w-full bg-red-900/40 border border-red-500/50 rounded-xl p-4 flex items-start space-x-3">
                <AlertTriangle className="text-red-400 shrink-0" />
                <p className="text-sm text-red-200 whitespace-pre-wrap">{error}</p>
             </div>
        ) : status === ConnectionStatus.CONNECTED ? (
             <div className="w-full bg-psmchs-green/20 border border-psmchs-green/50 rounded-xl p-6 flex flex-col items-center justify-center space-y-3">
                <CheckCircle size={40} className="text-psmchs-lightgold" />
                <div className="text-center">
                    <h3 className="text-lg font-bold text-white">Connected</h3>
                    <p className="text-psmchs-cream/70 text-sm">Receiving real-time data</p>
                </div>
             </div>
        ) : null}

        {/* Main Connect Buttons */}
        {(status === ConnectionStatus.DISCONNECTED || isConnecting) && (
             <div className="w-full space-y-3">
                <button
                  onClick={onConnect}
                  disabled={isConnecting || !isBluetoothSupported}
                  className={`w-full py-5 rounded-xl font-bold transition-all active:scale-[0.98] flex items-center justify-center space-x-3 border ${
                    !isBluetoothSupported 
                      ? 'bg-slate-800 text-slate-500 border-slate-700 cursor-not-allowed opacity-50' 
                      : 'bg-psmchs-green hover:bg-[#004225] text-psmchs-cream shadow-lg shadow-psmchs-dark border-psmchs-gold/20'
                  }`}
                >
                  {isConnecting ? (
                      <>
                        <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        <span>{statusMessage || 'Connecting...'}</span>
                      </>
                  ) : (
                      <>
                        <Bluetooth size={24} />
                        <span>Find BLE Device</span>
                      </>
                  )}
                </button>
             </div>
        )}

        {status === ConnectionStatus.CONNECTED && (
             <button
              onClick={onDisconnect}
              className="w-full py-4 bg-red-800 hover:bg-red-700 rounded-xl font-bold text-white shadow-lg shadow-red-900/50 transition-all active:scale-[0.98]"
            >
              Disconnect
            </button>
        )}

        {/* Demo Mode Option */}
        {status === ConnectionStatus.DISCONNECTED && (
            <div className="w-full pt-8 border-t border-psmchs-dark">
                <p className="text-center text-psmchs-cream/50 text-sm mb-4">Don't have a device?</p>
                <button
                    onClick={onDemo}
                    className="w-full py-3 bg-psmchs-dark hover:bg-psmchs-dark/80 border border-psmchs-green/40 rounded-xl font-semibold text-psmchs-gold transition-all active:scale-[0.98] flex items-center justify-center space-x-2"
                >
                    <PlayCircle size={20} />
                    <span>Run Demo Simulation</span>
                </button>
            </div>
        )}
      </div>
      
      <div className="space-y-4">
          <div className="text-center">
              <p className="text-xs text-psmchs-cream/40 mb-2">
                 Note: Web Bluetooth requires Chrome/Edge on Android/Desktop. 
                 Ensure location and Bluetooth are enabled.
              </p>
          </div>

          <div className="bg-psmchs-dark/50 p-4 rounded-lg border border-psmchs-gold/10">
              <h4 className="text-[10px] uppercase tracking-widest text-psmchs-gold font-bold mb-2">Hardware Connection Tips</h4>
              <ul className="text-[10px] text-psmchs-cream/60 space-y-1 text-left list-disc pl-3">
                  <li><strong>HC-05 Modules:</strong> These are "Classic" Bluetooth and <u>cannot</u> connect to web apps. You must use a BLE module.</li>
                  <li><strong>iPhone/iOS users:</strong> You must use the <strong>Bluefy</strong> browser. Standard Safari/Chrome on iOS does not support Bluetooth.</li>
                  <li><strong>Bluefy Issue?</strong> If you see "Bluetooth adapter unavailable" in Bluefy, ensure you have enabled Bluetooth in your <u>iPhone System Settings</u> for the Bluefy app.</li>
                  <li><strong>Arduino Nano 33 BLE:</strong> Wirelessly supported! Using the default `19b10000-e8f2...` UUID service or Nordic UART `6e400001...` works directly with the Find BLE Device button.</li>
                  <li><strong>Already Connected?</strong> Close other apps like <strong>LightBlue</strong> or <strong>nRF Connect</strong>. If your device is "Connected" in another app, it will be hidden from this scan.</li>
                  <li><strong>BLE Modules:</strong> For wireless connection, you must use <strong>HM-10</strong>, <strong>HC-08</strong>, or <strong>CC2541</strong> BLE modules.</li>
              </ul>
          </div>
      </div>
    </div>
  );
};

export default BluetoothPanel;