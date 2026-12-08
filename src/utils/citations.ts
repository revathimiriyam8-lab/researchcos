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
      const fields: string[] = [];
      if (entry.authors.length > 0) fields.push(`  author = {${entry.authors.join(' and ')}}`);
      fields.push(`  title = {${entry.title}}`);
      if (entry.journal) {
        const key = entry.entryType === 'inproceedings' ? 'booktitle' : 'journal';
        fields.push(`  ${key} = {${entry.journal}}`);
      }
      if (entry.year) fields.push(`  year = {${entry.year}}`);
      if (entry.volume) fields.push(`  volume = {${entry.volume}}`);
      if (entry.issue) fields.push(`  number = {${entry.issue}}`);
      if (entry.pages) fields.push(`  pages = {${entry.pages}}`);
      if (entry.publisher) fields.push(`  publisher = {${entry.publisher}}`);
      if (entry.doi) fields.push(`  doi = {${entry.doi}}`);
      if (entry.url) fields.push(`  url = {${entry.url}}`);
      if (entry.abstract) fields.push(`  abstract = {${entry.abstract}}`);
      return `@${entry.entryType}{${entry.citationKey},\n${fields.join(',\n')}\n}`;
    })
    .join('\n\n');
}

export function exportToRIS(entries: ReferenceEntry[]): string {
  const typeMap: Record<ReferenceType, string> = {
    article: 'JOUR',
    inproceedings: 'CONF',
    book: 'BOOK',
    incollection: 'CHAP',
    thesis: 'THES',
    misc: 'GEN',
  };
  return entries
    .map((entry) => {
      const lines: string[] = [`TY  - ${typeMap[entry.entryType] || 'GEN'}`];
      lines.push(`TI  - ${entry.title}`);
      for (const author of entry.authors) {
        lines.push(`AU  - ${author}`);
      }
      if (entry.year) lines.push(`PY  - ${entry.year}`);
      if (entry.journal) lines.push(`JO  - ${entry.journal}`);
      if (entry.volume) lines.push(`VL  - ${entry.volume}`);
      if (entry.issue) lines.push(`IS  - ${entry.issue}`);
      if (entry.pages) {
        const [sp, ep] = entry.pages.split(/[-–]/).map((s) => s.trim());
        if (sp) lines.push(`SP  - ${sp}`);
        if (ep) lines.push(`EP  - ${ep}`);
      }
      if (entry.publisher) lines.push(`PB  - ${entry.publisher}`);
      if (entry.doi) lines.push(`DO  - ${entry.doi}`);
      if (entry.url) lines.push(`UR  - ${entry.url}`);
      if (entry.abstract) lines.push(`AB  - ${entry.abstract}`);
      for (const tag of entry.tags) {
        lines.push(`KW  - ${tag}`);
      }
      lines.push('ER  - ');
      return lines.join('\n');
    })
    .join('\n\n');
}

