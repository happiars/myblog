<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { momentsData } from '../../../data/moments'

interface GalleryPhoto {
  url: string
  date: string
  day: string
  caption: string
  mood?: string
  location?: string
  globalIndex: number
}

interface DayGroup {
  day: string
  photos: GalleryPhoto[]
}

const allPhotos = computed<GalleryPhoto[]>(() => {
  const list: GalleryPhoto[] = []
  let idx = 0
  // momentsData 本身按时间倒序，兜底再按 date 倒序确保顺序准确
  const sorted = [...momentsData].sort((a, b) => b.date.localeCompare(a.date))
  for (const m of sorted) {
    if (!m.images || m.images.length === 0) continue
    const day = m.date.slice(0, 10) || '未知日期'
    for (const url of m.images) {
      if (!url) continue
      list.push({
        url,
        date: m.date,
        day,
        caption: m.content || '',
        mood: m.mood,
        location: m.location,
        globalIndex: idx++
      })
    }
  }
  return list
})

const dayGroups = computed<DayGroup[]>(() => {
  const map = new Map<string, GalleryPhoto[]>()
  for (const p of allPhotos.value) {
    if (!map.has(p.day)) map.set(p.day, [])
    map.get(p.day)!.push(p)
  }
  return [...map.entries()].map(([day, photos]) => ({ day, photos }))
})

// 全屏灯箱状态
const activeIndex = ref<number | null>(null)
const activePhoto = computed(() =>
  activeIndex.value !== null ? allPhotos.value[activeIndex.value] || null : null
)

function openLightbox(globalIdx: number) {
  activeIndex.value = globalIdx
}

function closeLightbox() {
  activeIndex.value = null
}

function prevPhoto() {
  if (activeIndex.value === null || allPhotos.value.length <= 1) return
  activeIndex.value = (activeIndex.value - 1 + allPhotos.value.length) % allPhotos.value.length
}

function nextPhoto() {
  if (activeIndex.value === null || allPhotos.value.length <= 1) return
  activeIndex.value = (activeIndex.value + 1) % allPhotos.value.length
}

function onKeyDown(e: KeyboardEvent) {
  if (activeIndex.value === null) return
  if (e.key === 'Escape') closeLightbox()
  if (e.key === 'ArrowLeft') prevPhoto()
  if (e.key === 'ArrowRight') nextPhoto()
}

onMounted(() => {
  window.addEventListener('keydown', onKeyDown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown)
})
</script>

<template>
  <div class="gallery-page">
    <section class="gallery-banner glass-panel">
      <div class="gb-left">
        <h1 class="gb-title">时光相册</h1>
        <p class="gb-sub">
          自动收录「说说」中的所有瞬间，按时间日期归档 · 共 {{ allPhotos.length }} 张照片 · {{ dayGroups.length }} 个日子
        </p>
      </div>
    </section>

    <div v-if="dayGroups.length === 0" class="gallery-empty glass-panel">
      <p>相册里还没有照片哦～</p>
      <p class="empty-sub">在「说说」里发布带图动态后，所有照片会自动按日期整理到这里展示。</p>
    </div>

    <div v-else class="gallery-timeline">
      <section v-for="group in dayGroups" :key="group.day" class="gallery-day-card glass-panel">
        <header class="day-head">
          <div class="day-title">
            <span class="day-dot"></span>
            <time>{{ group.day }}</time>
          </div>
          <span class="day-count">{{ group.photos.length }} 张</span>
        </header>

        <div class="gallery-grid">
          <button
            v-for="photo in group.photos"
            :key="photo.url + photo.globalIndex"
            type="button"
            class="photo-tile"
            @click="openLightbox(photo.globalIndex)"
          >
            <img :src="photo.url" :alt="photo.caption || group.day" loading="lazy" />
            <div v-if="photo.caption || photo.mood" class="tile-overlay">
              <span v-if="photo.mood" class="tile-mood">{{ photo.mood }}</span>
              <p v-if="photo.caption" class="tile-caption">{{ photo.caption }}</p>
            </div>
          </button>
        </div>
      </section>
    </div>

    <!-- 全屏灯箱预览（支持浏览整本相册 + 查看原说说配文） -->
    <Teleport to="body">
      <Transition name="fade">
        <div
          v-if="activePhoto"
          class="lb-mask"
          @click.self="closeLightbox"
        >
          <button type="button" class="lb-close" aria-label="关闭预览" @click="closeLightbox">✕</button>
          <button
            v-if="allPhotos.length > 1"
            type="button"
            class="lb-nav lb-prev"
            aria-label="上一张"
            @click="prevPhoto"
          >‹</button>

          <div class="lb-stage" @click.self="closeLightbox">
            <img :src="activePhoto.url" :alt="activePhoto.caption" class="lb-img" />
            <div class="lb-meta">
              <div class="lb-meta-top">
                <time>{{ activePhoto.date }}</time>
                <span v-if="activePhoto.mood">· {{ activePhoto.mood }}</span>
                <span v-if="activePhoto.location">· 📍 {{ activePhoto.location }}</span>
                <span class="lb-idx">{{ (activeIndex ?? 0) + 1 }} / {{ allPhotos.length }}</span>
              </div>
              <p v-if="activePhoto.caption" class="lb-caption">{{ activePhoto.caption }}</p>
            </div>
          </div>

          <button
            v-if="allPhotos.length > 1"
            type="button"
            class="lb-nav lb-next"
            aria-label="下一张"
            @click="nextPhoto"
          >›</button>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.gallery-page {
  margin-top: 0.75rem;
}

