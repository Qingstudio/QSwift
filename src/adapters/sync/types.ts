export interface WebDavCreds {
  baseUrl: string;
  email: string;
  appPassword: string;
}

export interface HttpResponse {
  statusCode: number;
  data: string;
  errMsg?: string;
  headers?: Record<string, string | string[] | undefined>;
}

export interface HttpClient {
  request(options: {
    url: string;
    method: "GET" | "PUT" | "MKCOL" | "HEAD";
    header?: Record<string, string>;
    data?: string;
  }): Promise<HttpResponse>;
}

export type SyncErrorCode =
  | "NO_CREDS"
  | "H5_CORS"
  | "NETWORK"
  | "HTTP"
  | "INVALID_REMOTE"
  | "CONFLICT_PENDING";

export interface SyncOk {
  ok: true;
  lastSyncedRemoteUpdatedAt: number;
}

export interface SyncFail {
  ok: false;
  code: SyncErrorCode;
  message: string;
}

export type SyncResult = SyncOk | SyncFail;

import type { SyncDirection } from "./conflict";

export interface ConflictContext {
  localProgressUpdatedAt: number;
  remoteProgressUpdatedAt: number;
  remoteRootJson: string;
  direction: SyncDirection;
}

export type SyncSkipReason = "no_creds" | "already_synced";