import { GoogleGenAI, Type } from '@google/genai';

const MODEL_NAME = 'gemini-4-hydrogen';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY 환경 변수가 설정되어 있지 않습니다. Settings > Secrets 패널에서 API 키를 확인해 주세요.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function refineMarkdownWithGemini(rawMarkdown: string, fileNames: string[]): Promise<string> {
  const ai = getAiClient();

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: [
      `다음은 kordoc으로 변환된 문서(${fileNames.join(', ')})의 마크다운 초안입니다.`,
      '원문의 모든 사실, 수치, 표 데이터를 누락하거나 임의로 지어내지 말고, 불필요한 쪽번호·머리말 노이즈와 깨진 줄바꿈만 정리하여 보고서 편집에 적합한 깔끔한 GFM 마크다운으로 정제해 주세요.',
      '반드시 정제된 마크다운 본문만 출력하고, 설명 문구나 코드펜스(```markdown)는 감싸지 마세요.',
      '',
      '--- 원문 시작 ---',
      rawMarkdown,
      '--- 원문 끝 ---',
    ].join('\n'),
    config: {
      systemInstruction:
        '당신은 한국 공공기관 및 기업 문서 편집 전문가입니다. 원문의 사실과 수치를 100% 보존하면서 마크다운 제목 계층(#, ##, ###), 목록, GFM 표 구문만 깔끔하게 정돈합니다.',
    },
  });

  const text = (response.text ?? '').trim();
  if (!text) {
    return rawMarkdown;
  }
  return stripOuterMarkdownFence(text);
}

export interface AiEditChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AiEditResult {
  reply: string;
  shouldUpdateDocument: boolean;
  updatedMarkdown: string;
  changeSummary: string[];
}

export async function editMarkdownWithChat(params: {
  markdown: string;
  instruction: string;
  history: AiEditChatMessage[];
  reportStyleHint?: string;
}): Promise<AiEditResult> {
  const ai = getAiClient();

  const historyText = params.history
    .slice(-8)
    .map((m) => `${m.role === 'user' ? '사용자' : '어시스턴트'}: ${m.content}`)
    .join('\n');

  const promptParts = [
    params.reportStyleHint ? `[참고 보고서 양식 방향]: ${params.reportStyleHint}` : '',
    historyText ? `[이전 대화 요약]\n${historyText}` : '',
    '[현재 마크다운 문서 전체]',
    params.markdown || '(현재 문서가 비어 있습니다)',
    '',
    '[사용자 요청]',
    params.instruction,
  ].filter(Boolean);

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: promptParts.join('\n\n'),
    config: {
      systemInstruction: [
        '당신은 한국어 보고서 작성 및 마크다운 편집을 돕는 전문 에디터입니다.',
        '사용자의 지시에 따라 현재 마크다운 문서를 수정, 보강, 구조화, 요약, 표 작성, 문체 변환(개조식/비즈니스/학술체 등)합니다.',
        '규칙:',
        '1. 사용자가 문서 수정을 요청하면 shouldUpdateDocument를 true로 설정하고, updatedMarkdown에 변경이 반영된 "전체 마크다운 문서"를 누락 없이 반환하세요.',
        '2. 사용자가 단순 질문이나 의견만 물었고 문서 변경이 불필요하면 shouldUpdateDocument를 false로 두고 updatedMarkdown에는 기존 문서를 그대로 반환하세요.',
        '3. 한국어 보고서에 어울리는 깔끔한 GFM 마크다운(# 제목, ## 장, ### 절, 목록, 표)을 유지하세요.',
        '4. 원문에 있던 수치·사실을 임의로 삭제하지 말고, 보강 요청 시 논리적이고 실무적인 내용으로 보완하세요.',
        '5. reply에는 어떤 부분을 어떻게 수정했는지 친절하고 간결한 한국어로 안내하고, changeSummary에는 핵심 변경점 2~5개를 짧은 문장으로 정리하세요.',
      ].join('\n'),
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          reply: {
            type: Type.STRING,
            description: '사용자에게 보여줄 한국어 응답 및 편집 설명',
          },
          shouldUpdateDocument: {
            type: Type.BOOLEAN,
            description: '문서 개정안을 적용할지 여부',
          },
          updatedMarkdown: {
            type: Type.STRING,
            description: '수정·보강이 반영된 전체 마크다운 문서 (코드펜스 없이 순수 마크다운)',
          },
          changeSummary: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '핵심 변경 사항 요약 목록 (2~5개)',
          },
        },
        required: ['reply', 'shouldUpdateDocument', 'updatedMarkdown', 'changeSummary'],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('AI 응답이 비어 있습니다. 잠시 후 다시 시도해 주세요.');
  }

  let parsed: Partial<AiEditResult>;
  try {
    parsed = JSON.parse(rawText) as Partial<AiEditResult>;
  } catch {
    throw new Error('AI 응답을 해석하는 중 오류가 발생했습니다. 다시 요청해 주세요.');
  }

  return {
    reply: parsed.reply?.trim() || '요청하신 내용을 반영해 문서를 정리했습니다.',
    shouldUpdateDocument: Boolean(parsed.shouldUpdateDocument),
    updatedMarkdown: stripOuterMarkdownFence(parsed.updatedMarkdown ?? params.markdown),
    changeSummary: Array.isArray(parsed.changeSummary)
      ? parsed.changeSummary.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      : [],
  };
}

function stripOuterMarkdownFence(value: string): string {
  const trimmed = value.trim();
  const match = trimmed.match(/^```(?:markdown|md)?\s*\n([\s\S]*?)\n```$/i);
  return match ? match[1].trim() : trimmed;
}
