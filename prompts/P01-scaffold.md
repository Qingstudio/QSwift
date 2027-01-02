# P01 · 创建 Uni-app 工程骨架与契约落盘

你是本项目的脚手架工程师。只做工程初始化与目录冻结，不实现背词业务。

## 必读材料

- `SPEC-v1.0.7.md`
- `ARBITRATION.md`
- 原型 `/Users/san/Downloads/v10.html`

## 目标目录

创建 `/Users/san/Documents/10-ai/minimalist-vocab`（若不存在）。这是后续所有 Prompt 的唯一工程根。

## 必须完成

1. 用官方方式初始化 **uni-app + Vue 3 + TypeScript + Vite** 项目。不要用纯 Vue CLI，不要用 React。
2. 保证至少能跑：
   - H5：`npm run dev:h5`（或该脚手架等价命令）
   - App 构建入口存在（`dev:app` / `build:app` 或文档说明需 HBuilderX 打开）
3. 按 `ARBITRATION.md` §D 建好空目录与占位，不要提前实现算法。
4. 把下列文件原样拷入仓库：
   - `docs/SPEC-v1.0.7.md`
   - `docs/ARBITRATION.md`
   - `prototype/v10.html`
5. 写 `docs/HANDOFF.md`，记录脚手架命令、如何启动 H5、目录说明。
6. 写 `src/styles/tokens.css`，只放入原型 `:root` 颜色与圆角变量，以及基础重置。不要写五屏布局。
7. `pages.json` / 路由先只挂一个空白首页，标题「极简背词」。navigationStyle 用自定义导航，方便后续复刻原型顶栏。
8. `manifest.json`：应用名「极简背词」；App 端先按 Android 首发配置；H5 路由用 hash 或 history 均可，但刷新不能 404。
9. 加入 TypeScript 严格模式。`src/core` 先放 `README` 注释：此目录禁止依赖 uni/vue/plus。
10. 配置 vitest 或等价单测，先放一个 `tests/core/smoke.test.ts` 断言 `1+1===2`，证明测试能跑。

## 禁止

- 不要实现三词池、存储、五屏 UI、WebDAV、词库管线
- 不要引入 UI 组件库（不要 uView / uni-ui 花哨主题）
- 不要加入登录、统计、广告
- 不要改 SPEC / ARBITRATION 正文

## 验收

- [ ] H5 能启动并看到空白「极简背词」页，背景 `#FAFAFA`
- [ ] 目录与 ARBITRATION §D 一致
- [ ] `docs/` 与 `prototype/` 已落盘
- [ ] 单测命令可运行
- [ ] `docs/HANDOFF.md` 写清启动方式

完成后停止，不要继续做 P02。
