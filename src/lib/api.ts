import type { RoleCode } from '../../shared/constants';

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  roleCode: RoleCode;
  roleName?: string;
  permissionCodes?: string[];
  executionUnitId: string | null;
}

// Held strictly in JS memory (never localStorage/sessionStorage)
let inMemoryToken: string | null = null;

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function apiFetch<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }

  const res = await fetch(path, { ...options, headers });
  const text = await res.text();
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: text || 'Lỗi phản hồi máy chủ.' };
  }

  if (!res.ok) {
    throw new ApiError(res.status, data?.error || `Lỗi ${res.status}`);
  }
  return data as T;
}

export interface UploadedFileMeta {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
}

export async function uploadImages(files: FileList | File[]): Promise<UploadedFileMeta[]> {
  const list = Array.from(files).slice(0, 5);
  if (list.length === 0) return [];
  const formData = new FormData();
  for (const f of list) {
    formData.append('files', f);
  }
  const res = await apiFetch<{ files: UploadedFileMeta[] }>('/api/uploads', {
    method: 'POST',
    body: formData,
  });
  return res.files;
}
