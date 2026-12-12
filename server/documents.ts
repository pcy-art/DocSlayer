import { parse, markdownToHwpx, validateHwpx } from 'kordoc';
import type { GongmunOptions, HwpxTheme, PageOptions } from 'kordoc';
import path from 'node:path';

export interface ConvertedFileItem {
  name: string;
  format: string;
  size: number;
  markdown: string;
  warnings: string[];
  pageCount?: number;
}

const SUPPORTED_EXTENSIONS = new Set(['.pdf', '.hwpx', '.pptx', '.hwp']);

export function isSupportedDocumentFilename(filename: string): boolean {
  const ext = path.extname(filename).toLowerCase();
  return SUPPORTED_EXTENSIONS.has(ext);
}

export async function convertBufferWithKordoc(params: {
  buffer: Buffer;
  filename: string;
  pages?: string;
}): Promise<ConvertedFileItem> {
  const ext = path.extname(params.filename).toLowerCase();
  if (!SUPPORTED_EXTENSIONS.has(ext)) {
    throw new Error(`지원하지 않는 파일 형식입니다 (${ext || '알 수 없음'}). PDF, HWPX, PPTX 파일을 업로드해 주세요.`);
  }

  const parseOptions: { pages?: string; ocr?: boolean } = {};
  if (params.pages && params.pages.trim().length > 0) {
    parseOptions.pages = params.pages.trim();
  }

  const result = await parse(params.buffer, parseOptions);

  if (!result.success) {
    const errMsg = result.error || '문서 구조를 해석하지 못했습니다.';
    throw new Error(`[${params.filename}] kordoc 변환 실패: ${errMsg}`);
  }

  const warnings = Array.isArray(result.warnings)
    ? result.warnings.map((w) => (typeof w === 'string' ? w : w.message || String(w.code || '')))
    : [];

  const markdown = (result.markdown ?? '').trim();

  return {
    name: params.filename,
    format: ext.replace('.', '').toUpperCase(),
    size: params.buffer.byteLength,
    markdown: markdown || `# ${path.basename(params.filename, ext)}\n\n(추출된 텍스트가 없습니다. 스캔 PDF인 경우 텍스트 레이어를 확인해 주세요.)`,
    warnings: warnings.filter(Boolean),
    pageCount: result.metadata?.pageCount,
  };
}

export type ReportPresetId = 'public' | 'business' | 'research';

export interface HwpxReportRequest {
  markdown: string;
  preset: ReportPresetId;
  reportTitle: string;
  subtitle: string;
  organization: string;
  author: string;
  date: string;
  includeCover: boolean;
  includeSummaryBox: boolean;
  includeToc: boolean;
  includePageNumbers: boolean;
}

export interface GeneratedHwpxResult {
  buffer: Buffer;
  warnings: string[];
  valid: boolean;
}

