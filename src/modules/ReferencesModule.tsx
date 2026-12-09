import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  ActivityItem,
  CitationStyle,
  ReferenceEntry,
  ReferenceType,
  WorkspaceData,
} from '../types/research.ts';
import {
  exportToBibTeX,
  exportToRIS,
  formatCitation,
  generateCitationKey,
  parseBibTeX,
  parseRIS,
} from '../utils/citations.ts';
import { downloadTextFile, uid } from '../utils/workspaceHelpers.ts';

const CITATION_STYLES: CitationStyle[] = ['APA', 'MLA', 'Chicago', 'IEEE'];

interface ReferencesModuleProps {
  workspace: WorkspaceData;
  openCreateTrigger?: number;
  onUpdateWorkspace: (
    updater: (prev: WorkspaceData) => WorkspaceData,
    activity?: Omit<ActivityItem, 'id' | 'timestamp'>
  ) => void;
}

export function ReferencesModule({
  workspace,
  openCreateTrigger,
  onUpdateWorkspace,
}: ReferencesModuleProps) {
  const [style, setStyle] = useState<CitationStyle>('APA');
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showBibPreview, setShowBibPreview] = useState(false);

  const [showAddModal, setShowAddModal] = useState(false);
  const [entryType, setEntryType] = useState<ReferenceType>('article');
  const [title, setTitle] = useState('');
  const [authors, setAuthors] = useState('');
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [journal, setJournal] = useState('');
  const [volume, setVolume] = useState('');
  const [issue, setIssue] = useState('');
  const [pages, setPages] = useState('');
  const [publisher, setPublisher] = useState('');
  const [doi, setDoi] = useState('');
  const [url, setUrl] = useState('');
  const [projectId, setProjectId] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const [showImportModal, setShowImportModal] = useState(false);
  const [importFormat, setImportFormat] = useState<'bibtex' | 'ris'>('bibtex');
  const [importText, setImportText] = useState('');
  const [importProjectId, setImportProjectId] = useState('');
  const [importError, setImportError] = useState<string | null>(null);

  useEffect(() => {
    if (openCreateTrigger && openCreateTrigger > 0) {
      setShowAddModal(true);
    }
  }, [openCreateTrigger]);

  const filteredRefs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workspace.references.filter((r) => {
      if (projectFilter !== 'all' && r.projectId !== projectFilter) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.citationKey.toLowerCase().includes(q) ||
        r.authors.some((a) => a.toLowerCase().includes(q)) ||
        r.journal.toLowerCase().includes(q) ||
        r.doi.toLowerCase().includes(q)
      );
    });
  }, [workspace.references, search, projectFilter]);

  const bibTargets = useMemo(() => {
    if (selectedIds.length > 0) {
      return filteredRefs.filter((r) => selectedIds.includes(r.id));
    }
    return filteredRefs;
  }, [filteredRefs, selectedIds]);

  const copyText = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleAddReference = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Publication title is required.');
      return;
    }
    const parsedYear = Number.parseInt(year, 10);
    if (!Number.isFinite(parsedYear) || parsedYear < 1700 || parsedYear > 2100) {
      setFormError('Enter a valid publication year.');
      return;
    }
    const authorList = authors
      .split(/[;\n]/)
      .map((a) => a.trim())
      .filter(Boolean);
    const finalAuthors = authorList.length > 0 ? authorList : ['Unknown Author'];

    const entry: ReferenceEntry = {
      id: uid('ref'),
      citationKey: generateCitationKey(finalAuthors, parsedYear, title.trim()),
      entryType,
      title: title.trim(),
      authors: finalAuthors,
      year: parsedYear,
      journal: journal.trim(),
      volume: volume.trim(),
      issue: issue.trim(),
      pages: pages.trim(),
      publisher: publisher.trim(),
      doi: doi.trim(),
      url: url.trim(),
      projectId: projectId || null,
      abstract: '',
      tags: [],
      addedAt: new Date().toISOString(),
    };

    onUpdateWorkspace(
      (prev) => ({ ...prev, references: [entry, ...prev.references] }),
      {
        module: 'references',
        action: 'Added reference citation',
        entityTitle: entry.citationKey,
        projectId: entry.projectId,
      }
    );

    setShowAddModal(false);
    setTitle('');
    setAuthors('');
    setJournal('');
    setVolume('');
    setIssue('');
    setPages('');
    setPublisher('');
    setDoi('');
    setUrl('');
    setFormError(null);
  };

  const handleImportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!importText.trim()) {
      setImportError('Paste or upload BibTeX/RIS content before importing.');
      return;
    }
    const parsed =
      importFormat === 'bibtex'
        ? parseBibTeX(importText, importProjectId || null)
        : parseRIS(importText, importProjectId || null);

    if (parsed.length === 0) {
      setImportError(
        importFormat === 'bibtex'
          ? 'No valid BibTeX entries found. Ensure entries use @article{key, title = {...}, ...}.'
          : 'No valid RIS records found. Ensure entries include TY  -, TI  -, and ER  - lines.'
      );
      return;
    }

    onUpdateWorkspace(
      (prev) => ({ ...prev, references: [...parsed, ...prev.references] }),
      {
        module: 'references',
        action: `Imported ${parsed.length} ${importFormat.toUpperCase()} reference${parsed.length === 1 ? '' : 's'}`,
        entityTitle: parsed[0].citationKey,
        projectId: importProjectId || null,
      }
    );

    setShowImportModal(false);
    setImportText('');
    setImportError(null);
  };

  const bibliographyText = useMemo(
    () => bibTargets.map((r, idx) => formatCitation(r, style, idx + 1)).join('\n\n'),
    [bibTargets, style]
  );

  return (
    <div className="w-full bg-white divide-y divide-[#E6E1EE]">
      <div className="px-5 py-3.5 bg-white flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-[#8C8596] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, author, citation key, or DOI..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md focus:outline-none focus:border-[#5E4B8B]"
            />
          </div>

          <select
            aria-label="Filter references by project"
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

          <div className="inline-flex items-center gap-1 p-1 bg-[#F5F2FA] border border-[#E6E1EE] rounded-lg">
            {CITATION_STYLES.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStyle(st)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  style === st ? 'bg-white text-[#2D2A32] shadow-xs' : 'text-[#625C6C] hover:text-[#2D2A32]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowImportModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-[#E6E1EE] text-[#2D2A32] rounded-md hover:border-[#5E4B8B] whitespace-nowrap cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Import BibTeX / RIS
          </button>
          <button
            type="button"
            onClick={() => downloadTextFile('researchos-references.bib', exportToBibTeX(bibTargets))}
            disabled={bibTargets.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-[#E6E1EE] text-[#2D2A32] rounded-md hover:border-[#5E4B8B] disabled:opacity-40 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            .bib
          </button>
          <button
            type="button"
            onClick={() => downloadTextFile('researchos-references.ris', exportToRIS(bibTargets))}
            disabled={bibTargets.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-[#E6E1EE] text-[#2D2A32] rounded-md hover:border-[#5E4B8B] disabled:opacity-40 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            .ris
          </button>
          <button
            type="button"
            onClick={() => setShowBibPreview((v) => !v)}
            className="px-3 py-2 text-xs font-medium bg-[#ECE6F6] text-[#382A58] rounded-md hover:bg-[#DED5EE] whitespace-nowrap cursor-pointer"
          >
            {showBibPreview ? 'Hide Bibliography' : `Generate Bibliography (${bibTargets.length})`}
          </button>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#5E4B8B] text-white rounded-md hover:bg-[#4A3973] whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Citation
          </button>
        </div>
      </div>

      {showBibPreview && (
        <section className="bg-[#FAF9F7] p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#2D2A32]">
                Formatted Bibliography ({style} · {bibTargets.length} entries)
              </h2>
              <p className="text-xs text-[#625C6C]">
                {selectedIds.length > 0
                  ? 'Generated from checked entries.'
                  : 'Generated from all visible references.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => copyText(bibliographyText, 'full-bib')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-[#E6E1EE] rounded-md hover:border-[#5E4B8B] cursor-pointer"
              >
                {copiedId === 'full-bib' ? <Check className="w-3.5 h-3.5 text-[#2E6F52]" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedId === 'full-bib' ? 'Copied' : 'Copy All'}
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(`bibliography-${style.toLowerCase()}.txt`, bibliographyText)
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#5E4B8B] text-white rounded-md hover:bg-[#4A3973] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download .txt
              </button>
            </div>
          </div>

          <div className="bg-[#FAF9F7] border border-[#E6E1EE] rounded-md p-4 space-y-3 text-sm leading-relaxed text-[#2D2A32]">
            {bibTargets.length === 0 ? (
              <p className="text-xs text-[#8C8596]">No references available to format.</p>
            ) : (
              bibTargets.map((ref, idx) => (
                <p key={ref.id} className="pl-6 -indent-6">
                  {formatCitation(ref, style, idx + 1)}
                </p>
              ))
            )}
          </div>
        </section>
      )}

      <section className="bg-white overflow-hidden">
        {filteredRefs.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-[#2D2A32]">No references found</p>
            <p className="text-xs text-[#625C6C] mt-1 mb-4">
              Add citations manually, import BibTeX/RIS files, or send papers directly from your Library.
            </p>
            <button
              type="button"
              onClick={() => setShowImportModal(true)}
              className="px-4 py-2 text-xs font-medium bg-[#5E4B8B] text-white rounded-md hover:bg-[#4A3973] cursor-pointer"
            >
              Import BibTeX or RIS
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[#E6E1EE]">
            {filteredRefs.map((ref, idx) => {
              const formatted = formatCitation(ref, style, idx + 1);
              const checked = selectedIds.includes(ref.id);
              return (
                <div
                  key={ref.id}
                  className="p-4 hover:bg-[#FAF8FD] transition-colors flex items-start gap-3"
                >
                  <input
                    type="checkbox"
                    aria-label={`Select ${ref.citationKey}`}
                    checked={checked}
                    onChange={(e) => {
                      setSelectedIds((prev) =>
                        e.target.checked ? [...prev, ref.id] : prev.filter((id) => id !== ref.id)
                      );
                    }}
                    className="mt-1 accent-[#5E4B8B] cursor-pointer"
                  />

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#625C6C]">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-semibold text-[#5E4B8B]">@{ref.citationKey}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{ref.entryType}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{ref.year}</span>
                        {ref.doi && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-[#8C8596]">{ref.doi}</span>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <select
                          aria-label={`Project link for ${ref.citationKey}`}
                          value={ref.projectId || ''}
                          onChange={(e) =>
                            onUpdateWorkspace((prev) => ({
                              ...prev,
                              references: prev.references.map((item) =>
                                item.id === ref.id
                                  ? { ...item, projectId: e.target.value || null }
                                  : item
                              ),
                            }))
                          }
                          className="text-[11px] bg-[#FAF9F7] border border-[#E6E1EE] rounded px-2 py-0.5 text-[#2D2A32]"
                        >
                          <option value="">Unlinked</option>
                          {workspace.projects.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.code}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() => copyText(formatted, ref.id)}
                          className="inline-flex items-center gap-1 text-xs text-[#5E4B8B] hover:text-[#382A58] cursor-pointer"
                        >
                          {copiedId === ref.id ? (
                            <Check className="w-3.5 h-3.5 text-[#2E6F52]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          {copiedId === ref.id ? 'Copied' : `Copy ${style}`}
                        </button>

                        <button
                          type="button"
                          aria-label={`Delete ${ref.citationKey}`}
                          onClick={() =>
                            onUpdateWorkspace(
                              (prev) => ({
                                ...prev,
                                references: prev.references.filter((item) => item.id !== ref.id),
                              }),
                              {
                                module: 'references',
                                action: 'Deleted reference',
                                entityTitle: ref.citationKey,
                              }
                            )
                          }
                          className="text-[#8C8596] hover:text-[#B43B4A] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <p className="text-sm text-[#2D2A32] leading-relaxed">{formatted}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {showAddModal && (
        <div
          className="fixed inset-0 z-50 bg-[#2D2A32]/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="New Citation"
        >
          <div className="bg-white border border-[#E6E1EE] rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between pb-4 border-b border-[#E6E1EE]">
              <h2 className="font-editorial text-xl font-semibold text-[#2D2A32]">Add Reference Entry</h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="text-[#8C8596] hover:text-[#2D2A32] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddReference} className="mt-4 space-y-4">
              {formError && (
                <div className="text-xs text-[#B43B4A] bg-[#FDF2F4] border border-[#F1C9CF] rounded-md px-3 py-2">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#625C6C] mb-1">Entry Type</label>
                  <select
                    value={entryType}
                    onChange={(e) => setEntryType(e.target.value as ReferenceType)}
                    className="w-full text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                  >
                    <option value="article">Journal Article</option>
                    <option value="inproceedings">Conference Paper</option>
                    <option value="book">Book</option>
                    <option value="incollection">Book Chapter</option>
                    <option value="thesis">Thesis / Dissertation</option>
                    <option value="misc">Preprint / Report</option>
                  </select>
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
                <div>
                  <label className="block text-xs font-medium text-[#625C6C] mb-1">Project</label>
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

              <div>
                <label className="block text-xs font-medium text-[#625C6C] mb-1">Title *</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#625C6C] mb-1">
                  Authors (semicolon-separated, e.g. Last, F. M.; Second, A.)
                </label>
                <input
                  type="text"
                  value={authors}
                  onChange={(e) => setAuthors(e.target.value)}
                  className="w-full text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-[#625C6C] mb-1">Journal / Venue</label>
                  <input
                    type="text"
                    value={journal}
                    onChange={(e) => setJournal(e.target.value)}
                    className="w-full text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#625C6C] mb-1">Volume</label>
                  <input
                    type="text"
                    value={volume}
                    onChange={(e) => setVolume(e.target.value)}
                    className="w-full text-sm font-mono bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#625C6C] mb-1">Issue</label>
                  <input
                    type="text"
                    value={issue}
                    onChange={(e) => setIssue(e.target.value)}
                    className="w-full text-sm font-mono bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#625C6C] mb-1">Pages</label>
                  <input
                    type="text"
                    value={pages}
                    onChange={(e) => setPages(e.target.value)}
                    placeholder="112-128"
                    className="w-full text-sm font-mono bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#625C6C] mb-1">Publisher</label>
                  <input
                    type="text"
                    value={publisher}
                    onChange={(e) => setPublisher(e.target.value)}
                    className="w-full text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#625C6C] mb-1">DOI</label>
                  <input
                    type="text"
                    value={doi}
                    onChange={(e) => setDoi(e.target.value)}
                    className="w-full text-sm font-mono bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                  />
                </div>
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
                  className="px-4 py-2 text-xs font-medium bg-[#5E4B8B] text-white rounded-md hover:bg-[#4A3973] cursor-pointer"
                >
                  Save Citation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showImportModal && (
        <div
          className="fixed inset-0 z-50 bg-[#2D2A32]/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Import BibTeX or RIS"
        >
          <div className="bg-white border border-[#E6E1EE] rounded-lg w-full max-w-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#E6E1EE]">
              <h2 className="font-editorial text-xl font-semibold text-[#2D2A32]">
                Import BibTeX or RIS Citations
              </h2>
              <button
                type="button"
                onClick={() => {
                  setShowImportModal(false);
                  setImportError(null);
                }}
                className="text-[#8C8596] hover:text-[#2D2A32] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleImportSubmit} className="space-y-4">
              {importError && (
                <div className="text-xs text-[#B43B4A] bg-[#FDF2F4] border border-[#F1C9CF] rounded-md px-3 py-2">
                  {importError}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center gap-1 p-1 bg-[#F5F2FA] border border-[#E6E1EE] rounded-lg">
                  <button
                    type="button"
                    onClick={() => setImportFormat('bibtex')}
                    className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                      importFormat === 'bibtex' ? 'bg-white text-[#2D2A32] shadow-xs' : 'text-[#625C6C]'
                    }`}
                  >
                    BibTeX (.bib)
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportFormat('ris')}
                    className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                      importFormat === 'ris' ? 'bg-white text-[#2D2A32] shadow-xs' : 'text-[#625C6C]'
                    }`}
                  >
                    RIS (.ris)
                  </button>
                </div>

                <label className="px-3 py-1.5 text-xs font-medium bg-[#FAF9F7] border border-[#E6E1EE] rounded-md hover:border-[#5E4B8B] cursor-pointer">
                  Load from file
                  <input
                    type="file"
                    accept=".bib,.ris,.txt"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const txt = await file.text();
                      setImportText(txt);
                      if (file.name.toLowerCase().endsWith('.ris')) setImportFormat('ris');
                      if (file.name.toLowerCase().endsWith('.bib')) setImportFormat('bibtex');
                    }}
                  />
                </label>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#625C6C] mb-1">
                  Link Imported Citations to Project (optional)
                </label>
                <select
                  value={importProjectId}
                  onChange={(e) => setImportProjectId(e.target.value)}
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

              <textarea
                rows={8}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder={
                  importFormat === 'bibtex'
                    ? '@article{smith2026neural,\n  author = {Smith, Jane and Doe, Alex},\n  title = {Spectral Coupling in Cortical Networks},\n  journal = {Journal of Neuroscience},\n  year = {2026},\n  volume = {46},\n  pages = {120-134}\n}'
                    : 'TY  - JOUR\nTI  - Spectral Coupling in Cortical Networks\nAU  - Smith, Jane\nPY  - 2026\nJO  - Journal of Neuroscience\nER  - '
                }
                className="w-full font-mono text-xs bg-[#FAF9F7] border border-[#E6E1EE] rounded-md p-3 focus:outline-none focus:border-[#5E4B8B]"
              />

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowImportModal(false)}
                  className="px-4 py-2 text-xs font-medium text-[#625C6C] border border-[#E6E1EE] rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium bg-[#5E4B8B] text-white rounded-md hover:bg-[#4A3973] cursor-pointer"
                >
                  Parse &amp; Import
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
