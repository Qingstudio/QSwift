import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "vite";
import uni from "@dcloudio/vite-plugin-uni";

const releasesRoot = path.resolve(__dirname, "dist/releases");

const packDataDir = path.resolve(__dirname, "static/data");

/**
 * uni-app 构建会过滤 static 下的 .json（词包不进 App 产物，而是被静态 import
 * 内联进 app-service.js，导致主 bundle 膨胀约 20MB）。App 端词包已改为运行时
 * plus.io 读取 _www/static/data/pack_*.json，此插件把词包原样拷进输出目录，
 * 使 APK 只保留一份词包资源。
 */
function copyDeckPacksToAppOutput() {
  return {
    name: "copy-deck-packs-to-app-output",
    enforce: "post" as const,
    closeBundle() {
      // 仅 App 端（H5 走 chunk 按需加载，无需拷贝）
      if (process.env.UNI_PLATFORM !== "app") return;
      const outputDir = process.env.UNI_OUTPUT_DIR;
      if (!outputDir) return;
      const dest = path.join(outputDir, "static", "data");
      fs.mkdirSync(dest, { recursive: true });
      for (const f of fs.readdirSync(packDataDir)) {
        if (f.endsWith(".json")) {
          // copyFileSync 无条件覆盖已存在的目标文件；cpSync 在 watch 重建时
          // 偶发 EEXIST，会直接把 uni 编译进程打挂
          fs.copyFileSync(path.join(packDataDir, f), path.join(dest, f));
        }
      }
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    uni(),
    copyDeckPacksToAppOutput(),
    {
      name: "dev-kokoro-audio",
      configureServer(server) {
        server.middlewares.use("/dev-audio", (req, res, next) => {
          const raw = (req.url ?? "/").split("?")[0] ?? "/";
          const rel = decodeURIComponent(raw.replace(/^\/+/, ""));
          const file = path.normalize(path.join(releasesRoot, rel));
          if (!file.startsWith(releasesRoot)) {
            res.statusCode = 403;
            res.end();
            return;
          }
          fs.stat(file, (err, stat) => {
            if (err || !stat.isFile()) {
              next();
              return;
            }
            res.setHeader("Content-Type", "audio/mpeg");
            res.setHeader("Cache-Control", "public, max-age=3600");
            fs.createReadStream(file).pipe(res);
          });
        });
      },
    },
  ],
  server: {
    fs: { allow: [releasesRoot] },
  },
});