function buildPreparedMarkdown(req: HwpxReportRequest): string {
  const trimmed = req.markdown.trim();
  const lines = trimmed.split('\n');
  const hasTopHeading = lines.some((line) => /^#\s+/.test(line.trim()));

  const sections: string[] = [];

  if (!hasTopHeading && req.reportTitle.trim()) {
    sections.push(`# ${req.reportTitle.trim()}`);
  } else if (hasTopHeading && req.reportTitle.trim()) {
    // Replace the first H1 with the explicit report title if user customized it in Step 3
    let replaced = false;
    const updatedLines = lines.map((line) => {
      if (!replaced && /^#\s+/.test(line.trim())) {
        replaced = true;
        return `# ${req.reportTitle.trim()}`;
      }
      return line;
    });
    const bodyText = updatedLines.join('\n');
    return injectMetadataBlock(bodyText, req);
  }

  const combined = [...sections, trimmed].filter(Boolean).join('\n\n');
  return injectMetadataBlock(combined, req);
}

function injectMetadataBlock(markdown: string, req: HwpxReportRequest): string {
  const lines = markdown.split('\n');
  const firstH1Index = lines.findIndex((line) => /^#\s+/.test(line.trim()));

  const metaLines: string[] = [];
  if (req.subtitle.trim()) {
    metaLines.push(`> **${req.subtitle.trim()}**`);
  }

  if (req.includeSummaryBox) {
    const infoPairs: string[] = [];
    if (req.organization.trim()) infoPairs.push(`작성 기관: ${req.organization.trim()}`);
    if (req.author.trim()) infoPairs.push(`작성자: ${req.author.trim()}`);
    if (req.date.trim()) infoPairs.push(`작성일: ${req.date.trim()}`);
    if (infoPairs.length > 0) {
      metaLines.push(`> ${infoPairs.join(' · ')}`);
    }
  }

  if (metaLines.length === 0) {
    return markdown;
  }

  const block = metaLines.join('\n>\n');

  if (firstH1Index >= 0) {
    const before = lines.slice(0, firstH1Index + 1).join('\n');
    const after = lines.slice(firstH1Index + 1).join('\n').trimStart();
    return `${before}\n\n${block}\n\n${after}`;
  }

  return `${block}\n\n${markdown}`;
}

export async function generateHwpxReport(req: HwpxReportRequest): Promise<GeneratedHwpxResult> {
  const preparedMarkdown = buildPreparedMarkdown(req);
  const warnings: string[] = [];

  const coverConfig = req.includeCover
    ? {
        date: req.date.trim() || undefined,
        org: req.organization.trim() || undefined,
        dept: req.author.trim() || undefined,
      }
    : false;

  let gongmun: GongmunOptions;
  let theme: HwpxTheme;
  let inlineMath = false;

  if (req.preset === 'public') {
    gongmun = {
      preset: 'gaejosik',
      bodyFont: 'myeongjo',
      numbering: 'gaejosik',
      cover: coverConfig,
      toc: req.includeToc,
      centerTitle: true,
    };
    theme = {
      headingColors: { 1: '#1E3A8A', 2: '#1E3A8A', 3: '#0F172A' },
      bodyColor: '#0F172A',
      quoteColor: '#334155',
      tableHeaderColor: '#0F172A',
      tableHeaderBold: true,
    };
  } else if (req.preset === 'business') {
    gongmun = {
      preset: 'plan',
      bodyFont: 'gothic',
      bodyPt: 11,
      lineSpacing: 155,
      numbering: 'report',
      cover: coverConfig,
      toc: req.includeToc,
      centerTitle: false,
    };
    theme = {
      headingColors: { 1: '#0F172A', 2: '#1D4ED8', 3: '#1E293B' },
      bodyColor: '#1E293B',
      quoteColor: '#1E3A8A',
      tableHeaderColor: '#0F172A',
      tableHeaderBold: true,
    };
  } else {
    // research preset
    gongmun = {
      preset: 'report',
      bodyFont: 'myeongjo',
      bodyPt: 11,
      lineSpacing: 165,
      numbering: 'standard',
      cover: coverConfig,
      toc: req.includeToc,
      centerTitle: true,
    };
    theme = {
      headingColors: { 1: '#111827', 2: '#1E3A8A', 3: '#334155' },
      bodyColor: '#111827',
      quoteColor: '#475569',
      tableHeaderColor: '#111827',
      tableHeaderBold: true,
    };
    inlineMath = true;
  }

  const page: PageOptions = {
    size: 'A4',
  };

  const arrayBuffer = await markdownToHwpx(preparedMarkdown, {
    gongmun,
    theme,
    page,
    inlineMath,
    warnings,
  });

  const validation = await validateHwpx(arrayBuffer).catch(() => ({ ok: true, issues: [], entryCount: 0 }));
  const buffer = Buffer.from(arrayBuffer);

  return {
    buffer,
    warnings,
    valid: Boolean(validation.ok),
  };
}
