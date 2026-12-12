import type { PipelineStep } from '../types/project';

interface TopBarProps {
  activeStep: PipelineStep;
  onSelectStep: (step: PipelineStep) => void;
  onNewProject: () => void;
  hasMarkdown: boolean;
  hasHwpx: boolean;
}

const PIPELINE_STEPS: Array<{ step: PipelineStep; label: string }> = [
  { step: 1, label: '01. 문서 변환' },
  { step: 2, label: '02. AI 편집' },
  { step: 3, label: '03. 보고서 생성' },
  { step: 4, label: '04. rhwp 편집' },
];

export function TopBar({
  activeStep,
  onSelectStep,
  onNewProject,
  hasMarkdown,
  hasHwpx,
}: TopBarProps) {
  return (
    <header className="h-14 shrink-0 bg-white border-b border-[#E2E8F0] px-6 flex items-center justify-between gap-8">
      {/* Zone 1: Single wordmark */}
      <button
        type="button"
        onClick={() => onSelectStep(1)}
        className="font-editorial text-[17px] font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] rounded-sm"
      >
        DocSlayer
      </button>

      {/* Zone 2: 4-step single-line pipeline navigation */}
      <nav aria-label="문서 제작 단계" className="flex items-center gap-6 overflow-x-auto">
        {PIPELINE_STEPS.map(({ step, label }) => {
          const isActive = activeStep === step;
          const isReady =
            step === 1 ||
            step === 2 ||
            (step === 3 && hasMarkdown) ||
            (step === 4 && hasHwpx);

          return (
            <button
              key={step}
              type="button"
              onClick={() => onSelectStep(step)}
              className={`relative h-14 flex items-center text-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] ${
                isActive
                  ? 'font-semibold text-[#1E3A8A]'
                  : isReady
                    ? 'font-medium text-[#475569] hover:text-[#0F172A]'
                    : 'font-normal text-[#94A3B8] hover:text-[#475569]'
              }`}
              aria-current={isActive ? 'step' : undefined}
            >
              <span>{label}</span>
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#1E3A8A]"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Single primary action */}
      <div className="shrink-0">
        <button
          type="button"
          onClick={onNewProject}
          className="px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1D4ED8] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#1E3A8A]"
        >
          새 프로젝트
        </button>
      </div>
    </header>
  );
}
