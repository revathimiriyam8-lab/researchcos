import type { CitationStyle, ReferenceEntry, ReferenceType } from '../types/research.ts';

export function safeHttpUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function formatAuthorsAPA(authors: string[]): string {
  if (authors.length === 0) return 'Unknown Author';
  if (authors.length === 1) return authors[0];
  if (authors.length === 2) return `${authors[0]}, & ${authors[1]}`;
  if (authors.length <= 20) {
    return `${authors.slice(0, -1).join(', ')}, & ${authors[authors.length - 1]}`;
  }
  return `${authors.slice(0, 19).join(', ')}, ... ${authors[authors.length - 1]}`;
}

function formatAuthorsMLA(authors: string[]): string {
  if (authors.length === 0) return 'Unknown Author';
  if (authors.length === 1) return authors[0];
  if (authors.length === 2) return `${authors[0]}, and ${authors[1]}`;
  return `${authors[0]}, et al.`;
}

function formatAuthorsChicago(authors: string[]): string {
  if (authors.length === 0) return 'Unknown Author';
  if (authors.length === 1) return authors[0];
  if (authors.length === 2) return `${authors[0]}, and ${authors[1]}`;
  if (authors.length === 3) return `${authors[0]}, ${authors[1]}, and ${authors[2]}`;
  return `${authors[0]} et al.`;
}

function formatAuthorsIEEE(authors: string[]): string {
  if (authors.length === 0) return 'Unknown Author';
  const normalized = authors.map((a) => {
    const parts = a.split(',').map((s) => s.trim());
    if (parts.length >= 2) {
      return `${parts[1]} ${parts[0]}`;
    }
    return a;
  });
  if (normalized.length === 1) return normalized[0];
  if (normalized.length === 2) return `${normalized[0]} and ${normalized[1]}`;
  return `${normalized.slice(0, -1).join(', ')}, and ${normalized[normalized.length - 1]}`;
}

export function formatCitation(ref: ReferenceEntry, style: CitationStyle, index = 1): string {
  const doiPart = ref.doi ? `https://doi.org/${ref.doi.replace(/^https?:\/\/doi\.org\//i, '')}` : ref.url;
  const volIssue =
    ref.volume && ref.issue
      ? `${ref.volume}(${ref.issue})`
      : ref.volume || (ref.issue ? `(${ref.issue})` : '');

  switch (style) {
    case 'APA': {
      const authors = formatAuthorsAPA(ref.authors);
      const journalBit = ref.journal
        ? ` ${ref.journal}${volIssue ? `, ${volIssue}` : ''}${ref.pages ? `, ${ref.pages}` : ''}.`
        : ref.publisher
          ? ` ${ref.publisher}.`
          : '';
      return `${authors} (${ref.year}). ${ref.title}.${journalBit}${doiPart ? ` ${doiPart}` : ''}`.trim();
    }
    case 'MLA': {
      const authors = formatAuthorsMLA(ref.authors);
      const pubBits: string[] = [];
      if (ref.journal) pubBits.push(ref.journal);
      if (ref.volume) pubBits.push(`vol. ${ref.volume}`);
      if (ref.issue) pubBits.push(`no. ${ref.issue}`);
      pubBits.push(String(ref.year));
      if (ref.pages) pubBits.push(`pp. ${ref.pages}`);
      const tail = doiPart ? ` ${doiPart}.` : '';
      return `${authors}. "${ref.title}." ${pubBits.join(', ')}.${tail}`.trim();
    }
    case 'Chicago': {
      const authors = formatAuthorsChicago(ref.authors);
      const journalPart = ref.journal
        ? `${ref.journal} ${ref.volume || ''}${ref.issue ? `, no. ${ref.issue}` : ''} (${ref.year})${ref.pages ? `: ${ref.pages}` : ''}.`
        : `${ref.publisher ? `${ref.publisher}, ` : ''}${ref.year}.`;
      return `${authors}. "${ref.title}." ${journalPart}${doiPart ? ` ${doiPart}.` : ''}`.replace(/\s+/g, ' ').trim();
    }
    case 'IEEE': {
      const authors = formatAuthorsIEEE(ref.authors);
      const segments: string[] = [`[${index}] ${authors}, "${ref.title},"`];
      if (ref.journal) segments.push(`${ref.journal},`);
      if (ref.volume) segments.push(`vol. ${ref.volume},`);
      if (ref.issue) segments.push(`no. ${ref.issue},`);
      if (ref.pages) segments.push(`pp. ${ref.pages},`);
      segments.push(`${ref.year}.`);
      if (ref.doi) segments.push(`doi: ${ref.doi.replace(/^https?:\/\/doi\.org\//i, '')}.`);
      return segments.join(' ');
    }
  }
}

export function generateCitationKey(authors: string[], year: number, title: string): string {
  const firstAuthor = (authors[0] || 'anon').split(',')[0].replace(/[^a-zA-Z]/g, '').toLowerCase() || 'ref';
  const titleWord =
    title
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .split(/\s+/)
      .find((w) => w.length > 3 && !['this', 'that', 'with', 'from', 'into', 'under'].includes(w)) || 'work';
  return `${firstAuthor}${year || new Date().getFullYear()}${titleWord}`;
}

export function exportToBibTeX(entries: ReferenceEntry[]): string {
  return entries
    .map((entry) => {
