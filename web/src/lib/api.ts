import type { AuthMeResponse, SyncOperation, SyncResponse, SyncSnapshot } from "@/lib/types";

let expectedOwner: string | null = null;
export function setExpectedApiOwner(owner: string | null): void {
  expectedOwner = owner;
}

export class ApiError extends Error {
  readonly status: number;
  readonly payload: unknown;

  constructor(message: string, status: number, payload: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.payload = payload;
  }
}

function detailText(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    return value.map((part) => {
      if (part && typeof part === "object") {
        const item = part as { loc?: unknown[]; msg?: unknown };
        const location = Array.isArray(item.loc) ? item.loc.filter((entry) => entry !== "body").join(" › ") : "";
        const message = typeof item.msg === "string" ? item.msg : JSON.stringify(part);
        return location ? `${location}: ${message}` : message;
      }
      return String(part);
    }).join(" · ");
  }
  if (value && typeof value === "object") {
    const object = value as { message?: unknown; detail?: unknown };
    if (typeof object.detail === "string") return object.detail;
    if (typeof object.message === "string") return object.message;
  }
  return "";
}

export async function api<T>(path: string, options: {
  method?: string;
  body?: unknown;
  headers?: HeadersInit;
  signal?: AbortSignal;
} = {}): Promise<T> {
  const method = (options.method ?? "GET").toUpperCase();
  const headers = new Headers(options.headers);
  if (expectedOwner && !path.startsWith("/api/auth/") && !headers.has("X-Spendwise-Owner")) {
    headers.set("X-Spendwise-Owner", expectedOwner);
  }
  let body: BodyInit | undefined;
  if (options.body instanceof FormData || options.body instanceof Blob || typeof options.body === "string") {
    body = options.body;
  } else if (options.body !== undefined) {
    headers.set("Content-Type", "application/json");
    body = JSON.stringify(options.body);
  }
  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    headers.set("X-Spendwise-Request", "1");
  }
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      credentials: "same-origin",
      headers,
      body,
      signal: options.signal,
      cache: "no-store",
    });
  } catch {
    throw new ApiError("You’re offline or the server could not be reached.", 0, null);
  }
  const contentType = response.headers.get("content-type") ?? "";
  let payload: unknown = null;
  if (contentType.includes("application/json")) {
    try { payload = await response.json(); } catch { payload = null; }
  } else {
    try { payload = await response.text(); } catch { payload = ""; }
  }
  if (!response.ok) {
    const detail = payload && typeof payload === "object"
      ? detailText((payload as { detail?: unknown }).detail)
      : typeof payload === "string" ? payload.trim().slice(0, 240) : "";
    throw new ApiError(detail || `Request failed (${response.status}). Please try again.`, response.status, payload);
  }
  if (contentType.includes("application/json") && payload === null) {
    throw new ApiError("The server returned an unreadable response.", response.status, payload);
  }
  return payload as T;
}

export function getAuthMe(): Promise<AuthMeResponse> {
  return api<AuthMeResponse>("/api/auth/me");
}

export function getSyncSnapshot(ownerId: string): Promise<SyncSnapshot> {
  return api<SyncSnapshot>("/api/sync", { headers: { "X-Spendwise-Owner": ownerId } });
}

export function postSync(operations: SyncOperation[], ownerId: string): Promise<SyncResponse> {
  return api<SyncResponse>("/api/sync", {
    method: "POST",
    headers: { "X-Spendwise-Owner": ownerId },
    body: {
      operations: operations.map(({ op_id, entity, sync_id, action, base_revision, data }) => ({
        op_id, entity, sync_id, action, base_revision, data,
      })),
    },
  });
}

export async function beginLogin(): Promise<void> {
  const origin = window.location.origin;
  const result = await api<{ url: string }>(`/api/auth/login?origin=${encodeURIComponent(origin)}`);
  if (!result?.url) throw new ApiError("The sign-in service did not return a destination.", 502, result);
  window.location.assign(result.url);
}
