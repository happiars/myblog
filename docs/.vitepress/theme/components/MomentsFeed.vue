<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { momentsData, type MomentItem } from '../../../data/moments'
import {
  formatFileSize,
  getPreviewEntry,
  getPreviewUrl,
  hasPreviewThumb
} from '../utils/imagePreview'

const LIKE_STORAGE_KEY = 'happiars-blog-moment-likes'

const items = ref<MomentItem[]>([...momentsData])
const likedIds = ref<Set<string>>(new Set())

// 全屏图片灯箱状态（秒开轻量 WebP 预览图，后台无感升级高清原图）
const lightboxImages = ref<string[]>([])
const lightboxIndex = ref(0)
const isLightboxOpen = computed(() => lightboxImages.value.length > 0)
const currentLightboxOrig = computed(() => lightboxImages.value[lightboxIndex.value] || '')
const hdLoadedCache = new Set<string>()
const isLightboxHdReady = ref(false)
const isLightboxHdLoading = ref(false)
let hdLoadToken = 0

const currentLightboxSrc = computed(() => {
  const orig = currentLightboxOrig.value
  if (!orig) return ''
  return isLightboxHdReady.value ? orig : getPreviewUrl(orig)
})

const currentLightboxMeta = computed(() => getPreviewEntry(currentLightboxOrig.value))

watch(currentLightboxOrig, (orig) => {
  hdLoadToken++
  const token = hdLoadToken
  if (!orig) {
    isLightboxHdReady.value = false
    isLightboxHdLoading.value = false
    return
  }
  if (!hasPreviewThumb(orig) || hdLoadedCache.has(orig)) {
    isLightboxHdReady.value = true
    isLightboxHdLoading.value = false
    return
  }
  isLightboxHdReady.value = false
  isLightboxHdLoading.value = true
  const img = new Image()
  img.onload = () => {
    hdLoadedCache.add(orig)
    if (token === hdLoadToken) {
      isLightboxHdReady.value = true
      isLightboxHdLoading.value = false
    }
  }
  img.onerror = () => {
    if (token === hdLoadToken) {
      isLightboxHdLoading.value = false
    }
  }
  img.src = orig
})

function loadLikes() {
  try {
    const raw = localStorage.getItem(LIKE_STORAGE_KEY)
    if (raw) {
      likedIds.value = new Set(JSON.parse(raw))
    }
  } catch {
    // 忽略
  }
}

function toggleLike(id: string) {
  const next = new Set(likedIds.value)
  if (next.has(id)) {
    next.delete(id)
  } else {
    next.add(id)
  }
  likedIds.value = next
  try {
    localStorage.setItem(LIKE_STORAGE_KEY, JSON.stringify([...next]))
  } catch {
    // 忽略
  }
}

function getLikeCount(item: MomentItem): number {
  const base = item.likes ?? 0
  return base + (likedIds.value.has(item.id) ? 1 : 0)
}

function gridClass(count: number): string {
  if (count === 1) return 'grid-1'
  if (count === 2 || count === 4) return 'grid-2'
  return 'grid-3'
}

function openLightbox(images: string[], idx: number) {
  lightboxImages.value = images
  lightboxIndex.value = idx
}

function closeLightbox() {
  lightboxImages.value = []
}

function prevImage() {
  const len = lightboxImages.value.length
  if (len <= 1) return
  lightboxIndex.value = (lightboxIndex.value - 1 + len) % len
}

function nextImage() {
  const len = lightboxImages.value.length
  if (len <= 1) return
  lightboxIndex.value = (lightboxIndex.value + 1) % len
}

function onKeyDown(e: KeyboardEvent) {
  if (!isLightboxOpen.value) return
  if (e.key === 'Escape') closeLightbox()
  if (e.key === 'ArrowLeft') prevImage()
  if (e.key === 'ArrowRight') nextImage()
}

onMounted(() => {
  loadLikes()
  window.addEventListener('keydown', onKeyDown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown)
})
</script>

