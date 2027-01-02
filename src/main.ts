import { createSSRApp } from "vue";
import App from "./App.vue";
export function createApp() {
  const app = createSSRApp(App);
  app.config.errorHandler = (err, _instance, info) => {
    // 全局兜底：保留诊断信息，避免组件内异常变成无提示白屏
    console.warn("[QSwift] vue.errorHandler:", info, err);
  };
  return {
    app,
  };
}
