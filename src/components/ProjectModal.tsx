import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  FolderOpen,
  Save,
  Download,
  Upload,
  Trash2,
  FilePlus,
} from 'lucide-react';
import type { ProjectData } from '../types/studio.ts';

interface SavedProjectSummary {
  id: string;
  name: string;
  updatedAt: string;
  clipCount: number;
}

interface ProjectModalProps {
  open: boolean;
  currentProject: ProjectData;
  onClose: () => void;
  onRename: (name: string) => void;
  onSaveToDisk: () => Promise<void>;
  onLoadProject: (project: ProjectData) => void;
  onNewProject: () => void;
  onExportJson: () => void;
  onImportJson: (project: ProjectData) => void;
}

export const ProjectModal: React.FC<ProjectModalProps> = ({
  open,
  currentProject,
  onClose,
  onRename,
  onSaveToDisk,
  onLoadProject,
  onNewProject,
  onExportJson,
  onImportJson,
}) => {
  const [savedList, setSavedList] = useState<SavedProjectSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const fetchList = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/projects');
      if (res.ok) {
        const data = (await res.json()) as { projects: SavedProjectSummary[] };
        setSavedList(data.projects);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      setError(null);
      fetchList();
    }
  }, [open]);

  if (!open) return null;

  const handleLoadById = async (id: string) => {
    setError(null);
    try {
      const res = await fetch(`/api/projects/${id}`);
      const data = (await res.json()) as { project?: ProjectData; error?: string };
      if (!res.ok || !data.project) throw new Error(data.error || 'Could not load project');
      onLoadProject(data.project);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleDeleteById = async (id: string) => {
    await fetch(`/api/projects/${id}`, { method: 'DELETE' });
    fetchList();
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as ProjectData;
      if (!parsed || !Array.isArray(parsed.clips)) {
        throw new Error('Invalid ColorGrade JSON project file.');
      }
      onImportJson(parsed);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-[#17171B] border border-[#2F2F37] rounded-lg overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#26262C] bg-[#1B1B20]">
          <h2 className="text-sm font-semibold text-[#EDEDEA]">Project Manager</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-[#8E8E89] hover:text-[#EDEDEA]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <div className="space-y-2.5">
            <label className="block text-xs font-medium text-[#C8C8C2]">
              Active Project Name
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={currentProject.name}
                onChange={(e) => onRename(e.target.value)}
                maxLength={80}
                className="flex-1 bg-[#111114] border border-[#2E2E35] rounded-md px-3 py-2 text-xs text-[#EDEDEA] focus:outline-none focus:border-[#D98A2B]"
              />
              <button
                type="button"
                onClick={async () => {
                  await onSaveToDisk();
                  fetchList();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-[#D98A2B] text-[#111113] hover:bg-[#E59A3E] whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save JSON</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  onNewProject();
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-[#202027] border border-[#303039] text-[#D4D4CE] hover:text-[#EDEDEA]"
              >
                <FilePlus className="w-3.5 h-3.5" />
                <span>New Empty Project</span>
              </button>
              <button
                type="button"
                onClick={onExportJson}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-[#202027] border border-[#303039] text-[#D4D4CE] hover:text-[#EDEDEA]"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Config (.json)</span>
              </button>
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-[#202027] border border-[#303039] text-[#D4D4CE] hover:text-[#EDEDEA]"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Import Config (.json)</span>
              </button>
              <input
                ref={importInputRef}
                type="file"
                accept=".json"
                onChange={handleFileImport}
                className="hidden"
              />
            </div>
          </div>

          {error && (
            <p className="text-xs text-[#E88A8A] bg-[#2B181A] border border-[#52272A] rounded p-2.5">
              {error}
            </p>
          )}

          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-[#C8C8C2]">
              Saved Local Projects
            </h3>
            <div className="max-h-56 overflow-y-auto space-y-1.5">
              {loading ? (
                <p className="text-xs text-[#7E7E79] py-4">Loading project list...</p>
              ) : savedList.length === 0 ? (
                <p className="text-xs text-[#7E7E79] py-4">
                  No saved project JSON files yet. Click Save JSON above to store this workspace locally.
                </p>
              ) : (
                savedList.map((proj) => (
                  <div
                    key={proj.id}
                    className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-md bg-[#121215] border border-[#26262E]"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#EDEDEA] truncate">
                        {proj.name}
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-[#7E7E79]">
                        {proj.clipCount} clips · Updated{' '}
                        {new Date(proj.updatedAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleLoadById(proj.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded bg-[#26262E] text-[#EDEDEA] hover:bg-[#32323D]"
                      >
                        <FolderOpen className="w-3.5 h-3.5" />
                        <span>Open</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteById(proj.id)}
                        title="Delete saved project"
                        className="p-1.5 rounded text-[#8E8E89] hover:text-[#E06C6C] hover:bg-[#26262E]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
