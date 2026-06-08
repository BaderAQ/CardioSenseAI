export interface FilterOptions {
  lowPassHz: number | null; // e.g., 40, 15
  highPassHz: number | null; // e.g., 0.5, 5
  notchHz: number | null; // e.g., 50, 60
}

export class SignalProcessor {
  private filters: FilterOptions = {
    lowPassHz: 30,
    highPassHz: 0.5,
    notchHz: 60
  };
  
  // Filter state
  private hp_x_prev = 0;
  private hp_y_prev = 0;
  private lp_prev: number | null = null;
  private lp_prev2 = 0;
  private lp_x_prev = 0;
  private lp_x_prev2 = 0;
  private notch_x_prev = 0;
  private notch_x_prev2 = 0;
  private notch_y_prev = 0;
  private notch_y_prev2 = 0;
  
  // AGC / Normalization State
  private runningMAD = 0.15;
  private initialized = false;
  
  // Adaptive Baseline Wander State
  private baselineEstimate = 0;
  private baselineInitialized = false;
  private lastRawResult = 0;
  private activityEnv = 0;
  
  // QRS Detection State
  private qrs_low = 0;
  private qrs_high = 0;
  private qrs_prev = 0;
  private qrs_integrated = 0;
  private signalPeak = 0.001;
  private noisePeak = 0.0001;
  private threshold = 0.0005;
  private inPeak = false;

  // BPM calculation state
  private peaks: number[] = [];
  private lastPeakTime: number = 0;

  setFilters(options: FilterOptions) {
    this.filters = options;
  }

  reset() {
    this.hp_x_prev = 0;
    this.hp_y_prev = 0;
    this.lp_prev = null;
    this.lp_prev2 = 0;
    this.lp_x_prev = 0;
    this.lp_x_prev2 = 0;
    this.notch_x_prev = 0;
    this.notch_x_prev2 = 0;
    this.notch_y_prev = 0;
    this.notch_y_prev2 = 0;
    
    this.runningMAD = 0.15;
    this.initialized = false;
    
    this.baselineEstimate = 0;
    this.baselineInitialized = false;
    this.lastRawResult = 0;
    this.activityEnv = 0;
    
    this.qrs_low = 0;
    this.qrs_high = 0;
    this.qrs_prev = 0;
    this.qrs_integrated = 0;
    this.signalPeak = 0.001;
    this.noisePeak = 0.0001;
    this.threshold = 0.0005;
    this.inPeak = false;

    this.peaks = [];
    this.lastPeakTime = 0;
  }

