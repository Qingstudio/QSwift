<template>
  <view class="debt-done">
    <text class="debt-done-title">今日复习债已清</text>
    <text class="debt-done-sub">可以按自己的节奏继续</text>
    <button type="button" class="debt-done-btn" @tap="$emit('continue-free')">
      继续自由刷词 →
    </button>
    <button type="button" class="debt-done-ghost" @tap="$emit('home')">
      回首页
    </button>
  </view>
</template>

<script setup lang="ts">
defineEmits<{ "continue-free": []; home: [] }>();
</script>

<style scoped>
.debt-done {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 32px 24px 48px;
  gap: 12px;
  background: var(--bg);
}

.debt-done-title {
  font-size: 20px;
  font-weight: 700;
  color: var(--ink);
  letter-spacing: 0.2px;
}

.debt-done-sub {
  font-size: 13px;
  color: var(--ink-3);
  margin-bottom: 20px;
}

.debt-done-btn {
  width: 100%;
  max-width: 320px;
  height: 54px;
  background: var(--accent);
  color: var(--accent-contrast);
  border: none;
  border-radius: 16px;
  font-size: 15px;
  font-weight: 700;
}

.debt-done-ghost {
  width: 100%;
  max-width: 320px;
  height: 44px;
  margin-top: 4px;
  background: transparent;
  color: var(--ink-2);
  border: none;
  font-size: 14px;
  font-weight: 600;
}
</style>