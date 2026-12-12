import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  ArrowRight,
  Download,
  Loader2,
  AlertCircle,
  Check,
  FileOutput,
} from 'lucide-react';
import type {
  DocumentProject,
  HwpxArtifact,
  ReportConfig,
  ReportPresetId,
} from '../types/project';
import { extractOutline, triggerBinaryDownload } from '../lib/samples';

interface StageReportGeneratorProps {
  project: DocumentProject;
  onUpdateConfig: (patch: Partial<ReportConfig>) => void;
  onGeneratedHwpx: (artifact: HwpxArtifact, openEditor: boolean) => void;
  onGoToEditor: () => void;
}

const PRESETS: Array<{
  id: ReportPresetId;
  title: string;
  subtitle: string;
  details: string;
}> = [
  {
    id: 'public',
    title: '공공 보고서',
    subtitle: '개조식 · 함초롬바탕 · 표지 장식 바',
    details: '행정·공공기관 보고서에 맞춘 개조식 항목부호(□ ○ - ㆍ)와 공문서 표 서식을 적용합니다.',
  },
  {
    id: 'business',
    title: '비즈니스 기획안',
    subtitle: '맑은 고딕 · 핵심 지표 강조 · 모던 여백',
    details: '기업 전략 보고서와 제안서에 적합한 고딕 타이포그래피와 간결한 계층 서식을 적용합니다.',
  },
  {
    id: 'research',
    title: '학술·연구 보고서',
    subtitle: '명조 본문 · 표준 번호 체계 · 수식 지원',
    details: '연구 보고서 및 기술 문서에 맞춘 명조 본문, 165% 줄간격, 인라인 수식($...$) 변환을 지원합니다.',
  },
];

