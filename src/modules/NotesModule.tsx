import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bold,
  Code,
  Highlighter,
  Italic,
  Link2,
  List,
  Pin,
  Plus,
  Quote,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { MarkdownRenderer } from '../components/MarkdownRenderer.tsx';
import type { ActivityItem, ResearchNote, WorkspaceData } from '../types/research.ts';
import {
  extractHighlightedFindings,
  extractWikiLinks,
  formatShortDate,
  formatTimestamp,
  uid,
} from '../utils/workspaceHelpers.ts';

interface NotesModuleProps {
  workspace: WorkspaceData;
  initialNoteId?: string;
  openCreateTrigger?: number;
  saveState: 'idle' | 'saving' | 'saved' | 'error';
  lastSavedAt: string | null;
  onUpdateWorkspace: (
    updater: (prev: WorkspaceData) => WorkspaceData,
    activity?: Omit<ActivityItem, 'id' | 'timestamp'>
  ) => void;
}

export function NotesModule({
  workspace,
  initialNoteId,
  openCreateTrigger,
  saveState,
  lastSavedAt,
  onUpdateWorkspace,
}: NotesModuleProps) {
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(
    initialNoteId || workspace.notes[0]?.id || null
  );
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'edit' | 'split' | 'preview'>('split');
  const [newFindingText, setNewFindingText] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [showLinkPicker, setShowLinkPicker] = useState(false);

  const editorRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (initialNoteId) setSelectedNoteId(initialNoteId);
  }, [initialNoteId]);

  const handleCreateNote = (presetTitle?: string) => {
    const now = new Date().toISOString();
    const note: ResearchNote = {
      id: uid('note'),
      title: presetTitle || 'Untitled Research Note',
      projectId: projectFilter !== 'all' ? projectFilter : null,
      content: `# ${presetTitle || 'Untitled Research Note'}\n\nSummarize protocol observations, literature links, or highlight key takeaways with ==double equals==.\n`,
      tags: [],
      findings: [],
      pinned: false,
      createdAt: now,
      updatedAt: now,
    };
    onUpdateWorkspace(
      (prev) => ({ ...prev, notes: [note, ...prev.notes] }),
      { module: 'notes', action: 'Created research note', entityTitle: note.title, projectId: note.projectId }
    );
    setSelectedNoteId(note.id);
  };

  useEffect(() => {
    if (openCreateTrigger && openCreateTrigger > 0) {
      handleCreateNote();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openCreateTrigger]);

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...workspace.notes]
      .filter((n) => {
        if (projectFilter !== 'all' && n.projectId !== projectFilter) return false;
        if (!q) return true;
        return (
          n.title.toLowerCase().includes(q) ||
          n.content.toLowerCase().includes(q) ||
          n.tags.some((t) => t.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [workspace.notes, search, projectFilter]);

  const selectedNote = useMemo(
    () => workspace.notes.find((n) => n.id === selectedNoteId) || null,
    [workspace.notes, selectedNoteId]
  );

  const mutateNote = (noteId: string, fn: (n: ResearchNote) => ResearchNote) => {
    onUpdateWorkspace((prev) => ({
      ...prev,
      notes: prev.notes.map((n) =>
        n.id === noteId ? { ...fn(n), updatedAt: new Date().toISOString() } : n
      ),
    }));
  };

  const insertSnippet = (before: string, after = '', placeholder = 'text') => {
    if (!selectedNote || !editorRef.current) return;
    const el = editorRef.current;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const current = selectedNote.content;
    const selected = current.slice(start, end) || placeholder;
    const next = current.slice(0, start) + before + selected + after + current.slice(end);
    mutateNote(selectedNote.id, (n) => ({ ...n, content: next }));
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + selected.length);
    });
  };

  const inlineFindings = useMemo(
    () => (selectedNote ? extractHighlightedFindings(selectedNote.content) : []),
    [selectedNote]
  );

  const outgoingLinks = useMemo(
    () => (selectedNote ? extractWikiLinks(selectedNote.content) : []),
    [selectedNote]
  );

  const backlinks = useMemo(() => {
    if (!selectedNote) return [];
    const targetLower = selectedNote.title.trim().toLowerCase();
    return workspace.notes.filter((other) => {
      if (other.id === selectedNote.id) return false;
      return extractWikiLinks(other.content).some((l) => l.toLowerCase() === targetLower);
    });
  }, [workspace.notes, selectedNote]);

  const handleWikiNavigate = (targetTitle: string) => {
    const existing = workspace.notes.find(
      (n) => n.title.trim().toLowerCase() === targetTitle.trim().toLowerCase()
    );
    if (existing) {
      setSelectedNoteId(existing.id);
    } else {
      handleCreateNote(targetTitle.trim());
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 w-full divide-y lg:divide-y-0 lg:divide-x divide-[#E6E1EE] bg-white min-h-[calc(100vh-145px)] items-stretch">
      {/* Notes Sidebar List */}
      <aside className="lg:col-span-3 bg-white flex flex-col">
        <div className="p-3.5 border-b border-[#E6E1EE] space-y-2.5">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[#8C8596] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search notes..."
                className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-[#FAF9F7] border border-[#E6E1EE] rounded-md focus:outline-none focus:border-[#5E4B8B]"
              />
            </div>
            <button
              type="button"
              onClick={() => handleCreateNote()}
              className="p-1.5 bg-[#5E4B8B] text-white rounded-md hover:bg-[#4A3973] cursor-pointer"
              aria-label="New research note"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
          <select
            aria-label="Filter notes by project"
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="w-full text-xs bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-2.5 py-1.5 text-[#2D2A32]"
          >
            <option value="all">All Projects</option>
            {workspace.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} — {p.title}
              </option>
            ))}
          </select>
        </div>

        {filteredNotes.length === 0 ? (
          <div className="p-6 text-center">
            <p className="text-xs font-medium text-[#2D2A32]">No notes found</p>
            <button
              type="button"
              onClick={() => handleCreateNote()}
              className="mt-3 px-3 py-1.5 text-xs font-medium bg-[#5E4B8B] text-white rounded-md hover:bg-[#4A3973] cursor-pointer"
            >
              Create Note
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[#E6E1EE] max-h-[640px] overflow-y-auto">
            {filteredNotes.map((note) => {
              const proj = workspace.projects.find((p) => p.id === note.projectId);
              const active = note.id === selectedNote?.id;
              return (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => setSelectedNoteId(note.id)}
                  className={`w-full text-left px-3.5 py-3 transition-colors cursor-pointer ${
                    active ? 'bg-[#F5F2FA]' : 'hover:bg-[#FAF8FD]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#625C6C]">
                    <span className="font-mono text-[#5E4B8B] truncate">
                      {proj ? proj.code : 'General'}
                    </span>
                    <span className="font-mono tabular-nums shrink-0">
                      {formatShortDate(note.updatedAt)}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-[#2D2A32] mt-0.5 truncate flex items-center gap-1.5">
                    {note.pinned && <Pin className="w-3 h-3 text-[#5E4B8B] shrink-0" />}
                    <span className="truncate">{note.title}</span>
                  </div>
                  <div className="text-xs text-[#8C8596] mt-0.5 line-clamp-1">
                    {note.content.replace(/[#*=[\]>]/g, '').trim() || 'Empty note'}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </aside>

      {/* Main Editor + Findings + Links */}
      <section className="lg:col-span-9 divide-y divide-[#E6E1EE] bg-white">
        {!selectedNote ? (
          <div className="bg-white p-12 text-center">
            <p className="text-sm font-medium text-[#2D2A32]">Select or create a research note</p>
            <p className="text-xs text-[#625C6C] mt-1 mb-4">
              Draft Markdown field notes, highlight findings with ==text==, and cross-link notes using [[Note Title]].
            </p>
            <button
              type="button"
              onClick={() => handleCreateNote()}
              className="px-4 py-2 text-xs font-medium bg-[#5E4B8B] text-white rounded-md hover:bg-[#4A3973] cursor-pointer"
            >
              Create First Note
            </button>
          </div>
        ) : (
          <>
            <div className="bg-white overflow-hidden">
              {/* Note Header */}
              <div className="px-5 py-4 border-b border-[#E6E1EE] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <input
                    type="text"
                    aria-label="Note title"
                    value={selectedNote.title}
                    onChange={(e) =>
                      mutateNote(selectedNote.id, (n) => ({ ...n, title: e.target.value }))
                    }
                    className="flex-1 min-w-[200px] font-editorial text-xl font-semibold text-[#2D2A32] bg-transparent focus:outline-none"
                  />
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-[#8C8596] whitespace-nowrap">
                      {saveState === 'saving'
                        ? 'Autosaving...'
                        : lastSavedAt
                          ? `Saved ${formatTimestamp(lastSavedAt)}`
                          : 'Autosave active'}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        mutateNote(selectedNote.id, (n) => ({ ...n, pinned: !n.pinned }))
                      }
                      className={`p-1.5 rounded-md border border-[#E6E1EE] cursor-pointer ${
                        selectedNote.pinned
                          ? 'bg-[#ECE6F6] text-[#5E4B8B]'
                          : 'bg-white text-[#625C6C] hover:text-[#2D2A32]'
                      }`}
                      aria-label={selectedNote.pinned ? 'Unpin note' : 'Pin note'}
                    >
                      <Pin className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateWorkspace(
                          (prev) => ({
                            ...prev,
                            notes: prev.notes.filter((n) => n.id !== selectedNote.id),
                          }),
                          { module: 'notes', action: 'Deleted note', entityTitle: selectedNote.title }
                        );
                        setSelectedNoteId(null);
                      }}
                      className="p-1.5 rounded-md border border-[#E6E1EE] text-[#8C8596] hover:text-[#B43B4A] cursor-pointer"
                      aria-label="Delete note"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Assign note to project"
                      value={selectedNote.projectId || ''}
                      onChange={(e) =>
                        mutateNote(selectedNote.id, (n) => ({
                          ...n,
                          projectId: e.target.value || null,
                        }))
                      }
                      className="bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-2.5 py-1 text-xs text-[#2D2A32]"
                    >
                      <option value="">General Note (No Project)</option>
                      {workspace.projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.code} — {p.title}
                        </option>
                      ))}
                    </select>

                    <span className="text-[#8C8596]">
                      Tags: {selectedNote.tags.length > 0 ? selectedNote.tags.join(' · ') : 'None'}
                    </span>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const clean = tagInput.trim();
                        if (!clean || selectedNote.tags.includes(clean)) return;
                        mutateNote(selectedNote.id, (n) => ({ ...n, tags: [...n.tags, clean] }));
                        setTagInput('');
                      }}
                      className="inline-flex items-center gap-1"
                    >
                      <input
                        type="text"
                        value={tagInput}
                        onChange={(e) => setTagInput(e.target.value)}
                        placeholder="+ tag"
                        className="w-24 text-xs bg-[#FAF9F7] border border-[#E6E1EE] rounded px-2 py-0.5 focus:outline-none focus:border-[#5E4B8B]"
                      />
                    </form>
                  </div>

                  <div className="inline-flex items-center gap-1 p-0.5 bg-[#F5F2FA] border border-[#E6E1EE] rounded-md">
                    {(['edit', 'split', 'preview'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setViewMode(mode)}
                        className={`px-2.5 py-1 text-xs font-medium rounded capitalize cursor-pointer ${
                          viewMode === mode
                            ? 'bg-white text-[#2D2A32] shadow-xs'
                            : 'text-[#625C6C] hover:text-[#2D2A32]'
                        }`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Formatting Toolbar */}
              {viewMode !== 'preview' && (
                <div className="px-4 py-2 bg-[#FAF9F7] border-b border-[#E6E1EE] flex flex-wrap items-center gap-1 relative">
                  <button
                    type="button"
                    onClick={() => insertSnippet('## ', '', 'Section Heading')}
                    className="px-2 py-1 text-xs font-medium text-[#2D2A32] hover:bg-[#ECE6F6] rounded cursor-pointer"
                  >
                    H2
                  </button>
                  <button
                    type="button"
                    onClick={() => insertSnippet('**', '**', 'bold emphasis')}
                    className="p-1.5 text-[#2D2A32] hover:bg-[#ECE6F6] rounded cursor-pointer"
                    aria-label="Bold"
                  >
                    <Bold className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertSnippet('*', '*', 'italic')}
                    className="p-1.5 text-[#2D2A32] hover:bg-[#ECE6F6] rounded cursor-pointer"
                    aria-label="Italic"
                  >
                    <Italic className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertSnippet('`', '`', 'parameter')}
                    className="p-1.5 text-[#2D2A32] hover:bg-[#ECE6F6] rounded cursor-pointer"
                    aria-label="Inline code"
                  >
                    <Code className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertSnippet('- ', '', 'Observation item')}
                    className="p-1.5 text-[#2D2A32] hover:bg-[#ECE6F6] rounded cursor-pointer"
                    aria-label="Bullet list"
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertSnippet('> ', '', 'Methodological note')}
                    className="p-1.5 text-[#2D2A32] hover:bg-[#ECE6F6] rounded cursor-pointer"
                    aria-label="Blockquote"
                  >
                    <Quote className="w-3.5 h-3.5" />
                  </button>

                  <span className="h-4 w-px bg-[#E6E1EE] mx-1" aria-hidden="true" />

                  <button
                    type="button"
                    onClick={() => insertSnippet('==', '==', 'Important experimental finding')}
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[#5E4B8B] hover:bg-[#ECE6F6] rounded cursor-pointer"
                  >
                    <Highlighter className="w-3.5 h-3.5" />
                    Highlight Finding
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowLinkPicker((v) => !v)}
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[#2D2A32] hover:bg-[#ECE6F6] rounded cursor-pointer"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    Link Note
                  </button>

                  {showLinkPicker && (
                    <div className="absolute left-4 top-10 z-20 bg-white border border-[#E6E1EE] rounded-md shadow-sm w-64 p-2 space-y-1">
                      <div className="text-[11px] font-medium text-[#625C6C] px-2 py-1">
                        Insert [[Linked Note]]
                      </div>
                      {workspace.notes
                        .filter((n) => n.id !== selectedNote.id)
                        .map((other) => (
                          <button
                            key={other.id}
                            type="button"
                            onClick={() => {
                              insertSnippet('[[', ']]', other.title);
                              setShowLinkPicker(false);
                            }}
                            className="w-full text-left px-2 py-1.5 text-xs text-[#2D2A32] hover:bg-[#F5F2FA] rounded truncate cursor-pointer"
                          >
                            {other.title}
                          </button>
                        ))}
                      {workspace.notes.length <= 1 && (
                        <p className="text-[11px] text-[#8C8596] px-2 py-1">No other notes to link yet.</p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Editor & Preview Panes */}
              <div
                className={`grid ${
                  viewMode === 'split' ? 'grid-cols-1 xl:grid-cols-2 divide-y xl:divide-y-0 xl:divide-x divide-[#E6E1EE]' : 'grid-cols-1'
                }`}
              >
                {viewMode !== 'preview' && (
                  <textarea
                    ref={editorRef}
                    aria-label="Markdown research note editor"
                    value={selectedNote.content}
                    onChange={(e) =>
                      mutateNote(selectedNote.id, (n) => ({ ...n, content: e.target.value }))
                    }
                    rows={16}
                    className="w-full p-5 font-mono text-[13px] leading-relaxed text-[#2D2A32] bg-white focus:outline-none resize-y"
                  />
                )}
                {viewMode !== 'edit' && (
                  <div className="p-5 bg-[#FAF9F7]/50 min-h-[340px] overflow-y-auto">
                    <MarkdownRenderer
                      content={selectedNote.content}
                      onWikiLinkClick={handleWikiNavigate}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Row: Highlighted Findings + Linked Notes Graph */}
            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#E6E1EE]">
              <section className="bg-white p-5 space-y-3">
                <h3 className="text-sm font-semibold text-[#2D2A32]">
                  Highlighted Findings ({inlineFindings.length + selectedNote.findings.length})
                </h3>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newFindingText.trim()) return;
                    onUpdateWorkspace(
                      (prev) => ({
                        ...prev,
                        notes: prev.notes.map((n) =>
                          n.id === selectedNote.id
                            ? {
                                ...n,
                                findings: [
                                  {
                                    id: uid('fnd'),
                                    text: newFindingText.trim(),
                                    createdAt: new Date().toISOString(),
                                  },
                                  ...n.findings,
                                ],
                                updatedAt: new Date().toISOString(),
                              }
                            : n
                        ),
                      }),
                      {
                        module: 'notes',
                        action: 'Pinned research finding',
                        entityTitle: selectedNote.title,
                        projectId: selectedNote.projectId,
                      }
                    );
                    setNewFindingText('');
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={newFindingText}
                    onChange={(e) => setNewFindingText(e.target.value)}
                    placeholder="Pin an important finding..."
                    className="flex-1 text-xs bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-2.5 py-1.5 focus:outline-none focus:border-[#5E4B8B]"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 text-xs font-medium bg-[#5E4B8B] text-white rounded-md hover:bg-[#4A3973] cursor-pointer"
                  >
                    Pin
                  </button>
                </form>

                {inlineFindings.length === 0 && selectedNote.findings.length === 0 ? (
                  <p className="text-xs text-[#8C8596]">
                    Wrap key claims in ==double equals== inside your note or pin them above.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#F2EEF7] text-xs space-y-1">
                    {inlineFindings.map((text, idx) => (
                      <li key={`in-${idx}`} className="py-2 text-[#2D2A32] leading-relaxed">
                        <span className="font-mono text-[10px] text-[#5E4B8B] mr-2">INLINE</span>
                        {text}
                      </li>
                    ))}
                    {selectedNote.findings.map((f) => (
                      <li
                        key={f.id}
                        className="py-2 flex items-start justify-between gap-2 text-[#2D2A32] leading-relaxed"
                      >
                        <span>
                          <span className="font-mono text-[10px] text-[#2E6F52] mr-2">PINNED</span>
                          {f.text}
                        </span>
                        <button
                          type="button"
                          aria-label="Remove pinned finding"
                          onClick={() =>
                            mutateNote(selectedNote.id, (n) => ({
                              ...n,
                              findings: n.findings.filter((item) => item.id !== f.id),
                            }))
                          }
                          className="text-[#8C8596] hover:text-[#B43B4A] shrink-0 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="bg-white p-5 space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-[#2D2A32]">
                    Outgoing Links ({outgoingLinks.length})
                  </h3>
                  {outgoingLinks.length === 0 ? (
                    <p className="text-xs text-[#8C8596] mt-1">
                      Use [[Note Title]] syntax to cross-reference related notes.
                    </p>
                  ) : (
                    <ul className="mt-2 divide-y divide-[#F2EEF7]">
                      {outgoingLinks.map((title) => {
                        const exists = workspace.notes.some(
                          (n) => n.title.trim().toLowerCase() === title.toLowerCase()
                        );
                        return (
                          <li key={title} className="py-1.5 flex items-center justify-between text-xs">
                            <button
                              type="button"
                              onClick={() => handleWikiNavigate(title)}
                              className="text-[#5E4B8B] hover:underline font-medium cursor-pointer"
                            >
                              {title}
                            </button>
                            <span className="text-[11px] text-[#8C8596]">
                              {exists ? 'Open note' : 'Create note'}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                <div className="pt-3 border-t border-[#E6E1EE]">
                  <h3 className="text-sm font-semibold text-[#2D2A32]">
                    Backlinks ({backlinks.length})
                  </h3>
                  {backlinks.length === 0 ? (
                    <p className="text-xs text-[#8C8596] mt-1">No other notes link here yet.</p>
                  ) : (
                    <ul className="mt-2 divide-y divide-[#F2EEF7]">
                      {backlinks.map((bn) => (
                        <li key={bn.id} className="py-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedNoteId(bn.id)}
                            className="text-xs text-[#5E4B8B] hover:underline font-medium cursor-pointer"
                          >
                            {bn.title}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
