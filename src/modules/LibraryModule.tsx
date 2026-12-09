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
              selectedCollectionId === 'all'
                ? 'bg-[#ECE6F6] text-[#2D2A32] font-semibold'
                : 'text-[#625C6C] hover:bg-[#FAF8FD]'
            }`}
          >
            <span>All Documents</span>
            <span className="font-mono tabular-nums">{workspace.papers.length}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedCollectionId('unfiled');
              setPage(1);
            }}
            className={`w-full flex items-center justify-between px-2.5 py-2 rounded-md transition-colors cursor-pointer ${
              selectedCollectionId === 'unfiled'
                ? 'bg-[#ECE6F6] text-[#2D2A32] font-semibold'
                : 'text-[#625C6C] hover:bg-[#FAF8FD]'
            }`}
          >
            <span>Unfiled</span>
            <span className="font-mono tabular-nums">
              {workspace.papers.filter((p) => !p.collectionId).length}
            </span>
          </button>

          <div className="pt-2 border-t border-[#F2EEF7] space-y-1">
            {workspace.collections.map((col) => {
              const count = workspace.papers.filter((p) => p.collectionId === col.id).length;
              return (
                <div key={col.id} className="group flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCollectionId(col.id);
                      setPage(1);
                    }}
                    className={`flex-1 min-w-0 flex items-center justify-between px-2.5 py-2 rounded-md transition-colors cursor-pointer ${
                      selectedCollectionId === col.id
                        ? 'bg-[#ECE6F6] text-[#2D2A32] font-semibold'
                        : 'text-[#625C6C] hover:bg-[#FAF8FD]'
                    }`}
                  >
                    <span className="truncate">{col.name}</span>
                    <span className="font-mono tabular-nums ml-2">{count}</span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${col.name}`}
                    onClick={() => {
                      onUpdateWorkspace((prev) => ({
                        ...prev,
                        collections: prev.collections.filter((c) => c.id !== col.id),
                        papers: prev.papers.map((p) =>
                          p.collectionId === col.id ? { ...p, collectionId: null } : p
                        ),
                      }));
                      if (selectedCollectionId === col.id) setSelectedCollectionId('all');
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1 text-[#8C8596] hover:text-[#B43B4A] cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>
        </nav>

        <div className="pt-3 border-t border-[#E6E1EE] space-y-2.5">
          <label className="block text-xs font-medium text-[#625C6C]">Filter by Project</label>
          <select
            value={projectFilter}
            onChange={(e) => {
              setProjectFilter(e.target.value);
              setPage(1);
            }}
            className="w-full text-xs bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-2.5 py-2 text-[#2D2A32]"
          >
            <option value="all">All Projects</option>
            {workspace.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} — {p.title}
              </option>
            ))}
          </select>

          <label className="block text-xs font-medium text-[#625C6C]">Reading Status</label>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'All' | ReadingStatus);
              setPage(1);
            }}
            className="w-full text-xs bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-2.5 py-2 text-[#2D2A32]"
          >
            <option value="All">All Statuses</option>
            {READING_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>
      </aside>

      <section className="lg:col-span-5 bg-white flex flex-col">
        <div className="p-4 border-b border-[#E6E1EE] flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#8C8596] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search titles, authors, keywords..."
              className="w-full pl-9 pr-3 py-1.5 text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md focus:outline-none focus:border-[#5E4B8B]"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#5E4B8B] text-white rounded-md hover:bg-[#4A3973] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add / PDF
          </button>
        </div>

        {pagedPapers.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm font-medium text-[#2D2A32]">No papers in this view</p>
            <p className="text-xs text-[#625C6C] mt-1 mb-4">
              Import a PDF document or enter bibliographic metadata to build your library.
            </p>
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="px-4 py-2 text-xs font-medium bg-[#5E4B8B] text-white rounded-md hover:bg-[#4A3973] cursor-pointer"
            >
              Add Research Paper
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[#E6E1EE]">
            {pagedPapers.map((paper) => {
              const isSelected = paper.id === selectedPaper?.id;
              return (
                <button
                  key={paper.id}
                  type="button"
                  onClick={() => {
                    setSelectedPaperId(paper.id);
                    setShowPdfViewer(false);
                  }}
                  className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                    isSelected ? 'bg-[#F5F2FA]' : 'hover:bg-[#FAF8FD]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-[#625C6C]">
                    <span className="truncate">
                      {paper.authors.slice(0, 2).join(', ')}
                      {paper.authors.length > 2 ? ' et al.' : ''} ·{' '}
                      <span className="font-mono tabular-nums">{paper.year}</span>
                    </span>
                    <span className="text-[#5E4B8B] font-medium whitespace-nowrap shrink-0">
                      {paper.readingStatus}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-[#2D2A32] mt-1 leading-snug line-clamp-2">
                    {paper.title}
                  </h3>
                  <div className="mt-1.5 text-xs text-[#8C8596] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span>{paper.venue || 'Manuscript'}</span>
                    {paper.pdfFileId && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[#5E4B8B]">PDF attached</span>
                      </>
                    )}
                    {paper.annotations.length > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {paper.annotations.length} note{paper.annotations.length === 1 ? '' : 's'}
                        </span>
                      </>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        <div className="px-4 py-3 border-t border-[#E6E1EE] flex items-center justify-between text-xs text-[#625C6C]">
          <span className="font-mono tabular-nums">
            Showing {pagedPapers.length} of {filteredPapers.length}
          </span>
          <div className="flex items-center gap-2">
            <select
              aria-label="Documents per page"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="bg-[#FAF9F7] border border-[#E6E1EE] rounded px-1.5 py-0.5 text-xs"
            >
              <option value={25}>25 / page</option>
              <option value={50}>50 / page</option>
              <option value={100}>100 / page</option>
            </select>
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-2 py-0.5 border border-[#E6E1EE] rounded disabled:opacity-40 cursor-pointer"
            >
              Prev
            </button>
            <span className="font-mono tabular-nums">
              {Math.min(page, totalPages)}/{totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-2 py-0.5 border border-[#E6E1EE] rounded disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      </section>

      <section className="lg:col-span-4 bg-white p-5 space-y-5">
        {!selectedPaper ? (
          <p className="text-xs text-[#8C8596] text-center py-12">
            Select a document from the library to inspect metadata, reading notes, and annotations.
          </p>
        ) : (
          <>
            <div className="space-y-2 pb-4 border-b border-[#E6E1EE]">
              <div className="flex items-center justify-between gap-2 text-xs text-[#625C6C]">
                <span className="font-mono">{selectedPaper.year} · {selectedPaper.venue || 'Unassigned Venue'}</span>
                <button
                  type="button"
                  aria-label="Delete paper"
                  onClick={() => {
                    onUpdateWorkspace(
                      (prev) => ({ ...prev, papers: prev.papers.filter((p) => p.id !== selectedPaper.id) }),
                      { module: 'library', action: 'Removed paper', entityTitle: selectedPaper.title }
                    );
                    setSelectedPaperId(null);
                  }}
                  className="text-[#8C8596] hover:text-[#B43B4A] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <h2 className="text-base font-semibold text-[#2D2A32] leading-snug">{selectedPaper.title}</h2>
              <p className="text-xs text-[#625C6C]">{selectedPaper.authors.join('; ')}</p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => handleSendToReferences(selectedPaper)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#5E4B8B] hover:text-[#382A58] cursor-pointer"
                >
                  <BookMarked className="w-3.5 h-3.5" />
                  Send to References
                </button>
                {safePaperUrl && (
                  <a
                    href={safePaperUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-[#625C6C] hover:text-[#2D2A32]"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Source URL
                  </a>
                )}
                {selectedPaper.pdfFileId && (
                  <button
                    type="button"
                    onClick={() => setShowPdfViewer((v) => !v)}
                    className="text-xs font-medium text-[#2E6F52] hover:underline cursor-pointer"
                  >
                    {showPdfViewer ? 'Hide PDF Preview' : `Preview PDF (${formatBytes(selectedPaper.pdfSizeBytes)})`}
                  </button>
                )}
              </div>

              {refNotice && (
                <div className="text-xs text-[#2E6F52] bg-[#F1F8F4] border border-[#CBE4D6] rounded-md px-3 py-1.5 mt-2">
                  {refNotice}
                </div>
              )}
            </div>

            {showPdfViewer && selectedPaper.pdfFileId && (
              <div className="border border-[#E6E1EE] rounded-md overflow-hidden">
                <iframe
                  title={`PDF preview: ${selectedPaper.title}`}
                  src={`/api/uploads/${selectedPaper.pdfFileId}`}
                  className="w-full h-80 bg-[#FAF9F7]"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[#625C6C] mb-1">Reading Status</label>
                <select
                  value={selectedPaper.readingStatus}
                  onChange={(e) =>
                    mutatePaper(selectedPaper.id, (p) => ({
                      ...p,
                      readingStatus: e.target.value as ReadingStatus,
                    }))
                  }
                  className="w-full bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-2.5 py-1.5 text-[#2D2A32]"
                >
                  {READING_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[#625C6C] mb-1">Collection</label>
                <select
                  value={selectedPaper.collectionId || ''}
                  onChange={(e) =>
                    mutatePaper(selectedPaper.id, (p) => ({
                      ...p,
                      collectionId: e.target.value || null,
                    }))
                  }
                  className="w-full bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-2.5 py-1.5 text-[#2D2A32]"
                >
                  <option value="">Unfiled</option>
                  {workspace.collections.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-[#625C6C] mb-1">Linked Project</label>
                <select
                  value={selectedPaper.projectId || ''}
                  onChange={(e) =>
                    mutatePaper(selectedPaper.id, (p) => ({
                      ...p,
                      projectId: e.target.value || null,
                    }))
                  }
                  className="w-full bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-2.5 py-1.5 text-[#2D2A32]"
                >
                  <option value="">Not linked</option>
                  {workspace.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {selectedPaper.abstract && (
              <div>
                <h3 className="text-xs font-semibold text-[#625C6C] mb-1">Abstract</h3>
                <p className="text-xs text-[#2D2A32] leading-relaxed">{selectedPaper.abstract}</p>
              </div>
            )}

            <div className="text-xs text-[#625C6C] space-y-1">
              {selectedPaper.doi && (
                <div>
                  DOI: <span className="font-mono text-[#2D2A32]">{selectedPaper.doi}</span>
                </div>
              )}
              {selectedPaper.keywords.length > 0 && (
                <div>Keywords: {selectedPaper.keywords.join(' · ')}</div>
              )}
              {selectedPaper.tags.length > 0 && (
                <div>Tags: {selectedPaper.tags.join(' · ')}</div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#625C6C] mb-1">Summary Notes</label>
              <textarea
                rows={3}
                value={selectedPaper.notes}
                onChange={(e) =>
                  mutatePaper(selectedPaper.id, (p) => ({ ...p, notes: e.target.value }))
                }
                placeholder="Synthesize methodological strengths, limitations, or relevance..."
                className="w-full text-xs bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2 text-[#2D2A32] focus:outline-none focus:border-[#5E4B8B]"
              />
            </div>

            <div className="pt-3 border-t border-[#E6E1EE] space-y-3">
              <h3 className="text-xs font-semibold text-[#2D2A32]">
                Annotations ({selectedPaper.annotations.length})
              </h3>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!annComment.trim()) return;
                  mutatePaper(
                    selectedPaper.id,
                    (p) => ({
                      ...p,
                      annotations: [
                        {
                          id: uid('ann'),
                          page: annPage.trim() || 'General',
                          kind: annKind,
                          quote: annQuote.trim(),
                          comment: annComment.trim(),
                          createdAt: new Date().toISOString(),
                        },
                        ...p.annotations,
                      ],
                    }),
                    'Added page annotation'
                  );
                  setAnnPage('');
                  setAnnQuote('');
                  setAnnComment('');
                }}
                className="space-y-2"
              >
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={annPage}
                    onChange={(e) => setAnnPage(e.target.value)}
                    placeholder="Page (e.g., p. 14)"
                    className="text-xs bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-2.5 py-1.5"
                  />
                  <select
                    value={annKind}
                    onChange={(e) => setAnnKind(e.target.value as AnnotationKind)}
                    className="text-xs bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-2.5 py-1.5"
                  >
                    <option value="Finding">Finding</option>
                    <option value="Method">Method</option>
                    <option value="Critique">Critique</option>
                    <option value="Question">Question</option>
                  </select>
                </div>
                <input
                  type="text"
                  value={annQuote}
                  onChange={(e) => setAnnQuote(e.target.value)}
                  placeholder="Optional quoted excerpt..."
                  className="w-full text-xs bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-2.5 py-1.5"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={annComment}
                    onChange={(e) => setAnnComment(e.target.value)}
                    placeholder="Annotation commentary..."
                    className="flex-1 text-xs bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-2.5 py-1.5"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 text-xs font-medium bg-[#5E4B8B] text-white rounded-md hover:bg-[#4A3973] whitespace-nowrap cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              </form>

              {selectedPaper.annotations.length > 0 && (
                <div className="divide-y divide-[#F2EEF7]">
                  {selectedPaper.annotations.map((ann) => (
                    <div key={ann.id} className="py-2.5 space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-[#625C6C]">
                        <span>
                          <span className="font-medium text-[#5E4B8B]">{ann.kind}</span> ·{' '}
                          <span className="font-mono">{ann.page}</span> · {formatShortDate(ann.createdAt)}
                        </span>
                        <button
                          type="button"
                          aria-label="Remove annotation"
                          onClick={() =>
                            mutatePaper(selectedPaper.id, (p) => ({
                              ...p,
                              annotations: p.annotations.filter((a) => a.id !== ann.id),
                            }))
                          }
                          className="text-[#8C8596] hover:text-[#B43B4A] cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                      {ann.quote && (
                        <p className="text-xs italic text-[#625C6C] bg-[#FAF9F7] px-2.5 py-1.5 rounded">
                          &ldquo;{ann.quote}&rdquo;
                        </p>
                      )}
                      <p className="text-xs text-[#2D2A32] leading-relaxed">{ann.comment}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </section>

      {showAddModal && (
        <div
          className="fixed inset-0 z-50 bg-[#2D2A32]/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Add Paper or Import PDF"
        >
          <div className="bg-white border border-[#E6E1EE] rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between pb-4 border-b border-[#E6E1EE]">
              <h2 className="font-editorial text-xl font-semibold text-[#2D2A32]">
                Add Paper or Import PDF
              </h2>
              <button
                type="button"
                onClick={() => {
                  setShowAddModal(false);
                  setFormError(null);
                }}
                className="text-[#8C8596] hover:text-[#2D2A32] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreatePaper} className="mt-4 space-y-4">
              {formError && (
                <div className="text-xs text-[#B43B4A] bg-[#FDF2F4] border border-[#F1C9CF] rounded-md px-3 py-2">
                  {formError}
                </div>
              )}

              <div className="border border-dashed border-[#C5B8DF] bg-[#FAF8FD] rounded-md p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <FileUp className="w-5 h-5 text-[#5E4B8B] shrink-0" />
                  <div>
                    <div className="text-xs font-medium text-[#2D2A32]">
                      {uploadedPdf
                        ? `Attached: ${uploadedPdf.pdfFileName} (${formatBytes(uploadedPdf.pdfSizeBytes)})`
                        : 'Optional: Import PDF manuscript (up to 15 MB)'}
                    </div>
                    <div className="text-[11px] text-[#625C6C]">
                      Stored locally on server for inline preview and archiving.
                    </div>
                  </div>
                </div>
                <label className="px-3 py-1.5 text-xs font-medium bg-white border border-[#E6E1EE] text-[#2D2A32] rounded-md hover:border-[#5E4B8B] cursor-pointer whitespace-nowrap">
                  {pdfUploading ? 'Uploading...' : 'Select PDF'}
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    className="hidden"
                    onChange={(e) => handlePdfSelect(e.target.files?.[0] || null)}
                  />
                </label>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#625C6C] mb-1">Paper Title *</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2 focus:outline-none focus:border-[#5E4B8B]"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-[#625C6C] mb-1">
                    Authors (semicolon-separated)
                  </label>
                  <input
                    type="text"
                    value={authorsText}
                    onChange={(e) => setAuthorsText(e.target.value)}
                    placeholder="Smith, J. A.; Chen, L."
                    className="w-full text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#625C6C] mb-1">Year *</label>
                  <input
                    type="number"
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                    className="w-full text-sm font-mono bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#625C6C] mb-1">Journal / Venue</label>
                  <input
                    type="text"
                    value={venue}
                    onChange={(e) => setVenue(e.target.value)}
                    placeholder="Nature Neuroscience"
                    className="w-full text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#625C6C] mb-1">DOI</label>
                  <input
                    type="text"
                    value={doi}
                    onChange={(e) => setDoi(e.target.value)}
                    placeholder="10.1038/..."
                    className="w-full text-sm font-mono bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#625C6C] mb-1">URL</label>
                  <input
                    type="url"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://doi.org/..."
                    className="w-full text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#625C6C] mb-1">Collection</label>
                  <select
                    value={collectionId}
                    onChange={(e) => setCollectionId(e.target.value)}
                    className="w-full text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                  >
                    <option value="">Unfiled</option>
                    {workspace.collections.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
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
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#625C6C] mb-1">
                    Keywords (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={keywordsText}
                    onChange={(e) => setKeywordsText(e.target.value)}
                    className="w-full text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#625C6C] mb-1">
                    Tags (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={tagsText}
                    onChange={(e) => setTagsText(e.target.value)}
                    className="w-full text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#625C6C] mb-1">Abstract</label>
                <textarea
                  rows={3}
                  value={abstractText}
                  onChange={(e) => setAbstractText(e.target.value)}
                  className="w-full text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E6E1EE]">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-xs font-medium text-[#625C6C] border border-[#E6E1EE] rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={pdfUploading}
                  className="px-4 py-2 text-xs font-medium bg-[#5E4B8B] text-white rounded-md hover:bg-[#4A3973] disabled:opacity-50 cursor-pointer"
                >
                  Save to Library
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
