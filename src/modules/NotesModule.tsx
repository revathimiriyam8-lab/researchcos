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

