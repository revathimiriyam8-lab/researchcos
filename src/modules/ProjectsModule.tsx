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
