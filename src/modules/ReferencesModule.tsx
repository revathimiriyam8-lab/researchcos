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

