#!/usr/bin/env node
/**
 * App 端热更新（HBuilder 标准基座）：一条命令完成
 *   uni -p app (watch 编译到 dist/dev/app) → adb push 到基座 www → 重启基座重新加载
 *
 * 用法:
 *   npm run hot:app               快速开启（先推上次产物秒级就绪，编译后台继续）
 *   npm run hot:app -- --no-fast    关闭快速通道，等首轮编译完成后才推送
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

// 单实例锁：多个监听同时跑会争抢 dist/dev/app 与手机 www，造成推送不全/互相迁移备份
const LOCK = "/tmp/minimalist-vocab-hot-reload.pid";
function acquireLock() {
  try {
    const old = Number(fs.readFileSync(LOCK, "utf8").trim());
    if (old && old !== process.pid) {
      process.kill(old, 0); // 进程存活说明已有监听在跑
      throw new Error(`已有热更监听在运行（PID ${old}），请先停止它再启动`);
    }
  } catch (e) {
    if (e.code !== "ENOENT" && e.code !== "ESRCH") throw e;
  }
  fs.writeFileSync(LOCK, String(process.pid));
}
function releaseLock() {
  try {
    if (Number(fs.readFileSync(LOCK, "utf8").trim()) === process.pid) fs.unlinkSync(LOCK);
  } catch {
    /* ignore */
  }
}
process.on("exit", releaseLock);

const has = (flag) => process.argv.includes(flag);
const NO_RELOAD = has("--no-reload");
const NO_BUILD = has("--no-build");
const NO_FAST = has("--no-fast");
const POLL_MS = 800;
const SETTLE_MS = 1500; // 编译会连续重写多个文件，等写完后统一推一次

const log = (...a) => console.log(`[hot ${new Date().toTimeString().slice(0, 8)}]`, ...a);

function adb(args, maxBuffer = 1 << 20) {
  return execFileSync("adb", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer }).trim();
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
  // 用 {} + 批量传参：产物涨到几千个文件时，{} \; 会逐文件起 stat 进程，
  // 单次核对要 10s+ 且偶发 adb shell 超时；批处理 7700 个文件约 1.4s。
  // maxBuffer 必须放大：2.2 万个文件的清单约 1.1MB，spawnSync 默认 1MB 会 ENOBUFS
  const out = adb(["-s", serial, "shell", `cd ${REMOTE} && find . -type f -exec stat -c '%s %n' {} +`], 1 << 26);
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
  // 用「真写一次」判断可写，不能看 stat 属主：
  // Android 13（/sdcard FUSE）下基座一启动，www 属主就报回 app uid（如 u0_a40），
  // 但 adb shell 仍然可写 —— 看属主会陷入 迁移→重启基座→属主又变回→再迁移 的死循环
  // （2027-01-02 OPPO PEYM00 实测；小米 Android 17 上看属主正常）。
  try {
    const probe = adb(["-s", serial, "shell", `touch ${REMOTE}.hot_probe && rm ${REMOTE}.hot_probe && echo OK`]);
    if (probe.includes("OK")) return false;
  } catch {
    /* 写不了 / 目录不存在：走迁移，失败交给 push 报错 */
  }
  let owner = "";
  try {
    owner = adb(["-s", serial, "shell", "stat", "-c", "%U", REMOTE]);
  } catch {
    /* 目录不存在等，交给 push 处理 */
  }
  const base = REMOTE.replace(/\/+$/, "");
  const bak = `${base}.bak-${Date.now()}`;
  log(`远端 www 写入探针失败（属主 ${owner || "?"}）→ 迁移为 shell 可写目录（旧目录备份为 ${bak}）`);
  adb(["-s", serial, "shell", `cd ${path.posix.dirname(base)} && mv ${path.posix.basename(base)} ${path.posix.basename(bak)} && mkdir ${path.posix.basename(base)}`]);
  return true;
}

// adb push 多文件偶发 "failed to read copy response: EOF"；成败一律以远端文件大小清单为准。
// 大目录整推（几千文件 / 上百 MB）在这台设备的 /sdcard FUSE 上会整卡死（2027-01-02 实测），
// 所以统一走分批推：按目标子目录分组、每批 60 个、带超时、失败重试一次。
const PUSH_BATCH = 60;
const PUSH_TIMEOUT_MS = 30000;

