import { ECGPoint } from '../types';

// Constants for ECG generation
const BASELINE = 0;
const P_WAVE_AMP = 0.15;
const Q_WAVE_AMP = -0.15;
const R_WAVE_AMP = 1.0;
const S_WAVE_AMP = -0.25;
const T_WAVE_AMP = 0.3;

const SAMPLING_RATE = 250; // Hz (Simulated)

export class ECGSimulator {
  private timeStep = 0;
  private heartRate = 75; // BPM
  private noiseLevel = 0.05;

  // Generate the next point in time
  next(): ECGPoint {
    this.timeStep += 1 / SAMPLING_RATE;
    const cycleDuration = 60 / this.heartRate;
    const t = this.timeStep % cycleDuration; // Time within the current beat
    
    // Normalize t to 0-1 range for the cycle
    const phase = t / cycleDuration;

    let voltage = BASELINE;

    // Simulate PQRST Complex based on phase of the heartbeat
    // P Wave (Atrial depolarization) - around 0.15 phase
    if (phase > 0.1 && phase < 0.2) {
       voltage += P_WAVE_AMP * Math.sin((phase - 0.1) * 10 * Math.PI);
    }
    
    // QRS Complex (Ventricular depolarization) - around 0.35 phase
    // Q
    else if (phase > 0.30 && phase < 0.32) {
       voltage += Q_WAVE_AMP * (phase - 0.30) / 0.02;
    }
    // R (The big spike)
    else if (phase >= 0.32 && phase < 0.34) {
       voltage += R_WAVE_AMP * (1 - Math.abs((phase - 0.33) * 100));
    }
    // S
    else if (phase >= 0.34 && phase < 0.36) {
       voltage += S_WAVE_AMP * (1 - (phase - 0.34) / 0.02);
    }

    // T Wave (Ventricular repolarization) - around 0.6 phase
    else if (phase > 0.5 && phase < 0.7) {
       voltage += T_WAVE_AMP * Math.sin((phase - 0.5) * 5 * Math.PI);
    }

    // Add some random noise
    voltage += (Math.random() - 0.5) * this.noiseLevel;

    // Add baseline wander (respiration)
    voltage += 0.05 * Math.sin(this.timeStep * 0.5);

    return {
      time: this.timeStep,
      voltage: voltage
    };
  }

  setHeartRate(bpm: number) {
    this.heartRate = bpm;
  }
}

export const ecgSimulator = new ECGSimulator();