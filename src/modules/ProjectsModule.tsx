import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckSquare,
  Plus,
  Search,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ActivityItem,
  ModuleId,
  ProjectStage,
  ProjectStatus,
  ResearchProject,
  WorkspaceData,
} from '../types/research.ts';
import {
  computeProjectProgress,
  formatShortDate,
  uid,
} from '../utils/workspaceHelpers.ts';

const STAGES: ProjectStage[] = [
  'Discovery',
  'Literature Review',
  'Experimental Design',
  'Data Collection',
  'Analysis',
  'Manuscript',
];

const STATUSES: ProjectStatus[] = ['Planning', 'Active', 'In Review', 'Completed'];

interface ProjectsModuleProps {
  workspace: WorkspaceData;
  initialProjectId?: string;
  openCreateTrigger?: number;
  onUpdateWorkspace: (
    updater: (prev: WorkspaceData) => WorkspaceData,
    activity?: Omit<ActivityItem, 'id' | 'timestamp'>
  ) => void;
  onNavigate: (module: ModuleId, focusId?: string) => void;
}

export function ProjectsModule({
  workspace,
  initialProjectId,
  openCreateTrigger,
  onUpdateWorkspace,
  onNavigate,
}: ProjectsModuleProps) {
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(initialProjectId || null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | ProjectStatus>('All');
  const [workspaceTab, setWorkspaceTab] = useState<'overview' | 'milestones' | 'tasks' | 'assets'>('overview');

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [formTitle, setFormTitle] = useState('');
  const [formCode, setFormCode] = useState('');
  const [formDiscipline, setFormDiscipline] = useState('');
  const [formLead, setFormLead] = useState('');
  const [formInstitution, setFormInstitution] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formObjectives, setFormObjectives] = useState('');
  const [formStage, setFormStage] = useState<ProjectStage>('Discovery');
  const [formStatus, setFormStatus] = useState<ProjectStatus>('Active');
  const [formStartDate, setFormStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [formTargetDate, setFormTargetDate] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const [newObjective, setNewObjective] = useState('');
  const [newMsTitle, setNewMsTitle] = useState('');
  const [newMsStage, setNewMsStage] = useState<ProjectStage>('Analysis');
  const [newMsDue, setNewMsDue] = useState('');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskAssignee, setNewTaskAssignee] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<'Low' | 'Medium' | 'High'>('Medium');
  const [newTaskDue, setNewTaskDue] = useState('');

  useEffect(() => {
    if (initialProjectId) {
      setSelectedProjectId(initialProjectId);
    }
  }, [initialProjectId]);

  useEffect(() => {
    if (openCreateTrigger && openCreateTrigger > 0) {
      setShowCreateModal(true);
    }
  }, [openCreateTrigger]);

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workspace.projects.filter((p) => {
      if (statusFilter !== 'All' && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.discipline.toLowerCase().includes(q) ||
        p.lead.toLowerCase().includes(q)
      );
    });
  }, [workspace.projects, search, statusFilter]);

  const selectedProject = useMemo(
    () => workspace.projects.find((p) => p.id === selectedProjectId) || null,
    [workspace.projects, selectedProjectId]
  );

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) {
      setFormError('Project title is required.');
      return;
    }
    if (!formTargetDate) {
      setFormError('Target completion date is required.');
      return;
    }
    const now = new Date().toISOString();
    const code =
      formCode.trim() ||
      `RS-${new Date().getFullYear()}-${String(workspace.projects.length + 1).padStart(2, '0')}`;
    const newProj: ResearchProject = {
      id: uid('proj'),
      code,
      title: formTitle.trim(),
      discipline: formDiscipline.trim() || 'Interdisciplinary Research',
      lead: formLead.trim() || 'Principal Investigator',
      institution: formInstitution.trim() || 'Research Laboratory',
      description: formDescription.trim() || 'Research study initialized in ResearchOS.',
      objectives: formObjectives
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
      stage: formStage,
      status: formStatus,
      startDate: formStartDate || now.slice(0, 10),
      targetDate: formTargetDate,
      milestones: [],
      tasks: [],
      createdAt: now,
      updatedAt: now,
    };

    onUpdateWorkspace(
      (prev) => ({ ...prev, projects: [newProj, ...prev.projects] }),
      { module: 'projects', action: 'Created research project', entityTitle: newProj.title, projectId: newProj.id }
    );

    setShowCreateModal(false);
    setSelectedProjectId(newProj.id);
    setFormTitle('');
    setFormCode('');
    setFormDiscipline('');
    setFormLead('');
    setFormInstitution('');
    setFormDescription('');
    setFormObjectives('');
    setFormTargetDate('');
    setFormError(null);
  };

  const mutateProject = (
    projectId: string,
    fn: (p: ResearchProject) => ResearchProject,
    actionLabel?: string
  ) => {
    const target = workspace.projects.find((p) => p.id === projectId);
    onUpdateWorkspace(
      (prev) => ({
        ...prev,
        projects: prev.projects.map((p) =>
          p.id === projectId ? { ...fn(p), updatedAt: new Date().toISOString() } : p
        ),
      }),
      actionLabel && target
        ? { module: 'projects', action: actionLabel, entityTitle: target.title, projectId }
        : undefined
    );
  };

  const handleDeleteProject = (projectId: string) => {
    const target = workspace.projects.find((p) => p.id === projectId);
    onUpdateWorkspace(
      (prev) => ({
        ...prev,
        projects: prev.projects.filter((p) => p.id !== projectId),
        papers: prev.papers.map((item) => (item.projectId === projectId ? { ...item, projectId: null } : item)),
        references: prev.references.map((item) => (item.projectId === projectId ? { ...item, projectId: null } : item)),
        notes: prev.notes.map((item) => (item.projectId === projectId ? { ...item, projectId: null } : item)),
        experiments: prev.experiments.map((item) => (item.projectId === projectId ? { ...item, projectId: null } : item)),
        datasets: prev.datasets.map((item) => (item.projectId === projectId ? { ...item, projectId: null } : item)),
      }),
      target ? { module: 'projects', action: 'Removed project', entityTitle: target.title } : undefined
    );
    setSelectedProjectId(null);
  };

  if (selectedProject) {
    const progress = computeProjectProgress(selectedProject);
    const linkedPapers = workspace.papers.filter((p) => p.projectId === selectedProject.id);
    const linkedRefs = workspace.references.filter((r) => r.projectId === selectedProject.id);
    const linkedNotes = workspace.notes.filter((n) => n.projectId === selectedProject.id);
    const linkedExperiments = workspace.experiments.filter((e) => e.projectId === selectedProject.id);
    const linkedDatasets = workspace.datasets.filter((d) => d.projectId === selectedProject.id);

    return (
      <div className="w-full divide-y divide-[#E6E1EE] bg-white">
        <div className="px-5 py-3.5 bg-[#FAF9F7] flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setSelectedProjectId(null)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5E4B8B] hover:text-[#382A58] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Projects Directory
          </button>

          <div className="flex items-center gap-3">
            <select
              aria-label="Project stage"
              value={selectedProject.stage}
              onChange={(e) =>
                mutateProject(
                  selectedProject.id,
                  (p) => ({ ...p, stage: e.target.value as ProjectStage }),
                  `Moved stage to ${e.target.value}`
                )
              }
              className="text-xs bg-white border border-[#E6E1EE] rounded-md px-3 py-1.5 text-[#2D2A32] focus:outline-none focus:border-[#5E4B8B]"
            >
              {STAGES.map((st) => (
                <option key={st} value={st}>
                  Stage: {st}
                </option>
              ))}
            </select>
            <select
              aria-label="Project status"
              value={selectedProject.status}
              onChange={(e) =>
                mutateProject(
                  selectedProject.id,
                  (p) => ({ ...p, status: e.target.value as ProjectStatus }),
                  `Changed status to ${e.target.value}`
                )
              }
              className="text-xs bg-white border border-[#E6E1EE] rounded-md px-3 py-1.5 text-[#2D2A32] focus:outline-none focus:border-[#5E4B8B]"
            >
              {STATUSES.map((st) => (
                <option key={st} value={st}>
                  Status: {st}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => handleDeleteProject(selectedProject.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#B43B4A] border border-[#E6E1EE] bg-white rounded-md hover:bg-[#FDF2F4] cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete
            </button>
          </div>
        </div>

        <section className="bg-white p-6">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#625C6C]">
            <span className="font-mono font-medium text-[#5E4B8B]">{selectedProject.code}</span>
            <span aria-hidden="true">·</span>
            <span>{selectedProject.discipline}</span>
            <span aria-hidden="true">·</span>
            <span>{selectedProject.lead}</span>
            <span aria-hidden="true">·</span>
            <span>{selectedProject.institution}</span>
          </div>
          <h2 className="font-editorial text-2xl font-semibold text-[#2D2A32] mt-2">
            {selectedProject.title}
          </h2>
          <p className="text-sm text-[#625C6C] leading-relaxed mt-2">
            {selectedProject.description}
          </p>

          <div className="mt-5 pt-4 border-t border-[#E6E1EE] flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 flex-1 min-w-[220px] max-w-md">
              <span className="text-xs font-medium text-[#625C6C] whitespace-nowrap">Completion</span>
              <div className="flex-1 h-2 bg-[#ECE6F6] rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${progress}%`,
                    backgroundColor: progress === 100 ? '#4A7C6F' : '#5E4B8B',
                  }}
                />
              </div>
              <span className="font-mono tabular-nums text-xs font-semibold text-[#2D2A32]">{progress}%</span>
            </div>
            <div className="text-xs text-[#625C6C] font-mono tabular-nums">
              {formatShortDate(selectedProject.startDate)} — {formatShortDate(selectedProject.targetDate)}
            </div>
          </div>
        </section>

        <div className="px-5 py-3 bg-[#FAF9F7]">
          <div className="inline-flex items-center gap-1 p-1 bg-[#F5F2FA] border border-[#E6E1EE] rounded-lg overflow-x-auto max-w-full">
            {(
              [
                ['overview', 'Objectives & Summary'],
                ['milestones', `Milestones (${selectedProject.milestones.length})`],
                ['tasks', `Tasks (${selectedProject.tasks.length})`],
                [
                  'assets',
                  `Linked Assets (${linkedPapers.length + linkedNotes.length + linkedExperiments.length + linkedDatasets.length})`,
                ],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setWorkspaceTab(id)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  workspaceTab === id
                    ? 'bg-white text-[#2D2A32] shadow-xs'
                    : 'text-[#625C6C] hover:text-[#2D2A32]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {workspaceTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-[#E6E1EE]">
            <div className="lg:col-span-2 bg-white p-5 space-y-4">
              <h3 className="text-sm font-semibold text-[#2D2A32]">Research Objectives</h3>
              {selectedProject.objectives.length === 0 ? (
                <p className="text-xs text-[#8C8596]">No objectives documented yet.</p>
              ) : (
                <ol className="space-y-2.5">
                  {selectedProject.objectives.map((obj, idx) => (
                    <li
                      key={idx}
                      className="flex items-start justify-between gap-3 pb-2.5 border-b border-[#F2EEF7] last:border-0 last:pb-0 text-sm text-[#2D2A32]"
                    >
                      <span className="leading-relaxed">
                        <span className="font-mono text-xs text-[#5E4B8B] mr-2">
                          {String(idx + 1).padStart(2, '0')}.
                        </span>
                        {obj}
                      </span>
                      <button
                        type="button"
                        aria-label="Remove objective"
                        onClick={() =>
                          mutateProject(
                            selectedProject.id,
                            (p) => ({ ...p, objectives: p.objectives.filter((_, i) => i !== idx) }),
                            'Removed research objective'
                          )
                        }
                        className="text-[#8C8596] hover:text-[#B43B4A] shrink-0 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  ))}
                </ol>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newObjective.trim()) return;
                  mutateProject(
                    selectedProject.id,
                    (p) => ({ ...p, objectives: [...p.objectives, newObjective.trim()] }),
                    'Added research objective'
                  );
                  setNewObjective('');
                }}
                className="flex gap-2 pt-2"
              >
                <input
                  type="text"
                  value={newObjective}
                  onChange={(e) => setNewObjective(e.target.value)}
                  placeholder="Add measurable research objective..."
                  className="flex-1 text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2 text-[#2D2A32] focus:outline-none focus:border-[#5E4B8B]"
                />
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium bg-[#5E4B8B] text-white rounded-md hover:bg-[#4A3973] whitespace-nowrap cursor-pointer"
                >
                  Add Objective
                </button>
              </form>
            </div>

            <div className="bg-white p-5 space-y-4">
              <h3 className="text-sm font-semibold text-[#2D2A32]">Workspace Summary</h3>
              <dl className="divide-y divide-[#F2EEF7] text-xs">
                {[
                  ['Library Papers', linkedPapers.length],
                  ['Formatted References', linkedRefs.length],
                  ['Research Notes', linkedNotes.length],
                  ['Logged Experiments', linkedExperiments.length],
                  ['Datasets Attached', linkedDatasets.length],
                ].map(([label, count]) => (
                  <div key={String(label)} className="py-2.5 flex items-center justify-between">
                    <dt className="text-[#625C6C]">{label}</dt>
                    <dd className="font-mono tabular-nums font-semibold text-[#2D2A32]">{count}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        )}

        {workspaceTab === 'milestones' && (
          <section className="bg-white p-5 space-y-5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newMsTitle.trim() || !newMsDue) return;
                mutateProject(
                  selectedProject.id,
                  (p) => ({
                    ...p,
                    milestones: [
                      ...p.milestones,
                      {
                        id: uid('ms'),
                        title: newMsTitle.trim(),
                        stage: newMsStage,
                        dueDate: newMsDue,
                        completed: false,
                      },
                    ],
                  }),
                  'Added project milestone'
                );
                setNewMsTitle('');
                setNewMsDue('');
              }}
              className="grid grid-cols-1 md:grid-cols-12 gap-3 pb-4 border-b border-[#E6E1EE]"
            >
              <input
                type="text"
                value={newMsTitle}
                onChange={(e) => setNewMsTitle(e.target.value)}
                placeholder="Milestone title (e.g., Cohort Data Lock)..."
                className="md:col-span-5 text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2 text-[#2D2A32] focus:outline-none focus:border-[#5E4B8B]"
                required
              />
              <select
                value={newMsStage}
                onChange={(e) => setNewMsStage(e.target.value as ProjectStage)}
                className="md:col-span-3 text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2 text-[#2D2A32]"
              >
                {STAGES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={newMsDue}
                onChange={(e) => setNewMsDue(e.target.value)}
                className="md:col-span-2 text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2 text-[#2D2A32]"
                required
              />
              <button
                type="submit"
                className="md:col-span-2 px-4 py-2 text-xs font-medium bg-[#5E4B8B] text-white rounded-md hover:bg-[#4A3973] whitespace-nowrap cursor-pointer"
              >
                Add Milestone
              </button>
            </form>

            {selectedProject.milestones.length === 0 ? (
              <p className="text-xs text-[#8C8596] text-center py-6">
                No milestones defined for this study yet.
              </p>
            ) : (
              <div className="divide-y divide-[#E6E1EE]">
                {selectedProject.milestones.map((ms) => (
                  <div key={ms.id} className="py-3 flex items-center justify-between gap-4">
                    <button
                      type="button"
                      onClick={() =>
                        mutateProject(
                          selectedProject.id,
                          (p) => ({
                            ...p,
                            milestones: p.milestones.map((m) =>
                              m.id === ms.id
                                ? {
                                    ...m,
                                    completed: !m.completed,
                                    completedAt: !m.completed ? new Date().toISOString().slice(0, 10) : undefined,
                                  }
                                : m
                            ),
                          }),
                          ms.completed ? 'Reopened milestone' : 'Completed milestone'
                        )
                      }
                      className="flex items-start gap-3 text-left min-w-0 cursor-pointer"
                    >
                      {ms.completed ? (
                        <CheckSquare className="w-4 h-4 text-[#2E6F52] shrink-0 mt-0.5" />
                      ) : (
                        <Square className="w-4 h-4 text-[#8C8596] shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <div
                          className={`text-sm font-medium ${
                            ms.completed ? 'line-through text-[#8C8596]' : 'text-[#2D2A32]'
                          }`}
                        >
                          {ms.title}
                        </div>
                        <div className="text-xs text-[#625C6C] mt-0.5">
                          {ms.stage} · Due {formatShortDate(ms.dueDate)}
                          {ms.completedAt ? ` · Completed ${formatShortDate(ms.completedAt)}` : ''}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      aria-label="Delete milestone"
                      onClick={() =>
                        mutateProject(selectedProject.id, (p) => ({
                          ...p,
                          milestones: p.milestones.filter((m) => m.id !== ms.id),
                        }))
                      }
                      className="text-[#8C8596] hover:text-[#B43B4A] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {workspaceTab === 'tasks' && (
          <section className="bg-white p-5 space-y-5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newTaskTitle.trim() || !newTaskDue) return;
                mutateProject(
                  selectedProject.id,
                  (p) => ({
                    ...p,
                    tasks: [
                      ...p.tasks,
                      {
                        id: uid('tsk'),
                        title: newTaskTitle.trim(),
                        assignee: newTaskAssignee.trim() || selectedProject.lead,
                        priority: newTaskPriority,
                        dueDate: newTaskDue,
                        completed: false,
                      },
                    ],
                  }),
                  'Added project task'
                );
                setNewTaskTitle('');
                setNewTaskAssignee('');
                setNewTaskDue('');
              }}
              className="grid grid-cols-1 md:grid-cols-12 gap-3 pb-4 border-b border-[#E6E1EE]"
            >
              <input
                type="text"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="Task description..."
                className="md:col-span-4 text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2 text-[#2D2A32]"
                required
              />
              <input
                type="text"
                value={newTaskAssignee}
                onChange={(e) => setNewTaskAssignee(e.target.value)}
                placeholder="Assignee"
                className="md:col-span-2 text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2 text-[#2D2A32]"
              />
              <select
                value={newTaskPriority}
                onChange={(e) => setNewTaskPriority(e.target.value as 'Low' | 'Medium' | 'High')}
                className="md:col-span-2 text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2 text-[#2D2A32]"
              >
                <option value="High">High Priority</option>
                <option value="Medium">Medium Priority</option>
                <option value="Low">Low Priority</option>
              </select>
              <input
                type="date"
                value={newTaskDue}
                onChange={(e) => setNewTaskDue(e.target.value)}
                className="md:col-span-2 text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2 text-[#2D2A32]"
                required
              />
              <button
                type="submit"
                className="md:col-span-2 px-4 py-2 text-xs font-medium bg-[#5E4B8B] text-white rounded-md hover:bg-[#4A3973] whitespace-nowrap cursor-pointer"
              >
                Add Task
              </button>
            </form>

            {selectedProject.tasks.length === 0 ? (
              <p className="text-xs text-[#8C8596] text-center py-6">No tasks assigned to this project yet.</p>
            ) : (
              <div className="divide-y divide-[#E6E1EE]">
                {selectedProject.tasks.map((task) => (
                  <div key={task.id} className="py-3 flex items-center justify-between gap-4">
                    <button
                      type="button"
                      onClick={() =>
                        mutateProject(
                          selectedProject.id,
                          (p) => ({
                            ...p,
                            tasks: p.tasks.map((t) =>
                              t.id === task.id ? { ...t, completed: !t.completed } : t
                            ),
                          }),
                          task.completed ? 'Reopened task' : 'Completed task'
                        )
                      }
                      className="flex items-start gap-3 text-left min-w-0 cursor-pointer"
                    >
                      {task.completed ? (
                        <CheckSquare className="w-4 h-4 text-[#2E6F52] shrink-0 mt-0.5" />
                      ) : (
                        <Square className="w-4 h-4 text-[#8C8596] shrink-0 mt-0.5" />
                      )}
                      <div>
                        <div
                          className={`text-sm font-medium ${
                            task.completed ? 'line-through text-[#8C8596]' : 'text-[#2D2A32]'
                          }`}
                        >
                          {task.title}
                        </div>
                        <div className="text-xs text-[#625C6C] mt-0.5">
                          {task.assignee} ·{' '}
                          <span
                            className={
                              task.priority === 'High'
                                ? 'text-[#B43B4A] font-medium'
                                : task.priority === 'Medium'
                                  ? 'text-[#A6681B]'
                                  : 'text-[#625C6C]'
                            }
                          >
                            {task.priority} priority
                          </span>{' '}
                          · Due {formatShortDate(task.dueDate)}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      aria-label="Delete task"
                      onClick={() =>
                        mutateProject(selectedProject.id, (p) => ({
                          ...p,
                          tasks: p.tasks.filter((t) => t.id !== task.id),
                        }))
                      }
                      className="text-[#8C8596] hover:text-[#B43B4A] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {workspaceTab === 'assets' && (
          <div className="grid grid-cols-1 md:grid-cols-2 bg-[#E6E1EE] gap-px">
            <section className="bg-white p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-[#2D2A32]">
                  Linked Papers ({linkedPapers.length})
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigate('library')}
                  className="text-xs text-[#5E4B8B] hover:underline cursor-pointer"
                >
                  Open Library
                </button>
              </div>
              {linkedPapers.length === 0 ? (
                <p className="text-xs text-[#8C8596]">No papers linked to this project.</p>
              ) : (
                <ul className="divide-y divide-[#F2EEF7]">
                  {linkedPapers.map((p) => (
                    <li key={p.id} className="py-2.5">
                      <button
                        type="button"
                        onClick={() => onNavigate('library', p.id)}
                        className="text-left hover:text-[#5E4B8B] cursor-pointer"
                      >
                        <div className="text-sm font-medium text-[#2D2A32]">{p.title}</div>
                        <div className="text-xs text-[#625C6C] mt-0.5">
                          {p.authors[0]} · {p.year} · {p.readingStatus}
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="bg-white p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-[#2D2A32]">
                  Linked Notes ({linkedNotes.length})
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigate('notes')}
                  className="text-xs text-[#5E4B8B] hover:underline cursor-pointer"
                >
                  Open Notes
                </button>
              </div>
              {linkedNotes.length === 0 ? (
                <p className="text-xs text-[#8C8596]">No research notes linked to this project.</p>
              ) : (
                <ul className="divide-y divide-[#F2EEF7]">
                  {linkedNotes.map((n) => (
                    <li key={n.id} className="py-2.5">
                      <button
                        type="button"
                        onClick={() => onNavigate('notes', n.id)}
                        className="text-left hover:text-[#5E4B8B] cursor-pointer"
                      >
                        <div className="text-sm font-medium text-[#2D2A32]">{n.title}</div>
                        <div className="text-xs text-[#625C6C] mt-0.5">
                          Updated {formatShortDate(n.updatedAt)} · {n.findings.length} findings
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="bg-white p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-[#2D2A32]">
                  Linked Experiments ({linkedExperiments.length})
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigate('experiments')}
                  className="text-xs text-[#5E4B8B] hover:underline cursor-pointer"
                >
                  Open Experiments
                </button>
              </div>
              {linkedExperiments.length === 0 ? (
                <p className="text-xs text-[#8C8596]">No experiments linked to this project.</p>
              ) : (
                <ul className="divide-y divide-[#F2EEF7]">
                  {linkedExperiments.map((ex) => (
                    <li key={ex.id} className="py-2.5">
                      <button
                        type="button"
                        onClick={() => onNavigate('experiments', ex.id)}
                        className="text-left hover:text-[#5E4B8B] cursor-pointer"
                      >
                        <div className="text-sm font-medium text-[#2D2A32]">
                          <span className="font-mono text-xs text-[#5E4B8B] mr-1.5">{ex.code}</span>
                          {ex.title}
                        </div>
                        <div className="text-xs text-[#625C6C] mt-0.5">
                          {ex.status} · {ex.observations.length} observations
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="bg-white p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-[#2D2A32]">
                  Linked Datasets ({linkedDatasets.length})
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigate('datasets')}
                  className="text-xs text-[#5E4B8B] hover:underline cursor-pointer"
                >
                  Open Datasets
                </button>
              </div>
              {linkedDatasets.length === 0 ? (
                <p className="text-xs text-[#8C8596]">No datasets linked to this project.</p>
              ) : (
                <ul className="divide-y divide-[#F2EEF7]">
                  {linkedDatasets.map((ds) => (
                    <li key={ds.id} className="py-2.5">
                      <button
                        type="button"
                        onClick={() => onNavigate('datasets', ds.id)}
                        className="text-left hover:text-[#5E4B8B] cursor-pointer"
                      >
                        <div className="text-sm font-medium text-[#2D2A32] font-mono">{ds.name}</div>
                        <div className="text-xs text-[#625C6C] mt-0.5">
                          {ds.rows.length} rows · {ds.columns.length} columns
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="w-full bg-white">
      <div className="px-5 py-3.5 bg-white border-b border-[#E6E1EE] flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#8C8596] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects by title, code, discipline, or lead..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md text-[#2D2A32] focus:outline-none focus:border-[#5E4B8B]"
          />
        </div>

        <div className="flex items-center gap-3 overflow-x-auto">
          <div className="inline-flex items-center gap-1 p-1 bg-[#F5F2FA] border border-[#E6E1EE] rounded-lg">
            {(['All', ...STATUSES] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === st
                    ? 'bg-white text-[#2D2A32] shadow-xs'
                    : 'text-[#625C6C] hover:text-[#2D2A32]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#5E4B8B] text-white rounded-md hover:bg-[#4A3973] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Project
          </button>
        </div>
      </div>

      {filteredProjects.length === 0 ? (
        <div className="bg-white border-b border-[#E6E1EE] p-10 text-center">
          <p className="text-sm font-medium text-[#2D2A32]">No matching research projects</p>
          <p className="text-xs text-[#625C6C] mt-1 mb-4">
            Try adjusting your search or filter, or initialize a new research project.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setStatusFilter('All');
              setShowCreateModal(true);
            }}
            className="px-4 py-2 text-xs font-medium bg-[#5E4B8B] text-white rounded-md hover:bg-[#4A3973] cursor-pointer"
          >
            Create Project
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 bg-[#E6E1EE] gap-px border-b border-[#E6E1EE]">
          {filteredProjects.map((project) => {
            const pct = computeProjectProgress(project);
            const openTasks = project.tasks.filter((t) => !t.completed).length;
            const paperCount = workspace.papers.filter((p) => p.projectId === project.id).length;
            const expCount = workspace.experiments.filter((e) => e.projectId === project.id).length;

            return (
              <article
                key={project.id}
                className="bg-white p-5 hover:bg-[#FAF8FD] transition-colors flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-[#625C6C]">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono font-medium text-[#5E4B8B]">{project.code}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{project.discipline}</span>
                    </div>
                    <span
                      className={`font-medium whitespace-nowrap shrink-0 ${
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

                  <button
                    type="button"
                    onClick={() => setSelectedProjectId(project.id)}
                    className="text-left mt-2 block group cursor-pointer"
                  >
                    <h3 className="text-base font-semibold text-[#2D2A32] group-hover:text-[#5E4B8B] transition-colors">
                      {project.title}
                    </h3>
                  </button>
                  <p className="text-xs text-[#625C6C] leading-relaxed mt-1.5 line-clamp-2">
                    {project.description}
                  </p>
                </div>

                <div className="space-y-3 pt-3 border-t border-[#F2EEF7]">
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-[#625C6C]">{project.stage}</span>
                    <div className="flex-1 h-1.5 bg-[#ECE6F6] rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: pct === 100 ? '#4A7C6F' : '#5E4B8B',
                        }}
                      />
                    </div>
                    <span className="font-mono tabular-nums text-xs font-medium text-[#2D2A32]">{pct}%</span>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs text-[#8C8596]">
                    <span>
                      {project.lead} · {openTasks} open tasks · {paperCount} papers · {expCount} exp.
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedProjectId(project.id)}
                      className="text-xs font-medium text-[#5E4B8B] hover:text-[#382A58] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Open Workspace
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 bg-[#2D2A32]/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Create Research Project"
        >
          <div className="bg-white border border-[#E6E1EE] rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between pb-4 border-b border-[#E6E1EE]">
              <h2 className="font-editorial text-xl font-semibold text-[#2D2A32]">New Research Project</h2>
              <button
                type="button"
                onClick={() => {
                  setShowCreateModal(false);
                  setFormError(null);
                }}
                className="text-[#8C8596] hover:text-[#2D2A32] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateProject} className="mt-4 space-y-4">
              {formError && (
                <div className="text-xs text-[#B43B4A] bg-[#FDF2F4] border border-[#F1C9CF] rounded-md px-3 py-2">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-[#625C6C] mb-1">Project Title *</label>
                  <input
                    type="text"
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="e.g., Cortical Oscillatory Dynamics in Working Memory"
                    className="w-full text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2 focus:outline-none focus:border-[#5E4B8B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#625C6C] mb-1">Project Code</label>
                  <input
                    type="text"
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    placeholder="e.g., NS-2026-05"
                    className="w-full text-sm font-mono bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#625C6C] mb-1">Discipline</label>
                  <input
                    type="text"
                    value={formDiscipline}
                    onChange={(e) => setFormDiscipline(e.target.value)}
                    placeholder="Computational Biology"
                    className="w-full text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#625C6C] mb-1">Lead Investigator</label>
                  <input
                    type="text"
                    value={formLead}
                    onChange={(e) => setFormLead(e.target.value)}
                    placeholder="Dr. S. Alvarez"
                    className="w-full text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#625C6C] mb-1">Institution / Lab</label>
                  <input
                    type="text"
                    value={formInstitution}
                    onChange={(e) => setFormInstitution(e.target.value)}
                    placeholder="Department of Bioengineering"
                    className="w-full text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#625C6C] mb-1">Research Stage</label>
                  <select
                    value={formStage}
                    onChange={(e) => setFormStage(e.target.value as ProjectStage)}
                    className="w-full text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                  >
                    {STAGES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#625C6C] mb-1">Status</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as ProjectStatus)}
                    className="w-full text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                  >
                    {STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#625C6C] mb-1">Start Date</label>
                  <input
                    type="date"
                    value={formStartDate}
                    onChange={(e) => setFormStartDate(e.target.value)}
                    className="w-full text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#625C6C] mb-1">Target Date *</label>
                  <input
                    type="date"
                    value={formTargetDate}
                    onChange={(e) => setFormTargetDate(e.target.value)}
                    className="w-full text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#625C6C] mb-1">Description</label>
                <textarea
                  rows={3}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Scope, experimental methodology, and expected scientific contribution..."
                  className="w-full text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#625C6C] mb-1">
                  Objectives (one per line)
                </label>
                <textarea
                  rows={3}
                  value={formObjectives}
                  onChange={(e) => setFormObjectives(e.target.value)}
                  placeholder="Quantify baseline variance across cohorts&#10;Validate statistical model against independent replication set"
                  className="w-full text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E6E1EE]">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 text-xs font-medium text-[#625C6C] border border-[#E6E1EE] rounded-md hover:bg-[#FAF9F7] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium bg-[#5E4B8B] text-white rounded-md hover:bg-[#4A3973] cursor-pointer"
                >
                  Create Project
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
