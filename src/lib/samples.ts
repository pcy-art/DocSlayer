import type { OutlineHeading, ReportPresetId } from '../types/project';

export interface SampleDocument {
  id: string;
  title: string;
  sourceName: string;
  sourceFormat: string;
  summary: string;
  preset: ReportPresetId;
  organization: string;
  author: string;
  subtitle: string;
  markdown: string;
}

export const SAMPLE_DOCUMENTS: SampleDocument[] = [
  {
    id: 'public-ai-hub',
    title: '2026년 지역 디지털 행정혁신 추진계획',
    sourceName: '지역_디지털_행정혁신_초안.pdf',
    sourceFormat: 'PDF',
    summary: '공공기관 정책 추진배경, 핵심 과제, 분기별 일정 및 예산 표 포함',
    preset: 'public',
    organization: '디지털정책기획단',
    author: '정책기획팀',
    subtitle: '생성형 AI 기반 민원·문서 업무 자동화 및 데이터 연계 방안',
    markdown: `# 2026년 지역 디지털 행정혁신 추진계획

## 1. 추진 배경 및 목적

- 최근 행정 민원 건수가 연평균 14.2% 증가함에 따라 반복 문서 작성 및 자료 취합 업무의 효율화 필요성이 대두됨
- PDF, 한글(HWPX), 발표자료(PPTX) 등 다양한 형식으로 분산된 행정 문서를 표준화하여 의사결정 속도를 높이고자 함
- 본 계획은 2026년 하반기 시범 도입을 목표로 단계별 실행 과제와 소요 예산을 제시함

## 2. 현황 및 주요 문제점

- **문서 포맷 파편화**: 부서별 보고서·통계 자료가 서로 다른 형식으로 작성되어 통합 보고 시 수작업 재편집에 평균 4.5시간 소요
- **서식 품질 편차**: 공문서 개조식 체계 및 표 스타일이 담당자마다 상이하여 결재 전 반려 사례 빈발
- **검토 이력 관리 미흡**: 초안 수정 과정에서 변경 내역 추적이 어려워 최신본 혼선 발생

## 3. 세부 추진 과제

### 가. 표준 문서 변환 및 AI 편집 지원체계 구축

- 기존 PDF·PPTX·HWPX 자료를 단일 구조화 마크다운으로 변환하여 재활용성 극대화
- 기관 표준 문체(개조식) 및 표 서식 자동 변환 기능 도입으로 초안 작성 시간 50% 이상 단축

### 나. 단계별 추진 일정 및 소요 예산

| 추진 단계 | 주요 과업 내용 | 추진 기간 | 소요 예산(백만 원) | 주관 부서 |
| :--- | :--- | :--- | ---: | :--- |
| 1단계 (기반 구축) | 문서 변환 엔진 연동 및 표준 보고서 프리셋 설계 | 2026.07 ~ 2026.08 | 85 | 디지털정책기획단 |
| 2단계 (시범 운영) | 5개 실·국 대상 AI 보고서 작성 시범 적용 및 피드백 수렴 | 2026.09 ~ 2026.10 | 45 | 행정지원과 |
| 3단계 (전면 확산) | 전 부서 보급, 담당자 실무 교육 및 성과 평가 | 2026.11 ~ 2026.12 | 30 | 정보화담당관 |

## 4. 기대 효과

- 월간 정례 보고서 및 의회 제출 자료 작성 시간 **55% 절감** (부서당 월 18시간 확보)
- 기관 표준 서식 준수율 **95% 이상** 달성 및 결재 리드타임 단축
`,
  },
  {
    id: 'business-q3-strategy',
    title: '2026년 3분기 B2B SaaS 성장 전략 보고서',
    sourceName: '2026_Q3_사업전략_발표자료.pptx',
    sourceFormat: 'PPTX',
    summary: '분기 실적 요약, 핵심 지표 테이블, 제품 로드맵 및 실행 계획',
    preset: 'business',
    organization: '전략기획본부',
    author: '사업전략팀',
    subtitle: '엔터프라이즈 전환율 제고 및 문서 자동화 워크플로우 고도화',
    markdown: `# 2026년 3분기 B2B SaaS 성장 전략 보고서

## 1. 핵심 요약

- 2분기 누적 ARR은 전년 동기 대비 **42.8% 성장**한 68.4억 원을 기록했으며, 엔터프라이즈 고객 비중이 전체 매출의 54%로 확대됨
- 3분기에는 공공·금융권 고객사의 한글(HWPX) 문서 워크플로우 수요를 겨냥한 전용 리포트 파이프라인을 출시하여 신규 파이프라인 25억 원 확보를 목표로 함

## 2. 주요 경영 지표 현황

| 핵심 지표 (KPI) | 2026 1분기 | 2026 2분기 | 2026 3분기 목표 | 전분기 대비 증감 |
| :--- | ---: | ---: | ---: | ---: |
| 연간 반복 매출 (ARR) | 58.2억 원 | 68.4억 원 | 81.0억 원 | +17.5% |
| 유료 기업 고객 수 | 184개사 | 226개사 | 275개사 | +22.8% |
| 순매출 유지율 (NRR) | 114% | 119% | 122% | +5%p |
| 평균 계약 단가 (ACV) | 3,160만 원 | 3,420만 원 | 3,850만 원 | +8.2% |

## 3. 3분기 중점 추진 전략

### 3.1 제품 경쟁력 강화

- 기존 PDF·PPTX 자료를 원클릭으로 보고서 초안으로 변환하는 자동화 파이프라인 탑재
- 브라우저 내 HWPX 최종 편집기 연동으로 별도 소프트웨어 없이 결재용 문서 완결

### 3.2 엔터프라이즈 영업 및 파트너십

- 공공 조달 및 시스템 통합(SI) 파트너 4개사와 공동 제안 패키지 구성
- 주요 고객사 PoC 기간을 기존 4주에서 10영업일 이내로 단축하는 온보딩 템플릿 배포

## 4. 리스크 및 대응 방안

- **보안 및 데이터 주권 우려**: 로컬 저장 모드와 사내망 구축형 옵션 병행 제공으로 보안 심사 장벽 해소
- **도입 초기 학습 곡선**: 프리셋 기반 1-클릭 보고서 생성 가이드 및 실무 샘플 제공
`,
  },
];

