export type JobStatus = "queued" | "processing" | "done" | "failed" | "cancelled";
export type PresetOption = "auto" | "fast" | "balanced" | "high";

export interface PrecheckItem {
  name: string;
  status: "ok" | "warn" | "fail";
  message: string;
  value: number | string;
}

export interface PrecheckResponse {
  score: number;
  verdict: "good" | "warn" | "fail";
  checks: PrecheckItem[];
  duration_ms: number;
}

export interface MeshStats {
  vertices: number;
  faces: number;
  is_watertight: boolean;
  bounds: number[];
}

export interface JobFiles {
  glb_bytes: number;
  obj_bytes: number;
  stl_bytes: number;
  overhang_bytes?: number;
}

export interface QualityReport {
  components_before: number;
  components_after: number;
  watertight_before: boolean;
  watertight_after: boolean;
  holes_filled: number;
  faces_before: number;
  faces_after: number;
  size_mm: number[];
  volume_cm3: number | null;
  overhang_percent: number;
  print_ready: boolean;
  notes: string[];
}

export interface JobStatusResponse {
  job_id: string;
  status: JobStatus;
  stage: string;
  progress: number;
  queue_position: number;
  has_preview: boolean;
  preset_used?: string | null;
  notes?: string[];
  error: string | null;
  stats: MeshStats | null;
  files: JobFiles | null;
  report?: QualityReport | null;
}

export interface HealthResponse {
  status: string;
  version: string;
  model_loaded: boolean;
  device: string;
}

export interface CreateJobOptions {
  preset?: PresetOption;
  heightMm?: number;
  simplifyFaces?: number | null;
}

export class ApiClientError extends Error {
  code: string;
  status: number;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export class BackendOfflineError extends Error {
  constructor(message = "Could not reach the backend server.") {
    super(message);
  }
}

const API_BASE = (import.meta.env.VITE_API_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");

async function parseError(response: Response): Promise<ApiClientError> {
  try {
    const body = await response.json();
    if (body?.error?.message) {
      return new ApiClientError(
        response.status,
        body.error.code || `HTTP_${response.status}`,
        body.error.message
      );
    }
  } catch {
    // Ignore JSON parse errors on non-JSON responses.
  }
  return new ApiClientError(response.status, `HTTP_${response.status}`, `Request failed (${response.status}).`);
}

async function requestFetch(url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    throw new BackendOfflineError();
  }
}

export async function checkHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const res = await requestFetch(`${API_BASE}/api/health`, { signal });
  if (!res.ok) throw await parseError(res);
  return res.json();
}

export async function precheckPhoto(file: File, signal?: AbortSignal): Promise<PrecheckResponse> {
  const form = new FormData();
  form.append("file", file);
  const res = await requestFetch(`${API_BASE}/api/precheck`, {
    method: "POST",
    body: form,
    signal,
  });
  if (!res.ok) throw await parseError(res);
  return res.json();
}

export async function createJob(
  file: File,
  options: CreateJobOptions = {},
  signal?: AbortSignal
): Promise<{ job_id: string; status: JobStatus }> {
  const form = new FormData();
  form.append("file", file);
  form.append("preset", options.preset ?? "auto");
  form.append("height_mm", String(options.heightMm ?? 100));
  if (options.simplifyFaces) {
    form.append("simplify_faces", String(options.simplifyFaces));
  }
  const res = await requestFetch(`${API_BASE}/api/jobs`, {
    method: "POST",
    body: form,
    signal,
  });
  if (!res.ok) throw await parseError(res);
  return res.json();
}

export async function getJobStatus(jobId: string, signal?: AbortSignal): Promise<JobStatusResponse> {
  const res = await requestFetch(`${API_BASE}/api/jobs/${encodeURIComponent(jobId)}`, { signal });
  if (!res.ok) throw await parseError(res);
  return res.json();
}

export function watchJobEvents(
  jobId: string,
  onUpdate: (data: JobStatusResponse) => void,
  onGone: () => void,
  onFallback: () => void
): () => void {
  if (typeof EventSource === "undefined") {
    onFallback();
    return () => {};
  }
  const es = new EventSource(`${API_BASE}/api/jobs/${encodeURIComponent(jobId)}/events`);
  es.onmessage = (event) => {
    try {
      const parsed = JSON.parse(event.data) as JobStatusResponse;
      onUpdate(parsed);
      if (parsed.status === "done" || parsed.status === "failed" || parsed.status === "cancelled") {
        es.close();
      }
    } catch {
      es.close();
      onFallback();
    }
  };
  es.addEventListener("gone", () => {
    es.close();
    onGone();
  });
  es.onerror = () => {
    es.close();
    onFallback();
  };
  return () => es.close();
}

export async function cancelJob(jobId: string): Promise<void> {
  const res = await requestFetch(`${API_BASE}/api/jobs/${encodeURIComponent(jobId)}`, {
    method: "DELETE",
  });
  if (!res.ok) throw await parseError(res);
}

export function getPreviewUrl(jobId: string): string {
  return `${API_BASE}/api/jobs/${encodeURIComponent(jobId)}/preview`;
}

export function getModelUrl(
  jobId: string,
  format: "glb" | "obj" | "stl" | "overhang"
): string {
  return `${API_BASE}/api/jobs/${encodeURIComponent(jobId)}/model?format=${format}`;
}
