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

export function generateProjectMarkdownReport(workspace: WorkspaceData, projectId: string | 'all'): string {
  const targetProjects =
    projectId === 'all' ? workspace.projects : workspace.projects.filter((p) => p.id === projectId);

  const lines: string[] = [
    '# ResearchOS Scientific Progress Report',
    `Generated: ${new Date().toLocaleDateString('en-US', { dateStyle: 'long' })}`,
    '',
  ];

  for (const project of targetProjects) {
    const progress = computeProjectProgress(project);
    const papers = workspace.papers.filter((p) => p.projectId === project.id);
    const refs = workspace.references.filter((r) => r.projectId === project.id);
    const notes = workspace.notes.filter((n) => n.projectId === project.id);
    const exps = workspace.experiments.filter((e) => e.projectId === project.id);
    const datasets = workspace.datasets.filter((d) => d.projectId === project.id);

    lines.push(`## ${project.code}: ${project.title}`);
    lines.push(`- **Lead Investigator:** ${project.lead} (${project.institution})`);
    lines.push(`- **Discipline:** ${project.discipline} | **Stage:** ${project.stage} | **Status:** ${project.status} (${progress}% complete)`);
    lines.push(`- **Timeline:** ${project.startDate} to ${project.targetDate}`);
    lines.push('');
    lines.push(project.description);
    lines.push('');

    if (project.objectives.length > 0) {
      lines.push('### Research Objectives');
      project.objectives.forEach((obj, idx) => lines.push(`${idx + 1}. ${obj}`));
      lines.push('');
    }

    if (project.milestones.length > 0) {
      lines.push('### Milestones');
      project.milestones.forEach((m) =>
        lines.push(`- [${m.completed ? 'x' : ' '}] ${m.title} (${m.stage}, Due: ${m.dueDate})`)
      );
      lines.push('');
    }

    if (exps.length > 0) {
      lines.push('### Experiments & Outcomes');
      exps.forEach((exp) => {
        lines.push(`- **${exp.code} — ${exp.title}** (${exp.status})`);
        lines.push(`  - Hypothesis: ${exp.hypothesis}`);
        if (exp.summaryResult) lines.push(`  - Result: ${exp.summaryResult}`);
      });
      lines.push('');
    }

    if (notes.length > 0) {
      lines.push('### Highlighted Research Findings');
      notes.forEach((note) => {
        const inlineFindings = extractHighlightedFindings(note.content);
        const allFindings = [...note.findings.map((f) => f.text), ...inlineFindings];
        const unique = Array.from(new Set(allFindings));
        unique.forEach((f) => lines.push(`- "${f}" *(from ${note.title})*`));
      });
      lines.push('');
    }

    if (datasets.length > 0) {
      lines.push('### Datasets');
      datasets.forEach((ds) =>
        lines.push(`- **${ds.name}** (${ds.rows.length} rows, ${ds.columns.length} columns): ${ds.description}`)
      );
      lines.push('');
    }

    if (refs.length > 0) {
      lines.push('### Bibliography (APA)');
      refs.forEach((r) => lines.push(`- ${formatCitation(r, 'APA')}`));
      lines.push('');
    } else if (papers.length > 0) {
      lines.push('### Linked Papers');
      papers.forEach((p) => lines.push(`- ${p.authors.join(', ')} (${p.year}). ${p.title}. ${p.venue}.`));
      lines.push('');
    }

    lines.push('---');
    lines.push('');
  }

  return lines.join('\n');
}
