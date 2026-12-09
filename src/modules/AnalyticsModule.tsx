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
            grid: { color: '#EFEBF4' },
            ticks: {
              precision: 0,
              color: '#625C6C',
              font: { family: '"IBM Plex Mono", monospace', size: 11 },
            },
          },
        },
      },
    };
  }, [workspace]);

  // 3. Experiment Comparison Chart
  const experimentConfig = useMemo<ChartConfiguration>(() => {
    const exps = workspace.experiments.filter(
      (e) => e.primaryMetricValue !== null || e.baselineValue !== null
    );
    return {
      type: 'bar',
      data: {
        labels: exps.map((e) => e.code),
        datasets: [
          {
            label: 'Baseline',
            data: exps.map((e) => e.baselineValue ?? 0),
            backgroundColor: '#D8CFE8',
            borderRadius: 4,
          },
          {
            label: 'Observed Primary Metric',
            data: exps.map((e) => e.primaryMetricValue ?? 0),
            backgroundColor: '#4A7C6F',
            borderRadius: 4,
          },
        ],
      },
      options: {
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: '#2D2A32', font: { family: '"IBM Plex Mono", monospace', size: 11 } },
          },
          y: {
            grid: { color: '#EFEBF4' },
            ticks: { color: '#625C6C', font: { family: '"IBM Plex Mono", monospace', size: 11 } },
          },
        },
      },
    };
  }, [workspace.experiments]);

  // 4. Timeline Visualization Span Calculations
  const timelineMeta = useMemo(() => {
    if (projects.length === 0) return null;
    const timestamps = projects.flatMap((p) => [
      new Date(`${p.startDate}T00:00:00`).getTime(),
      new Date(`${p.targetDate}T00:00:00`).getTime(),
    ]).filter((t) => Number.isFinite(t));

    if (timestamps.length === 0) return null;
    const minTs = Math.min(...timestamps);
    const maxTs = Math.max(...timestamps);
    const span = Math.max(maxTs - minTs, 1000 * 60 * 60 * 24 * 30);

    const pct = (dateStr: string) => {
      const ts = new Date(`${dateStr}T00:00:00`).getTime();
      if (!Number.isFinite(ts)) return 0;
      return Math.min(100, Math.max(0, ((ts - minTs) / span) * 100));
    };

    return {
      minLabel: formatShortDate(new Date(minTs).toISOString()),
      midLabel: formatShortDate(new Date(minTs + span / 2).toISOString()),
      maxLabel: formatShortDate(new Date(maxTs).toISOString()),
      pct,
    };
  }, [projects]);

  const totalMilestones = projects.reduce((acc, p) => acc + p.milestones.length, 0);
  const completedMilestones = projects.reduce(
    (acc, p) => acc + p.milestones.filter((m) => m.completed).length,
    0
  );
  const totalObservations = workspace.experiments.reduce((acc, e) => acc + e.observations.length, 0);
  const totalDatasetRows = workspace.datasets.reduce((acc, d) => acc + d.rows.length, 0);

  return (
    <div className="w-full divide-y divide-[#E6E1EE] bg-white">
      {/* Filter & Summary Row */}
      <div className="px-5 py-3.5 bg-[#FAF9F7] flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-[#F5F2FA] border border-[#E6E1EE] rounded-lg">
          {(['All', 'Active', 'In Review', 'Planning', 'Completed'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === st ? 'bg-white text-[#2D2A32] shadow-xs' : 'text-[#625C6C] hover:text-[#2D2A32]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => onNavigate('export')}
          className="px-3.5 py-2 text-xs font-medium bg-white border border-[#E6E1EE] text-[#2D2A32] rounded-md hover:border-[#5E4B8B] whitespace-nowrap cursor-pointer"
        >
          Export Progress Report
        </button>
      </div>

      {/* Quantitative Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 bg-white divide-y lg:divide-y-0 divide-x divide-[#E6E1EE]">
        <div className="p-4">
          <div className="text-xs text-[#625C6C]">Milestone Completion</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#2D2A32] mt-1">
            {completedMilestones}/{totalMilestones}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-[#625C6C]">Experiment Trials</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#2D2A32] mt-1">
            {totalObservations}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-[#625C6C]">Dataset Records</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#2D2A32] mt-1">
            {totalDatasetRows.toLocaleString()}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-[#625C6C]">Formatted Citations</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#2D2A32] mt-1">
            {workspace.references.length}
          </div>
        </div>
      </section>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 divide-y xl:divide-y-0 xl:divide-x divide-[#E6E1EE]">
        <section className="bg-white p-5">
          <h2 className="text-base font-semibold text-[#2D2A32]">Project Completion Progress</h2>
          <p className="text-xs text-[#625C6C] mt-0.5 mb-4">
            Completion percentage weighted across project milestones and tasks.
          </p>
          {projects.length > 0 ? (
            <ChartCanvas
              config={completionConfig}
              height={230}
              ariaLabel="Project completion horizontal bar chart"
            />
          ) : (
            <p className="text-xs text-[#8C8596] py-12 text-center">No projects match this status filter.</p>
          )}
        </section>

        <section className="bg-white p-5">
          <h2 className="text-base font-semibold text-[#2D2A32]">Research Activity Analysis</h2>
          <p className="text-xs text-[#625C6C] mt-0.5 mb-4">
            Volume of stored scientific records paired with recent workspace activity events.
          </p>
          <ChartCanvas
            config={activityConfig}
            height={230}
            ariaLabel="Research activity and artifact distribution bar chart"
          />
        </section>
      </div>

      {/* Experiment Comparison + Timeline */}
      <div className="grid grid-cols-1 xl:grid-cols-12 divide-y xl:divide-y-0 xl:divide-x divide-[#E6E1EE]">
        <section className="xl:col-span-5 bg-white p-5">
          <h2 className="text-base font-semibold text-[#2D2A32]">Experiment Outcome Comparison</h2>
          <p className="text-xs text-[#625C6C] mt-0.5 mb-4">
            Baseline control measurement versus latest observed primary metric.
          </p>
          {workspace.experiments.length > 0 ? (
            <ChartCanvas
              config={experimentConfig}
              height={240}
              ariaLabel="Grouped bar chart comparing experiment baseline and observed metrics"
            />
          ) : (
            <p className="text-xs text-[#8C8596] py-12 text-center">Log experiments to compare outcomes.</p>
          )}
        </section>

        <section className="xl:col-span-7 bg-white p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[#2D2A32]">Research Timeline Visualization</h2>
            <p className="text-xs text-[#625C6C] mt-0.5">
              Project execution spans with plotted milestone checkpoints.
            </p>
          </div>

          {!timelineMeta ? (
            <p className="text-xs text-[#8C8596] py-12 text-center">No project timelines available.</p>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between font-mono text-[11px] text-[#8C8596] pb-2 border-b border-[#E6E1EE]">
                <span>{timelineMeta.minLabel}</span>
                <span>{timelineMeta.midLabel}</span>
                <span>{timelineMeta.maxLabel}</span>
              </div>

              <div className="space-y-4">
                {projects.map((proj) => {
                  const left = timelineMeta.pct(proj.startDate);
                  const right = timelineMeta.pct(proj.targetDate);
                  const width = Math.max(4, right - left);
                  const pctDone = computeProjectProgress(proj);
                  return (
                    <div key={proj.id} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <button
                          type="button"
                          onClick={() => onNavigate('projects', proj.id)}
                          className="font-medium text-[#2D2A32] hover:text-[#5E4B8B] truncate text-left cursor-pointer"
                        >
                          <span className="font-mono text-[#5E4B8B] mr-1.5">{proj.code}</span>
                          {proj.title}
                        </button>
                        <span className="font-mono tabular-nums text-[11px] text-[#625C6C] whitespace-nowrap ml-2">
                          {pctDone}%
                        </span>
                      </div>
                      <div className="relative h-6 bg-[#FAF9F7] border border-[#EFEBF4] rounded">
                        <div
                          className="absolute top-1 bottom-1 bg-[#ECE6F6] border border-[#C5B8DF] rounded-sm overflow-hidden"
                          style={{ left: `${left}%`, width: `${width}%` }}
                        >
                          <div
                            className="h-full"
                            style={{
                              width: `${pctDone}%`,
                              backgroundColor: pctDone === 100 ? '#4A7C6F' : '#5E4B8B',
                            }}
                          />
                        </div>
                        {proj.milestones.map((ms) => {
                          const pos = timelineMeta.pct(ms.dueDate);
                          return (
                            <span
                              key={ms.id}
                              title={`${ms.title} (${ms.dueDate}) — ${ms.completed ? 'Completed' : 'Pending'}`}
                              style={{ left: `${pos}%` }}
                              className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rotate-45 border ${
                                ms.completed
                                  ? 'bg-[#2E6F52] border-white'
                                  : 'bg-white border-[#5E4B8B]'
                              }`}
                            />
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Progress Report Table */}
      <section className="bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E6E1EE]">
          <h2 className="text-base font-semibold text-[#2D2A32]">Project Progress Report Matrix</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#FAF9F7] border-b border-[#E6E1EE] text-[#625C6C]">
                <th className="py-3 px-4 font-semibold">Project</th>
                <th className="py-3 px-4 font-semibold">Stage</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Progress</th>
                <th className="py-3 px-4 font-semibold text-right">Milestones</th>
                <th className="py-3 px-4 font-semibold text-right">Open Tasks</th>
                <th className="py-3 px-4 font-semibold text-right">Papers</th>
                <th className="py-3 px-4 font-semibold text-right">Experiments</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E1EE]">
              {projects.map((p) => {
                const pct = computeProjectProgress(p);
                const msDone = p.milestones.filter((m) => m.completed).length;
                const openTasks = p.tasks.filter((t) => !t.completed).length;
                const papers = workspace.papers.filter((item) => item.projectId === p.id).length;
                const exps = workspace.experiments.filter((item) => item.projectId === p.id).length;
                return (
                  <tr key={p.id} className="hover:bg-[#FAF8FD]">
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => onNavigate('projects', p.id)}
                        className="text-left hover:text-[#5E4B8B] font-medium text-[#2D2A32] cursor-pointer"
                      >
                        <span className="font-mono text-[#5E4B8B] mr-1.5">{p.code}</span>
                        {p.title}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-[#625C6C]">{p.stage}</td>
                    <td className="py-3 px-4 text-[#625C6C]">{p.status}</td>
                    <td className="py-3 px-4 font-mono tabular-nums text-right font-semibold text-[#2D2A32]">
                      {pct}%
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-right text-[#625C6C]">
                      {msDone}/{p.milestones.length}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-right text-[#625C6C]">{openTasks}</td>
                    <td className="py-3 px-4 font-mono tabular-nums text-right text-[#625C6C]">{papers}</td>
                    <td className="py-3 px-4 font-mono tabular-nums text-right text-[#625C6C]">{exps}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