<template>
  <div class="moments-page">
    <!-- 顶部 QQ 空间风头栏（纯只读展示，不含任何编辑或上传入口） -->
    <section class="moments-banner">
      <div class="banner-main">
        <div class="banner-avatar">H</div>
        <div class="banner-text">
          <h1 class="banner-title">happiars 的说说空间</h1>
          <p class="banner-sub">
            随手记录碎片心情、日常照片与灵感瞬间 · 共 {{ items.length }} 条动态
          </p>
        </div>
      </div>
    </section>

    <!-- 说说动态流 -->
    <div class="moments-feed">
      <article v-for="item in items" :key="item.id" class="moment-card">
        <header class="moment-head">
          <div class="author-avatar">H</div>
          <div class="author-meta">
            <div class="author-row">
              <span class="author-name">happiars</span>
              <span v-if="item.mood" class="mood-pill">{{ item.mood }}</span>
            </div>
            <div class="time-row">
              <time>{{ item.date }}</time>
              <span v-if="item.location" class="loc-text">· 📍 {{ item.location }}</span>
            </div>
          </div>
        </header>

        <p v-if="item.content" class="moment-content">{{ item.content }}</p>

        <!-- 自适应九宫格图片墙 -->
        <div
          v-if="item.images && item.images.length > 0"
          class="photo-grid"
          :class="gridClass(item.images.length)"
        >
          <button
            v-for="(imgUrl, i) in item.images"
            :key="imgUrl + i"
            type="button"
            class="photo-cell"
            @click="openLightbox(item.images!, i)"
          >
            <img
              :src="getPreviewUrl(imgUrl)"
              :width="getPreviewEntry(imgUrl)?.width"
              :height="getPreviewEntry(imgUrl)?.height"
              :alt="`动态配图 ${i + 1}`"
              loading="lazy"
              decoding="async"
            />
          </button>
        </div>

        <footer class="moment-foot">
          <div class="moment-tags">
            <span v-for="tag in item.tags || []" :key="tag" class="moment-tag">
              # {{ tag }}
            </span>
          </div>

          <button
            type="button"
            class="like-btn"
            :class="{ liked: likedIds.has(item.id) }"
            @click="toggleLike(item.id)"
          >
            <span class="heart">{{ likedIds.has(item.id) ? '❤' : '♡' }}</span>
            <span>{{ getLikeCount(item) }}</span>
          </button>
        </footer>
      </article>
    </div>

    <!-- 全屏图片灯箱 -->
    <Teleport to="body">
      <Transition name="fade">
        <div
          v-if="isLightboxOpen"
          class="lightbox-mask"
          @click.self="closeLightbox"
        >
          <button type="button" class="lb-close" aria-label="关闭预览" @click="closeLightbox">
            ✕
          </button>
          <button
            v-if="lightboxImages.length > 1"
            type="button"
            class="lb-nav lb-prev"
            aria-label="上一张"
            @click="prevImage"
          >
            ‹
          </button>
          <img
            :src="currentLightboxSrc"
            class="lb-img"
            alt="放大预览"
          />
          <button
            v-if="lightboxImages.length > 1"
            type="button"
            class="lb-nav lb-next"
            aria-label="下一张"
            @click="nextImage"
          >
            ›
          </button>
          <div class="lb-counter">
            <span v-if="lightboxImages.length > 1">
              {{ lightboxIndex + 1 }} / {{ lightboxImages.length }}
            </span>
            <span v-if="currentLightboxMeta" class="lb-quality-tag" :class="{ ready: isLightboxHdReady }">
              {{
                isLightboxHdReady
                  ? `✦ 高清原图 ${formatFileSize(currentLightboxMeta.origBytes)}`
                  : isLightboxHdLoading
                    ? `预览 ${formatFileSize(currentLightboxMeta.thumbBytes)} · 加载原图中…`
                    : `预览图 ${formatFileSize(currentLightboxMeta.thumbBytes)}`
              }}
            </span>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.moments-page {
  margin-top: 0.75rem;
}

.moments-banner {
  position: relative;
  padding: 1.65rem 1.8rem;
  border-radius: 18px;
  background: var(--journal-paper-bg);
  border: 1px solid var(--journal-paper-border);
  box-shadow: var(--journal-shadow);
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 1.1rem;
}

