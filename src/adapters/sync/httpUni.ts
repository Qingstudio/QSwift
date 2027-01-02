import type { HttpClient, HttpResponse } from "./types";

export function createUniHttpClient(): HttpClient {
  return {
    request(options) {
      return new Promise<HttpResponse>((resolve) => {
        uni.request({
          url: options.url,
          // WebDAV 需要 MKCOL；部分类型声明未列出
          method: options.method as UniNamespace.RequestOptions["method"],
          header: options.header,
          data: options.data,
          responseType: "text",
          success: (res) => {
            const data =
              typeof res.data === "string"
                ? res.data
                : res.data != null
                  ? JSON.stringify(res.data)
                  : "";
            // 必须透传响应头：WebDAV 的 ETag 乐观锁依赖它，
            // 丢弃会导致 If-Match 永不发送、412 分支成为死代码
            const rawHeaders =
              (res as unknown as { header?: Record<string, string | string[] | undefined> })
                .header ?? {};
            resolve({
              statusCode: res.statusCode ?? 0,
              data,
              headers: { ...rawHeaders },
            });
          },
          fail: (err) => {
            resolve({
              statusCode: 0,
              data: "",
              errMsg: err.errMsg ?? "request failed",
            });
          },
        });
      });
    },
  };
}

/** Vitest / Node 注入用 mock */
export function createMockHttpClient(
  handler: HttpClient["request"]
): HttpClient {
  return { request: handler };
}