#!/usr/bin/env node
/**
 * App 端热更新（HBuilder 标准基座）：一条命令完成
 *   uni -p app (watch 编译到 dist/dev/app) → adb push 到基座 www → 重启基座重新加载
 *
 * 用法:
 *   npm run hot:app               全流程（编译 + 推送 + 重启基座）
 *   npm run hot:app -- --no-reload  只推资源，不重启基座
 *   npm run hot:app -- --no-build   不启 uni 编译，只监听 dist/dev/app 并推送
 *   npm run hot:app -- --device <serial>  多设备时指定 adb 序列号
 *
 * 前置: 手机已装 HBuilder 基座（io.dcloud.HBuilder）、开启 USB 调试并授权本机。
 *
 * 已知坑（2027-01-01 踩过）:
 *   基座首次运行后，www 下 pages/**.css 等文件属主是 app（u0_a689），shell 用户
 *   只能覆盖 www 根目录下 owner=shell 的 app-service.js —— 症状是改 JS 生效、
 *   改页面样式（quiz.css 等）永远不生效。脚本检测到属主不是 shell 会自动把
 *   www 改名备份（www.bak-<ts>）并新建 shell 拥有的 www，再全量推一遍。
 */
const { spawn, spawnSync, execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const DIST = path.join(ROOT, "dist/dev/app");
const APP_JS = path.join(DIST, "app-service.js");
const REMOTE = "/sdcard/Android/data/io.dcloud.HBuilder/apps/HBuilder/www/";
const PKG = "io.dcloud.HBuilder";
const ENTRY = "io.dcloud.HBuilder/io.dcloud.PandoraEntry";

const has = (flag) => process.argv.includes(flag);
const NO_RELOAD = has("--no-reload");
const NO_BUILD = has("--no-build");
const POLL_MS = 800;
const SETTLE_MS = 1500; // 编译会连续重写多个文件，等写完后统一推一次

const log = (...a) => console.log(`[hot ${new Date().toTimeString().slice(0, 8)}]`, ...a);

function adb(args) {
  return execFileSync("adb", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

function pickDevice() {
  const idx = process.argv.indexOf("--device");
  if (idx > -1 && process.argv[idx + 1]) return process.argv[idx + 1];
  const out = adb(["devices"]);
  const serials = out
    .split("\n")
    .slice(1)
    .map((l) => l.trim().split(/\s+/))
    .filter((p) => p[1] === "device")
    .map((p) => p[0]);
  if (serials.length === 0) throw new Error("没有已授权在线的 adb 设备（adb devices 为空 / unauthorized）");
  if (serials.length > 1) throw new Error(`检测到多台设备 ${serials.join(", ")}，请用 --device <serial> 指定`);
  return serials[0];
}

function localSizes() {
  const map = new Map();
  const walk = (dir, base) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, ent.name);
      const r = base ? `${base}/${ent.name}` : ent.name;
      if (ent.isDirectory()) walk(p, r);
      else map.set(r, fs.statSync(p).size);
    }
  };
  walk(DIST, "");
  return map;
}

function remoteSizes(serial) {
  const out = adb(["-s", serial, "shell", `cd ${REMOTE} && find . -type f -exec stat -c '%s %n' {} \\;`]);
  const map = new Map();
  for (const line of out.split(/\r?\n/)) {
    const m = line.trim().match(/^(\d+)\s+\.\/(.+)$/);
    if (m) map.set(m[2], Number(m[1]));
  }
  return map;
}

function diffSizes(serial) {
  const loc = localSizes();
  const rem = remoteSizes(serial);
  const bad = [];
  for (const [f, sz] of loc) if (rem.get(f) !== sz) bad.push(f);
  return bad;
}

function ensureRemoteWritable(serial) {
  let owner = "";
  try {
    owner = adb(["-s", serial, "shell", "stat", "-c", "%U", REMOTE]);
  } catch {
    /* 目录不存在等，交给 push 处理 */
  }
  if (owner === "shell") return false;
  const base = REMOTE.replace(/\/+$/, "");
  const bak = `${base}.bak-${Date.now()}`;
  log(`远端 www 属主为 ${owner || "?"}，shell 无写权限（会导致页面 css 等文件推不进去）→ 迁移为 shell 可写目录（旧目录备份为 ${bak}）`);
  adb(["-s", serial, "shell", `cd ${path.posix.dirname(base)} && mv ${path.posix.basename(base)} ${path.posix.basename(bak)} && mkdir ${path.posix.basename(base)}`]);
  return true;
}