export function StageReportGenerator({
  project,
  onUpdateConfig,
  onGeneratedHwpx,
  onGoToEditor,
}: StageReportGeneratorProps) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const config = project.reportConfig;
  const outline = extractOutline(project.markdown).filter((h) => h.level === 2 || h.level === 3);

  const handleGenerate = async (mode: 'open-rhwp' | 'download-only') => {
    if (!project.markdown.trim()) {
      setErrorMessage('보고서를 생성할 마크다운 본문이 비어 있습니다. 1단계나 2단계에서 내용을 먼저 작성해 주세요.');
      return;
    }

    setIsGenerating(true);
    setErrorMessage(null);

    try {
      const response = await fetch('/api/hwpx/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          markdown: project.markdown,
          ...config,
        }),
      });

      if (!response.ok) {
        const errBody = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || 'HWPX 보고서 생성에 실패했습니다.');
      }

      const arrayBuffer = await response.arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);

      const validHeader = response.headers.get('X-Hwpx-Valid');
      const warningsHeader = response.headers.get('X-Hwpx-Warnings');
      let warnings: string[] = [];
      if (warningsHeader) {
        try {
          warnings = JSON.parse(decodeURIComponent(warningsHeader)) as string[];
        } catch {
          warnings = [];
        }
      }

      const safeTitle = (config.reportTitle.trim() || project.title || '한결_보고서')
        .replace(/[\\/:*?"<>|]/g, '_')
        .slice(0, 60);
      const fileName = `${safeTitle}.hwpx`;

      const artifact: HwpxArtifact = {
        fileName,
        generatedBytes: bytes,
        editedBytes: null,
        generatedAt: new Date().toISOString(),
        lastSavedAt: null,
        preset: config.preset,
        warnings,
        valid: validHeader !== 'false',
      };

      if (mode === 'download-only') {
        triggerBinaryDownload(bytes, fileName, 'application/hwp+zip');
        onGeneratedHwpx(artifact, false);
      } else {
        onGeneratedHwpx(artifact, true);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'HWPX 생성 중 오류가 발생했습니다.');
    } finally {
      setIsGenerating(false);
    }
  };

  const presetFontClass =
    config.preset === 'business' ? 'font-sans' : 'font-editorial';

  return (
    <div className="h-full overflow-y-auto bg-[#F8F9FA]">
      <div className="max-w-[1360px] mx-auto px-6 py-7 grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* Left: Report Preset & Metadata Settings */}
        <section className="lg:col-span-5 space-y-5">
          <div>
            <p className="text-xs font-medium text-[#1E3A8A]">03. 보고서 자동 생성</p>
            <h1 className="font-editorial text-2xl font-bold text-[#0F172A] mt-1 tracking-tight text-balance">
              보고서 서식 프리셋을 선택하고 HWPX를 생성하세요
            </h1>
            <p className="text-sm text-[#475569] mt-1.5 leading-relaxed">
              편집한 마크다운을 선택한 양식에 맞춰 표준 OWPML 규격의 HWPX 파일로 자동 조판합니다.
            </p>
          </div>

          {/* 3 Preset Selector */}
          <div className="space-y-2.5">
            <h2 className="text-xs font-semibold text-[#0F172A]">보고서 양식 프리셋</h2>
            <div className="space-y-2">
              {PRESETS.map((preset) => {
                const selected = config.preset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onUpdateConfig({ preset: preset.id })}
                    className={`w-full text-left p-4 rounded-lg border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#EFF6FF]/60 border-[#1E3A8A]'
                        : 'bg-white border-[#E2E8F0] hover:border-[#94A3B8]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-sm font-semibold ${
                          selected ? 'text-[#1E3A8A]' : 'text-[#0F172A]'
                        }`}
                      >
                        {preset.title}
                      </span>
                      {selected && <Check className="w-4 h-4 text-[#1E3A8A] shrink-0" />}
                    </div>
                    <p className="text-[11px] font-medium text-[#475569] mt-0.5">
                      {preset.subtitle}
                    </p>
                    <p className="text-xs text-[#64748B] mt-1.5 leading-relaxed">
                      {preset.details}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Metadata Form */}
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 space-y-3.5">
            <h2 className="text-xs font-semibold text-[#0F172A]">표지 및 문서 정보</h2>

            <div>
              <label htmlFor="report-title" className="block text-xs text-[#475569] mb-1">
                보고서 제목
              </label>
              <input
                id="report-title"
                type="text"
                value={config.reportTitle}
                onChange={(e) => onUpdateConfig({ reportTitle: e.target.value })}
                placeholder="예: 2026년 지역 디지털 행정혁신 추진계획"
                className="w-full px-3 py-2 text-xs bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>

            <div>
              <label htmlFor="report-subtitle" className="block text-xs text-[#475569] mb-1">
                부제목 (선택)
              </label>
              <input
                id="report-subtitle"
                type="text"
                value={config.subtitle}
                onChange={(e) => onUpdateConfig({ subtitle: e.target.value })}
                placeholder="핵심 부제 또는 보고 요지"
                className="w-full px-3 py-2 text-xs bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="report-org" className="block text-xs text-[#475569] mb-1">
                  작성 기관 / 본부
                </label>
                <input
                  id="report-org"
                  type="text"
                  value={config.organization}
                  onChange={(e) => onUpdateConfig({ organization: e.target.value })}
                  placeholder="예: 디지털정책기획단"
                  className="w-full px-3 py-2 text-xs bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
              <div>
                <label htmlFor="report-author" className="block text-xs text-[#475569] mb-1">
                  담당 부서 / 작성자
                </label>
                <input
                  id="report-author"
                  type="text"
                  value={config.author}
                  onChange={(e) => onUpdateConfig({ author: e.target.value })}
                  placeholder="예: 정책기획팀"
                  className="w-full px-3 py-2 text-xs bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="report-date" className="block text-xs text-[#475569] mb-1">
                작성일자
              </label>
              <input
                id="report-date"
                type="text"
                value={config.date}
                onChange={(e) => onUpdateConfig({ date: e.target.value })}
                placeholder="2026. 12. 12."
                className="w-full px-3 py-2 text-xs bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] tabular-nums focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>

            <div className="pt-2 border-t border-[#F1F5F9] grid grid-cols-2 gap-2.5">
              {(
                [
                  { key: 'includeCover', label: '표지 페이지 생성' },
                  { key: 'includeSummaryBox', label: '상단 메타 요약 포함' },
                  { key: 'includeToc', label: '목차 페이지 생성' },
                  { key: 'includePageNumbers', label: '페이지 번호 표시' },
                ] as const
              ).map((opt) => (
                <label
                  key={opt.key}
                  className="flex items-center gap-2 text-xs text-[#334155] cursor-pointer select-none"
                >
                  <input
                    type="checkbox"
                    checked={config[opt.key]}
                    onChange={(e) => onUpdateConfig({ [opt.key]: e.target.checked })}
                    className="h-4 w-4 rounded border-[#CBD5E1] text-[#1E3A8A] focus:ring-[#1E3A8A]"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          {errorMessage && (
            <div className="p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-lg flex items-start gap-2.5 text-xs text-[#991B1B]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <p className="leading-relaxed">{errorMessage}</p>
            </div>
          )}

          {/* Action Buttons */}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => handleGenerate('open-rhwp')}
              disabled={isGenerating || !project.markdown.trim()}
              className="w-full py-3 px-4 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1D4ED8] disabled:bg-[#94A3B8] disabled:cursor-not-allowed rounded-md transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>HWPX 보고서를 생성하고 있습니다...</span>
                </>
              ) : (
                <>
                  <FileOutput className="w-4 h-4" />
                  <span>HWPX 보고서 생성 및 rhwp에서 열기</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleGenerate('download-only')}
                disabled={isGenerating || !project.markdown.trim()}
                className="flex-1 py-2.5 px-3 text-xs font-medium text-[#334155] bg-white border border-[#CBD5E1] hover:bg-[#F8F9FA] disabled:opacity-40 rounded-md transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>HWPX 생성 및 즉시 다운로드</span>
              </button>

              {project.hwpxArtifact && (
                <button
                  type="button"
                  onClick={onGoToEditor}
                  className="py-2.5 px-3 text-xs font-medium text-[#1E3A8A] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-md transition-colors cursor-pointer whitespace-nowrap"
                >
                  기존 HWPX 편집
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Right: A4 Proportioned Editorial Report Preview */}
        <section className="lg:col-span-7">
          <div className="bg-[#EEF1F5] border border-[#E2E8F0] rounded-lg p-6 lg:p-8">
            <div className="flex items-center justify-between mb-4 text-xs text-[#475569]">
              <span className="font-semibold text-[#0F172A]">A4 보고서 레이아웃 미리보기</span>
              <span className="tabular-nums">
                210 × 297 mm · {PRESETS.find((p) => p.id === config.preset)?.title}
              </span>
            </div>

            {/* A4 Sheet */}
            <div className="bg-white border border-[#CBD5E1] shadow-sm mx-auto max-w-[740px] min-h-[820px] p-10 md:p-12 flex flex-col">
              {/* Preset-specific Header Banner / Cover Header */}
              <div
                className={`pb-6 mb-6 ${
                  config.preset === 'public'
                    ? 'border-b-2 border-[#1E3A8A] text-center'
                    : config.preset === 'business'
                      ? 'border-b border-[#0F172A] text-left'
                      : 'border-b border-[#CBD5E1] text-center'
                }`}
              >
                {config.includeCover && (
                  <p className="text-[11px] font-medium text-[#64748B] tracking-wide mb-2">
                    {config.organization || '작성 기관명'}
                    {config.author ? ` · ${config.author}` : ''}
                    {config.date ? ` · ${config.date}` : ''}
                  </p>
                )}

                <h2
                  className={`${presetFontClass} text-2xl font-bold tracking-tight ${
                    config.preset === 'public' ? 'text-[#1E3A8A]' : 'text-[#0F172A]'
                  }`}
                >
                  {config.reportTitle || project.title || '보고서 제목'}
                </h2>

                {config.subtitle && (
                  <p className="mt-2 text-sm text-[#475569]">{config.subtitle}</p>
                )}
              </div>

              {/* Optional Summary Meta Table */}
              {config.includeSummaryBox && (
                <div className="mb-6 border border-[#CBD5E1] bg-[#F8FAFC] px-4 py-3 text-xs text-[#334155] flex flex-wrap items-center justify-between gap-2 tabular-nums">
                  <span>작성 기관: {config.organization || '미지정'}</span>
                  <span>담당: {config.author || '미지정'}</span>
                  <span>작성일: {config.date || '미지정'}</span>
                </div>
              )}

              {/* Optional TOC Preview */}
              {config.includeToc && outline.length > 0 && (
                <div className="mb-7 pb-5 border-b border-[#E2E8F0]">
                  <p className="text-xs font-semibold text-[#0F172A] mb-2">목차</p>
                  <ol className="space-y-1 text-xs text-[#334155]">
                    {outline.map((h, idx) => (
                      <li
                        key={`${h.line}_${idx}`}
                        className={h.level === 3 ? 'pl-4 text-[#64748B]' : 'font-medium'}
                      >
                        {h.text}
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {/* Rendered Report Body */}
              <div className={`flex-1 md-preview ${presetFontClass}`}>
                {project.markdown.trim() ? (
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{project.markdown}</ReactMarkdown>
                ) : (
                  <p className="text-xs text-[#94A3B8] text-center py-20">
                    마크다운 내용이 없습니다. 1단계 또는 2단계에서 문서를 먼저 준비해 주세요.
                  </p>
                )}
              </div>

              {/* Footer Page Number */}
              {config.includePageNumbers && (
                <div className="mt-10 pt-3 border-t border-[#F1F5F9] text-center text-[11px] text-[#64748B] tabular-nums">
                  - 1 -
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
