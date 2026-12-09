import { useEffect, useMemo, useState } from 'react';
import { GitCompareArrows, Plus, Search, Trash2, X } from 'lucide-react';
import type { ChartConfiguration } from 'chart.js/auto';
import { ChartCanvas } from '../components/ChartCanvas.tsx';
import type {
  ActivityItem,
  Experiment,
  ExperimentStatus,
  ObservationOutcome,
  VariableRole,
  WorkspaceData,
} from '../types/research.ts';
import { formatShortDate, formatTimestamp, uid } from '../utils/workspaceHelpers.ts';

const EXP_STATUSES: ExperimentStatus[] = ['Planned', 'Running', 'Completed', 'Inconclusive'];

interface ExperimentsModuleProps {
  workspace: WorkspaceData;
  initialExperimentId?: string;
  openCreateTrigger?: number;
  onUpdateWorkspace: (
    updater: (prev: WorkspaceData) => WorkspaceData,
    activity?: Omit<ActivityItem, 'id' | 'timestamp'>
  ) => void;
}

export function ExperimentsModule({
  workspace,
  initialExperimentId,
  openCreateTrigger,
  onUpdateWorkspace,
}: ExperimentsModuleProps) {
  const [selectedExpId, setSelectedExpId] = useState<string | null>(
    initialExperimentId || workspace.experiments[0]?.id || null
  );
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('all');
  const [compareMode, setCompareMode] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>(() =>
    workspace.experiments.slice(0, 3).map((e) => e.id)
  );

  // Create Experiment Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [projectId, setProjectId] = useState('');
  const [hypothesis, setHypothesis] = useState('');
  const [primaryMetricName, setPrimaryMetricName] = useState('');
  const [primaryMetricUnit, setPrimaryMetricUnit] = useState('');
  const [baselineValue, setBaselineValue] = useState('');
  const [procedureText, setProcedureText] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Inline Variable / Step / Observation forms
  const [varName, setVarName] = useState('');
  const [varRole, setVarRole] = useState<VariableRole>('Independent');
  const [varUnit, setVarUnit] = useState('');
  const [varRange, setVarRange] = useState('');

  const [newStep, setNewStep] = useState('');

  const [obsRun, setObsRun] = useState('');
  const [obsValue, setObsValue] = useState('');
  const [obsOutcome, setObsOutcome] = useState<ObservationOutcome>('Supported');
  const [obsNotes, setObsNotes] = useState('');

  useEffect(() => {
    if (initialExperimentId) setSelectedExpId(initialExperimentId);
  }, [initialExperimentId]);

  useEffect(() => {
    if (openCreateTrigger && openCreateTrigger > 0) {
      setShowCreateModal(true);
    }
  }, [openCreateTrigger]);

  const filteredExperiments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workspace.experiments.filter((exp) => {
      if (projectFilter !== 'all' && exp.projectId !== projectFilter) return false;
      if (!q) return true;
      return (
        exp.title.toLowerCase().includes(q) ||
        exp.code.toLowerCase().includes(q) ||
        exp.hypothesis.toLowerCase().includes(q)
      );
    });
  }, [workspace.experiments, search, projectFilter]);

  const selectedExp = useMemo(
    () => workspace.experiments.find((e) => e.id === selectedExpId) || null,
    [workspace.experiments, selectedExpId]
  );

  const comparedExperiments = useMemo(
    () => workspace.experiments.filter((e) => compareIds.includes(e.id)),
    [workspace.experiments, compareIds]
  );

  const compareChartConfig = useMemo<ChartConfiguration>(() => {
    return {
      type: 'bar',
      data: {
        labels: comparedExperiments.map((e) => e.code),
        datasets: [
          {
            label: 'Baseline',
            data: comparedExperiments.map((e) => e.baselineValue ?? 0),
            backgroundColor: '#C5B8DF',
            borderRadius: 4,
          },
          {
            label: 'Observed Primary Outcome',
            data: comparedExperiments.map((e) => e.primaryMetricValue ?? 0),
            backgroundColor: '#5E4B8B',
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
  }, [comparedExperiments]);

  const mutateExperiment = (
    expId: string,
    fn: (exp: Experiment) => Experiment,
    historySummary?: string,
    activityAction?: string
  ) => {
    const target = workspace.experiments.find((e) => e.id === expId);
    const now = new Date().toISOString();
    onUpdateWorkspace(
      (prev) => ({
        ...prev,
        experiments: prev.experiments.map((e) => {
          if (e.id !== expId) return e;
          const next = fn(e);
          return {
            ...next,
            history: historySummary
              ? [{ id: uid('eh'), timestamp: now, summary: historySummary }, ...next.history]
              : next.history,
            updatedAt: now,
          };
        }),
      }),
      activityAction && target
        ? {
            module: 'experiments',
            action: activityAction,
            entityTitle: target.title,
            projectId: target.projectId,
          }
        : undefined
    );
  };

  const handleCreateExperiment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !hypothesis.trim()) {
      setFormError('Experiment title and hypothesis are required.');
      return;
    }
    const now = new Date().toISOString();
    const exp: Experiment = {
      id: uid('exp'),
      code:
        code.trim() ||
        `EXP-${String(workspace.experiments.length + 1).padStart(2, '0')}`,
      title: title.trim(),
      projectId: projectId || null,
      status: 'Planned',
      hypothesis: hypothesis.trim(),
      procedureSteps: procedureText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      variables: [],
      observations: [],
      primaryMetricName: primaryMetricName.trim() || 'Primary Outcome',
      primaryMetricUnit: primaryMetricUnit.trim() || 'units',
      primaryMetricValue: null,
      baselineValue: baselineValue.trim() !== '' && Number.isFinite(Number(baselineValue)) ? Number(baselineValue) : null,
      summaryResult: '',
      history: [{ id: uid('eh'), timestamp: now, summary: 'Initialized experiment protocol and hypothesis.' }],
      createdAt: now,
      updatedAt: now,
    };

    onUpdateWorkspace(
      (prev) => ({ ...prev, experiments: [exp, ...prev.experiments] }),
      {
        module: 'experiments',
        action: 'Created experiment protocol',
        entityTitle: exp.title,
        projectId: exp.projectId,
      }
    );

    setSelectedExpId(exp.id);
    setShowCreateModal(false);
    setCode('');
    setTitle('');
    setHypothesis('');
    setPrimaryMetricName('');
    setPrimaryMetricUnit('');
    setBaselineValue('');
    setProcedureText('');
    setFormError(null);
  };

  return (
    <div className="w-full divide-y divide-[#E6E1EE] bg-white">
      {/* Top Controls */}
      <div className="px-5 py-3.5 bg-white flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-[#8C8596] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search experiments or hypotheses..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md focus:outline-none focus:border-[#5E4B8B]"
            />
          </div>
          <select
            aria-label="Filter experiments by project"
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="text-xs bg-white border border-[#E6E1EE] rounded-md px-3 py-2 text-[#2D2A32]"
          >
            <option value="all">All Projects</option>
            {workspace.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} — {p.title}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCompareMode((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
              compareMode
                ? 'bg-[#ECE6F6] border-[#5E4B8B] text-[#382A58]'
                : 'bg-white border-[#E6E1EE] text-[#2D2A32] hover:border-[#5E4B8B]'
            }`}
          >
            <GitCompareArrows className="w-3.5 h-3.5" />
            {compareMode ? 'Exit Comparison' : 'Compare Outcomes'}
          </button>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#5E4B8B] text-white rounded-md hover:bg-[#4A3973] whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Experiment
          </button>
        </div>
      </div>

      {/* Comparison Mode */}
      {compareMode ? (
        <div className="w-full divide-y divide-[#E6E1EE]">
          <section className="bg-white p-5 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[#2D2A32]">Compare Experiment Outcomes</h2>
              <p className="text-xs text-[#625C6C] mt-0.5">
                Select two or more experiments to compare baseline vs. observed primary metrics.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              {workspace.experiments.map((exp) => {
                const checked = compareIds.includes(exp.id);
                return (
                  <label
                    key={exp.id}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs border rounded-md cursor-pointer ${
                      checked
                        ? 'bg-[#F5F2FA] border-[#5E4B8B] text-[#2D2A32]'
                        : 'bg-white border-[#E6E1EE] text-[#625C6C]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setCompareIds((prev) =>
                          e.target.checked ? [...prev, exp.id] : prev.filter((id) => id !== exp.id)
                        )
                      }
                      className="accent-[#5E4B8B]"
                    />
                    <span className="font-mono font-medium text-[#5E4B8B]">{exp.code}</span>
                    <span className="truncate max-w-[180px]">{exp.title}</span>
                  </label>
                );
              })}
            </div>

            {comparedExperiments.length >= 1 ? (
              <ChartCanvas
                config={compareChartConfig}
                height={250}
                ariaLabel="Grouped bar chart comparing experiment baseline and observed metrics"
              />
            ) : (
              <p className="text-xs text-[#8C8596] py-8 text-center">
                Select at least one experiment above to plot comparison metrics.
              </p>
            )}
          </section>

          {comparedExperiments.length > 0 && (
            <section className="bg-white overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E6E1EE] bg-[#FAF9F7] text-[#625C6C]">
                    <th className="py-3 px-4 font-semibold">Code</th>
                    <th className="py-3 px-4 font-semibold">Experiment</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold">Primary Metric</th>
                    <th className="py-3 px-4 font-semibold text-right">Baseline</th>
                    <th className="py-3 px-4 font-semibold text-right">Observed</th>
                    <th className="py-3 px-4 font-semibold text-right">Trials</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E1EE]">
                  {comparedExperiments.map((exp) => (
                    <tr key={exp.id} className="hover:bg-[#FAF8FD]">
                      <td className="py-3 px-4 font-mono font-medium text-[#5E4B8B]">{exp.code}</td>
                      <td className="py-3 px-4 font-medium text-[#2D2A32]">{exp.title}</td>
                      <td className="py-3 px-4 text-[#625C6C]">{exp.status}</td>
                      <td className="py-3 px-4 text-[#625C6C]">
                        {exp.primaryMetricName} ({exp.primaryMetricUnit})
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-right text-[#625C6C]">
                        {exp.baselineValue !== null ? exp.baselineValue : '—'}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-right font-semibold text-[#2D2A32]">
                        {exp.primaryMetricValue !== null ? exp.primaryMetricValue : '—'}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-right text-[#625C6C]">
                        {exp.observations.length}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 w-full divide-y lg:divide-y-0 lg:divide-x divide-[#E6E1EE] items-stretch min-h-[calc(100vh-205px)]">
          {/* Left Experiment List */}
          <aside className="lg:col-span-4 bg-white divide-y divide-[#E6E1EE]">
            {filteredExperiments.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm font-medium text-[#2D2A32]">No experiments recorded</p>
                <p className="text-xs text-[#625C6C] mt-1 mb-4">
                  Define hypotheses, variables, procedures, and experimental observations.
                </p>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="px-4 py-2 text-xs font-medium bg-[#5E4B8B] text-white rounded-md hover:bg-[#4A3973] cursor-pointer"
                >
                  Create Experiment
                </button>
              </div>
            ) : (
              filteredExperiments.map((exp) => {
                const isSelected = exp.id === selectedExp?.id;
                return (
                  <button
                    key={exp.id}
                    type="button"
                    onClick={() => setSelectedExpId(exp.id)}
                    className={`w-full text-left p-4 transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#F5F2FA]' : 'hover:bg-[#FAF8FD]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-semibold text-[#5E4B8B]">{exp.code}</span>
                      <span
                        className={`font-medium ${
                          exp.status === 'Completed'
                            ? 'text-[#2E6F52]'
                            : exp.status === 'Running'
                              ? 'text-[#A6681B]'
                              : 'text-[#625C6C]'
                        }`}
                      >
                        {exp.status}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-[#2D2A32] mt-1">{exp.title}</h3>
                    <div className="mt-1.5 text-xs text-[#8C8596] font-mono tabular-nums">
                      {exp.primaryMetricValue !== null
                        ? `${exp.primaryMetricName}: ${exp.primaryMetricValue} ${exp.primaryMetricUnit}`
                        : 'No primary measurement yet'}{' '}
                      · {exp.observations.length} run{exp.observations.length === 1 ? '' : 's'}
                    </div>
                  </button>
                );
              })
            )}
          </aside>

          {/* Right Experiment Detail Workspace */}
          <section className="lg:col-span-8 divide-y divide-[#E6E1EE] bg-white">
            {!selectedExp ? (
              <div className="bg-white p-12 text-center text-xs text-[#8C8596]">
                Select an experiment protocol from the list to inspect hypotheses, variables, and trial logs.
              </div>
            ) : (
              <>
                {/* Header & Hypothesis */}
                <div className="bg-white p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-[#625C6C]">
                        <span className="font-mono font-semibold text-[#5E4B8B]">{selectedExp.code}</span>
                        <span aria-hidden="true">·</span>
                        <span>Updated {formatShortDate(selectedExp.updatedAt)}</span>
                      </div>
                      <h2 className="font-editorial text-xl font-semibold text-[#2D2A32] mt-1">
                        {selectedExp.title}
                      </h2>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        aria-label="Experiment status"
                        value={selectedExp.status}
                        onChange={(e) =>
                          mutateExperiment(
                            selectedExp.id,
                            (ex) => ({ ...ex, status: e.target.value as ExperimentStatus }),
                            `Changed status to ${e.target.value}.`,
                            `Set experiment status to ${e.target.value}`
                          )
                        }
                        className="text-xs bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-2.5 py-1.5"
                      >
                        {EXP_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        aria-label="Delete experiment"
                        onClick={() => {
                          onUpdateWorkspace(
                            (prev) => ({
                              ...prev,
                              experiments: prev.experiments.filter((e) => e.id !== selectedExp.id),
                            }),
                            {
                              module: 'experiments',
                              action: 'Deleted experiment',
                              entityTitle: selectedExp.title,
                            }
                          );
                          setSelectedExpId(null);
                        }}
                        className="p-1.5 border border-[#E6E1EE] rounded-md text-[#8C8596] hover:text-[#B43B4A] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#625C6C] mb-1">Hypothesis</label>
                    <textarea
                      rows={2}
                      value={selectedExp.hypothesis}
                      onChange={(e) =>
                        mutateExperiment(selectedExp.id, (ex) => ({ ...ex, hypothesis: e.target.value }))
                      }
                      className="w-full text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2 text-[#2D2A32] focus:outline-none focus:border-[#5E4B8B]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-[#E6E1EE]">
                    <div>
                      <div className="text-[11px] text-[#625C6C]">Primary Metric</div>
                      <div className="text-sm font-medium text-[#2D2A32] mt-0.5">
                        {selectedExp.primaryMetricName} ({selectedExp.primaryMetricUnit})
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#625C6C]">Baseline Value</div>
                      <div className="font-mono tabular-nums text-lg font-semibold text-[#625C6C]">
                        {selectedExp.baselineValue !== null ? selectedExp.baselineValue : '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#625C6C]">Latest Observed Result</div>
                      <div className="font-mono tabular-nums text-lg font-semibold text-[#5E4B8B]">
                        {selectedExp.primaryMetricValue !== null
                          ? `${selectedExp.primaryMetricValue} ${selectedExp.primaryMetricUnit}`
                          : '—'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Variables & Procedure */}
                <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#E6E1EE]">
                  <div className="bg-white p-5 space-y-3">
                    <h3 className="text-sm font-semibold text-[#2D2A32]">
                      Experimental Variables ({selectedExp.variables.length})
                    </h3>
                    {selectedExp.variables.length > 0 && (
                      <div className="divide-y divide-[#F2EEF7] text-xs">
                        {selectedExp.variables.map((v) => (
                          <div key={v.id} className="py-2 flex items-center justify-between gap-2">
                            <div>
                              <span className="font-medium text-[#2D2A32]">{v.name}</span>
                              <div className="text-[#625C6C]">
                                {v.role} · <span className="font-mono">{v.rangeOrValue} {v.unit}</span>
                              </div>
                            </div>
                            <button
                              type="button"
                              aria-label={`Remove variable ${v.name}`}
                              onClick={() =>
                                mutateExperiment(selectedExp.id, (ex) => ({
                                  ...ex,
                                  variables: ex.variables.filter((item) => item.id !== v.id),
                                }))
                              }
                              className="text-[#8C8596] hover:text-[#B43B4A] cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!varName.trim()) return;
                        mutateExperiment(
                          selectedExp.id,
                          (ex) => ({
                            ...ex,
                            variables: [
                              ...ex.variables,
                              {
                                id: uid('var'),
                                name: varName.trim(),
                                role: varRole,
                                unit: varUnit.trim(),
                                rangeOrValue: varRange.trim() || 'Nominal',
                              },
                            ],
                          }),
                          `Recorded ${varRole.toLowerCase()} variable: ${varName.trim()}.`
                        );
                        setVarName('');
                        setVarUnit('');
                        setVarRange('');
                      }}
                      className="space-y-2 pt-2 border-t border-[#E6E1EE]"
                    >
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={varName}
                          onChange={(e) => setVarName(e.target.value)}
                          placeholder="Variable name"
                          className="text-xs bg-[#FAF9F7] border border-[#E6E1EE] rounded px-2.5 py-1.5"
                        />
                        <select
                          value={varRole}
                          onChange={(e) => setVarRole(e.target.value as VariableRole)}
                          className="text-xs bg-[#FAF9F7] border border-[#E6E1EE] rounded px-2.5 py-1.5"
                        >
                          <option value="Independent">Independent</option>
                          <option value="Dependent">Dependent</option>
                          <option value="Control">Control</option>
                        </select>
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={varRange}
                          onChange={(e) => setVarRange(e.target.value)}
                          placeholder="Value or range"
                          className="flex-1 text-xs bg-[#FAF9F7] border border-[#E6E1EE] rounded px-2.5 py-1.5"
                        />
                        <input
                          type="text"
                          value={varUnit}
                          onChange={(e) => setVarUnit(e.target.value)}
                          placeholder="Unit"
                          className="w-20 text-xs font-mono bg-[#FAF9F7] border border-[#E6E1EE] rounded px-2 py-1.5"
                        />
                        <button
                          type="submit"
                          className="px-3 py-1.5 text-xs font-medium bg-[#5E4B8B] text-white rounded hover:bg-[#4A3973] cursor-pointer"
                        >
                          Add
                        </button>
                      </div>
                    </form>
                  </div>

                  <div className="bg-white p-5 space-y-3">
                    <h3 className="text-sm font-semibold text-[#2D2A32]">
                      Experimental Procedure ({selectedExp.procedureSteps.length} steps)
                    </h3>
                    <ol className="space-y-2 text-xs text-[#2D2A32]">
                      {selectedExp.procedureSteps.map((step, idx) => (
                        <li key={idx} className="flex items-start justify-between gap-2 pb-1.5 border-b border-[#F2EEF7] last:border-0">
                          <span className="leading-relaxed">
                            <span className="font-mono text-[#5E4B8B] mr-1.5">{idx + 1}.</span>
                            {step}
                          </span>
                          <button
                            type="button"
                            aria-label="Remove step"
                            onClick={() =>
                              mutateExperiment(selectedExp.id, (ex) => ({
                                ...ex,
                                procedureSteps: ex.procedureSteps.filter((_, i) => i !== idx),
                              }))
                            }
                            className="text-[#8C8596] hover:text-[#B43B4A] shrink-0 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </li>
                      ))}
                    </ol>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!newStep.trim()) return;
                        mutateExperiment(
                          selectedExp.id,
                          (ex) => ({ ...ex, procedureSteps: [...ex.procedureSteps, newStep.trim()] }),
                          'Updated experimental procedure steps.'
                        );
                        setNewStep('');
                      }}
                      className="flex gap-2 pt-2 border-t border-[#E6E1EE]"
                    >
                      <input
                        type="text"
                        value={newStep}
                        onChange={(e) => setNewStep(e.target.value)}
                        placeholder="Append procedure step..."
                        className="flex-1 text-xs bg-[#FAF9F7] border border-[#E6E1EE] rounded px-2.5 py-1.5"
                      />
                      <button
                        type="submit"
                        className="px-3 py-1.5 text-xs font-medium bg-[#5E4B8B] text-white rounded hover:bg-[#4A3973] cursor-pointer"
                      >
                        Add
                      </button>
                    </form>
                  </div>
                </div>

                {/* Observations & Results */}
                <div className="bg-white p-5 space-y-4">
                  <h3 className="text-sm font-semibold text-[#2D2A32]">
                    Observations &amp; Trial Results ({selectedExp.observations.length})
                  </h3>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const numericVal = Number(obsValue);
                      if (!obsRun.trim() || !Number.isFinite(numericVal)) return;
                      mutateExperiment(
                        selectedExp.id,
                        (ex) => ({
                          ...ex,
                          primaryMetricValue: numericVal,
                          observations: [
                            {
                              id: uid('obs'),
                              runLabel: obsRun.trim(),
                              recordedAt: new Date().toISOString().slice(0, 10),
                              metricName: ex.primaryMetricName,
                              metricValue: numericVal,
                              metricUnit: ex.primaryMetricUnit,
                              notes: obsNotes.trim(),
                              outcome: obsOutcome,
                            },
                            ...ex.observations,
                          ],
                        }),
                        `Logged run "${obsRun.trim()}" (${numericVal} ${selectedExp.primaryMetricUnit}, ${obsOutcome}).`,
                        'Logged experiment observation'
                      );
                      setObsRun('');
                      setObsValue('');
                      setObsNotes('');
                    }}
                    className="grid grid-cols-1 md:grid-cols-12 gap-2 pb-4 border-b border-[#E6E1EE]"
                  >
                    <input
                      type="text"
                      value={obsRun}
                      onChange={(e) => setObsRun(e.target.value)}
                      placeholder="Trial / Run label (e.g. Batch C2)"
                      className="md:col-span-3 text-xs bg-[#FAF9F7] border border-[#E6E1EE] rounded px-2.5 py-2"
                      required
                    />
                    <input
                      type="number"
                      step="any"
                      value={obsValue}
                      onChange={(e) => setObsValue(e.target.value)}
                      placeholder={`Value (${selectedExp.primaryMetricUnit})`}
                      className="md:col-span-2 text-xs font-mono bg-[#FAF9F7] border border-[#E6E1EE] rounded px-2.5 py-2"
                      required
                    />
                    <select
                      value={obsOutcome}
                      onChange={(e) => setObsOutcome(e.target.value as ObservationOutcome)}
                      className="md:col-span-2 text-xs bg-[#FAF9F7] border border-[#E6E1EE] rounded px-2.5 py-2"
                    >
                      <option value="Supported">Supported</option>
                      <option value="Partial">Partial</option>
                      <option value="Refuted">Refuted</option>
                      <option value="Inconclusive">Inconclusive</option>
                    </select>
                    <input
                      type="text"
                      value={obsNotes}
                      onChange={(e) => setObsNotes(e.target.value)}
                      placeholder="Observation notes..."
                      className="md:col-span-3 text-xs bg-[#FAF9F7] border border-[#E6E1EE] rounded px-2.5 py-2"
                    />
                    <button
                      type="submit"
                      className="md:col-span-2 px-3 py-2 text-xs font-medium bg-[#5E4B8B] text-white rounded hover:bg-[#4A3973] whitespace-nowrap cursor-pointer"
                    >
                      Record Run
                    </button>
                  </form>

                  {selectedExp.observations.length === 0 ? (
                    <p className="text-xs text-[#8C8596] text-center py-4">
                      No experimental observations recorded yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#E6E1EE]">
                      {selectedExp.observations.map((obs) => (
                        <div key={obs.id} className="py-3 flex items-start justify-between gap-4 text-xs">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-[#2D2A32]">{obs.runLabel}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono text-[#5E4B8B] font-semibold tabular-nums">
                                {obs.metricValue} {obs.metricUnit}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span
                                className={`font-medium ${
                                  obs.outcome === 'Supported'
                                    ? 'text-[#2E6F52]'
                                    : obs.outcome === 'Refuted'
                                      ? 'text-[#B43B4A]'
                                      : 'text-[#A6681B]'
                                }`}
                              >
                                {obs.outcome}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono text-[#8C8596]">{formatShortDate(obs.recordedAt)}</span>
                            </div>
                            {obs.notes && <p className="text-[#625C6C] leading-relaxed">{obs.notes}</p>}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Experiment History */}
                <div className="bg-white p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-[#2D2A32]">Experiment History</h3>
                  <ol className="divide-y divide-[#F2EEF7] text-xs">
                    {selectedExp.history.map((h) => (
                      <li key={h.id} className="py-2 flex items-center justify-between gap-3">
                        <span className="text-[#2D2A32]">{h.summary}</span>
                        <time className="font-mono text-[11px] text-[#8C8596] whitespace-nowrap shrink-0 tabular-nums">
                          {formatTimestamp(h.timestamp)}
                        </time>
                      </li>
                    ))}
                  </ol>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {/* Create Experiment Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 bg-[#2D2A32]/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="New Experiment"
        >
          <div className="bg-white border border-[#E6E1EE] rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between pb-3 border-b border-[#E6E1EE]">
              <h2 className="font-editorial text-xl font-semibold text-[#2D2A32]">
                New Experiment Protocol
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="text-[#8C8596] hover:text-[#2D2A32] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateExperiment} className="mt-4 space-y-4">
              {formError && (
                <div className="text-xs text-[#B43B4A] bg-[#FDF2F4] border border-[#F1C9CF] rounded-md px-3 py-2">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#625C6C] mb-1">Code</label>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="EXP-04"
                    className="w-full text-sm font-mono bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-[#625C6C] mb-1">Experiment Title *</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Thermal Annealing Effect on Catalyst Selectivity"
                    className="w-full text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#625C6C] mb-1">Linked Project</label>
                <select
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  className="w-full text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                >
                  <option value="">None</option>
                  {workspace.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#625C6C] mb-1">Testable Hypothesis *</label>
                <textarea
                  rows={2}
                  value={hypothesis}
                  onChange={(e) => setHypothesis(e.target.value)}
                  className="w-full text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#625C6C] mb-1">Primary Metric</label>
                  <input
                    type="text"
                    value={primaryMetricName}
                    onChange={(e) => setPrimaryMetricName(e.target.value)}
                    placeholder="e.g., Recall Gain"
                    className="w-full text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#625C6C] mb-1">Unit</label>
                  <input
                    type="text"
                    value={primaryMetricUnit}
                    onChange={(e) => setPrimaryMetricUnit(e.target.value)}
                    placeholder="%, °C, ms"
                    className="w-full text-sm font-mono bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#625C6C] mb-1">Baseline Value</label>
                  <input
                    type="number"
                    step="any"
                    value={baselineValue}
                    onChange={(e) => setBaselineValue(e.target.value)}
                    placeholder="0.0"
                    className="w-full text-sm font-mono bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#625C6C] mb-1">
                  Procedure Steps (one per line)
                </label>
                <textarea
                  rows={3}
                  value={procedureText}
                  onChange={(e) => setProcedureText(e.target.value)}
                  className="w-full text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E6E1EE]">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 text-xs font-medium text-[#625C6C] border border-[#E6E1EE] rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium bg-[#5E4B8B] text-white rounded-md hover:bg-[#4A3973] cursor-pointer"
                >
                  Create Experiment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
