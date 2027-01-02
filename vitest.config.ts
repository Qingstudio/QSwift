import path from "node:path";
import { defineConfig } from "vitest/config";

/**
 * 测试环境按 web 平台剥离 uni-app 条件编译注释：
 * 删除 `// #ifdef APP-PLUS ... // #endif` 块，保留其余（含 #ifndef APP-PLUS）。
 * 源码无需为 vitest 妥协，App 专属分支（如 plus.io 词包读取）在测试中不可见。
 */
function stripUniConditional() {
  return {
    name: "vitest-strip-uni-ifdef",
    enforce: "pre" as const,
    transform(code: string, id: string) {
      const file = id.split("?")[0] ?? id;
      if (!/\.(ts|js|mjs)$/.test(file)) return null;
      if (!code.includes("#ifdef") && !code.includes("#ifndef")) return null;
      const out: string[] = [];
      let skipping = false;
      for (const line of code.split("\n")) {
        if (skipping) {
          if (/^\s*\/\/\s*#endif/.test(line)) {
            skipping = false;
          }
          continue;
        }
        const ifdef = line.match(/^\s*\/\/\s*#ifdef\s+(\S+)/);
        const ifndef = line.match(/^\s*\/\/\s*#ifndef\s+(\S+)/);
        const cond = ifdef?.[1] ?? ifndef?.[1];
        if (cond) {
          // web 平台语义：#ifdef 仅保留 H5；#ifndef 仅删除 H5
          const keep = ifdef ? cond === "H5" : cond !== "H5";
          if (!keep) {
            skipping = true;
          }
          continue;
        }
        out.push(line);
      }
      return { code: out.join("\n"), map: null };
    },
  };
}

export default defineConfig({
  plugins: [stripUniConditional()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    // 大词包（6656 词）全量扫描类测试在并行负载下耗时 9~14s，放宽到 30s 避免 flaky
    testTimeout: 30000,
  },
});