.banner-main {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.banner-avatar {
  width: 54px;
  height: 54px;
  border-radius: 14px;
  background: linear-gradient(135deg, var(--vp-c-brand-1), #a855f7);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 1.5rem;
  box-shadow: 0 4px 14px rgba(79, 110, 247, 0.28);
}

.banner-title {
  margin: 0 !important;
  padding: 0 !important;
  border: none !important;
  font-size: 1.45rem !important;
  font-weight: 700 !important;
  line-height: 1.3 !important;
  color: var(--vp-c-text-1);
}

.banner-sub {
  margin: 0.3rem 0 0 !important;
  font-size: 0.86rem;
  color: var(--vp-c-text-2);
}

.moments-feed {
  margin-top: 1.4rem;
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.moment-card {
  position: relative;
  padding: 1.4rem 1.55rem 1.15rem;
  border-radius: 16px;
  background: var(--journal-paper-bg);
  border: 1px solid var(--journal-paper-border);
  box-shadow: var(--journal-shadow);
}

.moment-head {
  display: flex;
  align-items: center;
  gap: 0.85rem;
}

.author-avatar {
  width: 42px;
  height: 42px;
  border-radius: 12px;
  background: linear-gradient(135deg, var(--vp-c-brand-1), #a855f7);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 1.15rem;
  flex-shrink: 0;
}

.author-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.author-name {
  font-weight: 600;
  font-size: 0.96rem;
  color: var(--vp-c-text-1);
}

.mood-pill {
  font-size: 0.74rem;
  padding: 0.1rem 0.52rem;
  border-radius: 999px;
  background: var(--badge-bg);
  color: var(--badge-text);
}

.time-row {
  margin-top: 0.18rem;
  font-size: 0.78rem;
  font-variant-numeric: tabular-nums;
  color: var(--vp-c-text-3);
}

.loc-text {
  margin-left: 0.3rem;
}

.moment-content {
  margin: 0.95rem 0 0 !important;
  font-size: 0.96rem;
  line-height: 1.8;
  color: var(--vp-c-text-1);
  white-space: pre-wrap;
}

.photo-grid {
  margin-top: 0.9rem;
  display: grid;
  gap: 8px;
}

.photo-grid.grid-1 {
  grid-template-columns: minmax(0, 360px);
}

.photo-grid.grid-2 {
  grid-template-columns: repeat(2, minmax(0, 220px));
}

.photo-grid.grid-3 {
  grid-template-columns: repeat(3, minmax(0, 1fr));
  max-width: 520px;
}

.photo-cell {
  padding: 0;
  border: 1px solid var(--journal-paper-border);
  border-radius: 10px;
  overflow: hidden;
  background: var(--vp-c-bg-soft);
  cursor: zoom-in;
  aspect-ratio: 1 / 1;
}

.photo-grid.grid-1 .photo-cell {
  aspect-ratio: auto;
  max-height: 360px;
}

.photo-cell img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 0.25s ease;
}

.photo-cell:hover img {
  transform: scale(1.04);
}

.moment-foot {
  margin-top: 1rem;
  padding-top: 0.75rem;
  border-top: 1px dashed var(--vp-c-divider);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.moment-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.moment-tag {
  font-size: 0.75rem;
  padding: 0.14rem 0.55rem;
  border-radius: 999px;
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-2);
}

.like-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.28rem 0.72rem;
  border-radius: 999px;
  border: 1px solid var(--journal-paper-border);
  background: transparent;
  color: var(--vp-c-text-2);
  font-size: 0.82rem;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  transition: transform 0.16s ease, border-color 0.16s ease, color 0.16s ease, background-color 0.16s ease;
}

.like-btn:hover {
  border-color: var(--journal-paper-hover-border);
  transform: scale(1.04);
}

.like-btn.liked {
  border-color: rgba(217, 99, 89, 0.4);
  background: rgba(217, 99, 89, 0.1);
  color: #d96359;
}

.lightbox-mask {
  position: fixed;
  inset: 0;
  z-index: 99999;
  background: rgba(18, 15, 12, 0.86);
  backdrop-filter: blur(6px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 2rem;
}

.lb-img {
  max-width: 90vw;
  max-height: 86vh;
  border-radius: 12px;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.5);
  object-fit: contain;
}

.lb-close,
.lb-nav {
  position: fixed;
  border: none;
  background: rgba(255, 253, 248, 0.16);
  color: #fffdf8;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background-color 0.18s ease;
}

.lb-close:hover,
.lb-nav:hover {
  background: rgba(255, 253, 248, 0.3);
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

.lb-prev {
  left: 20px;
}

.lb-next {
  right: 20px;
}

.lb-counter {
  position: fixed;
  bottom: 22px;
  left: 50%;
  transform: translateX(-50%);
  display: inline-flex;
  align-items: center;
  gap: 0.65rem;
  padding: 0.34rem 0.9rem;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.56);
  backdrop-filter: blur(10px);
  border: 1px solid rgba(255, 255, 255, 0.18);
  color: #fffdf8;
  font-size: 0.8rem;
  font-family: var(--vp-font-family-mono);
  white-space: nowrap;
}

.lb-quality-tag {
  font-size: 0.74rem;
  color: rgba(203, 213, 225, 0.9);
}

.lb-quality-tag.ready {
  color: #93c5fd;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

@media (max-width: 640px) {
  .moments-banner {
    padding: 1.3rem;
  }
}
</style>