function pushFiles(serial, files) {
  // adb push 多文件到目录会平铺，必须按「目标子目录」分组后再整批推
  const byDir = new Map();
  for (const f of files) {
    const dir = path.posix.dirname(f);
    if (!byDir.has(dir)) byDir.set(dir, []);
    byDir.get(dir).push(f);
  }
  let done = 0;
  for (const [dir, group] of byDir) {
    // 目录不存在时 adb push 会把文件推成同名文件（污染目录树），推前必须 mkdir -p
    if (dir !== ".") {
      const mk = spawnSync("adb", ["-s", serial, "shell", `mkdir -p ${REMOTE + dir}`], { encoding: "utf8", timeout: 15000 });
      if (mk.status !== 0) throw new Error(`mkdir -p ${REMOTE + dir} 失败`);
    }
    const dest = dir === "." ? REMOTE : REMOTE + dir + "/";
    for (let i = 0; i < group.length; i += PUSH_BATCH) {
      const batch = group.slice(i, i + PUSH_BATCH);
      let ok = false;
      for (let attempt = 1; attempt <= 2 && !ok; attempt++) {
        const r = spawnSync("adb", ["-s", serial, "push", ...batch.map((f) => path.join(DIST, f)), dest], {
          encoding: "utf8",
          timeout: PUSH_TIMEOUT_MS,
        });
        const out = `${r.stdout || ""}${r.stderr || ""}`;
        ok = r.status === 0 && !r.error && !/failed to read copy response/i.test(out);
        if (!ok)
          log(
            `推送批次（${dir}）第 ${attempt} 次失败，重试:`,
            (r.error && r.error.message) || out.trim().split("\n").pop(),
          );
      }
      if (!ok) throw new Error(`分批推送失败：${dir} 下 ${batch[0]} 起`);
      done += batch.length;
      if (files.length > PUSH_BATCH) log(`已推 ${done}/${files.length}（${dir}）`);
    }
  }
}

function syncToPhone(serial) {
  const t0 = Date.now();
  ensureRemoteWritable(serial);
  const total = localSizes().size;
  let bad = diffSizes(serial);
  if (bad.length > 0) {
    pushFiles(serial, bad);
    bad = diffSizes(serial);
  }
  if (bad.length > 0) {
    throw new Error(`推送后仍有 ${bad.length} 个文件与本地不一致：${bad.slice(0, 5).join(", ")}${bad.length > 5 ? " …" : ""}`);
  }
  log(`推送完成（本地/远端 ${total} 个文件大小全一致，${Date.now() - t0}ms）`);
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
  acquireLock();
  const serial = pickDevice();
  log(`使用设备 ${serial}`);

  let uni = null;
  let stopping = false;
  const startUni = () => {
    const uniBin = path.join(ROOT, "node_modules", ".bin", "uni");
    log("启动 uni -p app（watch 编译 → dist/dev/app）…");
    uni = spawn(uniBin, ["-p", "app"], { cwd: ROOT, stdio: "inherit", env: process.env });
    uni.on("exit", (code) => {
      if (stopping) return;
      log(`uni 编译进程退出（code=${code}），3 秒后自动重启…`);
      setTimeout(() => {
        if (!stopping) startUni();
      }, 3000);
    });
  };
  // 轮询 dist 签名：连续 SETTLE_MS 不再变化 → 推一次（避免半成品推送）
  let lastPushedSig = null; // 已经推送到手机的那版签名
  let observedSig = null; // 最近一次观察到的签名
  let stableSince = 0; // 该签名保持稳定的起始时间
  const started = Date.now();

  // 快速通道（默认开，--no-fast 关闭）：上次编译产物还在 → 先把现产物推到手机
  // 并重启基座，几十秒内可用；uni watch 随后在后台编译，稳定后自动接管增量热更。
  if (!NO_FAST && !NO_BUILD && fs.existsSync(APP_JS)) {
    const t0 = Date.now();
    try {
      syncToPhone(serial);
      lastPushedSig = snapshot();
      reloadApp(serial);
      log(
        `快速就绪（基于上次编译产物，${((Date.now() - t0) / 1000).toFixed(1)}s）；` +
          "uni 编译在后台继续（受 2.2 万个静态音频拖累，首轮约 5–7 分钟），稳定后自动接管",
      );
    } catch (e) {
      log("快速通道失败（设备可能刚掉线），回退全流程:", String(e.message || e).split("\n")[0]);
      lastPushedSig = null;
    }
  }

  if (!NO_BUILD) {
    startUni();
  } else if (!fs.existsSync(APP_JS)) {
    throw new Error("dist/dev/app/app-service.js 不存在，请先去掉 --no-build 或先跑一次 npm run dev:app");
  }

  const timer = setInterval(() => {
    if (!fs.existsSync(APP_JS)) {
      // 只在「首轮编译从未成功推送」时才超时退出；热更就绪后遇到全量重建
      // （dist 会被清空重写，app-service.js 短暂消失）应等待重建完成，不退出
      if (lastPushedSig === null && Date.now() - started > 180000) {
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
    stopping = true;
    clearInterval(timer);
    if (uni && !uni.killed) uni.kill("SIGTERM");
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

// 签名口径与 diffSizes 一致（只看相对路径+大小）：uni 重编译即使刷新全部 mtime，
// 内容没变就不会触发无意义的重推/重启基座
function snapshot() {
  return Array.from(localSizes().entries())
    .map(([f, sz]) => `${f}|${sz}`)
    .sort()
    .join("\n");
}

try {
  main();
} catch (e) {
  console.error(`[hot] ${String(e.message || e)}`);
  process.exit(1);
}
