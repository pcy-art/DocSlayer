import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  convertBufferWithKordoc,
  generateHwpxReport,
  isSupportedDocumentFilename,
} from './server/documents.ts';
import type { HwpxReportRequest, ReportPresetId } from './server/documents.ts';
import { editMarkdownWithChat, refineMarkdownWithGemini } from './server/gemini.ts';
import type { AiEditChatMessage } from './server/gemini.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '15mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 25 * 1024 * 1024, // 25MB per file
    files: 10,
  },
});

function decodeFilename(rawName: string): string {
  try {
    const decoded = Buffer.from(rawName, 'latin1').toString('utf8');
    // Use decoded UTF-8 only when it looks cleaner than raw latin1 (for Korean filenames from browsers)
    return /[\uAC00-\uD7A3]/.test(decoded) ? decoded : rawName;
  } catch {
    return rawName;
  }
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.post('/api/convert', upload.array('files', 10), async (req, res) => {
  try {
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    if (files.length === 0) {
      res.status(400).json({ error: '변환할 파일을 1개 이상 업로드해 주세요.' });
      return;
    }

    const pages = typeof req.body?.pages === 'string' ? req.body.pages.trim() : '';
    const aiRefine = req.body?.aiRefine === 'true' || req.body?.aiRefine === true;

    const convertedItems = [];
    for (const file of files) {
      const filename = decodeFilename(file.originalname);
      if (!isSupportedDocumentFilename(filename)) {
        res.status(400).json({
          error: `지원하지 않는 파일 형식입니다: ${filename}. (.pdf, .hwpx, .pptx, .hwp 지원)`,
        });
        return;
      }
      const item = await convertBufferWithKordoc({
        buffer: file.buffer,
        filename,
        pages: pages || undefined,
      });
      convertedItems.push(item);
    }

    let mergedMarkdown =
      convertedItems.length === 1
        ? convertedItems[0].markdown
        : convertedItems
            .map((item) => `<!-- 출처: ${item.name} -->\n\n${item.markdown}`)
            .join('\n\n---\n\n');

    let refinedByAi = false;
    let refineWarning: string | undefined;

    if (aiRefine && mergedMarkdown.trim().length > 0) {
      try {
        mergedMarkdown = await refineMarkdownWithGemini(
          mergedMarkdown,
          convertedItems.map((i) => i.name),
        );
        refinedByAi = true;
      } catch (err) {
        refineWarning =
          err instanceof Error
            ? `AI 구조 정제를 건너뛰고 kordoc 원본 변환 결과를 반환했습니다: ${err.message}`
            : 'AI 구조 정제 중 오류가 발생해 kordoc 원본 변환 결과를 반환했습니다.';
      }
    }

    res.json({
      markdown: mergedMarkdown,
      refinedByAi,
      refineWarning,
      files: convertedItems.map((item) => ({
        name: item.name,
        format: item.format,
        size: item.size,
        warnings: item.warnings,
        pageCount: item.pageCount,
      })),
    });
  } catch (err) {
    console.error('[POST /api/convert] Error:', err);
    const message = err instanceof Error ? err.message : '문서 변환 중 오류가 발생했습니다.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/ai/chat', async (req, res) => {
  try {
    const markdown = typeof req.body?.markdown === 'string' ? req.body.markdown : '';
    const instruction = typeof req.body?.instruction === 'string' ? req.body.instruction.trim() : '';
    const history = Array.isArray(req.body?.history) ? (req.body.history as AiEditChatMessage[]) : [];
    const reportStyleHint =
      typeof req.body?.reportStyleHint === 'string' ? req.body.reportStyleHint : undefined;

    if (!instruction) {
      res.status(400).json({ error: 'AI에게 전달할 수정 또는 보강 지시를 입력해 주세요.' });
      return;
    }

    const result = await editMarkdownWithChat({
      markdown,
      instruction,
      history,
      reportStyleHint,
    });

    res.json(result);
  } catch (err) {
    console.error('[POST /api/ai/chat] Error:', err);
    const message = err instanceof Error ? err.message : 'AI 편집 요청 처리 중 오류가 발생했습니다.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/hwpx/generate', async (req, res) => {
  try {
    const markdown = typeof req.body?.markdown === 'string' ? req.body.markdown : '';
    if (!markdown.trim()) {
      res.status(400).json({ error: 'HWPX 보고서를 생성할 마크다운 내용이 비어 있습니다.' });
      return;
    }

    const rawPreset = req.body?.preset;
    const preset: ReportPresetId =
      rawPreset === 'business' || rawPreset === 'research' ? rawPreset : 'public';

    const payload: HwpxReportRequest = {
      markdown,
      preset,
      reportTitle: typeof req.body?.reportTitle === 'string' ? req.body.reportTitle : '',
      subtitle: typeof req.body?.subtitle === 'string' ? req.body.subtitle : '',
      organization: typeof req.body?.organization === 'string' ? req.body.organization : '',
      author: typeof req.body?.author === 'string' ? req.body.author : '',
      date: typeof req.body?.date === 'string' ? req.body.date : '',
      includeCover: Boolean(req.body?.includeCover),
      includeSummaryBox: req.body?.includeSummaryBox !== false,
      includeToc: Boolean(req.body?.includeToc),
      includePageNumbers: req.body?.includePageNumbers !== false,
    };

    const generated = await generateHwpxReport(payload);

    const safeFileTitle = (payload.reportTitle.trim() || '한결_보고서')
      .replace(/[\\/:*?"<>|]/g, '_')
      .slice(0, 60);

    res.setHeader('Content-Type', 'application/hwp+zip');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename*=UTF-8''${encodeURIComponent(`${safeFileTitle}.hwpx`)}`,
    );
    res.setHeader('X-Hwpx-Valid', String(generated.valid));
    if (generated.warnings.length > 0) {
      res.setHeader('X-Hwpx-Warnings', encodeURIComponent(JSON.stringify(generated.warnings)));
    }

    res.send(generated.buffer);
  } catch (err) {
    console.error('[POST /api/hwpx/generate] Error:', err);
    const message = err instanceof Error ? err.message : 'HWPX 보고서 생성 중 오류가 발생했습니다.';
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Hangyeol Studio server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
