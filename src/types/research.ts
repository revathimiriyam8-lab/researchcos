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
