import { useEffect, useRef, useState } from 'react';
import { createStudio } from '@rhwp/editor';
import type { RhwpEditor } from '@rhwp/editor';
import {
  ArrowLeft,
  Download,
  Save,
  RotateCcw,
  RefreshCw,
  Loader2,
  AlertCircle,
  CheckCircle2,
  FileText,
} from 'lucide-react';
import type { DocumentProject } from '../types/project';
import { formatBytes, formatRelativeDate, triggerBinaryDownload } from '../lib/samples';

interface StageRhwpEditorProps {
  project: DocumentProject;
  onSaveEditedHwpx: (bytes: Uint8Array) => void;
  onResetToGenerated: () => void;
  onBackToGenerator: () => void;
}

export function StageRhwpEditor({
  project,
  onSaveEditedHwpx,
  onResetToGenerated,
  onBackToGenerator,
}: StageRhwpEditorProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const studioRef = useRef<RhwpEditor | null>(null);

  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [errorText, setErrorText] = useState<string | null>(null);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const artifact = project.hwpxArtifact;

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 3500);
  };

  useEffect(() => {
    if (!artifact || !containerRef.current) {
      setStatus('idle');
      return;
    }

    let cancelled = false;
    const targetContainer = containerRef.current;
    targetContainer.innerHTML = '';

    setStatus('loading');
    setErrorText(null);
    setPageCount(null);

    const mountEditor = async () => {
      try {
        const studio = await createStudio(targetContainer, {
          width: '100%',
          height: '100%',
          plugins: ['hwpctrl'],
          chrome: {
            menu: true,
            toolbar: true,
            statusbar: true,
          },
          requestTimeoutMs: 60000,
        });

        if (cancelled) {
          studio.destroy();
          return;
        }

        studioRef.current = studio;

        // Always copy bytes into a fresh ArrayBuffer so transferable MessageChannel calls never detach stored bytes
        const sourceBytes = artifact.editedBytes ?? artifact.generatedBytes;
        const freshCopy = new Uint8Array(sourceBytes.byteLength);
        freshCopy.set(sourceBytes);

        const loadResult = await studio.loadFile(freshCopy.buffer, artifact.fileName);

        if (cancelled) {
          studio.destroy();
          studioRef.current = null;
          return;
        }

        setPageCount(loadResult?.pageCount ?? null);
        setStatus('ready');
      } catch (err) {
        if (cancelled) return;
        console.error('[rhwp] Failed to mount or load HWPX:', err);
        setStatus('error');
        setErrorText(
          err instanceof Error
            ? err.message
            : 'rhwp 웹 에디터를 불러오는 중 문제가 발생했습니다. 잠시 후 다시 시도하거나 생성된 HWPX 파일을 직접 다운로드하세요.',
        );
      }
    };

    mountEditor();

    return () => {
      cancelled = true;
      if (studioRef.current) {
        try {
          studioRef.current.destroy();
        } catch {
          // ignore teardown errors
        }
        studioRef.current = null;
      }
      targetContainer.innerHTML = '';
    };
  }, [artifact?.generatedAt, artifact?.fileName, reloadNonce]);

  const handleSaveToLocal = async () => {
    if (!artifact) return;
    setIsExporting(true);
    setErrorText(null);
    try {
      let bytesToSave: Uint8Array;
      if (studioRef.current && status === 'ready') {
        bytesToSave = await studioRef.current.exportHwpx();
        await studioRef.current.notifySaved?.(artifact.fileName).catch(() => undefined);
      } else {
        bytesToSave = artifact.editedBytes ?? artifact.generatedBytes;
      }
      onSaveEditedHwpx(bytesToSave);
      showToast('rhwp 최종 편집본을 브라우저 로컬 프로젝트에 저장했습니다.');
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : '편집본을 추출해 저장하는 중 오류가 발생했습니다.',
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownload = async (format: 'hwpx' | 'hwp') => {
    if (!artifact) return;
    setIsExporting(true);
    setErrorText(null);
    try {
      const baseName = artifact.fileName.replace(/\.hwpx$/i, '');

      if (format === 'hwpx') {
        let bytes: Uint8Array;
        if (studioRef.current && status === 'ready') {
          bytes = await studioRef.current.exportHwpx();
          onSaveEditedHwpx(bytes);
        } else {
          bytes = artifact.editedBytes ?? artifact.generatedBytes;
        }
        triggerBinaryDownload(bytes, `${baseName}.hwpx`, 'application/hwp+zip');
        showToast(`${baseName}.hwpx 파일을 다운로드했습니다.`);
      } else {
        if (!studioRef.current || status !== 'ready') {
          throw new Error('HWP 형식 내보내기는 rhwp 에디터가 로드된 상태에서 사용할 수 있습니다.');
        }
        const hwpBytes = await studioRef.current.exportHwp();
        triggerBinaryDownload(hwpBytes, `${baseName}.hwp`, 'application/x-hwp');
        showToast(`${baseName}.hwp 파일을 다운로드했습니다.`);
      }
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : '문서 내보내기 중 오류가 발생했습니다.',
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleResetOriginal = async () => {
    if (!artifact) return;
    onResetToGenerated();
    setReloadNonce((n) => n + 1);
    showToast('3단계에서 생성된 원본 HWPX로 초기화했습니다.');
  };

  if (!artifact) {
    return (
      <div className="h-full flex flex-col items-center justify-center bg-[#F8F9FA] px-6 text-center">
        <div className="w-12 h-12 rounded-md bg-white border border-[#E2E8F0] text-[#475569] flex items-center justify-center">
          <FileText className="w-5 h-5" />
        </div>
        <h2 className="font-editorial text-xl font-bold text-[#0F172A] mt-4">
          아직 생성된 HWPX 보고서가 없습니다
        </h2>
        <p className="text-sm text-[#64748B] mt-2 max-w-md leading-relaxed">
          3단계에서 보고서 프리셋을 선택해 HWPX 파일을 생성하면 이곳의 rhwp 웹 한글 에디터에 자동으로 열립니다.
        </p>
        <button
          type="button"
          onClick={onBackToGenerator}
          className="mt-5 px-4 py-2.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1D4ED8] rounded-md transition-colors cursor-pointer"
        >
          3단계 보고서 생성으로 이동
        </button>
      </div>
    );
  }

  const activeBytes = artifact.editedBytes ?? artifact.generatedBytes;

  return (
    <div className="h-full flex flex-col min-h-0 bg-[#F8F9FA]">
      {/* Slim Contextual Action Bar */}
      <div className="px-5 py-2.5 bg-white border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToGenerator}
            className="px-2.5 py-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] rounded-md transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>서식 재설정</span>
          </button>

          <span aria-hidden="true" className="h-4 w-px bg-[#E2E8F0]" />

          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#0F172A] truncate">{artifact.fileName}</p>
            <div className="flex items-center gap-1.5 text-[11px] text-[#64748B] tabular-nums">
              <span>{formatBytes(activeBytes.byteLength)}</span>
              {pageCount !== null && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{pageCount}쪽</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>
                {artifact.lastSavedAt
                  ? `편집본 저장됨 (${formatRelativeDate(artifact.lastSavedAt)})`
                  : `생성됨 (${formatRelativeDate(artifact.generatedAt)})`}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {artifact.editedBytes && (
            <button
              type="button"
              onClick={handleResetOriginal}
              disabled={isExporting}
              className="px-2.5 py-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] bg-white border border-[#CBD5E1] hover:bg-[#F8F9FA] rounded-md transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>생성 원본 복구</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            disabled={status === 'loading'}
            title="rhwp 에디터 다시 불러오기"
            className="px-2.5 py-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] bg-white border border-[#CBD5E1] hover:bg-[#F8F9FA] rounded-md transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${status === 'loading' ? 'animate-spin' : ''}`} />
            <span>새로고침</span>
          </button>

          <button
            type="button"
            onClick={handleSaveToLocal}
            disabled={isExporting || status !== 'ready'}
            className="px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#CBD5E1] hover:bg-[#F8F9FA] disabled:opacity-40 rounded-md transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            <span>편집본 저장</span>
          </button>

          <button
            type="button"
            onClick={() => handleDownload('hwp')}
            disabled={isExporting || status !== 'ready'}
            className="px-3 py-1.5 text-xs font-medium text-[#334155] bg-white border border-[#CBD5E1] hover:bg-[#F8F9FA] disabled:opacity-40 rounded-md transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>.hwp</span>
          </button>

          <button
            type="button"
            onClick={() => handleDownload('hwpx')}
            disabled={isExporting}
            className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1D4ED8] disabled:bg-[#94A3B8] rounded-md transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            {isExporting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>최종 HWPX 다운로드</span>
          </button>
        </div>
      </div>

      {/* Inline Feedback Banners */}
      {toastMessage && (
        <div className="px-5 py-2 bg-[#F0FDF4] border-b border-[#BBF7D0] flex items-center gap-2 text-xs text-[#166534] shrink-0">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {errorText && (
        <div className="px-5 py-2.5 bg-[#FEF2F2] border-b border-[#FECACA] flex items-center justify-between gap-3 text-xs text-[#991B1B] shrink-0">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorText}</span>
          </div>
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="px-2.5 py-1 font-semibold bg-white border border-[#FCA5A5] rounded hover:bg-[#FEF2F2] cursor-pointer shrink-0"
          >
            다시 시도
          </button>
        </div>
      )}

      {/* Full-Bleed Embedded rhwp Studio Container */}
      <div className="relative flex-1 min-h-0 bg-[#E2E8F0]">
        <div ref={containerRef} className="w-full h-full" />

        {status === 'loading' && (
          <div className="absolute inset-0 bg-[#F8F9FA]/95 flex flex-col items-center justify-center z-10 px-6 text-center">
            <Loader2 className="w-7 h-7 animate-spin text-[#1E3A8A]" />
            <p className="mt-3 text-sm font-semibold text-[#0F172A]">
              rhwp 한글 에디터에 보고서를 불러오는 중입니다
            </p>
            <p className="mt-1 text-xs text-[#64748B]">
              WASM 한글 엔진 초기화 및 페이지 조판이 완료되면 바로 편집할 수 있습니다.
            </p>
          </div>
        )}

        {status === 'error' && (
          <div className="absolute inset-0 bg-[#F8F9FA] flex flex-col items-center justify-center z-10 px-6 text-center">
            <div className="w-12 h-12 rounded-md bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] flex items-center justify-center">
              <AlertCircle className="w-5 h-5" />
            </div>
            <h3 className="mt-4 text-sm font-semibold text-[#0F172A]">
              rhwp 에디터를 연결하지 못했습니다
            </h3>
            <p className="mt-1.5 text-xs text-[#64748B] max-w-md leading-relaxed">
              {errorText || '네트워크 또는 브라우저 보안 정책으로 인해 rhwp 스튜디오 임베드가 지연되었습니다.'}
            </p>
            <div className="mt-5 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="px-4 py-2 text-xs font-semibold text-[#0F172A] bg-white border border-[#CBD5E1] hover:bg-[#F8F9FA] rounded-md cursor-pointer"
              >
                rhwp 다시 불러오기
              </button>
              <button
                type="button"
                onClick={() => handleDownload('hwpx')}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1D4ED8] rounded-md cursor-pointer"
              >
                생성된 HWPX 바로 다운로드
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
