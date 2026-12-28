<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useData } from 'vitepress'
import { wallpapers } from '../../../data/wallpapers'

const WALLPAPER_KEY = 'happiars-blog-wallpaper-v2'
const { isDark } = useData()

const rootRef = ref<HTMLElement | null>(null)
const currentIdx = ref(0)
const panelOpen = ref(false)

const activeWallpaper = computed(() => wallpapers[currentIdx.value] || wallpapers[0])

const backdropStyle = computed(() => {
  if (activeWallpaper.value.imageUrl) {
    return {
      backgroundImage: `url("${activeWallpaper.value.imageUrl}")`,
      backgroundSize: 'cover',
      backgroundPosition: 'center center'
    }
  }
  return {
    backgroundImage: isDark.value
      ? activeWallpaper.value.darkGradient
      : activeWallpaper.value.lightGradient
  }
})

function selectPreset(idx: number) {
  currentIdx.value = idx
  try {
    localStorage.setItem(WALLPAPER_KEY, wallpapers[idx].id)
  } catch {
    // 忽略
  }
}

function onOutsideClick(e: PointerEvent) {
  if (!panelOpen.value) return
  if (rootRef.value && !rootRef.value.contains(e.target as Node)) {
    panelOpen.value = false
  }
}

onMounted(() => {
  try {
    const savedId = localStorage.getItem(WALLPAPER_KEY)
    const found = wallpapers.findIndex((w) => w.id === savedId)
    if (found >= 0) currentIdx.value = found
  } catch {
    // 忽略
  }
  document.addEventListener('pointerdown', onOutsideClick)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onOutsideClick)
})
</script>

<template>
  <!-- 全屏高清壁纸底层 -->
  <div class="wallpaper-layer" :style="backdropStyle" aria-hidden="true">
    <div class="wallpaper-veil" :class="{ dark: isDark }"></div>
  </div>

  <!-- 右下角上方小巧的预设壁纸切换浮窗（仅允许切换预设壁纸，不暴露任何上传/自定义输入接口） -->
  <div ref="rootRef" class="wallpaper-ctrl">
    <Transition name="pop">
      <div v-if="panelOpen" class="wp-panel glass-panel">
        <div class="wp-head">
          <span>🖼 切换壁纸</span>
          <button type="button" class="wp-close" @click="panelOpen = false">✕</button>
        </div>

        <div class="wp-presets">
          <button
            v-for="(wp, i) in wallpapers"
            :key="wp.id"
            type="button"
            class="wp-chip"
            :class="{ active: currentIdx === i }"
            @click="selectPreset(i)"
          >
            {{ wp.name }}
          </button>
        </div>
      </div>
    </Transition>

    <button
      type="button"
      class="wp-trigger glass-panel"
      title="切换背景壁纸"
      @click="panelOpen = !panelOpen"
    >
      🖼
    </button>
  </div>
</template>

<style scoped>
.wallpaper-layer {
  position: fixed;
  inset: 0;
  z-index: -1;
  transition: background-image 0.5s ease;
  pointer-events: none;
}

.wallpaper-veil {
  position: absolute;
  inset: 0;
  background: rgba(255, 255, 255, 0.12);
  transition: background-color 0.35s ease;
}

.wallpaper-veil.dark {
  background: rgba(8, 12, 24, 0.52);
}

.wallpaper-ctrl {
  position: fixed;
  right: 20px;
  bottom: 120px;
  z-index: 42;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.55rem;
}

.wp-trigger {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  border: 1px solid var(--journal-paper-border);
  background: var(--journal-paper-bg);
  box-shadow: var(--journal-shadow);
  font-size: 1rem;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.18s ease, border-color 0.18s ease;
}

.wp-trigger:hover {
  transform: translateY(-2px);
  border-color: var(--journal-paper-hover-border);
}

.wp-panel {
  width: 220px;
  padding: 0.85rem 0.95rem;
  border-radius: 16px;
  background: var(--journal-paper-bg);
  border: 1px solid var(--journal-paper-border);
  box-shadow: var(--journal-hover-shadow);
}

.wp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--vp-c-text-1);
  margin-bottom: 0.65rem;
}

.wp-close {
  border: none;
  background: transparent;
  color: var(--vp-c-text-3);
  cursor: pointer;
}

.wp-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}

.wp-chip {
  padding: 0.28rem 0.72rem;
  border-radius: 999px;
  border: 1px solid var(--journal-paper-border);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-2);
  font-size: 0.8rem;
  cursor: pointer;
  transition: all 0.16s ease;
}

.wp-chip.active {
  background: var(--vp-c-brand-1);
  color: #fff;
  border-color: transparent;
}

.pop-enter-active,
.pop-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.pop-enter-from,
.pop-leave-to {
  opacity: 0;
  transform: translateY(6px) scale(0.97);
}

@media (max-width: 640px) {
  .wallpaper-ctrl {
    right: 14px;
    bottom: 112px;
  }
}
</style>
