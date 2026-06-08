import { GoogleGenAI } from "@google/genai";
import { ECGPoint } from "../types";

const API_KEY = process.env.GEMINI_API_KEY || '';

export const analyzeECG = async (data: ECGPoint[], bpm: number): Promise<string> => {
  if (!API_KEY) {
    return "API Key is missing. Cannot perform analysis.";
  }

  try {
    const ai = new GoogleGenAI({ apiKey: API_KEY });
    
    // Downsample data for the prompt to avoid token limits if the recording is long
    const sampledData = data.filter((_, i) => i % 5 === 0).map(p => p.voltage.toFixed(2)).join(', ');

    const prompt = `
      You are an expert cardiologist AI assistant.
      I will provide you with a sequence of sampled voltage readings from a single-lead ECG recording.
      The average calculated Heart Rate is ${bpm} BPM.

      Data (Volts): [${sampledData}]

      Please provide a brief analysis of this recording in Markdown format:
      1. **Rhythm Analysis**: Is it regular?
      2. **Waveform Morphology**: Are P-waves, QRS complexes, and T-waves visible/normal based on the values?
      3. **Potential Anomalies**: Any signs of arrhythmia, tachycardia, or bradycardia?
      4. **Conclusion**: A one-sentence summary for the patient.

      *Disclaimer: This is for informational purposes only and not a medical diagnosis.*
    `;

    const response = await ai.models.generateContent({
      model: 'gemini-2.0-flash',
      contents: prompt,
    });

    return response.text || "No analysis could be generated.";
  } catch (error: any) {
    console.error("Gemini Analysis Failed:", error);
    return `An error occurred during analysis: ${error.message || JSON.stringify(error)}`;
  }
};