export function parseBibTeX(input: string, projectId: string | null = null): ReferenceEntry[] {
  const results: ReferenceEntry[] = [];
  const entryRegex = /@([a-zA-Z]+)\s*\{\s*([^,\s]+)\s*,([\s\S]*?)\n\}/g;
  const normalized = input.replace(/\r\n/g, '\n');

  let match: RegExpExecArray | null;
  while ((match = entryRegex.exec(normalized)) !== null) {
    const rawType = match[1].toLowerCase();
    const citationKey = match[2].trim();
    const body = match[3];

    const fieldMap: Record<string, string> = {};
    const fieldRegex = /([a-zA-Z_]+)\s*=\s*(?:\{([\s\S]*?)\}|"([\s\S]*?)"|([0-9]+))\s*,?/g;
    let fMatch: RegExpExecArray | null;
    while ((fMatch = fieldRegex.exec(body)) !== null) {
      const key = fMatch[1].toLowerCase();
      const val = (fMatch[2] ?? fMatch[3] ?? fMatch[4] ?? '').replace(/\s+/g, ' ').trim();
      fieldMap[key] = val;
    }

    const title = fieldMap.title || '';
    if (!title) continue;

    const authors = (fieldMap.author || '')
      .split(/\s+and\s+/i)
      .map((a) => a.trim())
      .filter(Boolean);
    const year = Number.parseInt(fieldMap.year || '', 10) || new Date().getFullYear();

    const validTypes: ReferenceType[] = ['article', 'inproceedings', 'book', 'incollection', 'thesis', 'misc'];
    const entryType: ReferenceType = validTypes.includes(rawType as ReferenceType)
      ? (rawType as ReferenceType)
      : 'misc';

    results.push({
      id: `ref-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      citationKey: citationKey || generateCitationKey(authors, year, title),
      entryType,
      title,
      authors: authors.length > 0 ? authors : ['Unknown Author'],
      year,
      journal: fieldMap.journal || fieldMap.booktitle || '',
      volume: fieldMap.volume || '',
      issue: fieldMap.number || fieldMap.issue || '',
      pages: fieldMap.pages || '',
      publisher: fieldMap.publisher || '',
      doi: fieldMap.doi || '',
      url: fieldMap.url || '',
      projectId,
      abstract: fieldMap.abstract || '',
      tags: fieldMap.keywords
        ? fieldMap.keywords
            .split(/[,;]/)
            .map((t) => t.trim())
            .filter(Boolean)
        : [],
      addedAt: new Date().toISOString(),
    });
  }

  return results;
}

export function parseRIS(input: string, projectId: string | null = null): ReferenceEntry[] {
  const blocks = input
    .replace(/\r\n/g, '\n')
    .split(/\nER\s*-\s*/i)
    .map((b) => b.trim())
    .filter(Boolean);

  const typeReverse: Record<string, ReferenceType> = {
    JOUR: 'article',
    CONF: 'inproceedings',
    BOOK: 'book',
    CHAP: 'incollection',
    THES: 'thesis',
  };

  const results: ReferenceEntry[] = [];

  for (const block of blocks) {
    const lines = block.split('\n');
    let entryType: ReferenceType = 'misc';
    let title = '';
    const authors: string[] = [];
    let year = new Date().getFullYear();
    let journal = '';
    let volume = '';
    let issue = '';
    let sp = '';
    let ep = '';
    let publisher = '';
    let doi = '';
    let url = '';
    let abstract = '';
    const tags: string[] = [];

    for (const line of lines) {
      const m = /^([A-Z0-9]{2})\s*-\s*(.*)$/.exec(line.trim());
      if (!m) continue;
      const tag = m[1];
      const val = m[2].trim();
      switch (tag) {
        case 'TY':
          entryType = typeReverse[val] || 'misc';
          break;
        case 'TI':
        case 'T1':
          if (!title) title = val;
          break;
        case 'AU':
        case 'A1':
          if (val) authors.push(val);
          break;
        case 'PY':
        case 'Y1': {
          const parsed = Number.parseInt(val.slice(0, 4), 10);
          if (Number.isFinite(parsed)) year = parsed;
          break;
        }
        case 'JO':
        case 'JF':
        case 'T2':
          if (!journal) journal = val;
          break;
        case 'VL':
          volume = val;
          break;
        case 'IS':
          issue = val;
          break;
        case 'SP':
          sp = val;
          break;
        case 'EP':
          ep = val;
          break;
        case 'PB':
          publisher = val;
          break;
        case 'DO':
          doi = val;
          break;
        case 'UR':
          url = val;
          break;
        case 'AB':
          abstract = val;
          break;
        case 'KW':
          if (val) tags.push(val);
          break;
      }
    }

    if (!title) continue;
    const pages = sp && ep ? `${sp}-${ep}` : sp || ep;
    results.push({
      id: `ref-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      citationKey: generateCitationKey(authors, year, title),
      entryType,
      title,
      authors: authors.length > 0 ? authors : ['Unknown Author'],
      year,
      journal,
      volume,
      issue,
      pages,
      publisher,
      doi,
      url,
      projectId,
      abstract,
      tags,
      addedAt: new Date().toISOString(),
    });
  }

  return results;
}
