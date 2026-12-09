import { useMemo, useState } from 'react';
import type { ChartConfiguration } from 'chart.js/auto';
import { ChartCanvas } from '../components/ChartCanvas.tsx';
import type { ModuleId, WorkspaceData } from '../types/research.ts';
import { computeProjectProgress, formatShortDate } from '../utils/workspaceHelpers.ts';

interface AnalyticsModuleProps {
  workspace: WorkspaceData;
  onNavigate: (module: ModuleId, focusId?: string) => void;
}

export function AnalyticsModule({ workspace, onNavigate }: AnalyticsModuleProps) {
  const [statusFilter, setStatusFilter] = useState<'All' | 'Active' | 'In Review' | 'Completed' | 'Planning'>('All');

  const projects = useMemo(
    () =>
      statusFilter === 'All'
        ? workspace.projects
        : workspace.projects.filter((p) => p.status === statusFilter),
    [workspace.projects, statusFilter]
  );

  // 1. Project Completion Chart
  const completionConfig = useMemo<ChartConfiguration>(() => {
    return {
      type: 'bar',
      data: {
        labels: projects.map((p) => `${p.code}`),
        datasets: [
          {
            label: 'Completion (%)',
            data: projects.map((p) => computeProjectProgress(p)),
            backgroundColor: projects.map((p) => (computeProjectProgress(p) === 100 ? '#4A7C6F' : '#5E4B8B')),
            borderRadius: 4,
            barThickness: 22,
          },
        ],
      },
      options: {
        indexAxis: 'y',
        plugins: { legend: { display: false } },
        scales: {
          x: {
            min: 0,
            max: 100,
            grid: { color: '#EFEBF4' },
            ticks: {
              color: '#625C6C',
              font: { family: '"IBM Plex Mono", monospace', size: 11 },
              callback: (v) => `${v}%`,
            },
          },
          y: {
            grid: { display: false },
            ticks: { color: '#2D2A32', font: { family: '"IBM Plex Mono", monospace', size: 11 } },
          },
        },
      },
    };
  }, [projects]);

  // 2. Research Activity Analysis (by module & asset volume)
  const activityConfig = useMemo<ChartConfiguration>(() => {
    const moduleLabels = ['Projects', 'Library', 'References', 'Notes', 'Experiments', 'Datasets'];
    const activityCounts = [
      workspace.activities.filter((a) => a.module === 'projects').length,
      workspace.activities.filter((a) => a.module === 'library').length,
      workspace.activities.filter((a) => a.module === 'references').length,
      workspace.activities.filter((a) => a.module === 'notes').length,
      workspace.activities.filter((a) => a.module === 'experiments').length,
      workspace.activities.filter((a) => a.module === 'datasets').length,
    ];
    const recordCounts = [
      workspace.projects.length,
      workspace.papers.length,
      workspace.references.length,
      workspace.notes.length,
      workspace.experiments.length,
      workspace.datasets.length,
    ];

    return {
      type: 'bar',
      data: {
        labels: moduleLabels,
        datasets: [
          {
            label: 'Stored Artifacts',
            data: recordCounts,
            backgroundColor: '#5E4B8B',
            borderRadius: 4,
          },
          {
            label: 'Logged Activity Events',
            data: activityCounts,
            backgroundColor: '#C5B8DF',
            borderRadius: 4,
          },
        ],
      },
      options: {
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: '#2D2A32', font: { size: 11 } },
          },
          y: {
            beginAtZero: true,
