export type PipelineStep = 1 | 2 | 3 | 4;

export type ReportPresetId = 'public' | 'business' | 'research';

export interface SourceDocumentMeta {
  id: string;
  name: string;
  format: string;
  size: number;
  extractedAt: string;
  warnings: string[];
  pageCount?: number;
}

export interface MarkdownRevision {
  id: string;
  label: string;
  markdown: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  proposedMarkdown?: string;
  changeSummary?: string[];
  applied?: boolean;
  reverted?: boolean;
}

export interface ReportConfig {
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

export interface HwpxArtifact {
  fileName: string;
  generatedBytes: Uint8Array;
  editedBytes: Uint8Array | null;
  generatedAt: string;
  lastSavedAt: string | null;
  preset: ReportPresetId;
  warnings: string[];
  valid: boolean;
}

export interface DocumentProject {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  activeStep: PipelineStep;
  sources: SourceDocumentMeta[];
  rawMarkdown: string;
  markdown: string;
  revisions: MarkdownRevision[];
  chatMessages: ChatMessage[];
  reportConfig: ReportConfig;
  hwpxArtifact: HwpxArtifact | null;
}

export interface OutlineHeading {
  level: number;
  text: string;
  line: number;
}
