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