  processPoint(voltage: number, time: number): { filteredVoltage: number, newBpm: number | null, label?: 'P'|'Q'|'R'|'S'|'T' } {
    let result = voltage;
    const fs = 250; // accurate sample rate

    // High Pass (DC Blocker)
    if (this.filters.highPassHz !== null) {
      if (!this.inPeak && this.hp_x_prev === 0 && this.hp_y_prev === 0 && result !== 0) {
          // Semi-hack to prevent huge starting artifact: initialize on first sample
          this.hp_x_prev = result;
      }
      const fc = this.filters.highPassHz;
      const R = 1 - (Math.PI * fc / fs);
      const y = result - this.hp_x_prev + R * this.hp_y_prev;
      this.hp_x_prev = result;
      this.hp_y_prev = y;
      result = y;
    }

    // --- Adaptive Baseline Wander Correction ---
    if (!this.baselineInitialized) {
        this.baselineEstimate = result;
        this.lastRawResult = result;
        this.activityEnv = 0;
        this.baselineInitialized = true;
    } else {
        const diff = Math.abs(result - this.lastRawResult);
        this.activityEnv = 0.92 * this.activityEnv + 0.08 * diff;
        const scale = Math.max(this.runningMAD, 0.02);
        const k = 0.25 * scale;
        const ratio = this.activityEnv / k;
        const weight = 1 / (1 + ratio * ratio);
        const maxAlpha = 0.006;
        const minAlpha = 0.00005;
        const adaptiveAlpha = minAlpha + (maxAlpha - minAlpha) * weight;
        this.baselineEstimate = (1 - adaptiveAlpha) * this.baselineEstimate + adaptiveAlpha * result;
        this.lastRawResult = result;
    }
    result = result - this.baselineEstimate;

    // Notch Filter (Biquad approximation for 50 or 60Hz)
    if (this.filters.notchHz !== null) {
      if (this.notch_x_prev === 0 && this.notch_x_prev2 === 0 && result !== 0) {
          this.notch_x_prev = result;
          this.notch_x_prev2 = result;
          this.notch_y_prev = result;
          this.notch_y_prev2 = result;
      }
      const f0 = this.filters.notchHz;
      const omega = 2 * Math.PI * f0 / fs;
      const q = 2.0; // Quality factor
      const alpha = Math.sin(omega) / (2 * q);
      
      const b0 = 1;
      const b1 = -2 * Math.cos(omega);
      const b2 = 1;
      const a0 = 1 + alpha;
      const a1 = -2 * Math.cos(omega);
      const a2 = 1 - alpha;

      const y = (b0/a0)*result + (b1/a0)*this.notch_x_prev + (b2/a0)*this.notch_x_prev2 
                - (a1/a0)*this.notch_y_prev - (a2/a0)*this.notch_y_prev2;

      this.notch_x_prev2 = this.notch_x_prev;
      this.notch_x_prev = result;
      this.notch_y_prev2 = this.notch_y_prev;
      this.notch_y_prev = y;
      
      result = y;
    }

    // Low Pass (Cascaded EMA)
    if (this.filters.lowPassHz !== null) {
      if (this.lp_prev === null) {
        this.lp_prev = result;
        this.lp_prev2 = result;
      }
      
      const fc = this.filters.lowPassHz;
      const alpha = 1 / ((fs / (2 * Math.PI * fc)) + 1);
      
      this.lp_prev = (alpha * result) + ((1 - alpha) * this.lp_prev);
      this.lp_prev2 = (alpha * this.lp_prev) + ((1 - alpha) * this.lp_prev2);
      
      result = this.lp_prev2;
    }

    // --- Automatic Gain Scaling (AGC) ---
    const absVal = Math.abs(result);
    if (!this.initialized) {
        this.runningMAD = absVal > 0.01 ? absVal : 0.15;
        this.initialized = true;
    } else {
        const mad_alpha = 0.002; 
        this.runningMAD = (1 - mad_alpha) * this.runningMAD + mad_alpha * absVal;
    }

    const madFloor = 0.01; // Lower noise floor for weaker signals
    const effectiveMAD = Math.max(this.runningMAD, madFloor);
    const targetMAD = 0.18; // Desired normalized amplitude
    const scaleFactor = targetMAD / effectiveMAD;
    
    // Constrain scale factor to avoid amplifying noise excessively when disconnected
    const constrainedScale = Math.min(Math.max(scaleFactor, 0.2), 15.0); 
    result = result * constrainedScale;

    // --- QRS Detection for BPM ---
    // 1. Bandpass filter to isolate QRS complexes (~5-15 Hz)
    const lp_alpha = 0.3; 
    const hp_alpha = 0.1;
    
    this.qrs_low = lp_alpha * result + (1 - lp_alpha) * this.qrs_low;
    this.qrs_high = hp_alpha * this.qrs_low + (1 - hp_alpha) * this.qrs_high;
    let qrs_bandpass = this.qrs_low - this.qrs_high;

    // 2. Derivative
    let deriv = qrs_bandpass - this.qrs_prev;
    this.qrs_prev = qrs_bandpass;

    // 3. Squaring
    let squared = deriv * deriv;

    // 4. Integration (Moving Average over ~100ms)
    this.qrs_integrated = 0.08 * squared + 0.92 * this.qrs_integrated;

    // 5. Adaptive Thresholding
    let newBpm: number | null = null;
    let label: 'P' | 'Q' | 'R' | 'S' | 'T' | undefined = undefined;
    
    // Update signal peak
    if (this.qrs_integrated > this.signalPeak) {
        this.signalPeak = 0.1 * this.qrs_integrated + 0.9 * this.signalPeak;
    } else {
        this.signalPeak *= 0.9995; // Decay slowly
    }

    // Update noise peak
    if (this.qrs_integrated < this.threshold && (time - this.lastPeakTime) > 0.4) {
        if (this.qrs_integrated > this.noisePeak) {
            this.noisePeak = this.qrs_integrated;
        } else {
            this.noisePeak *= 0.9995; // Decay slowly
        }
    }

    this.threshold = this.noisePeak + 0.3 * (this.signalPeak - this.noisePeak);
    if (this.threshold < 0.0001) this.threshold = 0.0001;

    // 6. Peak Detection
    // Refractory period of 300ms (max HR = 200 BPM)
    if (this.qrs_integrated > this.threshold) {
        if (!this.inPeak && (time - this.lastPeakTime) > 0.3) {
            this.inPeak = true;
            this.lastPeakTime = time;
            this.peaks.push(time);
            label = 'R'; // Mark this sample as an R-peak
            
            // Keep last 8 peaks
            if (this.peaks.length > 8) this.peaks.shift();

            if (this.peaks.length >= 4) {
                let intervals = [];
                for (let i = 1; i < this.peaks.length; i++) {
                    intervals.push(this.peaks[i] - this.peaks[i - 1]);
                }
                
                intervals.sort((a,b) => a - b);
                
                // Drop min and max to reduce noise (trimmed mean)
                let validIntervals = intervals;
                if (intervals.length >= 5) {
                    validIntervals = intervals.slice(1, -1);
                }
                
                let avgInterval = validIntervals.reduce((a, b) => a + b, 0) / validIntervals.length;
                
                let calculatedBpm = Math.round(60 / avgInterval);
                if (calculatedBpm >= 40 && calculatedBpm <= 220) {
                    newBpm = calculatedBpm;
                }
            }
        }
    } else {
        this.inPeak = false;
    }

    return { filteredVoltage: result, newBpm, label };
  }
}

