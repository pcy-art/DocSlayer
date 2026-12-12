import { useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Upload,
  FileText,
  X,
  ArrowRight,
  Download,
  Loader2,
  AlertCircle,
  CheckCircle2,
  BookOpen,
} from 'lucide-react';
import type { DocumentProject, SourceDocumentMeta } from '../types/project';
import {
  SAMPLE_DOCUMENTS,
  extractOutline,
  formatBytes,
  triggerBinaryDownload,
} from '../lib/samples';
import type { SampleDocument } from '../lib/samples';

interface StageConvertProps {
  project: DocumentProject;
  onConverted: (payload: {
    markdown: string;
    sources: SourceDocumentMeta[];
    inferredTitle?: string;
    presetHint?: 'public' | 'business' | 'research';
    metaHint?: {
      subtitle?: string;
      organization?: string;
      author?: string;
    };
  }) => void;
  onNextStep: () => void;
}

const ACCEPTED_EXTENSIONS = ['.pdf', '.hwpx', '.pptx', '.hwp'];

export function StageConvert({ project, onConverted, onNextStep }: StageConvertProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [queuedFiles, setQueuedFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [pagesInput, setPagesInput] = useState('');
  const [aiRefine, setAiRefine] = useState(false);
  const [isConverting, setIsConverting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<'rendered' | 'raw'>('rendered');

  const outline = extractOutline(project.markdown);

  const addFiles = (fileList: FileList | File[]) => {
    setErrorMessage(null);
    const incoming = Array.from(fileList);
    const valid: File[] = [];
    const rejected: string[] = [];

    for (const file of incoming) {
      const lower = file.name.toLowerCase();
      const ok = ACCEPTED_EXTENSIONS.some((ext) => lower.endsWith(ext));
      if (!ok) {
        rejected.push(file.name);
        continue;
      }
      if (file.size > 25 * 1024 * 1024) {
        rejected.push(`${file.name} (25MB 초과)`);
        continue;
      }
      valid.push(file);
    }

    if (rejected.length > 0) {
      setErrorMessage(`업로드할 수 없는 파일이 제외되었습니다: ${rejected.join(', ')}`);
    }

    if (valid.length > 0) {
      setQueuedFiles((prev) => {
        const existingKeys = new Set(prev.map((f) => `${f.name}_${f.size}`));
        const uniqueNew = valid.filter((f) => !existingKeys.has(`${f.name}_${f.size}`));
        return [...prev, ...uniqueNew];
      });
    }
  };

  const removeQueuedFile = (index: number) => {
    setQueuedFiles((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleConvert = async () => {
    if (queuedFiles.length === 0) {
      setErrorMessage('먼저 변환할 PDF, HWPX 또는 PPTX 파일을 선택해 주세요.');
      return;
    }

    setIsConverting(true);
    setErrorMessage(null);
    setNoticeMessage(null);

    try {
      const formData = new FormData();
      queuedFiles.forEach((file) => {
        formData.append('files', file);
      });
      if (pagesInput.trim()) {
        formData.append('pages', pagesInput.trim());
      }
      formData.append('aiRefine', String(aiRefine));

      const response = await fetch('/api/convert', {
        method: 'POST',
        body: formData,
      });

      const data = (await response.json()) as {
        markdown?: string;
        refinedByAi?: boolean;
        refineWarning?: string;
        files?: Array<{
          name: string;
          format: string;
          size: number;
          warnings: string[];
          pageCount?: number;
        }>;
        error?: string;
      };

      if (!response.ok || !data.markdown) {
        throw new Error(data.error || '문서를 마크다운으로 변환하지 못했습니다.');
      }

      const now = new Date().toISOString();
      const sources: SourceDocumentMeta[] = (data.files ?? []).map((item, idx) => ({
        id: `src_${Date.now()}_${idx}`,
        name: item.name,
        format: item.format,
        size: item.size,
        extractedAt: now,
        warnings: item.warnings ?? [],
        pageCount: item.pageCount,
      }));

      onConverted({
        markdown: data.markdown,
        sources,
      });

      setQueuedFiles([]);
      setNoticeMessage(
        data.refineWarning ||
          `${sources.length}개 문서를 kordoc으로 마크다운 변환했습니다.${data.refinedByAi ? ' (AI 구조 정제 적용)' : ''}`,
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : '문서 변환 중 오류가 발생했습니다.');
    } finally {
      setIsConverting(false);
    }
  };

  const handleLoadSample = (sample: SampleDocument) => {
    setErrorMessage(null);
    const now = new Date().toISOString();
    onConverted({
      markdown: sample.markdown,
      inferredTitle: sample.title,
      presetHint: sample.preset,
      metaHint: {
        subtitle: sample.subtitle,
        organization: sample.organization,
        author: sample.author,
      },
      sources: [
        {
          id: `sample_${sample.id}_${Date.now()}`,
          name: sample.sourceName,
          format: sample.sourceFormat,
          size: new TextEncoder().encode(sample.markdown).byteLength,
          extractedAt: now,
          warnings: [],
        },
      ],
    });
    setNoticeMessage(`샘플 문서 "${sample.title}"를 불러왔습니다. 바로 2단계 AI 편집으로 이동할 수 있습니다.`);
  };

  const handleStartBlank = () => {
    const starter = `# 새 보고서 제목\n\n## 1. 개요\n\n- 보고서 작성 목적과 핵심 배경을 입력하세요.\n\n## 2. 주요 내용\n\n| 구분 | 항목 | 비고 |\n| :--- | :--- | :--- |\n| 1 | 핵심 추진 과제 | 내용 입력 |\n`;
    onConverted({
      markdown: starter,
      sources: [],
    });
    onNextStep();
  };

  const handleDownloadMd = () => {
    if (!project.markdown.trim()) return;
    const fileName = `${project.title.replace(/[\\/:*?"<>|]/g, '_') || 'document'}.md`;
    triggerBinaryDownload(project.markdown, fileName, 'text/markdown;charset=utf-8');
  };

  return (
    <div className="h-full overflow-y-auto bg-[#F8F9FA]">
      <div className="max-w-[1320px] mx-auto px-6 py-7 grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* Left: Upload & kordoc Conversion Controls */}
        <section className="lg:col-span-5 space-y-6">
          <div>
            <p className="text-xs font-medium text-[#1E3A8A] tracking-tight">01. 문서 변환</p>
            <h1 className="font-editorial text-2xl font-bold text-[#0F172A] mt-1 tracking-tight text-balance">
              원본 문서를 마크다운으로 변환하세요
            </h1>
            <p className="text-sm text-[#475569] mt-2 leading-relaxed">
              PDF, HWPX, PPTX 문서를 업로드하면 <strong className="font-semibold text-[#0F172A]">kordoc</strong> 파서가 제목 계층과 복잡한 표 구조를 유지한 GFM 마크다운으로 변환합니다.
            </p>
          </div>

          {/* Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (e.dataTransfer.files?.length) {
                addFiles(e.dataTransfer.files);
              }
            }}
            className={`bg-white border border-dashed rounded-lg p-7 text-center transition-colors ${
              isDragging
                ? 'border-[#1E3A8A] bg-[#EFF6FF]/60'
                : 'border-[#CBD5E1] hover:border-[#94A3B8]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.hwpx,.pptx,.hwp"
              multiple
              onChange={(e) => {
                if (e.target.files?.length) {
                  addFiles(e.target.files);
                  e.target.value = '';
                }
              }}
              className="hidden"
            />
            <div className="w-11 h-11 mx-auto rounded-md bg-[#F1F5F9] text-[#1E3A8A] flex items-center justify-center">
              <Upload className="w-5 h-5" />
            </div>
            <p className="mt-3 text-sm font-semibold text-[#0F172A]">
              파일을 이곳에 끌어다 놓거나 선택하세요
            </p>
            <p className="mt-1 text-xs text-[#64748B]">
              PDF · HWPX · PPTX · HWP 지원 · 파일당 최대 25MB · 다중 파일 병합 가능
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="mt-4 px-4 py-2 text-xs font-semibold text-[#0F172A] bg-white border border-[#CBD5E1] hover:bg-[#F8F9FA] rounded-md transition-colors cursor-pointer"
            >
              파일 선택하기
            </button>
          </div>

          {/* Queued Files */}
          {queuedFiles.length > 0 && (
            <div className="bg-white border border-[#E2E8F0] rounded-lg divide-y divide-[#F1F5F9]">
              <div className="px-4 py-2.5 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#0F172A] tabular-nums">
                  변환 대기 파일 ({queuedFiles.length}개)
                </span>
                <button
                  type="button"
                  onClick={() => setQueuedFiles([])}
                  className="text-xs text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                >
                  모두 비우기
                </button>
              </div>
              {queuedFiles.map((file, index) => (
                <div key={`${file.name}_${file.size}`} className="px-4 py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileText className="w-4 h-4 text-[#475569] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#0F172A] truncate">{file.name}</p>
                      <p className="text-[11px] text-[#64748B] tabular-nums">
                        {file.name.split('.').pop()?.toUpperCase()} · {formatBytes(file.size)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeQueuedFile(index)}
                    aria-label={`${file.name} 제거`}
                    className="p-1 text-[#64748B] hover:text-[#B91C1C] rounded cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Conversion Options */}
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 space-y-3.5">
            <h2 className="text-xs font-semibold text-[#0F172A]">kordoc 변환 옵션</h2>

            <div>
              <label htmlFor="pages-range" className="block text-xs text-[#475569] mb-1">
                페이지 범위 지정 (선택)
              </label>
              <input
                id="pages-range"
                type="text"
                value={pagesInput}
                onChange={(e) => setPagesInput(e.target.value)}
                placeholder="예: 1-5, 8 (비워두면 전체 페이지 변환)"
                className="w-full px-3 py-2 text-xs bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1E3A8A] focus:ring-1 focus:ring-[#1E3A8A]"
              />
            </div>

            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={aiRefine}
                onChange={(e) => setAiRefine(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] text-[#1E3A8A] focus:ring-[#1E3A8A]"
              />
              <div>
                <span className="block text-xs font-medium text-[#0F172A]">
                  변환 후 AI 구조 정제 함께 적용
                </span>
                <span className="block text-[11px] text-[#64748B] mt-0.5">
                  원문 수치를 유지하면서 쪽번호·줄바꿈 노이즈를 정돈합니다.
                </span>
              </div>
            </label>

            <button
              type="button"
              onClick={handleConvert}
              disabled={isConverting || queuedFiles.length === 0}
              className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1D4ED8] disabled:bg-[#94A3B8] disabled:cursor-not-allowed rounded-md transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              {isConverting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>kordoc으로 마크다운 변환 중...</span>
                </>
              ) : (
                <span>kordoc으로 마크다운 변환</span>
              )}
            </button>
          </div>

          {errorMessage && (
            <div className="p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-lg flex items-start gap-2.5 text-xs text-[#991B1B]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <p className="leading-relaxed">{errorMessage}</p>
            </div>
          )}

          {noticeMessage && (
            <div className="p-3.5 bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg flex items-start gap-2.5 text-xs text-[#166534]">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <p className="leading-relaxed">{noticeMessage}</p>
            </div>
          )}

          {/* Quick Sample Loaders */}
          <div className="pt-2 border-t border-[#E2E8F0] space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-[#0F172A]">샘플 문서로 빠르게 체험</h2>
              <button
                type="button"
                onClick={handleStartBlank}
                className="text-xs font-medium text-[#1E3A8A] hover:underline cursor-pointer"
              >
                빈 문서로 직접 작성
              </button>
            </div>

            <div className="space-y-2">
              {SAMPLE_DOCUMENTS.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => handleLoadSample(sample)}
                  className="w-full text-left p-3.5 bg-white border border-[#E2E8F0] hover:border-[#1E3A8A]/50 rounded-lg transition-colors cursor-pointer"
                >
                  <p className="text-xs font-semibold text-[#0F172A]">{sample.title}</p>
                  <p className="text-[11px] text-[#64748B] mt-1">
                    {sample.sourceName} · {sample.summary}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Right: Converted Markdown Output & Outline */}
        <section className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-lg flex flex-col min-h-[620px]">
          <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[#0F172A]">변환된 마크다운 결과</h2>
              <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
                {project.sources.length > 0
                  ? `${project.sources.map((s) => `${s.name} (${s.format})`).join(', ')}`
                  : project.markdown
                    ? `직접 작성 문서 · ${project.markdown.length.toLocaleString()}자`
                    : '아직 변환된 문서가 없습니다'}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="flex items-center p-0.5 bg-[#F1F5F9] rounded-md">
                <button
                  type="button"
                  onClick={() => setPreviewMode('rendered')}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                    previewMode === 'rendered'
                      ? 'bg-white text-[#0F172A] shadow-xs'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  미리보기
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('raw')}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                    previewMode === 'raw'
                      ? 'bg-white text-[#0F172A] shadow-xs'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  마크다운 원문
                </button>
              </div>

              <button
                type="button"
                onClick={handleDownloadMd}
                disabled={!project.markdown.trim()}
                className="px-3 py-1.5 text-xs font-medium text-[#334155] bg-white border border-[#CBD5E1] hover:bg-[#F8F9FA] disabled:opacity-40 disabled:cursor-not-allowed rounded-md transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>.md 저장</span>
              </button>

              <button
                type="button"
                onClick={onNextStep}
                disabled={!project.markdown.trim()}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1D4ED8] disabled:bg-[#94A3B8] disabled:cursor-not-allowed rounded-md transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <span>AI 편집으로 이동</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {project.markdown.trim() ? (
            <div className="flex-1 flex flex-col">
              {/* Extracted Outline Strip */}
              {outline.length > 0 && (
                <div className="px-5 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center gap-2 overflow-x-auto text-xs text-[#475569]">
                  <span className="font-semibold text-[#0F172A] shrink-0">추출 목차</span>
                  <span aria-hidden="true" className="text-[#CBD5E1]">
                    |
                  </span>
                  <div className="flex items-center gap-2 whitespace-nowrap">
                    {outline.slice(0, 8).map((heading, idx) => (
                      <span key={`${heading.line}_${idx}`} className="inline-flex items-center gap-2">
                        {idx > 0 && <span aria-hidden="true">·</span>}
                        <span className={heading.level === 1 ? 'font-semibold text-[#0F172A]' : ''}>
                          {heading.text}
                        </span>
                      </span>
                    ))}
                    {outline.length > 8 && (
                      <span className="text-[#94A3B8] tabular-nums">외 {outline.length - 8}개</span>
                    )}
                  </div>
                </div>
              )}

              {/* Content Body */}
              <div className="p-6 flex-1 overflow-y-auto max-h-[680px]">
                {previewMode === 'rendered' ? (
                  <article className="md-preview max-w-none">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{project.markdown}</ReactMarkdown>
                  </article>
                ) : (
                  <pre className="font-mono text-xs leading-6 text-[#1E293B] whitespace-pre-wrap break-words">
                    {project.markdown}
                  </pre>
                )}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center px-8 py-16">
              <div className="w-12 h-12 rounded-md bg-[#F1F5F9] text-[#64748B] flex items-center justify-center">
                <BookOpen className="w-5 h-5" />
              </div>
              <h3 className="mt-4 text-sm font-semibold text-[#0F172A]">
                변환된 마크다운이 여기에 표시됩니다
              </h3>
              <p className="mt-1.5 text-xs text-[#64748B] max-w-sm leading-relaxed">
                좌측에서 PDF, HWPX, PPTX 파일을 업로드해 kordoc 변환을 실행하거나, 샘플 문서를 불러와 전체 보고서 작성 흐름을 바로 시작해 보세요.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
