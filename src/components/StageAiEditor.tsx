import { useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Send,
  Loader2,
  RotateCcw,
  Check,
  ArrowRight,
  Download,
  History,
  AlertCircle,
  Table,
  List,
  Bold,
  Quote,
  Heading2,
  Heading3,
  Eye,
} from 'lucide-react';
import type { ChatMessage, DocumentProject, MarkdownRevision } from '../types/project';
import {
  extractOutline,
  formatRelativeDate,
  triggerBinaryDownload,
} from '../lib/samples';

interface StageAiEditorProps {
  project: DocumentProject;
  onChangeMarkdown: (markdown: string) => void;
  onApplyRevision: (newMarkdown: string, label: string, messageId?: string) => void;
  onRestoreRevision: (revision: MarkdownRevision) => void;
  onAddChatMessages: (messages: ChatMessage[]) => void;
  onMarkMessageState: (messageId: string, patch: Partial<ChatMessage>) => void;
  onNextStep: () => void;
}

const STARTER_PROMPTS = [
  '전체 문서를 공공기관 보고서 개조식 문체로 다듬어 줘',
  '핵심 요약 3줄을 문서 최상단에 추가해 줘',
  '추진 일정과 기대효과를 깔끔한 마크다운 표로 정리해 줘',
  '현황과 문제점 섹션의 논리와 근거를 실무적으로 보강해 줘',
];

const PRESET_STYLE_HINTS: Record<DocumentProject['reportConfig']['preset'], string> = {
  public: '공공기관 보고서 (명확한 개조식, 정책 배경·과제·기대효과 중심)',
  business: '비즈니스 기획안 (핵심 요약, KPI 수치, 실행 전략 중심)',
  research: '학술·연구 보고서 (객관적 서술, 체계적 장절 구조, 근거 중심)',
};

