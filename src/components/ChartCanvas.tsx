import { useEffect, useRef } from 'react';
import { Chart, type ChartConfiguration } from 'chart.js/auto';

interface ChartCanvasProps {
  config: ChartConfiguration;
  height?: number;
  ariaLabel: string;
}

export function ChartCanvas({ config, height = 260, ariaLabel }: ChartCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (chartRef.current) {
      chartRef.current.destroy();
      chartRef.current = null;
    }

    chartRef.current = new Chart(canvas, {
      ...config,
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 220 },
        ...config.options,
        plugins: {
          ...config.options?.plugins,
          legend: {
            labels: {
              font: { family: '"Plus Jakarta Sans", sans-serif', size: 12 },
              color: '#625C6C',
              boxWidth: 10,
              boxHeight: 10,
              usePointStyle: true,
              ...config.options?.plugins?.legend?.labels,
            },
            ...config.options?.plugins?.legend,
          },
          tooltip: {
            backgroundColor: '#2D2A32',
            titleColor: '#FAF9F7',
            bodyColor: '#EAE4F5',
            padding: 10,
            cornerRadius: 6,
            titleFont: { family: '"Plus Jakarta Sans", sans-serif', size: 12, weight: 'bold' },
            bodyFont: { family: '"IBM Plex Mono", monospace', size: 12 },
            ...config.options?.plugins?.tooltip,
          },
        },
      },
    });

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [config]);

  return (
    <div style={{ height: `${height}px` }} className="relative w-full">
      <canvas ref={canvasRef} aria-label={ariaLabel} role="img" />
    </div>
  );
}
