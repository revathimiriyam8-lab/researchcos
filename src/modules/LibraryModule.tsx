import { useEffect, useMemo, useState } from 'react';
import {
  BookMarked,
  ExternalLink,
  FileUp,
  FolderPlus,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ActivityItem,
  AnnotationKind,
  ReadingStatus,
  ResearchPaper,
  WorkspaceData,
} from '../types/research.ts';
import { generateCitationKey, safeHttpUrl } from '../utils/citations.ts';
import { formatBytes, formatShortDate, uid } from '../utils/workspaceHelpers.ts';

const READING_STATUSES: ReadingStatus[] = ['Unread', 'Reading', 'Annotated', 'Cited'];

interface LibraryModuleProps {
  workspace: WorkspaceData;
  initialPaperId?: string;
  openCreateTrigger?: number;
  onUpdateWorkspace: (
    updater: (prev: WorkspaceData) => WorkspaceData,
    activity?: Omit<ActivityItem, 'id' | 'timestamp'>
  ) => void;
}

export function LibraryModule({
  workspace,
  initialPaperId,
  openCreateTrigger,
  onUpdateWorkspace,
}: LibraryModuleProps) {
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'All' | ReadingStatus>('All');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [pageSize, setPageSize] = useState(25);
  const [page, setPage] = useState(1);

  const [selectedPaperId, setSelectedPaperId] = useState<string | null>(
    initialPaperId || workspace.papers[0]?.id || null
  );
  const [showPdfViewer, setShowPdfViewer] = useState(false);

  const [newCollectionName, setNewCollectionName] = useState('');
  const [showAddCollection, setShowAddCollection] = useState(false);

  const [showAddModal, setShowAddModal] = useState(false);
  const [title, setTitle] = useState('');
  const [authorsText, setAuthorsText] = useState('');
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [venue, setVenue] = useState('');
  const [doi, setDoi] = useState('');
  const [url, setUrl] = useState('');
  const [abstractText, setAbstractText] = useState('');
  const [keywordsText, setKeywordsText] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [collectionId, setCollectionId] = useState<string>('');
  const [projectId, setProjectId] = useState<string>('');
  const [pdfUploading, setPdfUploading] = useState(false);
  const [uploadedPdf, setUploadedPdf] = useState<{
    pdfFileId: string;
    pdfFileName: string;
    pdfSizeBytes: number;
  } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [annPage, setAnnPage] = useState('');
  const [annKind, setAnnKind] = useState<AnnotationKind>('Finding');
  const [annQuote, setAnnQuote] = useState('');
  const [annComment, setAnnComment] = useState('');
  const [refNotice, setRefNotice] = useState<string | null>(null);

  useEffect(() => {
    if (initialPaperId) {
      setSelectedPaperId(initialPaperId);
    }
  }, [initialPaperId]);

  useEffect(() => {
    if (openCreateTrigger && openCreateTrigger > 0) {
      setShowAddModal(true);
    }
  }, [openCreateTrigger]);

  const filteredPapers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workspace.papers.filter((p) => {
      if (selectedCollectionId === 'unfiled' && p.collectionId !== null) return false;
      if (selectedCollectionId !== 'all' && selectedCollectionId !== 'unfiled' && p.collectionId !== selectedCollectionId) {
        return false;
      }
      if (statusFilter !== 'All' && p.readingStatus !== statusFilter) return false;
      if (projectFilter !== 'all' && p.projectId !== projectFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.authors.some((a) => a.toLowerCase().includes(q)) ||
        p.keywords.some((k) => k.toLowerCase().includes(q)) ||
        p.tags.some((t) => t.toLowerCase().includes(q)) ||
        p.venue.toLowerCase().includes(q) ||
        p.abstract.toLowerCase().includes(q)
      );
    });
  }, [workspace.papers, selectedCollectionId, statusFilter, projectFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredPapers.length / pageSize));
  const pagedPapers = useMemo(() => {
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * pageSize;
    return filteredPapers.slice(start, start + pageSize);
  }, [filteredPapers, page, pageSize, totalPages]);

  const selectedPaper = useMemo(
    () => workspace.papers.find((p) => p.id === selectedPaperId) || null,
    [workspace.papers, selectedPaperId]
  );

  const handlePdfSelect = async (file: File | null) => {
    if (!file) return;
    setFormError(null);
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setFormError('Please select a valid PDF document (.pdf).');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setFormError('PDF size exceeds the 15 MB limit.');
      return;
    }

    setPdfUploading(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read PDF file'));
        reader.readAsDataURL(file);
      });

      const res = await fetch('/api/uploads/pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName: file.name, base64Data: base64 }),
      });
      const data = (await res.json()) as {
        pdfFileId?: string;
        pdfFileName?: string;
        pdfSizeBytes?: number;
        error?: string;
      };
      if (!res.ok || !data.pdfFileId) {
        throw new Error(data.error || 'PDF upload failed.');
      }

      setUploadedPdf({
        pdfFileId: data.pdfFileId,
        pdfFileName: data.pdfFileName || file.name,
        pdfSizeBytes: data.pdfSizeBytes || file.size,
      });

      if (!title.trim()) {
        setTitle(file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' '));
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to upload PDF file.');
    } finally {
      setPdfUploading(false);
    }
  };

  const handleCreatePaper = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Paper title is required.');
      return;
    }
    const parsedYear = Number.parseInt(year, 10);