export function extractOutline(markdown: string): OutlineHeading[] {
  const headings: OutlineHeading[] = [];
  const lines = markdown.split('\n');
  let inCodeBlock = false;

  lines.forEach((rawLine, index) => {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith('```')) {
      inCodeBlock = !inCodeBlock;
      return;
    }
    if (inCodeBlock) return;

    const match = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (match) {
      headings.push({
        level: match[1].length,
        text: match[2].replace(/[*_`]/g, '').trim(),
        line: index + 1,
      });
    }
  });

  return headings;
}

export function extractDocumentTitle(markdown: string, fallback = '제목 없는 보고서'): string {
  const headings = extractOutline(markdown);
  const firstH1 = headings.find((h) => h.level === 1);
  if (firstH1?.text) return firstH1.text;
  if (headings[0]?.text) return headings[0].text;
  return fallback;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatRelativeDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  const now = Date.now();
  const diffMs = now - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return '방금 전';
  if (diffMin < 60) return `${diffMin}분 전`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}시간 전`;
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}.${mm}.${dd}`;
}

export function getTodayFormatted(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = now.getMonth() + 1;
  const dd = now.getDate();
  return `${yyyy}. ${mm}. ${dd}.`;
}

export function triggerBinaryDownload(bytes: Uint8Array | string, fileName: string, mimeType: string): void {
  const blobPart = typeof bytes === 'string' ? bytes : new Uint8Array(bytes);
  const blob = new Blob([blobPart], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
