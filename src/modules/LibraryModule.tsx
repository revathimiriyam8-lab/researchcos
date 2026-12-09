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
    if (!Number.isFinite(parsedYear) || parsedYear < 1800 || parsedYear > 2100) {
      setFormError('Enter a valid publication year (1800–2100).');
      return;
    }

    const now = new Date().toISOString();
    const paper: ResearchPaper = {
      id: uid('pap'),
      title: title.trim(),
      authors: authorsText
        .split(/[;\n]/)
        .map((a) => a.trim())
        .filter(Boolean),
      year: parsedYear,
      venue: venue.trim(),
      doi: doi.trim(),
      url: url.trim(),
      abstract: abstractText.trim(),
      keywords: keywordsText
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean),
      tags: tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      collectionId: collectionId || null,
      projectId: projectId || null,
      readingStatus: 'Unread',
      pdfFileId: uploadedPdf?.pdfFileId,
      pdfFileName: uploadedPdf?.pdfFileName,
      pdfSizeBytes: uploadedPdf?.pdfSizeBytes,
      notes: '',
      annotations: [],
      addedAt: now,
      updatedAt: now,
    };

    if (paper.authors.length === 0) paper.authors = ['Unknown Author'];

    onUpdateWorkspace(
      (prev) => ({ ...prev, papers: [paper, ...prev.papers] }),
      {
        module: 'library',
        action: uploadedPdf ? 'Imported PDF paper' : 'Added research paper',
        entityTitle: paper.title,
        projectId: paper.projectId,
      }
    );

    setSelectedPaperId(paper.id);
    setShowAddModal(false);
    setTitle('');
    setAuthorsText('');
    setVenue('');
    setDoi('');
    setUrl('');
    setAbstractText('');
    setKeywordsText('');
    setTagsText('');
    setUploadedPdf(null);
    setFormError(null);
  };

  const mutatePaper = (paperId: string, fn: (p: ResearchPaper) => ResearchPaper, action?: string) => {
    const target = workspace.papers.find((p) => p.id === paperId);
    onUpdateWorkspace(
      (prev) => ({
        ...prev,
        papers: prev.papers.map((p) =>
          p.id === paperId ? { ...fn(p), updatedAt: new Date().toISOString() } : p
        ),
      }),
      action && target
        ? { module: 'library', action, entityTitle: target.title, projectId: target.projectId }
        : undefined
    );
  };

  const handleSendToReferences = (paper: ResearchPaper) => {
    const exists = workspace.references.some(
      (r) => r.paperId === paper.id || (paper.doi && r.doi === paper.doi)
    );
    if (exists) {
      setRefNotice('This paper is already connected in the Reference Manager.');
      window.setTimeout(() => setRefNotice(null), 3000);
      return;
    }

    const refEntry = {
      id: uid('ref'),
      citationKey: generateCitationKey(paper.authors, paper.year, paper.title),
      entryType: 'article' as const,
      title: paper.title,
      authors: paper.authors,
      year: paper.year,
      journal: paper.venue,
      volume: '',
      issue: '',
      pages: '',
      publisher: '',
      doi: paper.doi,
      url: paper.url,
      projectId: paper.projectId,
      paperId: paper.id,
      abstract: paper.abstract,
      tags: paper.tags,
      addedAt: new Date().toISOString(),
    };

    onUpdateWorkspace(
      (prev) => ({ ...prev, references: [refEntry, ...prev.references] }),
      {
        module: 'references',
        action: 'Created reference from paper',
        entityTitle: refEntry.citationKey,
        projectId: paper.projectId,
      }
    );

    setRefNotice(`Added citation key "${refEntry.citationKey}" to Reference Manager.`);
    window.setTimeout(() => setRefNotice(null), 3500);
  };

  const safePaperUrl = selectedPaper ? safeHttpUrl(selectedPaper.url) : null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 w-full divide-y lg:divide-y-0 lg:divide-x divide-[#E6E1EE] bg-white min-h-[calc(100vh-145px)] items-stretch">
      <aside className="lg:col-span-3 bg-white p-4 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-[#625C6C] tracking-wide">Collections</h2>
          <button
            type="button"
            onClick={() => setShowAddCollection((v) => !v)}
            className="text-xs text-[#5E4B8B] hover:text-[#382A58] inline-flex items-center gap-1 cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            New
          </button>
        </div>

        {showAddCollection && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newCollectionName.trim()) return;
              const col = {
                id: uid('col'),
                name: newCollectionName.trim(),
                description: '',
                createdAt: new Date().toISOString(),
              };
              onUpdateWorkspace(
                (prev) => ({ ...prev, collections: [...prev.collections, col] }),
                { module: 'library', action: 'Created collection', entityTitle: col.name }
              );
              setNewCollectionName('');
              setShowAddCollection(false);
            }}
            className="flex gap-1.5"
          >
            <input
              type="text"
              value={newCollectionName}
              onChange={(e) => setNewCollectionName(e.target.value)}
              placeholder="Collection name"
              className="flex-1 min-w-0 text-xs bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-2.5 py-1.5 focus:outline-none focus:border-[#5E4B8B]"
            />
            <button
              type="submit"
              className="px-2.5 py-1.5 text-xs bg-[#5E4B8B] text-white rounded-md hover:bg-[#4A3973] cursor-pointer"
            >
              Add
            </button>
          </form>
        )}

        <nav className="space-y-1 text-xs">
          <button
            type="button"
            onClick={() => {
              setSelectedCollectionId('all');
              setPage(1);
            }}
            className={`w-full flex items-center justify-between px-2.5 py-2 rounded-md transition-colors cursor-pointer ${