// adb push 多文件偶发 "failed to read copy response: EOF"；成败一律以远端文件大小清单为准
function syncToPhone(serial) {
  const t0 = Date.now();
  const relocated = ensureRemoteWritable(serial);
  const r = spawnSync("adb", ["-s", serial, "push", `${DIST}/.`, REMOTE], { encoding: "utf8" });
  const out = `${r.stdout || ""}${r.stderr || ""}`;

  let bad = diffSizes(serial);
  if (bad.length > 0 && !relocated) {
    // 少数文件没覆盖成功（例如属主不可写）：逐个补推一次
    for (const f of bad) {
      spawnSync("adb", ["-s", serial, "push", path.join(DIST, f), REMOTE + f], { encoding: "utf8" });
    }
    bad = diffSizes(serial);
  }
  if (bad.length > 0) {
    throw new Error(`推送后仍有 ${bad.length} 个文件与本地不一致：${bad.slice(0, 5).join(", ")}${bad.length > 5 ? " …" : ""}\n${out.trim().split("\n").pop() || ""}`);
  }
  const m = out.match(/(\d+) files pushed/);
  log(`推送 ${m ? m[1] : "?"} 个文件 → 手机（本地/远端 ${localSizes().size} 个文件大小全一致，${Date.now() - t0}ms）`);
}

function reloadApp(serial) {
  if (NO_RELOAD) {
    log("--no-reload：跳过重启基座（手动打开 App 生效）");
    return;
  }
  adb(["-s", serial, "shell", "am", "force-stop", PKG]);
  adb(["-s", serial, "shell", "am", "start", "-n", ENTRY]);
  log("已重启 HBuilder 基座，手机端加载新资源");
}

function main() {
  const serial = pickDevice();
  log(`使用设备 ${serial}`);

  let uni = null;
  if (!NO_BUILD) {
    const uniBin = path.join(ROOT, "node_modules", ".bin", "uni");
    log("启动 uni -p app（watch 编译 → dist/dev/app）…");
    uni = spawn(uniBin, ["-p", "app"], { cwd: ROOT, stdio: "inherit", env: process.env });
    uni.on("exit", (code) => {
      log(`uni 编译进程退出（code=${code}），同步结束`);
      process.exit(code || 0);
    });
  } else if (!fs.existsSync(APP_JS)) {
    throw new Error("dist/dev/app/app-service.js 不存在，请先去掉 --no-build 或先跑一次 npm run dev:app");
  }

  // 轮询 dist 签名：连续 SETTLE_MS 不再变化 → 推一次（避免半成品推送）
  let lastPushedSig = null; // 已经推送到手机的那版签名
  let observedSig = null; // 最近一次观察到的签名
  let stableSince = 0; // 该签名保持稳定的起始时间
  const started = Date.now();

  const timer = setInterval(() => {
    if (!fs.existsSync(APP_JS)) {
      if (Date.now() - started > 180000) {
        log("等待首轮编译超时（180s），退出");
        shutdown();
      }
      return;
    }
    let sig;
    try {
      sig = snapshot();
    } catch {
      return;
    }
    if (sig !== observedSig) {
      observedSig = sig;
      stableSince = Date.now();
      return;
    }
    if (sig === lastPushedSig) return; // 这一版已经推过
    if (Date.now() - stableSince < SETTLE_MS) return; // 还在写，等稳定
    const initial = lastPushedSig === null;
    try {
      syncToPhone(serial);
      lastPushedSig = sig;
      reloadApp(serial);
      if (initial) log("热更已就绪：改 src/ 下代码保存即可自动推送到手机");
    } catch (e) {
      log("推送失败:", String(e.message || e).split("\n")[0]);
      lastPushedSig = sig; // 避免同一版本反复刷错误；下次编译会再试
    }
  }, POLL_MS);

  const shutdown = () => {
    clearInterval(timer);
    if (uni && !uni.killed) uni.kill("SIGTERM");
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

function snapshot() {
  return Array.from(localSizes().entries())
    .map(([f, sz]) => {
      const st = fs.statSync(path.join(DIST, f));
      return `${f}|${st.mtimeMs}|${sz}`;
    })
    .sort()
    .join("\n");
}

try {
  main();
} catch (e) {
  console.error(`[hot] ${String(e.message || e)}`);
  process.exit(1);
}