.gallery-banner {
  padding: 1.65rem 1.8rem;
  border-radius: 18px;
  background: var(--journal-paper-bg);
  border: 1px solid var(--journal-paper-border);
  box-shadow: var(--journal-shadow);
}

.gb-title {
  margin: 0 !important;
  padding: 0 !important;
  border: none !important;
  font-size: 1.55rem !important;
  font-weight: 700 !important;
  color: var(--vp-c-text-1);
}

.gb-sub {
  margin: 0.45rem 0 0 !important;
  font-size: 0.9rem;
  color: var(--vp-c-text-2);
}

.gallery-empty {
  margin-top: 1.35rem;
  padding: 2.5rem 1.5rem;
  text-align: center;
  border-radius: 18px;
  background: var(--journal-paper-bg);
  border: 1px solid var(--journal-paper-border);
  box-shadow: var(--journal-shadow);
  color: var(--vp-c-text-1);
}

.empty-sub {
  font-size: 0.86rem;
  color: var(--vp-c-text-3);
  margin-top: 0.4rem !important;
}

.gallery-timeline {
  margin-top: 1.4rem;
  display: flex;
  flex-direction: column;
  gap: 1.35rem;
}

.gallery-day-card {
  padding: 1.35rem 1.5rem 1.5rem;
  border-radius: 18px;
  background: var(--journal-paper-bg);
  border: 1px solid var(--journal-paper-border);
  box-shadow: var(--journal-shadow);
}

.day-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 1rem;
  padding-bottom: 0.7rem;
  border-bottom: 1px dashed var(--vp-c-divider);
}

.day-title {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  font-family: var(--vp-font-family-mono);
  font-size: 0.98rem;
  font-weight: 700;
  color: var(--vp-c-text-1);
}

.day-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: var(--vp-c-brand-1);
  box-shadow: 0 0 0 3px var(--vp-c-brand-soft);
}

.day-count {
  font-size: 0.78rem;
  padding: 0.14rem 0.6rem;
  border-radius: 999px;
  background: var(--badge-bg);
  color: var(--badge-text);
  font-weight: 500;
}

.gallery-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(175px, 1fr));
  gap: 10px;
}

.photo-tile {
  position: relative;
  padding: 0;
  border: 1px solid var(--journal-paper-border);
  border-radius: 14px;
  overflow: hidden;
  background: var(--vp-c-bg-soft);
  aspect-ratio: 1 / 1;
  cursor: zoom-in;
}

.photo-tile img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 0.3s ease;
}

.photo-tile:hover img {
  transform: scale(1.06);
}

.tile-overlay {
  position: absolute;
  inset: auto 0 0 0;
  padding: 1.5rem 0.65rem 0.55rem;
  background: linear-gradient(to top, rgba(15, 23, 42, 0.78), transparent);
  color: #fff;
  text-align: left;
  opacity: 0;
  transition: opacity 0.22s ease;
}

.photo-tile:hover .tile-overlay {
  opacity: 1;
}

.tile-mood {
  display: inline-block;
  font-size: 0.7rem;
  padding: 0.08rem 0.42rem;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.2);
  margin-bottom: 0.2rem;
}

.tile-caption {
  margin: 0 !important;
  font-size: 0.76rem;
  line-height: 1.4;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* 灯箱 */
.lb-mask {
  position: fixed;
  inset: 0;
  z-index: 99999;
  background: rgba(10, 14, 24, 0.88);
  backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.5rem;
}

.lb-stage {
  display: flex;
  flex-direction: column;
  align-items: center;
  max-width: 90vw;
  max-height: 90vh;
}

.lb-img {
  max-width: 88vw;
  max-height: 74vh;
  border-radius: 14px;
  box-shadow: 0 20px 54px rgba(0, 0, 0, 0.55);
  object-fit: contain;
}

.lb-meta {
  margin-top: 0.9rem;
  max-width: 600px;
  text-align: center;
  color: rgba(248, 250, 252, 0.92);
}

.lb-meta-top {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 0.45rem;
  font-size: 0.8rem;
  color: rgba(203, 213, 225, 0.88);
}

.lb-idx {
  padding: 0.1rem 0.5rem;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.14);
  font-family: var(--vp-font-family-mono);
}

.lb-caption {
  margin: 0.45rem 0 0 !important;
  font-size: 0.9rem;
  line-height: 1.6;
}

.lb-close,
.lb-nav {
  position: fixed;
  border: none;
  background: rgba(255, 255, 255, 0.16);
  color: #fff;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background-color 0.18s ease;
}

.lb-close:hover,
.lb-nav:hover {
  background: rgba(255, 255, 255, 0.3);
}

.lb-close {
  top: 20px;
  right: 24px;
  width: 40px;
  height: 40px;
  border-radius: 999px;
  font-size: 1.1rem;
}

.lb-nav {
  top: 50%;
  transform: translateY(-50%);
  width: 44px;
  height: 56px;
  border-radius: 12px;
  font-size: 1.8rem;
}

.lb-prev { left: 18px; }
.lb-next { right: 18px; }

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

@media (max-width: 640px) {
  .gallery-grid {
    grid-template-columns: repeat(2, 1fr);
    gap: 8px;
  }

  .gallery-day-card {
    padding: 1.1rem 1.15rem;
  }
}
</style>
