import { useState } from 'react';
import { PanelLeftClose, PanelLeftOpen, Trash2, Check, X, Pencil } from 'lucide-react';
import type { DocumentProject, PipelineStep } from '../types/project';
import { formatRelativeDate } from '../lib/samples';

interface ProjectSidebarProps {
  projects: DocumentProject[];
  activeProjectId: string;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onSelectProject: (id: string) => void;
  onRenameProject: (id: string, title: string) => void;
  onDeleteProject: (id: string) => void;
}

const STEP_LABELS: Record<PipelineStep, string> = {
  1: '1단계 변환',
  2: '2단계 편집',
  3: '3단계 생성',
  4: '4단계 rhwp',
};

export function ProjectSidebar({
  projects,
  activeProjectId,
  collapsed,
  onToggleCollapse,
  onSelectProject,
  onRenameProject,
  onDeleteProject,
}: ProjectSidebarProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');

  const startRename = (project: DocumentProject) => {
    setEditingId(project.id);
    setDraftTitle(project.title);
  };

  const commitRename = () => {
    if (editingId && draftTitle.trim()) {
      onRenameProject(editingId, draftTitle.trim());
    }
    setEditingId(null);
    setDraftTitle('');
  };

  if (collapsed) {
    return (
      <aside className="w-12 shrink-0 bg-white border-r border-[#E2E8F0] flex flex-col items-center py-3">
        <button
          type="button"
          onClick={onToggleCollapse}
          title="프로젝트 목록 펼치기"
          aria-label="프로젝트 목록 펼치기"
          className="w-9 h-9 flex items-center justify-center rounded-md text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F3F5] transition-colors cursor-pointer"
        >
          <PanelLeftOpen className="w-4 h-4" />
        </button>
      </aside>
    );
  }

  return (
    <aside className="w-[248px] shrink-0 bg-white border-r border-[#E2E8F0] flex flex-col min-h-0">
      <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between">
        <div className="min-w-0">
          <h2 className="text-xs font-semibold text-[#0F172A] tracking-tight">로컬 프로젝트</h2>
          <p className="text-[11px] text-[#64748B] mt-0.5 tabular-nums">
            브라우저 저장 · {projects.length}건
          </p>
        </div>
        <button
          type="button"
          onClick={onToggleCollapse}
          title="프로젝트 목록 접기"
          aria-label="프로젝트 목록 접기"
          className="w-8 h-8 flex items-center justify-center rounded-md text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F3F5] transition-colors cursor-pointer"
        >
          <PanelLeftClose className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-[#F1F5F9]">
        {projects.map((project) => {
          const isActive = project.id === activeProjectId;
          const isEditing = editingId === project.id;

          return (
            <div
              key={project.id}
              className={`group px-4 py-3 transition-colors ${
                isActive ? 'bg-[#EFF6FF]/70' : 'hover:bg-[#F8F9FA]'
              }`}
            >
              {isEditing ? (
                <div className="flex items-center gap-1">
                  <input
                    type="text"
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitRename();
                      if (e.key === 'Escape') setEditingId(null);
                    }}
                    autoFocus
                    className="w-full text-xs px-2 py-1 border border-[#1E3A8A] rounded bg-white text-[#0F172A] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={commitRename}
                    aria-label="이름 저장"
                    className="p-1 text-[#15803D] hover:bg-[#F1F3F5] rounded cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    aria-label="취소"
                    className="p-1 text-[#64748B] hover:bg-[#F1F3F5] rounded cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectProject(project.id)}
                    className="flex-1 min-w-0 text-left cursor-pointer focus-visible:outline-none"
                  >
                    <p
                      className={`text-[13px] truncate ${
                        isActive ? 'font-semibold text-[#1E3A8A]' : 'font-medium text-[#0F172A]'
                      }`}
                    >
                      {project.title}
                    </p>
                    <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#64748B] tabular-nums">
                      <span>{STEP_LABELS[project.activeStep]}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatRelativeDate(project.updatedAt)}</span>
                      {project.hwpxArtifact && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#15803D]">HWPX</span>
                        </>
                      )}
                    </div>
                  </button>

                  <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                    <button
                      type="button"
                      onClick={() => startRename(project)}
                      title="프로젝트 이름 변경"
                      aria-label="프로젝트 이름 변경"
                      className="p-1 text-[#64748B] hover:text-[#0F172A] rounded cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {projects.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteProject(project.id)}
                        title="프로젝트 삭제"
                        aria-label="프로젝트 삭제"
                        className="p-1 text-[#64748B] hover:text-[#B91C1C] rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
}
