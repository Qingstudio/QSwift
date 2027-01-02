<template>
  <view class="fan-frame">
    <view
      class="fan-inner"
      @tap="onInteract"
      @touchstart="onTouch"
    >
      <slot />
    </view>
    <view
      v-if="active"
      class="fan-border-layer"
      :style="layerStyle"
      aria-hidden="true"
    >
      <svg
        class="fan-border-svg"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <rect
          class="fan-border-rect"
          :class="{ 'is-running': running }"
          x="1.25"
          y="1.25"
          width="97.5"
          height="97.5"
          rx="4.5"
          ry="4.5"
          fill="none"
          stroke="currentColor"
          stroke-width="1.4"
          pathLength="100"
          vector-effect="non-scaling-stroke"
        />
      </svg>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, type CSSProperties } from "vue";

const props = defineProps<{
  active: boolean;
  running: boolean;
  durationMs: number;
}>();

const emit = defineEmits<{
  interrupt: [];
}>();

const layerStyle = computed((): CSSProperties => {
  const ms = Math.max(0, props.durationMs);
  return {
    "--fan-duration": `${ms}ms`,
  } as CSSProperties;
});

function onInteract() {
  if (!props.running) {
    return;
  }
  emit("interrupt");
}

function onTouch() {
  onInteract();
}
</script>

<style scoped>
.fan-frame {
  position: relative;
  width: 100%;
  flex: 1 1 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.fan-inner {
  position: relative;
  z-index: 1;
  width: 100%;
  flex: 1 1 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.fan-border-layer {
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
  color: var(--accent);
}

.fan-border-svg {
  width: 100%;
  height: 100%;
  display: block;
}

.fan-border-rect {
  stroke-dasharray: 100;
  stroke-dashoffset: 100;
  opacity: 0.92;
}

.fan-border-rect.is-running {
  animation: fan-border-sweep var(--fan-duration, 1500ms) linear forwards;
}

@keyframes fan-border-sweep {
  from {
    stroke-dashoffset: 100;
  }
  to {
    stroke-dashoffset: 0;
  }
}
</style>