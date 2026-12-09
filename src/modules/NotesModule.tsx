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