export function StageAiEditor({
  project,
  onChangeMarkdown,
  onApplyRevision,
  onRestoreRevision,
  onAddChatMessages,
  onMarkMessageState,
  onNextStep,
}: StageAiEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const [viewMode, setViewMode] = useState<'edit' | 'split' | 'preview'>('split');
  const [chatInput, setChatInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [showRevisions, setShowRevisions] = useState(false);
  const [inspectMessageId, setInspectMessageId] = useState<string | null>(null);

  const charCount = project.markdown.length;
  const wordCount = project.markdown.trim() ? project.markdown.trim().split(/\s+/).length : 0;
  const sectionCount = extractOutline(project.markdown).length;

  const insertSnippet = (before: string, after = '', placeholder = '') => {
    const el = textareaRef.current;
    if (!el) {
      onChangeMarkdown(`${project.markdown}\n${before}${placeholder}${after}`);
      return;
    }

    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = project.markdown.slice(start, end) || placeholder;
    const next =
      project.markdown.slice(0, start) + before + selected + after + project.markdown.slice(end);
    onChangeMarkdown(next);

    requestAnimationFrame(() => {
      el.focus();
      const cursorPos = start + before.length + selected.length;
      el.setSelectionRange(cursorPos, cursorPos);
    });
  };

  const handleSendChat = async (overridePrompt?: string) => {
    const prompt = (overridePrompt ?? chatInput).trim();
    if (!prompt || isSending) return;

    setChatError(null);
    setChatInput('');
    setIsSending(true);

    const userMsg: ChatMessage = {
      id: `msg_u_${Date.now()}`,
      role: 'user',
      content: prompt,
      createdAt: new Date().toISOString(),
    };

    onAddChatMessages([userMsg]);

    try {
      const historyPayload = [...project.chatMessages, userMsg].slice(-8).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          markdown: project.markdown,
          instruction: prompt,
          history: historyPayload.slice(0, -1),
          reportStyleHint: PRESET_STYLE_HINTS[project.reportConfig.preset],
        }),
      });

      const data = (await response.json()) as {
        reply?: string;
        shouldUpdateDocument?: boolean;
        updatedMarkdown?: string;
        changeSummary?: string[];
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error || 'AI 응답을 생성하지 못했습니다.');
      }

      const assistantMsg: ChatMessage = {
        id: `msg_a_${Date.now()}`,
        role: 'assistant',
        content: data.reply || '요청을 반영해 초안을 정리했습니다.',
        createdAt: new Date().toISOString(),
        proposedMarkdown:
          data.shouldUpdateDocument && data.updatedMarkdown ? data.updatedMarkdown : undefined,
        changeSummary: data.changeSummary ?? [],
        applied: false,
        reverted: false,
      };

      onAddChatMessages([assistantMsg]);

      requestAnimationFrame(() => {
        chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      });
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'AI 채팅 처리 중 오류가 발생했습니다.');
    } finally {
      setIsSending(false);
    }
  };

  const handleApplyProposal = (msg: ChatMessage) => {
    if (!msg.proposedMarkdown) return;
    onApplyRevision(msg.proposedMarkdown, `AI 반영: ${msg.content.slice(0, 26)}`, msg.id);
  };

  const handleRevertProposal = (msg: ChatMessage) => {
    const latestRevision = project.revisions[0];
    if (!latestRevision) return;
    onRestoreRevision(latestRevision);
    onMarkMessageState(msg.id, { applied: false, reverted: true });
  };

  const handleDownloadMd = () => {
    if (!project.markdown.trim()) return;
    const fileName = `${project.title.replace(/[\\/:*?"<>|]/g, '_') || 'report'}.md`;
    triggerBinaryDownload(project.markdown, fileName, 'text/markdown;charset=utf-8');
  };

  return (
    <div className="h-full flex min-h-0 bg-[#F8F9FA]">
      {/* Left/Center: Direct Markdown Editor + Live Preview */}
      <section className="flex-1 min-w-0 flex flex-col border-r border-[#E2E8F0] bg-white">
        {/* Editor Toolbar */}
        <div className="px-4 py-2.5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3 bg-white">
          {/* Formatting Buttons */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => insertSnippet('\n## ', '', '새 섹션 제목')}
              title="제목 2 (##)"
              className="p-1.5 text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] rounded cursor-pointer"
            >
              <Heading2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => insertSnippet('\n### ', '', '하위 항목')}
              title="제목 3 (###)"
              className="p-1.5 text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] rounded cursor-pointer"
            >
              <Heading3 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => insertSnippet('**', '**', '강조 텍스트')}
              title="굵게"
              className="p-1.5 text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] rounded cursor-pointer"
            >
              <Bold className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => insertSnippet('\n- ', '', '개조식 항목 내용')}
              title="목록 추가"
              className="p-1.5 text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] rounded cursor-pointer"
            >
              <List className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => insertSnippet('\n> ', '', '핵심 요약 또는 강조 문구')}
              title="인용구 / 요약 박스"
              className="p-1.5 text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] rounded cursor-pointer"
            >
              <Quote className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                insertSnippet(
                  '\n| 항목 | 세부 내용 | 비고 |\n| :--- | :--- | :--- |\n| 구분 1 | 내용 입력 | - |\n',
                )
              }
              title="표 삽입"
              className="p-1.5 text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] rounded cursor-pointer"
            >
              <Table className="w-4 h-4" />
            </button>

            <span aria-hidden="true" className="mx-1.5 h-4 w-px bg-[#E2E8F0]" />

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowRevisions((prev) => !prev)}
                className="px-2.5 py-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] rounded flex items-center gap-1.5 cursor-pointer whitespace-nowrap tabular-nums"
              >
                <History className="w-3.5 h-3.5" />
                <span>버전 기록 ({project.revisions.length})</span>
              </button>

              {showRevisions && (
                <div className="absolute left-0 top-full mt-1.5 w-72 bg-white border border-[#E2E8F0] rounded-lg shadow-lg z-20 overflow-hidden">
                  <div className="px-3.5 py-2.5 border-b border-[#E2E8F0] flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#0F172A]">이전 버전 복원</span>
                    <button
                      type="button"
                      onClick={() => setShowRevisions(false)}
                      className="text-[11px] text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                    >
                      닫기
                    </button>
                  </div>
                  <div className="max-h-60 overflow-y-auto divide-y divide-[#F1F5F9]">
                    {project.revisions.length === 0 ? (
                      <p className="px-3.5 py-4 text-xs text-[#64748B] text-center">
                        AI 개정본을 반영하면 이전 버전이 자동 저장됩니다.
                      </p>
                    ) : (
                      project.revisions.map((rev) => (
                        <div
                          key={rev.id}
                          className="px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-[#F8FAFC]"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-[#0F172A] truncate">
                              {rev.label}
                            </p>
                            <p className="text-[11px] text-[#64748B] tabular-nums">
                              {formatRelativeDate(rev.createdAt)} · {rev.markdown.length.toLocaleString()}자
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              onRestoreRevision(rev);
                              setShowRevisions(false);
                            }}
                            className="px-2 py-1 text-[11px] font-medium text-[#1E3A8A] hover:bg-[#EFF6FF] rounded shrink-0 cursor-pointer"
                          >
                            복원
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* View Mode Switcher & Next Step CTA */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="flex items-center p-0.5 bg-[#F1F5F9] rounded-md">
              {(
                [
                  { id: 'edit', label: '직접 편집' },
                  { id: 'split', label: '분할 보기' },
                  { id: 'preview', label: '미리보기' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setViewMode(tab.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                    viewMode === tab.id
                      ? 'bg-white text-[#0F172A] shadow-xs'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onNextStep}
              disabled={!project.markdown.trim()}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1D4ED8] disabled:bg-[#94A3B8] disabled:cursor-not-allowed rounded-md transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <span>HWPX 보고서 생성</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Editor & Preview Split Surface */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[#E2E8F0]">
          {(viewMode === 'edit' || viewMode === 'split') && (
            <div
              className={`flex flex-col min-h-0 ${viewMode === 'edit' ? 'lg:col-span-2' : ''}`}
            >
              <textarea
                ref={textareaRef}
                value={project.markdown}
                onChange={(e) => onChangeMarkdown(e.target.value)}
                placeholder="# 보고서 제목&#10;&#10;마크다운을 직접 작성하거나 우측 AI 채팅에 수정·보강을 요청하세요."
                spellCheck={false}
                className="flex-1 w-full p-6 resize-none font-mono text-[13.5px] leading-7 text-[#0F172A] bg-white focus:outline-none placeholder:text-[#94A3B8]"
              />
            </div>
          )}

          {(viewMode === 'preview' || viewMode === 'split') && (
            <div
              className={`overflow-y-auto p-6 bg-[#FCFDFF] ${
                viewMode === 'preview' ? 'lg:col-span-2' : ''
              }`}
            >
              {project.markdown.trim() ? (
                <article className="md-preview max-w-[72ch] mx-auto">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{project.markdown}</ReactMarkdown>
                </article>
              ) : (
                <p className="text-xs text-[#94A3B8] text-center py-12">
                  마크다운을 입력하면 실시간으로 서식이 미리보기됩니다.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Clean Document Footer Bar */}
        <div className="px-4 py-2 border-t border-[#E2E8F0] bg-[#F8F9FA] flex items-center justify-between text-[11px] text-[#64748B] tabular-nums">
          <div className="flex items-center gap-2">
            <span>{charCount.toLocaleString()}자</span>
            <span aria-hidden="true">·</span>
            <span>{wordCount.toLocaleString()}단어</span>
            <span aria-hidden="true">·</span>
            <span>섹션 {sectionCount}개</span>
            <span aria-hidden="true">·</span>
            <span>로컬 자동 저장</span>
          </div>

          <button
            type="button"
            onClick={handleDownloadMd}
            disabled={!project.markdown.trim()}
            className="inline-flex items-center gap-1 text-[#475569] hover:text-[#0F172A] disabled:opacity-40 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>.md 다운로드</span>
          </button>
        </div>
      </section>

      {/* Right: AI Editing Chat Panel */}
      <aside className="w-[360px] xl:w-[410px] shrink-0 flex flex-col min-h-0 bg-[#F8F9FA]">
        <div className="px-4 py-3 border-b border-[#E2E8F0] bg-white">
          <h2 className="text-sm font-semibold text-[#0F172A]">AI 편집 어시스턴트</h2>
          <p className="text-[11px] text-[#64748B] mt-0.5">
            현재 마크다운을 문맥으로 수정·보강안을 제안합니다
          </p>
        </div>

        {/* Chat Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {project.chatMessages.length === 0 ? (
            <div className="space-y-4 pt-2">
              <p className="text-xs text-[#475569] leading-relaxed">
                직접 수정하면서 필요한 보강·요약·표 구성·문체 변환을 대화로 지시해 보세요. 제안된 개정본을 확인한 뒤 버튼 한 번으로 에디터에 반영할 수 있습니다.
              </p>

              <div className="space-y-2">
                <p className="text-[11px] font-semibold text-[#64748B]">추천 편집 지시</p>
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => handleSendChat(prompt)}
                    disabled={isSending}
                    className="w-full text-left px-3 py-2.5 text-xs text-[#1E293B] bg-white border border-[#E2E8F0] hover:border-[#1E3A8A]/50 rounded-md transition-colors cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            project.chatMessages.map((msg) => {
              const isUser = msg.role === 'user';
              const isInspecting = inspectMessageId === msg.id;

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[94%] rounded-lg px-3.5 py-2.5 text-xs leading-relaxed ${
                      isUser
                        ? 'bg-[#1E3A8A] text-white'
                        : 'bg-white border border-[#E2E8F0] text-[#0F172A]'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{msg.content}</p>

                    {!isUser && msg.changeSummary && msg.changeSummary.length > 0 && (
                      <div className="mt-2.5 pt-2.5 border-t border-[#F1F5F9]">
                        <p className="text-[11px] font-semibold text-[#475569] mb-1">주요 변경 사항</p>
                        <ul className="space-y-1 text-[11px] text-[#334155] list-disc pl-4">
                          {msg.changeSummary.map((item, idx) => (
                            <li key={idx}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {!isUser && msg.proposedMarkdown && (
                      <div className="mt-3 pt-2.5 border-t border-[#E2E8F0] space-y-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {msg.applied ? (
                            <>
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#15803D]">
                                <Check className="w-3.5 h-3.5" />
                                에디터에 반영됨
                              </span>
                              {project.revisions.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => handleRevertProposal(msg)}
                                  className="ml-auto inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#475569] hover:text-[#0F172A] bg-[#F8FAFC] border border-[#E2E8F0] rounded cursor-pointer"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  되돌리기
                                </button>
                              )}
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => handleApplyProposal(msg)}
                                className="px-3 py-1.5 text-[11px] font-semibold text-white bg-[#1E3A8A] hover:bg-[#1D4ED8] rounded transition-colors cursor-pointer"
                              >
                                에디터에 반영
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setInspectMessageId(isInspecting ? null : msg.id)
                                }
                                className="px-2.5 py-1.5 text-[11px] font-medium text-[#475569] hover:text-[#0F172A] bg-[#F8FAFC] border border-[#E2E8F0] rounded inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3 h-3" />
                                {isInspecting ? '미리보기 닫기' : '개정본 보기'}
                              </button>
                            </>
                          )}
                        </div>

                        {isInspecting && (
                          <pre className="p-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded font-mono text-[11px] leading-5 text-[#334155] max-h-48 overflow-y-auto whitespace-pre-wrap">
                            {msg.proposedMarkdown}
                          </pre>
                        )}
                      </div>
                    )}
                  </div>
                  <span className="mt-1 text-[10px] text-[#94A3B8] tabular-nums">
                    {formatRelativeDate(msg.createdAt)}
                  </span>
                </div>
              );
            })
          )}

          {isSending && (
            <div className="bg-white border border-[#E2E8F0] rounded-lg px-3.5 py-3 flex items-center gap-2 text-xs text-[#475569]">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1E3A8A]" />
              <span>문서 문맥을 분석하고 개정안을 작성하고 있습니다...</span>
            </div>
          )}

          {chatError && (
            <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-lg flex items-start gap-2 text-xs text-[#991B1B]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <p className="leading-relaxed">{chatError}</p>
            </div>
          )}

          <div ref={chatEndRef} />
        </div>

        {/* Chat Input Composer */}
        <div className="p-3.5 border-t border-[#E2E8F0] bg-white">
          <div className="flex items-end gap-2">
            <textarea
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendChat();
                }
              }}
              rows={2}
              placeholder="수정·보강할 내용을 입력하세요 (Enter 전송, Shift+Enter 줄바꿈)"
              className="flex-1 resize-none px-3 py-2 text-xs leading-relaxed bg-[#F8F9FA] border border-[#CBD5E1] rounded-md text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:bg-white focus:border-[#1E3A8A]"
            />
            <button
              type="button"
              onClick={() => handleSendChat()}
              disabled={isSending || !chatInput.trim()}
              aria-label="AI 요청 전송"
              className="h-9 px-3 bg-[#1E3A8A] hover:bg-[#1D4ED8] disabled:bg-[#94A3B8] disabled:cursor-not-allowed text-white rounded-md transition-colors flex items-center justify-center cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
