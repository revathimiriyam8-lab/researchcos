import type { ResearchProject, WorkspaceData } from '../types/research.ts';
import { formatCitation } from './citations.ts';

export function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function computeProjectProgress(project: ResearchProject): number {
  const totalItems = project.milestones.length + project.tasks.length;
  if (totalItems === 0) {
    if (project.status === 'Completed') return 100;
    if (project.status === 'In Review') return 85;
    if (project.status === 'Active') return 35;
    return 10;
  }
  const completedMilestones = project.milestones.filter((m) => m.completed).length;
  const completedTasks = project.tasks.filter((t) => t.completed).length;
  return Math.round(((completedMilestones * 2 + completedTasks) / (project.milestones.length * 2 + project.tasks.length)) * 100);
}

export function formatShortDate(isoOrDate: string): string {
  if (!isoOrDate) return '—';
  const date = new Date(isoOrDate.includes('T') ? isoOrDate : `${isoOrDate}T00:00:00`);
  if (Number.isNaN(date.getTime())) return isoOrDate;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function daysUntil(dateStr: string): number {
  const target = new Date(`${dateStr}T00:00:00`).getTime();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function downloadTextFile(filename: string, content: string, mimeType = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function extractHighlightedFindings(markdown: string): string[] {
  const matches: string[] = [];
  const regex = /==([^=\n][^=]*?)==/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(markdown)) !== null) {
    const text = m[1].trim();
    if (text) matches.push(text);
  }
  return matches;
}

export function extractWikiLinks(markdown: string): string[] {
  const links = new Set<string>();
  const regex = /\[\[([^\]]+)\]\]/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(markdown)) !== null) {
    const title = m[1].trim();
    if (title) links.add(title);
  }
  return Array.from(links);
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
