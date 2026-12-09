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
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#E6E1EE]">
                {workspace.projects.map((project) => {
                  const pct = computeProjectProgress(project);
                  const completedMs = project.milestones.filter((m) => m.completed).length;
                  return (
                    <button
                      key={project.id}
                      type="button"
                      onClick={() => onNavigate('projects', project.id)}
                      className="w-full text-left px-5 py-4 hover:bg-[#FAF8FD] transition-colors flex flex-col gap-2 cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs text-[#625C6C]">
                            <span className="font-mono text-[#5E4B8B] font-medium">{project.code}</span>
                            <span aria-hidden="true">·</span>
                            <span>{project.discipline}</span>
                            <span aria-hidden="true">·</span>
                            <span>{project.stage}</span>
                          </div>
                          <h3 className="text-sm font-semibold text-[#2D2A32] mt-1 truncate">
                            {project.title}
                          </h3>
                        </div>
                        <span
                          className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                            project.status === 'Completed'
                              ? 'text-[#2E6F52]'
                              : project.status === 'In Review'
                                ? 'text-[#A6681B]'
                                : 'text-[#5E4B8B]'
                          }`}
                        >
                          {project.status}
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="flex-1 h-1.5 bg-[#ECE6F6] rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: pct === 100 ? '#4A7C6F' : '#5E4B8B',
                            }}
                          />
                        </div>
                        <span className="font-mono tabular-nums text-xs text-[#2D2A32] w-10 text-right">
                          {pct}%
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#8C8596]">
                        <span>{project.lead}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {completedMs}/{project.milestones.length} milestones
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>Target {formatShortDate(project.targetDate)}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          <section className="bg-white p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-semibold text-[#2D2A32]">Research Completion Overview</h2>
                <p className="text-xs text-[#625C6C] mt-0.5">
                  Weighted milestone and task progress by project code.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('analytics')}
                className="text-xs font-medium text-[#5E4B8B] hover:text-[#382A58] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Full Analytics
              </button>
            </div>
            {workspace.projects.length > 0 ? (
              <ChartCanvas
                config={progressChartConfig}
                height={Math.max(170, workspace.projects.length * 46)}
                ariaLabel="Horizontal bar chart of project completion percentages"
              />
            ) : (
              <p className="text-xs text-[#8C8596] py-8 text-center">
                Add a research project to visualize completion progress.
              </p>
            )}
          </section>
        </div>

        <div className="xl:col-span-5 divide-y divide-[#E6E1EE]">
          <section className="bg-white">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E6E1EE]">
              <h2 className="text-base font-semibold text-[#2D2A32]">Upcoming Deadlines</h2>
              <CalendarClock className="w-4 h-4 text-[#8C8596]" />
            </div>
            {upcomingDeadlines.length === 0 ? (
              <p className="px-5 py-6 text-xs text-[#8C8596] text-center">
                No pending milestones or task deadlines scheduled.
              </p>
            ) : (
              <div className="divide-y divide-[#E6E1EE]">
                {upcomingDeadlines.map((item) => {
                  const isOverdue = item.daysLeft < 0;
                  const isSoon = item.daysLeft >= 0 && item.daysLeft <= 7;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onNavigate('projects', item.projectId)}
                      className="w-full text-left px-5 py-3 hover:bg-[#FAF8FD] transition-colors flex items-start justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#2D2A32] truncate">{item.title}</div>
                        <div className="text-xs text-[#625C6C] mt-0.5 flex items-center gap-1.5">
                          <span className="font-mono text-[#5E4B8B]">{item.projectTitle}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.kind}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatShortDate(item.dueDate)}</span>
                        </div>
                      </div>
                      <span
                        className={`font-mono tabular-nums text-xs whitespace-nowrap shrink-0 mt-0.5 ${
                          isOverdue
                            ? 'text-[#B43B4A] font-semibold'
                            : isSoon
                              ? 'text-[#A6681B] font-medium'
                              : 'text-[#625C6C]'
                        }`}
                      >
                        {isOverdue
                          ? `Overdue ${Math.abs(item.daysLeft)}d`
                          : item.daysLeft === 0
                            ? 'Due today'
                            : `In ${item.daysLeft}d`}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          <section className="bg-white">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E6E1EE]">
              <h2 className="text-base font-semibold text-[#2D2A32]">Recent Documents</h2>
              <FileText className="w-4 h-4 text-[#8C8596]" />
            </div>
            {recentDocuments.length === 0 ? (
              <p className="px-5 py-6 text-xs text-[#8C8596] text-center">
                Added papers and research notes will appear here.
              </p>
            ) : (
              <div className="divide-y divide-[#E6E1EE]">
                {recentDocuments.map((doc) => (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => onNavigate(doc.targetModule, doc.id)}
                    className="w-full text-left px-5 py-3 hover:bg-[#FAF8FD] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#5E4B8B]">{doc.kind}</span>
                      <span className="font-mono text-[11px] text-[#8C8596] tabular-nums">
                        {formatShortDate(doc.updatedAt)}
                      </span>
                    </div>
                    <div className="text-sm font-medium text-[#2D2A32] mt-0.5 line-clamp-1">
                      {doc.title}
                    </div>
                    <div className="text-xs text-[#625C6C] mt-0.5 truncate">{doc.subtitle}</div>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white">
            <div className="px-5 py-4 border-b border-[#E6E1EE]">
              <h2 className="text-base font-semibold text-[#2D2A32]">Research Activity Timeline</h2>
            </div>
            {workspace.activities.length === 0 ? (
              <p className="px-5 py-6 text-xs text-[#8C8596] text-center">
                Workspace edits and experiment logs will be recorded here.
              </p>
            ) : (
              <ol className="divide-y divide-[#E6E1EE]">
                {workspace.activities.slice(0, 6).map((act) => (
                  <li key={act.id} className="px-5 py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs text-[#625C6C]">
                        <span className="font-medium text-[#2D2A32]">{act.action}</span>
                        <span aria-hidden="true"> · </span>
                        <span className="capitalize text-[#5E4B8B]">{act.module}</span>
                      </div>
                      <div className="text-xs text-[#625C6C] mt-0.5 truncate">{act.entityTitle}</div>
                    </div>
                    <time className="font-mono text-[11px] text-[#8C8596] whitespace-nowrap shrink-0 tabular-nums">
                      {formatTimestamp(act.timestamp)}
                    </time>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
