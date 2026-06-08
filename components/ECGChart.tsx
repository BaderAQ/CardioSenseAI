import React, { useEffect, useRef } from 'react';
import { ECGPoint } from '../types';

interface ECGChartProps {
  data: ECGPoint[];
  isRunning: boolean;
  isHistory?: boolean;
  gain?: number;
  speed?: number;
}

const ECGChart: React.FC<ECGChartProps> = React.memo(({ 
  data, 
  isRunning, 
  isHistory = false,
  gain = 1.0,
  speed = 4.0
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = React.useState({ w: 0, h: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (data.length === 0) return;

    // We want to show a stable time window instead of point count for consistent rendering speed
    const TIME_WINDOW_SEC = speed; // Use dynamic speed prop (seconds)
    let windowedData = data;
    let minTime = 0;
    let maxTime = 0;

    if (!isHistory) {
      maxTime = data[data.length - 1].time;
      // To create a "sweep/erase gap", we only draw data from maxTime back to (maxTime - TIME_WINDOW_SEC * 0.90). 
      // The 0.1 * TIME_WINDOW_SEC is the blank space moving ahead of the trace.
      minTime = maxTime - (TIME_WINDOW_SEC * 0.90);
      windowedData = data.filter(d => d.time >= minTime);
    }

    if (windowedData.length === 0) return;
    
    // Clear canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Use an absolute Y-axis scale based on clinical expectations instead of auto-scaling
    // A normalized voltage of 1.0 roughly corresponds to ~1.5mV on an AD8232 at 3.3V
    // We set a fixed standard baseline and range so the trace doesn't jump randomly.
    // Base range for normal 1x gain is -1.2 to +1.2
    const baseRange = 1.8;
    const center = 0.0; // The SignalProcessor's high pass filter keeps it centered at 0
    
    let halfRange = (baseRange / 2) / gain;
    let minV = center - halfRange;
    let maxV = center + halfRange;
    let range = maxV - minV;


    // Draw the ECG line
    ctx.beginPath();
    ctx.strokeStyle = '#00FF00'; // Neon green per requirements
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.shadowColor = '#00FF00';
    ctx.shadowBlur = 4; // Slight glow effect

    const width = canvas.width;
    const height = canvas.height;

    if (isHistory) {
         // Plot exactly linearly across the canvas for history 
         const dx = width / Math.max(1, windowedData.length - 1);
         for (let i = 0; i < windowedData.length; i++) {
             const x = i * dx;
             const y = height - ((windowedData[i].voltage - minV) / range) * height;
             if (i === 0) ctx.moveTo(x, y);
             else ctx.lineTo(x, y);
         }
    } else {
         // SWEEP RENDERING LOGIC
         const timeRange = TIME_WINDOW_SEC;
         let prevX = -1;
         
         for (let i = 0; i < windowedData.length; i++) {
             const point = windowedData[i];
             
             // Wrap coordinate around the screen
             const x = ((point.time % timeRange) / timeRange) * width;
             const y = height - ((point.voltage - minV) / range) * height;
             
             // If x jumped backwards, it means we wrapped around the edge. Start a new line.
             if (i === 0 || x < prevX) {
                 ctx.moveTo(x, y);
             } else {
                 ctx.lineTo(x, y);
             }
             prevX = x;
         }
    }
    
    ctx.stroke();

    // Draw labels (like 'R' peaks)
    ctx.shadowBlur = 0;
    ctx.font = '10px monospace';
    ctx.textAlign = 'center';
    
    if (isHistory) {
         const dx = width / Math.max(1, windowedData.length - 1);
         for (let i = 0; i < windowedData.length; i++) {
             const point = windowedData[i];
             if (point.label) {
                 const x = i * dx;
                 const y = height - ((point.voltage - minV) / range) * height;
                 ctx.fillStyle = '#00FF00';
                 ctx.beginPath();
                 ctx.arc(x, y, 3, 0, Math.PI * 2);
                 ctx.fill();
                 ctx.fillStyle = '#FFFFFF';
                 ctx.fillText(point.label, x, y - 8);
             }
         }
    } else {
         const timeRange = TIME_WINDOW_SEC;
         for (let i = 0; i < windowedData.length; i++) {
             const point = windowedData[i];
             if (point.label) {
                 const x = ((point.time % timeRange) / timeRange) * width;
                 const y = height - ((point.voltage - minV) / range) * height;
                 ctx.fillStyle = '#FFD700'; // Gold color for live peaks
                 ctx.beginPath();
                 ctx.arc(x, y, 3.5, 0, Math.PI * 2);
                 ctx.fill();
                 ctx.fillStyle = '#FFFFFF';
                 ctx.fillText(point.label, x, y - 8);
             }
         }
    }

  }, [data, isHistory, size]); // Re-draw whenever data or size changes


  // Handle resizing
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !canvas.parentElement) return;
    
    const resizeCanvas = () => {
       const scale = window.devicePixelRatio || 1;
       const w = canvas.parentElement!.clientWidth;
       const h = canvas.parentElement!.clientHeight;
       
       if (canvas.width !== w * scale || canvas.height !== h * scale) {
           canvas.width = w * scale;
           canvas.height = h * scale;
           setSize({ w, h }); // Trigger re-render to draw with new dimensions
       }
    };

    const observer = new ResizeObserver(() => {
       resizeCanvas();
    });
    
    observer.observe(canvas.parentElement);
    resizeCanvas(); // initial

    return () => observer.disconnect();
  }, []);

  return (
    <div className="w-full h-64 bg-[#0a120e] rounded-lg border border-psmchs-green/40 relative overflow-hidden shadow-inner">
        {/* Grid Overlay for realistic medical look */}
        <div 
            className="absolute inset-0 pointer-events-none opacity-20" 
            style={{
                backgroundImage: 'linear-gradient(#005A36 1px, transparent 1px), linear-gradient(90deg, #005A36 1px, transparent 1px)',
                backgroundSize: '20px 20px'
            }}
        />

      <canvas 
        ref={canvasRef} 
        style={{ width: '100%', height: '100%' }}
        className="absolute inset-0"
      />
      
      {!isRunning && !isHistory && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/50 backdrop-blur-sm">
            <span className="text-psmchs-lightgold font-mono text-sm tracking-widest uppercase">Signal Paused</span>
        </div>
      )}
    </div>
  );
});

export default ECGChart;