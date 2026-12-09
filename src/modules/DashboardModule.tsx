import { useMemo } from 'react';
import { ArrowUpRight, CalendarClock, FileText, FolderKanban } from 'lucide-react';
import type { ChartConfiguration } from 'chart.js/auto';
import { ChartCanvas } from '../components/ChartCanvas.tsx';
import type { ModuleId, WorkspaceData } from '../types/research.ts';
import {
  computeProjectProgress,
  daysUntil,
  formatShortDate,
  formatTimestamp,
} from '../utils/workspaceHelpers.ts';

interface DashboardModuleProps {
  workspace: WorkspaceData;
  onNavigate: (module: ModuleId, focusId?: string) => void;
}

export function DashboardModule({ workspace, onNavigate }: DashboardModuleProps) {
  const activeProjects = useMemo(
    () => workspace.projects.filter((p) => p.status !== 'Completed'),
    [workspace.projects]
  );

  const avgCompletion = useMemo(() => {
    if (workspace.projects.length === 0) return 0;
    const sum = workspace.projects.reduce((acc, p) => acc + computeProjectProgress(p), 0);
    return Math.round(sum / workspace.projects.length);
  }, [workspace.projects]);

  const upcomingDeadlines = useMemo(() => {
    const items: Array<{
      id: string;
      title: string;
      projectTitle: string;
      projectId: string;
      kind: 'Milestone' | 'Task';
      dueDate: string;
      daysLeft: number;
    }> = [];

    for (const proj of workspace.projects) {
      for (const ms of proj.milestones) {
        if (!ms.completed && ms.dueDate) {
          items.push({
            id: ms.id,
            title: ms.title,
            projectTitle: proj.code,
            projectId: proj.id,
            kind: 'Milestone',
            dueDate: ms.dueDate,
            daysLeft: daysUntil(ms.dueDate),
          });
        }
      }
      for (const task of proj.tasks) {
        if (!task.completed && task.dueDate) {
          items.push({
            id: task.id,
            title: task.title,
            projectTitle: proj.code,
            projectId: proj.id,
            kind: 'Task',
            dueDate: task.dueDate,
            daysLeft: daysUntil(task.dueDate),
          });
        }
      }
    }

    return items.sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 7);
  }, [workspace.projects]);

  const recentDocuments = useMemo(() => {
    const paperItems = workspace.papers.map((p) => ({
      id: p.id,
      title: p.title,
      subtitle: `${p.authors[0] || 'Unknown'}${p.authors.length > 1 ? ' et al.' : ''} · ${p.year} · ${p.venue || 'Library Paper'}`,
      updatedAt: p.updatedAt,
      kind: 'Paper' as const,
      targetModule: 'library' as ModuleId,
    }));
    const noteItems = workspace.notes.map((n) => ({
      id: n.id,
      title: n.title,
      subtitle: `Research Note · ${n.findings.length} pinned finding${n.findings.length === 1 ? '' : 's'}`,
      updatedAt: n.updatedAt,
      kind: 'Note' as const,
      targetModule: 'notes' as ModuleId,
    }));
    return [...paperItems, ...noteItems]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 6);
  }, [workspace.papers, workspace.notes]);

  const progressChartConfig = useMemo<ChartConfiguration>(() => {
    const labels = workspace.projects.map((p) => p.code);
    const values = workspace.projects.map((p) => computeProjectProgress(p));
    return {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Completion (%)',
            data: values,
            backgroundColor: values.map((v) => (v === 100 ? '#4A7C6F' : '#5E4B8B')),
            borderRadius: 4,
            barThickness: 18,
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
            ticks: {
              color: '#2D2A32',
              font: { family: '"IBM Plex Mono", monospace', size: 11 },
            },
          },
        },
      },
    };
  }, [workspace.projects]);

  const stats = [
    {
      label: 'Active Projects',
      value: activeProjects.length,
      detail: `${workspace.projects.length} total · ${avgCompletion}% avg completion`,
      action: () => onNavigate('projects'),
    },
    {
      label: 'Library Documents',
      value: workspace.papers.length,
      detail: `${workspace.references.length} formatted references`,
      action: () => onNavigate('library'),
    },
    {
      label: 'Experiments Logged',
      value: workspace.experiments.length,
      detail: `${workspace.datasets.length} structured datasets`,
      action: () => onNavigate('experiments'),
    },
    {
      label: 'Open Deadlines',
      value: upcomingDeadlines.length,
      detail:
        upcomingDeadlines.filter((d) => d.daysLeft < 0).length > 0
          ? `${upcomingDeadlines.filter((d) => d.daysLeft < 0).length} overdue requiring review`
          : 'All milestones on schedule',
      action: () => onNavigate('projects'),
    },
  ];

  return (
    <div className="w-full divide-y divide-[#E6E1EE] bg-white">
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 bg-white divide-y sm:divide-y-0 sm:divide-x divide-[#E6E1EE]">
        {stats.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={item.action}
            className="text-left p-5 hover:bg-[#FAF8FD] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#5E4B8B] cursor-pointer"
          >
            <div className="text-xs font-medium text-[#625C6C]">{item.label}</div>
            <div className="mt-2 font-mono tabular-nums text-3xl font-semibold text-[#2D2A32]">
              {item.value}
            </div>
            <div className="mt-1.5 text-xs text-[#8C8596] truncate">{item.detail}</div>
          </button>
        ))}
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 divide-y xl:divide-y-0 xl:divide-x divide-[#E6E1EE] items-stretch">
        <div className="xl:col-span-7 divide-y divide-[#E6E1EE]">
          <section className="bg-white">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E6E1EE]">
              <div>
                <h2 className="text-base font-semibold text-[#2D2A32]">Active Research Projects</h2>
                <p className="text-xs text-[#625C6C] mt-0.5">
                  Select a study to open its dedicated milestones, tasks, and linked assets.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('projects')}
                className="text-xs font-medium text-[#5E4B8B] hover:text-[#382A58] flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                All Projects
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {workspace.projects.length === 0 ? (
              <div className="p-8 text-center">
                <FolderKanban className="w-7 h-7 text-[#8C8596] mx-auto mb-2" />
                <p className="text-sm font-medium text-[#2D2A32]">No research projects yet</p>
                <p className="text-xs text-[#625C6C] mt-1 mb-4">
                  Create your first project to organize objectives, milestones, papers, and datasets.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('projects')}
                  className="px-4 py-2 text-xs font-medium bg-[#5E4B8B] text-white rounded-md hover:bg-[#4A3973] transition-colors whitespace-nowrap cursor-pointer"
                >
                  Create Project
