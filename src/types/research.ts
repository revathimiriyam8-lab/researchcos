export type ModuleId =
  | 'dashboard'
  | 'projects'
  | 'library'
  | 'references'
  | 'notes'
  | 'experiments'
  | 'datasets'
  | 'analytics'
  | 'export';

export type ProjectStage =
  | 'Discovery'
  | 'Literature Review'
  | 'Experimental Design'
  | 'Data Collection'
  | 'Analysis'
  | 'Manuscript';

export type ProjectStatus = 'Planning' | 'Active' | 'In Review' | 'Completed';

export interface ProjectMilestone {
  id: string;
  title: string;
  stage: ProjectStage;
  dueDate: string;
  completed: boolean;
  completedAt?: string;
}

export interface ProjectTask {
  id: string;
  title: string;
  assignee: string;
  priority: 'Low' | 'Medium' | 'High';
  dueDate: string;
  completed: boolean;
}

export interface ResearchProject {
  id: string;
  code: string;
  title: string;
  discipline: string;
  lead: string;
  institution: string;
  description: string;
  objectives: string[];
  stage: ProjectStage;
  status: ProjectStatus;
  startDate: string;
  targetDate: string;
  milestones: ProjectMilestone[];
  tasks: ProjectTask[];
  createdAt: string;
  updatedAt: string;
}

export interface LibraryCollection {
  id: string;
  name: string;
  description: string;
  createdAt: string;
}

export type AnnotationKind = 'Finding' | 'Method' | 'Critique' | 'Question';

export interface PaperAnnotation {
  id: string;
  page: string;
  quote: string;
  comment: string;
  kind: AnnotationKind;
  createdAt: string;
}

export type ReadingStatus = 'Unread' | 'Reading' | 'Annotated' | 'Cited';

export interface ResearchPaper {
  id: string;
  title: string;
  authors: string[];
  year: number;
  venue: string;
  doi: string;
  url: string;
  abstract: string;
  keywords: string[];
  tags: string[];
  collectionId: string | null;
  projectId: string | null;
  readingStatus: ReadingStatus;
  pdfFileId?: string;
  pdfFileName?: string;
  pdfSizeBytes?: number;
  notes: string;
  annotations: PaperAnnotation[];
  addedAt: string;
  updatedAt: string;
}

export type ReferenceType =
  | 'article'
  | 'inproceedings'
  | 'book'
  | 'incollection'
  | 'thesis'
  | 'misc';

export type CitationStyle = 'APA' | 'MLA' | 'Chicago' | 'IEEE';

export interface ReferenceEntry {
  id: string;
  citationKey: string;
  entryType: ReferenceType;
  title: string;
  authors: string[];
  year: number;
  journal: string;
  volume: string;
  issue: string;
  pages: string;
  publisher: string;
  doi: string;
  url: string;
  projectId: string | null;
  paperId?: string | null;
  abstract: string;
  tags: string[];
  addedAt: string;
}

export interface NoteFinding {
  id: string;
  text: string;
  createdAt: string;
}

export interface ResearchNote {
  id: string;
  title: string;
  projectId: string | null;
  content: string;
  tags: string[];
  findings: NoteFinding[];
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export type VariableRole = 'Independent' | 'Dependent' | 'Control';

export interface ExperimentVariable {
  id: string;
  name: string;
  role: VariableRole;
  unit: string;
  rangeOrValue: string;
}

export type ObservationOutcome = 'Supported' | 'Partial' | 'Refuted' | 'Inconclusive';

export interface ExperimentObservation {
  id: string;
  runLabel: string;
  recordedAt: string;
  metricName: string;
  metricValue: number;
  metricUnit: string;
  notes: string;
  outcome: ObservationOutcome;
}

export interface ExperimentHistoryEntry {
  id: string;
  timestamp: string;
  summary: string;
}

export type ExperimentStatus = 'Planned' | 'Running' | 'Completed' | 'Inconclusive';

export interface Experiment {
  id: string;
  code: string;
  title: string;
  projectId: string | null;
  status: ExperimentStatus;
  hypothesis: string;
  procedureSteps: string[];
  variables: ExperimentVariable[];
  observations: ExperimentObservation[];
  primaryMetricName: string;
  primaryMetricUnit: string;
  primaryMetricValue: number | null;
  baselineValue: number | null;
  summaryResult: string;
  history: ExperimentHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export type DatasetCellValue = string | number | boolean | null;
export type DatasetRecord = Record<string, DatasetCellValue>;

export interface Dataset {
  id: string;
  name: string;
  projectId: string | null;
  sourceFormat: 'csv' | 'json';
  description: string;
  columns: string[];
  rows: DatasetRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface ColumnStatistics {
  column: string;
  type: 'numeric' | 'categorical';
  count: number;
  missing: number;
  unique: number;
  mean?: number;
  median?: number;
  stdDev?: number;
  variance?: number;
  min?: number;
  q1?: number;
  q3?: number;
  max?: number;
  histogram?: { label: string; count: number }[];
  topValues?: { value: string; count: number }[];
}

export interface ActivityItem {
  id: string;
  timestamp: string;
  module: Exclude<ModuleId, 'dashboard' | 'analytics'>;
  action: string;
  entityTitle: string;
  projectId?: string | null;
}

export interface WorkspaceData {
  version: number;
  updatedAt: string;
  projects: ResearchProject[];
  collections: LibraryCollection[];
  papers: ResearchPaper[];
  references: ReferenceEntry[];
  notes: ResearchNote[];
  experiments: Experiment[];
  datasets: Dataset[];
  activities: ActivityItem[];
}
