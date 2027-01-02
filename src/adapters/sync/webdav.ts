import { exportStorageJson } from "@/core/backup";
import type { StorageRoot } from "@/core/types";
import { isMkcolSuccess } from "./conflict";
import { REMOTE_DIR, REMOTE_PROGRESS_FILE } from "./keys";
import type { HttpClient, WebDavCreds } from "./types";

export function normalizeBaseUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim();
  if (!trimmed) {
    return "";
  }
  return trimmed.endsWith("/") ? trimmed : `${trimmed}/`;
}

export function buildAuthHeader(creds: WebDavCreds): Record<string, string> {
  const token =
    typeof btoa === "function"
      ? btoa(`${creds.email}:${creds.appPassword}`)
      : Buffer.from(`${creds.email}:${creds.appPassword}`).toString("base64");
  return {
    Authorization: `Basic ${token}`,
  };
}

export function joinRemoteUrl(baseUrl: string, relativePath: string): string {
  return `${normalizeBaseUrl(baseUrl)}${relativePath.replace(/^\//, "")}`;
}

function headerEtag(headers?: Record<string, string | string[] | undefined>): string | null {
  if (!headers) {
    return null;
  }
  const raw = headers.etag ?? headers.ETag;
  const val = Array.isArray(raw) ? raw[0] : raw;
  return val && String(val).trim() ? String(val).trim() : null;
}

export async function ensureRemoteDirectory(
  http: HttpClient,
  creds: WebDavCreds
): Promise<{ ok: true } | { ok: false; statusCode: number; errMsg?: string }> {
  const url = joinRemoteUrl(creds.baseUrl, `${REMOTE_DIR}/`);
  const res = await http.request({
    url,
    method: "MKCOL",
    header: buildAuthHeader(creds),
  });
  if (isMkcolSuccess(res.statusCode)) {
    return { ok: true };
  }
  return { ok: false, statusCode: res.statusCode, errMsg: res.errMsg };
}

export async function fetchRemoteProgressJson(
  http: HttpClient,
  creds: WebDavCreds
): Promise<
  | { ok: true; body: string; statusCode: number; etag: string | null }
  | { ok: false; statusCode: number; errMsg?: string }
> {
  const url = joinRemoteUrl(creds.baseUrl, REMOTE_PROGRESS_FILE);
  const res = await http.request({
    url,
    method: "GET",
    header: buildAuthHeader(creds),
  });
  if (res.statusCode === 404) {
    return { ok: true, body: "", statusCode: 404, etag: null };
  }
  if (res.statusCode >= 200 && res.statusCode < 300) {
    return {
      ok: true,
      body: res.data,
      statusCode: res.statusCode,
      etag: headerEtag(res.headers),
    };
  }
  return { ok: false, statusCode: res.statusCode, errMsg: res.errMsg };
}

export async function putRemoteProgress(
  http: HttpClient,
  creds: WebDavCreds,
  root: StorageRoot,
  opts?: { ifMatch?: string | null }
): Promise<{ ok: true; statusCode: number } | { ok: false; statusCode: number; errMsg?: string }> {
  const url = joinRemoteUrl(creds.baseUrl, REMOTE_PROGRESS_FILE);
  const header: Record<string, string> = {
    ...buildAuthHeader(creds),
    "Content-Type": "application/json; charset=utf-8",
  };
  if (opts?.ifMatch) {
    header["If-Match"] = opts.ifMatch;
  }
  const res = await http.request({
    url,
    method: "PUT",
    header,
    data: exportStorageJson(root),
  });
  if (res.statusCode >= 200 && res.statusCode < 300) {
    return { ok: true, statusCode: res.statusCode };
  }
  return { ok: false, statusCode: res.statusCode, errMsg: res.errMsg };
}