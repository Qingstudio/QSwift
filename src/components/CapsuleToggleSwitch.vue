<template>
  <button
    type="button"
    class="capsule-switch"
    :class="{ on: modelValue }"
    role="switch"
    :aria-checked="modelValue"
    :aria-label="ariaLabel"
    @tap="onTap"
  >
    <view class="capsule-switch-thumb" />
  </button>
</template>

<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    modelValue: boolean;
    ariaLabel?: string;
  }>(),
  { ariaLabel: "开关" }
);

const emit = defineEmits<{
  "update:modelValue": [value: boolean];
}>();

function onTap() {
  emit("update:modelValue", !props.modelValue);
}
</script>

<style scoped>
.capsule-switch {
  flex-shrink: 0;
  width: 48px;
  height: 28px;
  margin: 0;
  padding: 2px;
  border: none;
  border-radius: 999px;
  background: #e5e5e7;
  display: flex;
  align-items: center;
  justify-content: flex-start;
  transition: background 0.2s ease;
}

.capsule-switch::after {
  border: none;
}

.capsule-switch.on {
  background: var(--accent);
  justify-content: flex-end;
}

.capsule-switch-thumb {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12);
}
</style>