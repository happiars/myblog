<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { momentsData, type MomentItem } from '../../../data/moments'

const IMAGE_BED_URL = 'https://7bu.top/user/dashboard'
const LIKE_STORAGE_KEY = 'happiars-blog-moment-likes'

// 安全规范：仅在本地开发环境（npm run dev）向博主本人显示写说说与图床入口，线上构建完全剔除
const isDevMode = import.meta.env.DEV

// 动态列表（支持本地发一条草稿即时预览）
const items = ref<MomentItem[]>([...momentsData])

// 点赞状态记录
const likedIds = ref<Set<string>>(new Set())

// 写说说辅助面板状态
const showComposer = ref(false)
const draftContent = ref('')
const draftMood = ref('☕ 日常')
const draftLocation = ref('')
const draftTags = ref('')
const draftImageUrls = ref('')
const copiedTip = ref(false)

// 全屏图片灯箱状态
const lightboxImages = ref<string[]>([])
const lightboxIndex = ref(0)
const isLightboxOpen = computed(() => lightboxImages.value.length > 0)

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

function parseDraftItem(): MomentItem {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  const dateStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`
  const id = `m-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`

  const images = draftImageUrls.value
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter((s) => s.startsWith('http://') || s.startsWith('https://'))
    .slice(0, 9)

  const tags = draftTags.value
    .split(/[,，\s]+/)
    .map((s) => s.replace(/^#/, '').trim())
    .filter(Boolean)

  return {
    id,
    date: dateStr,
    mood: draftMood.value.trim() || undefined,
    location: draftLocation.value.trim() || undefined,
    content: draftContent.value.trim(),
    images,
    tags,
    likes: 0
  }
}

function previewDraft() {
  if (!draftContent.value.trim() && !draftImageUrls.value.trim()) return
  const item = parseDraftItem()
  items.value = [item, ...items.value]
  draftContent.value = ''
  draftImageUrls.value = ''
  draftTags.value = ''
  showComposer.value = false
}

async function copyDraftSnippet() {
  if (!draftContent.value.trim() && !draftImageUrls.value.trim()) return
  const item = parseDraftItem()
  const snippet = `${JSON.stringify(item, null, 2)},`
  try {
    await navigator.clipboard.writeText(snippet)
    copiedTip.value = true
    setTimeout(() => {
      copiedTip.value = false
    }, 2600)
  } catch {
    // 忽略剪贴板权限问题
  }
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
    <!-- 顶部 QQ 空间风手账头栏 -->
    <section class="moments-banner">
      <span class="washi-tape rose banner-tape" aria-hidden="true"></span>
      <div class="banner-main">
        <div class="banner-avatar">H</div>
        <div class="banner-text">
          <h1 class="banner-title">happiars 的说说空间</h1>
          <p class="banner-sub">
            随手记录碎片心情、日常照片与灵感瞬间 · 共 {{ items.length }} 条动态
          </p>
        </div>
      </div>

      <div v-if="isDevMode" class="banner-actions">
        <a
          :href="IMAGE_BED_URL"
          target="_blank"
          rel="noopener noreferrer"
          class="btn-bed"
        >
          🖼 7bu.top 图床（仅本地）
        </a>
        <button
          type="button"
          class="btn-compose"
          @click="showComposer = !showComposer"
        >
          {{ showComposer ? '收起编辑器' : '✎ 写说说（仅本地）' }}
        </button>
      </div>
    </section>

    <!-- 仅本地开发环境可见的发说说辅助生成器（线上构建不包含） -->
    <Transition name="slide-fade">
      <section v-if="isDevMode && showComposer" class="composer-card">
        <div class="composer-header">
          <span>✎ 新建说说（支持贴入 7bu.top 图床直链，最多 9 张）</span>
          <a :href="IMAGE_BED_URL" target="_blank" rel="noopener noreferrer" class="bed-link">
            打开 7bu.top 仪表盘 ↗
          </a>
        </div>

        <textarea
          v-model="draftContent"
          rows="3"
          class="composer-textarea"
          placeholder="此刻在想些什么？写点新鲜事吧..."
        ></textarea>

        <textarea
          v-model="draftImageUrls"
          rows="2"
          class="composer-textarea url-input"
          placeholder="粘贴 7bu.top 图床图片直链（每行一张，例如 https://...，可选）"
        ></textarea>

        <div class="composer-meta-inputs">
          <input v-model="draftMood" type="text" class="mini-input" placeholder="心情（如 ✨ 开心）" />
          <input v-model="draftLocation" type="text" class="mini-input" placeholder="地点（可选）" />
          <input v-model="draftTags" type="text" class="mini-input" placeholder="标签，空格分隔" />
        </div>

        <div class="composer-footer">
          <span class="composer-hint">
            提示：点「复制配置」粘贴到 <code>docs/data/moments.ts</code> 并 <code>git push</code> 即可永久发布。
          </span>
          <div class="composer-btns">
            <button type="button" class="btn-secondary-sm" @click="previewDraft">
              本地即时预览
            </button>
            <button type="button" class="btn-primary-sm" @click="copyDraftSnippet">
              {{ copiedTip ? '✓ 已复制配置' : '复制配置代码' }}
            </button>
          </div>
        </div>
      </section>
    </Transition>

    <!-- 说说动态流 -->
    <div class="moments-feed">
      <article v-for="(item, idx) in items" :key="item.id" class="moment-card">
        <span
          class="washi-tape moment-tape"
          :class="idx % 2 === 0 ? '' : 'sage'"
          aria-hidden="true"
        ></span>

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

        <!-- QQ 空间式自适应九宫格图片墙 -->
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
            <img :src="imgUrl" :alt="`动态配图 ${i + 1}`" loading="lazy" />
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
            :src="lightboxImages[lightboxIndex]"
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
          <div v-if="lightboxImages.length > 1" class="lb-counter">
            {{ lightboxIndex + 1 }} / {{ lightboxImages.length }}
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

.banner-tape {
  top: -9px;
  left: 34px;
  width: 76px;
  transform: rotate(-3deg);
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
  background: linear-gradient(135deg, #cf834c 0%, #9f5626 100%);
  color: #fffdf8;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--vp-font-family-serif);
  font-size: 1.5rem;
  font-weight: 700;
  box-shadow: 0 4px 12px rgba(180, 101, 47, 0.24);
}

.banner-title {
  margin: 0 !important;
  padding: 0 !important;
  border: none !important;
  font-family: var(--vp-font-family-serif);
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

.banner-actions {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}

.btn-bed,
.btn-compose {
  display: inline-flex;
  align-items: center;
  padding: 0.46rem 0.95rem;
  border-radius: 10px;
  font-size: 0.84rem;
  font-weight: 500;
  text-decoration: none !important;
  cursor: pointer;
  transition: transform 0.18s ease, background-color 0.18s ease, border-color 0.18s ease;
}

.btn-bed {
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1) !important;
  border: 1px solid var(--journal-paper-border);
}

.btn-bed:hover {
  border-color: var(--journal-paper-hover-border);
  transform: translateY(-1px);
}

.btn-compose {
  background: var(--vp-c-brand-1);
  color: #fffdf8;
  border: none;
}

.dark .btn-compose {
  color: #181410;
}

.btn-compose:hover {
  background: var(--vp-c-brand-2);
  transform: translateY(-1px);
}

/* 发说说辅助面板 */
.composer-card {
  margin-top: 1.15rem;
  padding: 1.35rem 1.45rem;
  border-radius: 16px;
  background: var(--journal-paper-bg);
  border: 1px dashed var(--journal-paper-hover-border);
  box-shadow: var(--journal-shadow);
}

.composer-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.5rem;
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--vp-c-text-1);
  margin-bottom: 0.8rem;
}

.bed-link {
  font-size: 0.8rem;
  color: var(--vp-c-brand-1);
  text-decoration: none !important;
}

.composer-textarea,
.mini-input {
  width: 100%;
  box-sizing: border-box;
  border-radius: 10px;
  border: 1px solid var(--journal-paper-border);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  padding: 0.65rem 0.8rem;
  font-size: 0.9rem;
  font-family: inherit;
  outline: none;
  transition: border-color 0.18s ease;
}

.composer-textarea:focus,
.mini-input:focus {
  border-color: var(--vp-c-brand-1);
}

.url-input {
  margin-top: 0.6rem;
  font-family: var(--vp-font-family-mono);
  font-size: 0.82rem;
}

.composer-meta-inputs {
  margin-top: 0.6rem;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.55rem;
}

.composer-footer {
  margin-top: 0.9rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.7rem;
}

.composer-hint {
  font-size: 0.78rem;
  color: var(--vp-c-text-3);
}

.composer-btns {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.btn-primary-sm,
.btn-secondary-sm {
  padding: 0.4rem 0.85rem;
  border-radius: 8px;
  font-size: 0.82rem;
  font-weight: 500;
  cursor: pointer;
}

.btn-primary-sm {
  border: none;
  background: var(--vp-c-brand-1);
  color: #fffdf8;
}

.dark .btn-primary-sm {
  color: #181410;
}

.btn-secondary-sm {
  border: 1px solid var(--journal-paper-border);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
}

/* 动态卡片流 */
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

.moment-tape {
  top: -8px;
  right: 24px;
  width: 60px;
  height: 17px;
  transform: rotate(2.5deg);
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
  background: linear-gradient(135deg, #cf834c 0%, #9f5626 100%);
  color: #fffdf8;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--vp-font-family-serif);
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

/* QQ 空间九宫格相册 */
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

/* 灯箱预览 */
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
  padding: 0.3rem 0.85rem;
  border-radius: 999px;
  background: rgba(255, 253, 248, 0.16);
  color: #fffdf8;
  font-size: 0.82rem;
  font-family: var(--vp-font-family-mono);
}

.slide-fade-enter-active,
.slide-fade-leave-active,
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.slide-fade-enter-from,
.slide-fade-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

@media (max-width: 640px) {
  .composer-meta-inputs {
    grid-template-columns: 1fr;
  }

  .moments-banner {
    padding: 1.3rem;
  }
}
</style>
