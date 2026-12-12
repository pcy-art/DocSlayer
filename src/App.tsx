import { useCallback, useEffect, useRef, useState } from 'react';
import { TopBar } from './components/TopBar';
import { ProjectSidebar } from './components/ProjectSidebar';
import { StageConvert } from './components/StageConvert';
import { StageAiEditor } from './components/StageAiEditor';
import { StageReportGenerator } from './components/StageReportGenerator';
import { StageRhwpEditor } from './components/StageRhwpEditor';
import {
  createBlankProject,
  deleteProjectById,
  getStoredActiveProjectId,
  loadAllProjects,
  saveProject,
  setStoredActiveProjectId,
} from './lib/storage';
import { extractDocumentTitle } from './lib/samples';
import type {
  ChatMessage,
  DocumentProject,
  HwpxArtifact,
  MarkdownRevision,
  PipelineStep,
  ReportConfig,
  SourceDocumentMeta,
} from './types/project';

export default function App() {
  const [projects, setProjects] = useState<DocumentProject[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string>('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [isBooting, setIsBooting] = useState<boolean>(true);

  const saveTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  useEffect(() => {
    let mounted = true;
    const init = async () => {
      const stored = await loadAllProjects();
      if (!mounted) return;

      if (stored.length > 0) {
        const savedActive = getStoredActiveProjectId();
        const found = stored.find((p) => p.id === savedActive);
        setProjects(stored);
        setActiveProjectId(found ? found.id : stored[0].id);
      } else {
        const initial = createBlankProject('새 보고서 프로젝트');
        await saveProject(initial);
        if (!mounted) return;
        setProjects([initial]);
        setActiveProjectId(initial.id);
        setStoredActiveProjectId(initial.id);
      }
      setIsBooting(false);
    };

    init();
    return () => {
      mounted = false;
      saveTimersRef.current.forEach((timer) => clearTimeout(timer));
      saveTimersRef.current.clear();
    };
  }, []);

  const schedulePersist = useCallback((project: DocumentProject, immediate = false) => {
    const existing = saveTimersRef.current.get(project.id);
    if (existing) {
      clearTimeout(existing);
    }

    if (immediate) {
      saveTimersRef.current.delete(project.id);
      void saveProject(project);
      return;
    }

    const timer = setTimeout(() => {
      saveTimersRef.current.delete(project.id);
      void saveProject(project);
    }, 350);

    saveTimersRef.current.set(project.id, timer);
  }, []);

  const mutateActiveProject = useCallback(
    (updater: (prev: DocumentProject) => DocumentProject, immediate = false) => {
      setProjects((prevList) =>
        prevList.map((proj) => {
          if (proj.id !== activeProjectId) return proj;
          const updated = {
            ...updater(proj),
            updatedAt: new Date().toISOString(),
          };
          schedulePersist(updated, immediate);
          return updated;
        }),
      );
    },
    [activeProjectId, schedulePersist],
  );

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? projects[0] ?? null;

  const handleSelectProject = (id: string) => {
    setActiveProjectId(id);
    setStoredActiveProjectId(id);
  };

  const handleNewProject = () => {
    const nextIndex = projects.length + 1;
    const created = createBlankProject(`새 보고서 프로젝트 ${nextIndex}`);
    setProjects((prev) => [created, ...prev]);
    setActiveProjectId(created.id);
    setStoredActiveProjectId(created.id);
    schedulePersist(created, true);
  };

  const handleRenameProject = (id: string, title: string) => {
    setProjects((prev) =>
      prev.map((proj) => {
        if (proj.id !== id) return proj;
        const updated: DocumentProject = {
          ...proj,
          title,
          updatedAt: new Date().toISOString(),
          reportConfig: {
            ...proj.reportConfig,
            reportTitle:
              proj.reportConfig.reportTitle === proj.title ? title : proj.reportConfig.reportTitle,
          },
        };
        schedulePersist(updated, true);
        return updated;
      }),
    );
  };

  const handleDeleteProject = (id: string) => {
    setProjects((prev) => {
      const remaining = prev.filter((p) => p.id !== id);
      if (remaining.length === 0) {
        const fallback = createBlankProject('새 보고서 프로젝트');
        setActiveProjectId(fallback.id);
        setStoredActiveProjectId(fallback.id);
        schedulePersist(fallback, true);
        return [fallback];
      }
      if (id === activeProjectId) {
        setActiveProjectId(remaining[0].id);
        setStoredActiveProjectId(remaining[0].id);
      }
      return remaining;
    });
    void deleteProjectById(id);
  };

  const handleSelectStep = (step: PipelineStep) => {
    mutateActiveProject((proj) => ({ ...proj, activeStep: step }), true);
    if (step === 4) {
      setSidebarCollapsed(true);
    }
  };

  const handleConverted = (payload: {
    markdown: string;
    sources: SourceDocumentMeta[];
    inferredTitle?: string;
    presetHint?: 'public' | 'business' | 'research';
    metaHint?: {
      subtitle?: string;
      organization?: string;
      author?: string;
    };
  }) => {
    mutateActiveProject((proj) => {
      const detectedTitle =
        payload.inferredTitle ||
        extractDocumentTitle(
          payload.markdown,
          payload.sources[0]?.name.replace(/\.[^.]+$/, '') || proj.title,
        );

      const isDefaultTitle = proj.title.startsWith('새 보고서 프로젝트');
      const nextTitle = isDefaultTitle ? detectedTitle : proj.title;

      return {
        ...proj,
        title: nextTitle,
        sources: payload.sources,
        rawMarkdown: payload.markdown,
        markdown: payload.markdown,
        reportConfig: {
          ...proj.reportConfig,
          preset: payload.presetHint ?? proj.reportConfig.preset,
          reportTitle: detectedTitle,
          subtitle: payload.metaHint?.subtitle ?? proj.reportConfig.subtitle,
          organization: payload.metaHint?.organization ?? proj.reportConfig.organization,
          author: payload.metaHint?.author ?? proj.reportConfig.author,
        },
      };
    }, true);
  };

  const handleChangeMarkdown = (markdown: string) => {
    mutateActiveProject((proj) => ({
      ...proj,
      markdown,
    }));
  };

  const handleApplyRevision = (newMarkdown: string, label: string, messageId?: string) => {
    mutateActiveProject((proj) => {
      const snapshot: MarkdownRevision = {
        id: `rev_${Date.now()}`,
        label: `적용 전 스냅샷 (${label})`,
        markdown: proj.markdown,
        createdAt: new Date().toISOString(),
      };

      const updatedChat = messageId
        ? proj.chatMessages.map((m) =>
            m.id === messageId ? { ...m, applied: true, reverted: false } : m,
          )
        : proj.chatMessages;

      return {
        ...proj,
        markdown: newMarkdown,
        revisions: [snapshot, ...proj.revisions].slice(0, 20),
        chatMessages: updatedChat,
      };
    }, true);
  };

  const handleRestoreRevision = (revision: MarkdownRevision) => {
    mutateActiveProject((proj) => {
      const currentBackup: MarkdownRevision = {
        id: `rev_${Date.now()}`,
        label: '복원 직전 문서',
        markdown: proj.markdown,
        createdAt: new Date().toISOString(),
      };

      return {
        ...proj,
        markdown: revision.markdown,
        revisions: [currentBackup, ...proj.revisions.filter((r) => r.id !== revision.id)].slice(
          0,
          20,
        ),
      };
    }, true);
  };

  const handleAddChatMessages = (messages: ChatMessage[]) => {
    mutateActiveProject(
      (proj) => ({
        ...proj,
        chatMessages: [...proj.chatMessages, ...messages],
      }),
      true,
    );
  };

  const handleMarkMessageState = (messageId: string, patch: Partial<ChatMessage>) => {
    mutateActiveProject(
      (proj) => ({
        ...proj,
        chatMessages: proj.chatMessages.map((m) => (m.id === messageId ? { ...m, ...patch } : m)),
      }),
      true,
    );
  };

  const handleUpdateReportConfig = (patch: Partial<ReportConfig>) => {
    mutateActiveProject((proj) => ({
      ...proj,
      reportConfig: {
        ...proj.reportConfig,
        ...patch,
      },
    }));
  };

  const handleGeneratedHwpx = (artifact: HwpxArtifact, openEditor: boolean) => {
    mutateActiveProject(
      (proj) => ({
        ...proj,
        hwpxArtifact: artifact,
        activeStep: openEditor ? 4 : proj.activeStep,
      }),
      true,
    );
    if (openEditor) {
      setSidebarCollapsed(true);
    }
  };

  const handleSaveEditedHwpx = (bytes: Uint8Array) => {
    mutateActiveProject((proj) => {
      if (!proj.hwpxArtifact) return proj;
      return {
        ...proj,
        hwpxArtifact: {
          ...proj.hwpxArtifact,
          editedBytes: bytes,
          lastSavedAt: new Date().toISOString(),
        },
      };
    }, true);
  };

  const handleResetToGenerated = () => {
    mutateActiveProject((proj) => {
      if (!proj.hwpxArtifact) return proj;
      return {
        ...proj,
        hwpxArtifact: {
          ...proj.hwpxArtifact,
          editedBytes: null,
          lastSavedAt: null,
        },
      };
    }, true);
  };

  if (isBooting || !activeProject) {
    return (
      <div className="h-screen flex items-center justify-center bg-[#F8F9FA] text-xs text-[#64748B]">
        워크스페이스를 불러오는 중입니다...
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-[#F8F9FA] text-[#0F172A]">
      <TopBar
        activeStep={activeProject.activeStep}
        onSelectStep={handleSelectStep}
        onNewProject={handleNewProject}
        hasMarkdown={activeProject.markdown.trim().length > 0}
        hasHwpx={activeProject.hwpxArtifact !== null}
      />

      <div className="flex-1 flex min-h-0 overflow-hidden">
        <ProjectSidebar
          projects={projects}
          activeProjectId={activeProject.id}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          onSelectProject={handleSelectProject}
          onRenameProject={handleRenameProject}
          onDeleteProject={handleDeleteProject}
        />

        <main className="flex-1 min-w-0 min-h-0 overflow-hidden">
          {activeProject.activeStep === 1 && (
            <StageConvert
              project={activeProject}
              onConverted={handleConverted}
              onNextStep={() => handleSelectStep(2)}
            />
          )}

          {activeProject.activeStep === 2 && (
            <StageAiEditor
              project={activeProject}
              onChangeMarkdown={handleChangeMarkdown}
              onApplyRevision={handleApplyRevision}
              onRestoreRevision={handleRestoreRevision}
              onAddChatMessages={handleAddChatMessages}
              onMarkMessageState={handleMarkMessageState}
              onNextStep={() => handleSelectStep(3)}
            />
          )}

          {activeProject.activeStep === 3 && (
            <StageReportGenerator
              project={activeProject}
              onUpdateConfig={handleUpdateReportConfig}
              onGeneratedHwpx={handleGeneratedHwpx}
              onGoToEditor={() => handleSelectStep(4)}
            />
          )}

          {activeProject.activeStep === 4 && (
            <StageRhwpEditor
              project={activeProject}
              onSaveEditedHwpx={handleSaveEditedHwpx}
              onResetToGenerated={handleResetToGenerated}
              onBackToGenerator={() => handleSelectStep(3)}
            />
          )}
        </main>
      </div>
    </div>
  );
}
