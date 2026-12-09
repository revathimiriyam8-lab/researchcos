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
