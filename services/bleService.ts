import { ECGPoint } from '../types';

// UUIDs for Polar H10 and Standard Heart Rate
const POLAR_PMD_SERVICE = "fb005c80-02e7-f387-1cad-8acd2d8df0c8";
const POLAR_PMD_CONTROL = "fb005c81-02e7-f387-1cad-8acd2d8df0c8";
const POLAR_PMD_DATA =    "fb005c82-02e7-f387-1cad-8acd2d8df0c8";

const HR_SERVICE = "heart_rate";
const HR_MEASUREMENT = "heart_rate_measurement";

export class BLEService {
  device: BluetoothDevice | null = null;
  server: BluetoothRemoteGATTServer | null = null;
  
  // Callbacks
  onECGData: ((data: ECGPoint[]) => void) | null = null;
  onBPM: ((bpm: number) => void) | null = null;
  onStatusChange: ((status: string) => void) | null = null;
  
  private startTime = 0;
  private lastTime = 0;
  private serialBuffer = "";

  private async withTimeout<T>(promise: Promise<T>, timeoutMs: number, name: string): Promise<T> {
    return Promise.race([
      promise,
      new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`${name} timed out after ${timeoutMs}ms`)), timeoutMs))
    ]);
  }

  async connect(): Promise<{ name: string }> {
    if (!navigator.bluetooth) {
        throw new Error("Web Bluetooth is not supported in this browser environment. Please use a compatible browser like Chrome.");
    }

    try {
      console.log('Requesting Bluetooth Device...');
      
      // Filter by the Service UUID so it's not strictly limited to NanoECG name
      this.device = await navigator.bluetooth.requestDevice({
        filters: [{ services: ['19b10000-e8f2-537e-4f6c-d104768a1214'] }]
      });

      if (!this.device) throw new Error("No device selected");

      this.device.addEventListener('gattserverdisconnected', this.onDisconnected);

      if (this.onStatusChange) this.onStatusChange('Connecting to GATT Server...');
      
      this.server = await this.withTimeout(this.device.gatt!.connect(), 15000, 'GATT Connect');
      
      // Small stabilization delay for mobile browsers
      await new Promise(resolve => setTimeout(resolve, 500));
      
      return { 
        name: this.device.name || "Unknown Device"
      };
    } catch (error: any) {
      console.error("Bluetooth Connect Error:", error);
      
      const errMsg = error.message ? error.message.toLowerCase() : '';
      
      if (errMsg.includes('bluetooth adapter is not available') || errMsg.includes('not supported')) {
          throw new Error(
              "Bluetooth adapter unavailable. If you are using a web-to-APK wrapper, standard Android WebViews DO NOT support Web Bluetooth.\n\n" +
              "SOLUTION: Do not use an APK wrapper. Open the web link directly in Google Chrome on your phone, tap the 3-dot menu, and select 'Add to Home Screen'. It will install as a native-feeling app with full Bluetooth support."
          );
      }
      
      if (errMsg.includes('user cancelled')) {
          throw new Error("Device selection cancelled.");
      }

      throw error;
    }
  }

  disconnect() {
    if (this.device && this.device.gatt?.connected) {
      this.device.gatt.disconnect();
    }
    this.device = null;
    this.server = null;
  }

  private onDisconnected = () => {
    console.log('Device disconnected');
    if (this.onStatusChange) this.onStatusChange('Disconnected');
  };

  async startStreaming() {
    if (!this.server) {
      if (this.onStatusChange) this.onStatusChange('Error: Not connected');
      return;
    }
    
    this.startTime = Date.now();
    this.lastTime = 0;

    try {
      if (this.onStatusChange) this.onStatusChange('Discovering ECG Service...');
      console.log('Getting ECG Service...');
      
      const ecgServiceUuid = '19b10000-e8f2-537e-4f6c-d104768a1214';
      const ecgCharUuid = '19b10001-e8f2-537e-4f6c-d104768a1214';

      const service = await this.withTimeout(
        this.server.getPrimaryService(ecgServiceUuid),
        10000,
        'Service discovery'
      );

      if (this.onStatusChange) this.onStatusChange('Discovering ECG Characteristic...');
      console.log('Getting ECG Characteristic...');
      const characteristic = await this.withTimeout(
        service.getCharacteristic(ecgCharUuid),
        10000,
        'Characteristic discovery'
      );

      if (this.onStatusChange) this.onStatusChange('Starting Signal Stream...');
      console.log('Starting Notifications...');
      await this.withTimeout(
        characteristic.startNotifications(),
        5000,
        'Starting notifications'
      );

      characteristic.addEventListener('characteristicvaluechanged', this.handleSerialData);
      
      if (this.onStatusChange) this.onStatusChange('Connected');
      console.log('Connected and listening for ECG data!');
    } catch (e: any) {
      console.error("Failed to start ECG stream", e);
      if (this.onStatusChange) this.onStatusChange('Connection Failed');
      throw new Error(`Failed to configure sensors: ${e.message || 'Unknown error'}`);
    }
  }

  handleHRData = (event: Event) => {
    const value = (event.target as BluetoothRemoteGATTCharacteristic).value;
    if (!value) return;
    
    const flags = value.getUint8(0);
    let bpm = 0;
    
    // Heart Rate Value Format bit: 0 = UINT8, 1 = UINT16
    if (flags & 0x01) {
        bpm = value.getUint16(1, true); // Little Endian
    } else {
        bpm = value.getUint8(1);
    }
    
    if (this.onBPM) this.onBPM(bpm);
  }

  handleSerialData = (event: Event) => {
    const value = (event.target as BluetoothRemoteGATTCharacteristic).value;
    if (!value) return;

    if (value.byteLength === 26) {
      const msg = new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
      // Byte 0 is always 0xFF header
      if (msg[0] === 0xFF) {
        const points: ECGPoint[] = [];
        // Effective sampling rate is 250 Hz, meaning each point takes 4ms
        const timeStep = 1 / 250; 

        for (let g = 0; g < 5; g++) {
          const offset = 1 + g * 5;
          const d0 = msg[offset];
          const d1 = msg[offset + 1];
          const d2 = msg[offset + 2];
          const d3 = msg[offset + 3];
          const d4 = msg[offset + 4];

          const samples = new Array(4);
          samples[0] = (d0 << 2) | (d1 >> 6);
          samples[1] = ((d1 & 0x3F) << 4) | (d2 >> 4);
          samples[2] = ((d2 & 0x0F) << 6) | (d3 >> 2);
          samples[3] = ((d3 & 0x03) << 8) | d4;

          for (let i = 0; i < 4; i++) {
            this.lastTime += timeStep;
            // Normalize 10-bit ADC (0-1023) to approximately -1.0 to 1.0 to match the simulator
            const normalizedVoltage = (samples[i] - 512) / 512.0;
            points.push({ time: this.lastTime, voltage: normalizedVoltage });
          }
        }

        if (this.onECGData && points.length > 0) {
            this.onECGData(points);
        }
      }
    } else if (value.byteLength === 6) {
      const msg = new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
      // Byte 0 is always 0xFF header
      if (msg[0] === 0xFF) {
        const samples = new Array(4);
        samples[0] = (msg[1] << 2) | (msg[2] >> 6);
        samples[1] = ((msg[2] & 0x3F) << 4) | (msg[3] >> 4);
        samples[2] = ((msg[3] & 0x0F) << 6) | (msg[4] >> 2);
        samples[3] = ((msg[4] & 0x03) << 8) | msg[5];

        const points: ECGPoint[] = [];
        // Effective sampling rate is 250 Hz, meaning 4 points take approximately 16ms
        const timeStep = 1 / 250; 

        for (let i = 0; i < 4; i++) {
          this.lastTime += timeStep;
          // Normalize 10-bit ADC (0-1023) to approximately -1.0 to 1.0 to match the simulator
          const normalizedVoltage = (samples[i] - 512) / 512.0;
          points.push({ time: this.lastTime, voltage: normalizedVoltage });
        }

        if (this.onECGData && points.length > 0) {
            this.onECGData(points);
        }
      }
    }
  }

  handlePolarData = (event: Event) => {
      const value = (event.target as BluetoothRemoteGATTCharacteristic).value;
      if (!value) return;

      // Polar Data Frame Parsing
      // Byte 0: 0x00 (ECG data type)
      // Byte 1-8: Timestamp
      // Byte 10+: Samples (3 bytes each for ECG usually)
      
      const type = value.getUint8(0);
      if (type !== 0x00) return; // Ignore non-ECG frames

      const points: ECGPoint[] = [];
      const len = value.byteLength;
      
      // Calculate relative time step based on 130Hz (approx 7.6ms per sample)
      const timeStep = 1 / 130; 
      
      // Starting from byte 10 (skip timestamp for simplicity in this demo)
      for (let i = 10; i < len; i += 3) {
          if (i + 2 >= len) break;
          
          // Parse 24-bit microvolts (Little Endian typically)
          // Value is signed.
          let uV = value.getUint8(i) | (value.getUint8(i+1) << 8) | (value.getInt8(i+2) << 16);
          
          // Convert to mV
          const voltage = uV / 1000.0; 
          
          this.lastTime += timeStep;

          points.push({
              time: this.lastTime,
              voltage: voltage
          });
      }

      if (this.onECGData && points.length > 0) {
          this.onECGData(points);
      }
  }
}

export const bleService = new BLEService();