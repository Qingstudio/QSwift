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
            resolve({
              statusCode: res.statusCode ?? 0,
              data,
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