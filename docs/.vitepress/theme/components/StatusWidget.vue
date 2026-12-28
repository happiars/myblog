<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

const widgetRef = ref<HTMLElement | null>(null)
const expanded = ref(false)

function onOutsideClick(e: PointerEvent) {
  if (!expanded.value) return
  if (widgetRef.value && !widgetRef.value.contains(e.target as Node)) {
    expanded.value = false
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', onOutsideClick)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onOutsideClick)
})

// 你可以随时在这里更新自己的手账小状态
const statusItems = [
  { icon: '☕', label: '当前心情', value: '慢节奏整理博客中' },
  { icon: '♪', label: '最近在听', value: 'Lo-fi · 午后咖啡馆' },
  { icon: '📖', label: '正在翻看', value: '设计、代码与日常灵感' }
]
</script>

<template>
  <aside ref="widgetRef" class="corner-status" aria-label="手账状态胶囊">
    <Transition name="note-pop">
      <div v-if="expanded" class="status-card">
        <span class="washi-tape rose mini-tape" aria-hidden="true"></span>
        <div class="status-card-header">
          <span class="card-heading">DESK NOTE · 小角落</span>
          <button
            type="button"
            class="close-btn"
            aria-label="收起状态卡片"
            @click="expanded = false"
          >
            ✕
          </button>
        </div>

        <ul class="status-list">
          <li v-for="item in statusItems" :key="item.label" class="status-row">
            <span class="row-icon" aria-hidden="true">{{ item.icon }}</span>
            <div class="row-body">
              <span class="row-label">{{ item.label }}</span>
              <span class="row-value">{{ item.value }}</span>
            </div>
          </li>
        </ul>
      </div>
    </Transition>

    <button
      type="button"
      class="status-capsule"
      :aria-expanded="expanded"
      @click="expanded = !expanded"
    >
      <span class="capsule-dot"></span>
      <span class="capsule-text">{{ expanded ? '收起小纸条' : '☕ 小角落 · 在线' }}</span>
    </button>
  </aside>
</template>

<style scoped>
.corner-status {
  position: fixed;
  right: 20px;
  bottom: 20px;
  z-index: 40;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.65rem;
}

.status-capsule {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.52rem 0.95rem;
  border-radius: 999px;
  background: var(--journal-paper-bg);
  border: 1px solid var(--journal-paper-border);
  box-shadow: var(--journal-hover-shadow);
  color: var(--vp-c-text-1);
  font-size: 0.82rem;
  font-weight: 500;
  cursor: pointer;
  transition: transform 0.2s ease, border-color 0.2s ease;
}

.status-capsule:hover {
  transform: translateY(-2px);
  border-color: var(--journal-paper-hover-border);
}

.capsule-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: var(--vp-c-brand-1);
  box-shadow: 0 0 0 3px var(--vp-c-brand-soft);
}

.status-card {
  position: relative;
  width: 268px;
  padding: 1.05rem 1.15rem 1rem;
  border-radius: 16px;
  background: var(--journal-paper-bg);
  border: 1px solid var(--journal-paper-border);
  box-shadow: var(--journal-hover-shadow);
}

.mini-tape {
  top: -8px;
  left: 50%;
  width: 56px;
  height: 16px;
  transform: translateX(-50%) rotate(-2deg);
}

.status-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.75rem;
  padding-bottom: 0.5rem;
  border-bottom: 1px dashed var(--vp-c-divider);
}

.card-heading {
  font-family: var(--vp-font-family-mono);
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  color: var(--vp-c-text-3);
}

.close-btn {
  width: 22px;
  height: 22px;
  border-radius: 6px;
  border: none;
  background: transparent;
  color: var(--vp-c-text-3);
  font-size: 0.78rem;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.close-btn:hover {
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
}

.status-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.status-row {
  display: flex;
  align-items: flex-start;
  gap: 0.65rem;
}

.row-icon {
  flex-shrink: 0;
  width: 26px;
  height: 26px;
  border-radius: 8px;
  background: var(--badge-bg);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 0.85rem;
}

.row-body {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.row-label {
  font-size: 0.72rem;
  color: var(--vp-c-text-3);
  line-height: 1.3;
}

.row-value {
  font-size: 0.84rem;
  color: var(--vp-c-text-1);
  line-height: 1.45;
  margin-top: 0.1rem;
}

.note-pop-enter-active,
.note-pop-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.note-pop-enter-from,
.note-pop-leave-to {
  opacity: 0;
  transform: translateY(8px) scale(0.97);
}

@media (max-width: 640px) {
  .corner-status {
    right: 14px;
    bottom: 14px;
  }

  .status-card {
    width: 244px;
  }
}
</style>
