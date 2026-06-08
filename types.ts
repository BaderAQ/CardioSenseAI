export interface ECGPoint {
  time: number;
  voltage: number;
  label?: 'P' | 'Q' | 'R' | 'S' | 'T';
}

export interface Recording {
  id: string;
  timestamp: number;
  durationSeconds: number;
  data: ECGPoint[];
  averageBpm: number;
  analysis?: string; // Gemini analysis result
}

export enum AppView {
  MONITOR = 'MONITOR',
  DEVICES = 'DEVICES',
  HISTORY = 'HISTORY',
  ANALYSIS = 'ANALYSIS'
}

export enum ConnectionStatus {
  DISCONNECTED = 'Disconnected',
  SCANNING = 'Scanning...',
  CONNECTING = 'Connecting...',
  CONNECTED = 'Connected'
}

export interface Device {
  id: string;
  name: string;
  signalStrength?: number; // Optional for real BLE
}