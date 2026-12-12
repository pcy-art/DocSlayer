import type { DocumentProject } from '../types/project';
import { getTodayFormatted } from './samples';

const DB_NAME = 'hangyeol_studio_db';
const DB_VERSION = 1;
const STORE_NAME = 'projects';
const ACTIVE_PROJECT_KEY = 'hangyeol_active_project_id';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
}

export function createBlankProject(title = '새 보고서 프로젝트'): DocumentProject {
  const now = new Date().toISOString();
  const id = `proj_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  return {
    id,
    title,
    createdAt: now,
    updatedAt: now,
    activeStep: 1,
    sources: [],
    rawMarkdown: '',
    markdown: '',
    revisions: [],
    chatMessages: [],
    reportConfig: {
      preset: 'public',
      reportTitle: title,
      subtitle: '',
      organization: '',
      author: '',
      date: getTodayFormatted(),
      includeCover: true,
      includeSummaryBox: true,
      includeToc: false,
      includePageNumbers: true,
    },
    hwpxArtifact: null,
  };
}

export async function loadAllProjects(): Promise<DocumentProject[]> {
  try {
    const db = await openDb();
    return await new Promise<DocumentProject[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result as DocumentProject[]) ?? [];
        items.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('[storage] Falling back to empty project list:', err);
    return [];
  }
}

export async function saveProject(project: DocumentProject): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(project);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('[storage] Failed to persist project to IndexedDB:', err);
  }
}

export async function deleteProjectById(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('[storage] Failed to delete project from IndexedDB:', err);
  }
}

export function getStoredActiveProjectId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_PROJECT_KEY);
  } catch {
    return null;
  }
}

export function setStoredActiveProjectId(id: string): void {
  try {
    localStorage.setItem(ACTIVE_PROJECT_KEY, id);
  } catch {
    // ignore storage quota errors
  }
}
