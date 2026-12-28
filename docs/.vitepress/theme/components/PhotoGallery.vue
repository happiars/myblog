<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { momentsData } from '../../../data/moments'
import { galleryCovers } from '../../../data/galleryCovers'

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

const MODE_STORAGE_KEY = 'happiars-gallery-view-mode'

// 视图模式：默认 'wallet' 翻钱包卡包抽屉作为主打亮点，可随时切换 'grid' 网格视图
const viewMode = ref<'grid' | 'wallet'>('wallet')
const openWalletDay = ref<string | null>(null)
// 记录每个日期卡包当前选中的照片索引（-1 表示已展开处于“选图待选态”，不默认放大第 1 张）
const activeCardByDay = ref<Record<string, number>>({})
let lastWheelTime = 0
let wheelLockUntil = 0
let isTouchInteraction = false

// 手机端直接在卡包照片上上下滑动翻牌（类比电脑滚轮）
let cardSwipeDay: string | null = null
let cardSwipeStartY = 0
let cardSwipeLastY = 0
let cardSwipeMoved = false

// 右侧竖向滑条触摸/指针状态
let activeScrubDay: string | null = null
let activeScrubPointerId = -1

function updateFromScrubber(day: string, total: number, el: HTMLElement, clientY: number) {
  if (total <= 1) return
  const rect = el.getBoundingClientRect()
  const ratio = Math.min(1, Math.max(0, (clientY - rect.top) / Math.max(1, rect.height)))
  const idx = Math.min(total - 1, Math.floor(ratio * total))
  wheelLockUntil = Date.now() + 350
  setSelectedIndex(day, idx, total)
}

function onScrubTouchStart(day: string, total: number, e: TouchEvent) {
  isTouchInteraction = true
  const touch = e.touches[0]
  if (!touch) return
  openWalletDay.value = day
  activeScrubDay = day
  updateFromScrubber(day, total, e.currentTarget as HTMLElement, touch.clientY)
}

function onScrubTouchMove(day: string, total: number, e: TouchEvent) {
  if (activeScrubDay !== day) return
  const touch = e.touches[0]
  if (!touch) return
  updateFromScrubber(day, total, e.currentTarget as HTMLElement, touch.clientY)
}

function onScrubTouchEnd(day: string) {
  if (activeScrubDay === day) activeScrubDay = null
}

function onScrubPointerDown(day: string, total: number, e: PointerEvent) {
  if (e.pointerType === 'touch') return
  e.preventDefault()
  e.stopPropagation()
  openWalletDay.value = day
  activeScrubDay = day
  activeScrubPointerId = e.pointerId
  const el = e.currentTarget as HTMLElement
  el.setPointerCapture(e.pointerId)
  updateFromScrubber(day, total, el, e.clientY)
}

function onScrubPointerMove(day: string, total: number, e: PointerEvent) {
  if (e.pointerType === 'touch' || activeScrubDay !== day || e.pointerId !== activeScrubPointerId) return
  e.preventDefault()
  e.stopPropagation()
  updateFromScrubber(day, total, e.currentTarget as HTMLElement, e.clientY)
}

function onScrubPointerUp(day: string, e: PointerEvent) {
  if (activeScrubDay !== day || e.pointerId !== activeScrubPointerId) return
  activeScrubDay = null
  activeScrubPointerId = -1
  try {
    ;(e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId)
  } catch {
    // 忽略
  }
}

// 手机端：手指直接在已展开的卡包上上下滑动，像电脑滚轮一样一张张翻图
function onStackTouchStart(day: string, total: number, e: TouchEvent) {
  isTouchInteraction = true
  if (openWalletDay.value !== day || total <= 1) {
    cardSwipeDay = null
    return
  }
  const touch = e.touches[0]
  if (!touch) return
  cardSwipeDay = day
  cardSwipeStartY = touch.clientY
  cardSwipeLastY = touch.clientY
  cardSwipeMoved = false
}

function onStackTouchMove(day: string, total: number, e: TouchEvent) {
  if (cardSwipeDay !== day || openWalletDay.value !== day || total <= 1) return
  const touch = e.touches[0]
  if (!touch) return

  const totalDy = Math.abs(touch.clientY - cardSwipeStartY)
  if (totalDy > 8) {
    cardSwipeMoved = true
  }

  // 阻止手机页面跟着上下滚动，专心翻卡包
  e.preventDefault()
  e.stopPropagation()

  const stepPx = 28
  const dy = touch.clientY - cardSwipeLastY
  if (Math.abs(dy) >= stepPx) {
    const step = dy > 0 ? 1 : -1
    const cur = getSelectedIndex(day)
    if (cur < 0) {
      setSelectedIndex(day, step > 0 ? 0 : total - 1, total)
    } else {
      setSelectedIndex(day, cur + step, total)
    }
    cardSwipeLastY = touch.clientY
  }
}

function onStackTouchEnd() {
  cardSwipeDay = null
  if (cardSwipeMoved) {
    setTimeout(() => {
      cardSwipeMoved = false
    }, 80)
  }
}

function getScrubThumbTop(day: string, total: number): string {
  if (total <= 1) return '0%'
  const idx = Math.max(0, getSelectedIndex(day))
  return `${(idx / (total - 1)) * 100}%`
}

const dayGroups = computed<DayGroup[]>(() => {
  const map = new Map<string, Omit<GalleryPhoto, 'globalIndex'>[]>()
  const sorted = [...momentsData].sort((a, b) => b.date.localeCompare(a.date))

  for (const m of sorted) {
    if (!m.images || m.images.length === 0) continue
    const day = m.date.slice(0, 10) || '未知日期'
    if (!map.has(day)) map.set(day, [])
    for (const url of m.images) {
      if (!url) continue
      map.get(day)!.push({
        url,
        date: m.date,
        day,
        caption: m.content || '',
        mood: m.mood,
        location: m.location
      })
    }
  }

  let idx = 0
  return [...map.entries()].map(([day, list]) => {
    // 若控制台指定了当日封面，将其排到当日第 1 位作为卡包封面
    const coverUrl = galleryCovers[day]
    const ordered = [...list]
    if (coverUrl) {
      const foundIdx = ordered.findIndex((p) => p.url === coverUrl)
      if (foundIdx > 0) {
        const [coverItem] = ordered.splice(foundIdx, 1)
        ordered.unshift(coverItem)
      }
    }
    return {
      day,
      photos: ordered.map((p) => ({ ...p, globalIndex: idx++ }))
    }
  })
})

const allPhotos = computed<GalleryPhoto[]>(() =>
  dayGroups.value.flatMap((g) => g.photos)
)

// 全屏灯箱状态
const activeIndex = ref<number | null>(null)
const activePhoto = computed(() =>
  activeIndex.value !== null ? allPhotos.value[activeIndex.value] || null : null
)

function toggleViewMode() {
  viewMode.value = viewMode.value === 'grid' ? 'wallet' : 'grid'
  openWalletDay.value = null
  try {
    localStorage.setItem(MODE_STORAGE_KEY, viewMode.value)
  } catch {
    // 忽略
  }
}

function getSelectedIndex(day: string): number {
  return activeCardByDay.value[day] ?? -1
}

function setSelectedIndex(day: string, idx: number, total: number) {
  if (total <= 0) return
  if (idx < 0) {
    activeCardByDay.value = { ...activeCardByDay.value, [day]: -1 }
    return
  }
  const normalized = ((idx % total) + total) % total
  activeCardByDay.value = { ...activeCardByDay.value, [day]: normalized }
}

function onWalletEnter(day: string) {
  // 手机触屏忽略浏览器合成的幽灵 mouseenter，由真实点击控制展开
  if (isTouchInteraction) return
  openWalletDay.value = day
  // 鼠标刚靠近卡包时进入展开选图态，不默认放大第 1 张
  activeCardByDay.value = { ...activeCardByDay.value, [day]: -1 }
}

function onWalletLeave(day: string) {
  if (isTouchInteraction) return
  if (openWalletDay.value === day) {
    openWalletDay.value = null
    activeCardByDay.value = { ...activeCardByDay.value, [day]: -1 }
  }
}

function onSlotMouseEnter(day: string, idx: number, total: number) {
  if (isTouchInteraction || openWalletDay.value !== day) return
  // 滚轮选图期间短暂锁住鼠标悬停抢焦，保证滚轮可以一直顺畅选图
  if (Date.now() < wheelLockUntil) return
  setSelectedIndex(day, idx, total)
}

function onWalletWheel(day: string, total: number, e: WheelEvent) {
  if (total <= 1) return
  e.preventDefault()
  e.stopPropagation()

  if (openWalletDay.value !== day) {
    openWalletDay.value = day
  }

  const now = Date.now()
  if (now - lastWheelTime < 80) return
  lastWheelTime = now
  wheelLockUntil = now + 380

  const cur = getSelectedIndex(day)
  const step = e.deltaY > 0 ? 1 : -1
  if (cur < 0) {
    setSelectedIndex(day, step > 0 ? 0 : total - 1, total)
  } else {
    setSelectedIndex(day, cur + step, total)
  }
}

function onWalletCardClick(day: string, idx: number, photo: GalleryPhoto) {
  if (cardSwipeMoved) return
  if (openWalletDay.value !== day) {
    openWalletDay.value = day
    activeCardByDay.value = { ...activeCardByDay.value, [day]: -1 }
    return
  }
  // 手机端：如果还没选中这张，先让它冒头选中；若已冒头（或电脑端），直接放大查看
  if (isTouchInteraction && getSelectedIndex(day) !== idx) {
    setSelectedIndex(day, idx, 999)
    return
  }
  openLightbox(photo.globalIndex)
}

/**
 * 外层固定触发槽位（hover 热区稳定不抖动）
 */
function getSlotStyle(day: string, index: number, total: number) {
  const isOpen = openWalletDay.value === day
  const selectedIdx = isOpen ? getSelectedIndex(day) : -1
  const stepY = total <= 4 ? 44 : total <= 6 ? 34 : 26
  const baseZ = total - index

  if (!isOpen) {
    return {
      zIndex: baseZ,
      transform: 'translate3d(0, 0, 0)',
      pointerEvents: index === 0 ? 'auto' : 'none'
    } as Record<string, string | number>
  }

  // 展开后每张槽位稳稳停在自己的阶梯位置，不再乱蹿导致抖动
  return {
    zIndex: index === selectedIdx ? total + 10 : baseZ,
    transform: `translate3d(0, ${-index * stepY}px, 0)`,
    pointerEvents: 'auto',
    transitionDelay: `${Math.min(index * 20, 120)}ms`
  }
}

/**
 * 内层视觉照片卡片：承担冒头抬升、前卡避让与静置斜角叠放动画
 */
function getFaceStyle(day: string, index: number, total: number) {
  const isOpen = openWalletDay.value === day
  const selectedIdx = isOpen ? getSelectedIndex(day) : -1

  if (!isOpen) {
    if (index === 0) {
      return { transform: 'translate3d(0, 0, 0) scale(1) rotate(0deg)', opacity: 1 }
    }
    if (index === 1) {
      return { transform: 'translate3d(-6px, -10px, 0) scale(0.95) rotate(-3deg)', opacity: 0.92 }
    }
    if (index === 2) {
      return { transform: 'translate3d(7px, -18px, 0) scale(0.9) rotate(2.8deg)', opacity: 0.82 }
    }
    return { transform: 'translate3d(0, -22px, 0) scale(0.86) rotate(0deg)', opacity: 0 }
  }

  let ty = 0
  let scale = 1 - index * 0.015
  let rot = (index % 2 === 0 ? -1 : 1) * Math.min(index * 0.6, 2)

  if (selectedIdx >= 0) {
    if (index === selectedIdx) {
      // 选中的照片丝滑冒头悬浮出来！
      ty = -44
      scale = 1.04
      rot = 0
    } else if (index < selectedIdx) {
      // 排在被选照片前面的卡片轻柔下移避让
      ty = 26
      scale = Math.max(0.92, scale - 0.015)
    } else {
      ty = -4
    }
  }

  return {
    transform: `translate3d(0, ${ty}px, 0) scale(${scale.toFixed(3)}) rotate(${rot.toFixed(1)}deg)`,
    opacity: 1
  }
}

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

function onDocTouchStart(e: TouchEvent) {
  if (!openWalletDay.value) return
  const target = e.target as HTMLElement | null
  if (target && !target.closest('.wallet-drawer')) {
    const prev = openWalletDay.value
    openWalletDay.value = null
    activeCardByDay.value = { ...activeCardByDay.value, [prev]: -1 }
  }
}

onMounted(() => {
  try {
    const saved = localStorage.getItem(MODE_STORAGE_KEY)
    if (saved === 'wallet' || saved === 'grid') {
      viewMode.value = saved
    }
  } catch {
    // 忽略
  }
  window.addEventListener('keydown', onKeyDown)
  document.addEventListener('touchstart', onDocTouchStart, { passive: true })
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown)
  document.removeEventListener('touchstart', onDocTouchStart)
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

    <!-- 模式 A：经典网格时间线 -->
    <div v-else-if="viewMode === 'grid'" class="gallery-timeline">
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

    <!-- 模式 B：翻钱包 / 卡包抽屉炫技模式（外层稳槽防抖 + 滚轮翻牌 + 袋口快捷切卡） -->
    <div v-else class="wallet-grid">
      <section
        v-for="group in dayGroups"
        :key="group.day"
        class="wallet-drawer glass-panel"
        :class="{ 'is-open': openWalletDay === group.day }"
        @mouseenter="onWalletEnter(group.day)"
        @mouseleave="onWalletLeave(group.day)"
        @wheel="onWalletWheel(group.day, group.photos.length, $event)"
      >
        <div
          class="wallet-stack"
          :style="{
            paddingTop:
              openWalletDay === group.day
                ? `${Math.min(group.photos.length * 36 + 52, 240)}px`
                : '26px'
          }"
          @touchstart="onStackTouchStart(group.day, group.photos.length, $event)"
          @touchmove="onStackTouchMove(group.day, group.photos.length, $event)"
          @touchend="onStackTouchEnd"
          @touchcancel="onStackTouchEnd"
        >
          <div
            v-for="(photo, idx) in group.photos"
            :key="photo.url + photo.globalIndex"
            class="wallet-slot"
            :style="getSlotStyle(group.day, idx, group.photos.length)"
            @mouseenter="onSlotMouseEnter(group.day, idx, group.photos.length)"
          >
            <button
              type="button"
              class="wallet-card"
              :class="{ 'is-peeking': openWalletDay === group.day && getSelectedIndex(group.day) === idx }"
              :style="getFaceStyle(group.day, idx, group.photos.length)"
              @focus="openWalletDay = group.day; setSelectedIndex(group.day, idx, group.photos.length)"
              @click="onWalletCardClick(group.day, idx, photo)"
            >
              <img :src="photo.url" :alt="photo.caption || group.day" loading="lazy" />
              <span class="card-index-badge">
                {{ idx === 0 ? 'COVER' : `#${idx + 1}` }}
              </span>
              <div v-if="photo.caption" class="card-peek-bar">
                <span>{{ photo.caption }}</span>
              </div>
            </button>
          </div>
          <!-- 右侧竖向滑动选图条（原生 touch + pointer 双重支持，手机端内缩避开系统边缘返回） -->
          <div
            v-if="openWalletDay === group.day && group.photos.length > 1"
            class="wallet-scrubber"
            role="slider"
            :aria-label="`${group.day} 滑动选图`"
            :aria-valuemin="1"
            :aria-valuemax="group.photos.length"
            :aria-valuenow="Math.max(1, getSelectedIndex(group.day) + 1)"
            @click.stop
            @touchstart.stop.prevent="onScrubTouchStart(group.day, group.photos.length, $event)"
            @touchmove.stop.prevent="onScrubTouchMove(group.day, group.photos.length, $event)"
            @touchend.stop="onScrubTouchEnd(group.day)"
            @touchcancel.stop="onScrubTouchEnd(group.day)"
            @pointerdown="onScrubPointerDown(group.day, group.photos.length, $event)"
            @pointermove="onScrubPointerMove(group.day, group.photos.length, $event)"
            @pointerup="onScrubPointerUp(group.day, $event)"
            @pointercancel="onScrubPointerUp(group.day, $event)"
          >
            <div class="scrub-track">
              <span
                v-for="(p, i) in group.photos"
                :key="p.url + i"
                class="scrub-tick"
                :class="{ active: getSelectedIndex(group.day) === i }"
              ></span>
              <span
                class="scrub-thumb"
                :style="{ top: getScrubThumbTop(group.day, group.photos.length) }"
              >
                {{ getSelectedIndex(group.day) >= 0 ? getSelectedIndex(group.day) + 1 : '↕' }}
              </span>
            </div>
          </div>
        </div>

        <!-- 钱包前袋口玻璃遮檐（内置快捷切卡条与滚轮提示） -->
        <div class="wallet-pocket" @click="openWalletDay = openWalletDay === group.day ? null : group.day">
          <div class="pocket-notch" aria-hidden="true"></div>
          <div class="pocket-info">
            <div class="day-title">
              <span class="day-dot"></span>
              <time>{{ group.day }}</time>
            </div>
            <span class="day-count">
              {{
                openWalletDay === group.day
                  ? getSelectedIndex(group.day) >= 0
                    ? `${getSelectedIndex(group.day) + 1} / ${group.photos.length} · 滚轮翻阅`
                    : `${group.photos.length} 张 · 滚轮/移动选图`
                  : `${group.photos.length} 张`
              }}
            </span>
          </div>

          <div v-if="group.photos.length > 1" class="pocket-switcher" @click.stop>
            <button
              type="button"
              class="pk-nav"
              aria-label="上一张"
              @click="openWalletDay = group.day; setSelectedIndex(group.day, getSelectedIndex(group.day) < 0 ? group.photos.length - 1 : getSelectedIndex(group.day) - 1, group.photos.length)"
            >‹</button>
            <div class="pk-dots">
              <button
                v-for="(p, i) in group.photos"
                :key="p.url + i"
                type="button"
                class="pk-dot"
                :class="{ active: getSelectedIndex(group.day) === i }"
                :aria-label="`挑选第 ${i + 1} 张`"
                @mouseenter="openWalletDay = group.day; setSelectedIndex(group.day, i, group.photos.length)"
                @click="openWalletDay = group.day; setSelectedIndex(group.day, i, group.photos.length)"
              ></button>
            </div>
            <button
              type="button"
              class="pk-nav"
              aria-label="下一张"
              @click="openWalletDay = group.day; setSelectedIndex(group.day, getSelectedIndex(group.day) < 0 ? 0 : getSelectedIndex(group.day) + 1, group.photos.length)"
            >›</button>
          </div>
        </div>
      </section>
    </div>

    <!-- 相册页专属右下角模式切换按钮（不与右下角悬浮坞重叠） -->
    <button
      v-if="dayGroups.length > 0"
      type="button"
      class="gallery-mode-btn glass-panel"
      :class="{ active: viewMode === 'wallet' }"
      :title="viewMode === 'wallet' ? '切换为网格浏览' : '收纳为翻钱包卡包抽屉'"
      @click="toggleViewMode"
    >
      <span>{{ viewMode === 'wallet' ? '⊞' : '🗂' }}</span>
      <span>{{ viewMode === 'wallet' ? '网格视图' : '卡包收纳' }}</span>
    </button>

    <!-- 全屏灯箱预览（点击卡包中冒头的照片即发放至此查看） -->
    <Teleport to="body">
      <Transition name="lb-zoom">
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

/* 经典网格模式 */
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
  font-size: 0.96rem;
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
  font-size: 0.76rem;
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

/* ====== 翻钱包 / 卡包抽屉模式 ====== */
.wallet-grid {
  margin-top: 1.65rem;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 1.65rem;
  align-items: end;
}

.wallet-drawer {
  position: relative;
  padding: 1.25rem 1.25rem 0;
  border-radius: 24px;
  background: var(--journal-paper-bg);
  border: 1px solid var(--journal-paper-border);
  box-shadow: var(--journal-shadow);
  overflow: visible !important;
  transition: box-shadow 0.3s ease, border-color 0.3s ease;
}

.wallet-drawer.is-open {
  border-color: var(--journal-paper-hover-border);
  box-shadow: var(--journal-hover-shadow);
}

.wallet-stack {
  position: relative;
  height: 215px;
  box-sizing: content-box;
  transition: padding-top 0.48s cubic-bezier(0.22, 1, 0.36, 1);
}

.wallet-drawer.is-open .wallet-stack {
  padding-right: 42px;
}

.wallet-slot {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 8px;
  height: 205px;
  transition: transform 0.44s cubic-bezier(0.22, 1, 0.36, 1), right 0.28s ease;
}

.wallet-drawer.is-open .wallet-slot {
  right: 42px;
}

/* 右侧竖向滑动选图条（加宽至 38px 并内缩避开手机边缘侧滑返回） */
.wallet-scrubber {
  position: absolute;
  right: 0;
  top: 10px;
  bottom: 18px;
  width: 38px;
  z-index: 55;
  display: flex;
  align-items: center;
  justify-content: center;
  touch-action: none;
  user-select: none;
  cursor: ns-resize;
}

.scrub-track {
  position: relative;
  width: 6px;
  height: 100%;
  border-radius: 999px;
  background: var(--popup-bg);
  border: 1px solid var(--journal-paper-border);
  backdrop-filter: var(--popup-blur);
  -webkit-backdrop-filter: var(--popup-blur);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  align-items: center;
  padding: 6px 0;
}

.scrub-tick {
  width: 4px;
  height: 4px;
  border-radius: 999px;
  background: var(--vp-c-text-3);
  opacity: 0.45;
  pointer-events: none;
}

.scrub-tick.active {
  background: var(--vp-c-brand-1);
  opacity: 1;
}

.scrub-thumb {
  position: absolute;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 22px;
  height: 22px;
  border-radius: 999px;
  background: var(--vp-c-brand-1);
  color: #fff;
  font-family: var(--vp-font-family-mono);
  font-size: 10.5px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 3px 10px rgba(37, 99, 235, 0.45);
  border: 1.5px solid rgba(255, 255, 255, 0.85);
  pointer-events: none;
  transition: top 0.12s ease-out;
}

.wallet-card {
  position: relative;
  width: 100%;
  height: 100%;
  padding: 0;
  border-radius: 18px;
  border: 1.5px solid rgba(255, 255, 255, 0.72);
  background: var(--vp-c-bg-soft);
  overflow: hidden;
  cursor: pointer;
  box-shadow: 0 10px 26px rgba(15, 23, 42, 0.22);
  transform-origin: center bottom;
  will-change: transform;
  transition: transform 0.38s cubic-bezier(0.22, 1, 0.36, 1),
    opacity 0.28s ease,
    box-shadow 0.28s ease,
    border-color 0.22s ease;
}

.wallet-card.is-peeking {
  border-color: #ffffff;
  box-shadow: 0 22px 44px rgba(15, 23, 42, 0.36), 0 0 0 2px var(--vp-c-brand-1);
}

.wallet-card img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.card-index-badge {
  position: absolute;
  top: 9px;
  left: 10px;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.56);
  backdrop-filter: blur(8px);
  color: #fff;
  font-family: var(--vp-font-family-mono);
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.04em;
}

.card-peek-bar {
  position: absolute;
  inset: auto 0 0 0;
  padding: 1.35rem 0.85rem 0.65rem;
  background: linear-gradient(to top, rgba(15, 23, 42, 0.84), transparent);
  color: #fff;
  font-size: 0.8rem;
  text-align: left;
  opacity: 0;
  transition: opacity 0.22s ease;
}

.wallet-card.is-peeking .card-peek-bar {
  opacity: 1;
}

.card-peek-bar span {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* 钱包前袋口 */
.wallet-pocket {
  position: relative;
  z-index: 60;
  margin: -22px -1.25rem 0;
  padding: 0.95rem 1.25rem 1.1rem;
  border-radius: 20px 20px 24px 24px;
  background: var(--popup-bg);
  backdrop-filter: var(--popup-blur);
  -webkit-backdrop-filter: var(--popup-blur);
  border-top: 1px solid var(--journal-paper-border);
  box-shadow: 0 -6px 20px rgba(15, 23, 42, 0.1);
  cursor: pointer;
}

.pocket-notch {
  width: 44px;
  height: 4px;
  border-radius: 999px;
  background: var(--vp-c-divider);
  margin: 0 auto 0.65rem;
}

.pocket-info {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
}

.pocket-switcher {
  margin-top: 0.7rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.pk-nav {
  width: 26px;
  height: 26px;
  border-radius: 999px;
  border: 1px solid var(--journal-paper-border);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
  font-size: 1rem;
  line-height: 1;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.15s ease, border-color 0.15s ease;
}

.pk-nav:hover {
  border-color: var(--vp-c-brand-1);
  transform: scale(1.08);
}

.pk-dots {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 6px;
}

.pk-dot {
  width: 8px;
  height: 8px;
  padding: 0;
  border: none;
  border-radius: 999px;
  background: var(--vp-c-divider);
  cursor: pointer;
  transition: width 0.22s ease, background-color 0.2s ease;
}

.pk-dot.active {
  width: 22px;
  background: var(--vp-c-brand-1);
}

/* 相册页专属右下角模式切换胶囊 */
.gallery-mode-btn {
  position: fixed;
  right: 176px;
  bottom: 18px;
  z-index: 44;
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.5rem 0.95rem;
  border-radius: 999px;
  border: 1px solid var(--journal-paper-border);
  background: var(--popup-bg);
  backdrop-filter: var(--popup-blur);
  -webkit-backdrop-filter: var(--popup-blur);
  box-shadow: var(--journal-shadow);
  color: var(--vp-c-text-1);
  font-size: 0.82rem;
  font-weight: 600;
  cursor: pointer;
  transition: transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
}

.gallery-mode-btn:hover {
  transform: translateY(-2px);
  border-color: var(--journal-paper-hover-border);
}

.gallery-mode-btn.active {
  border-color: var(--vp-c-brand-1);
  box-shadow: 0 0 0 3px var(--vp-c-brand-soft), var(--journal-hover-shadow);
}

@media (max-width: 959px) {
  .gallery-mode-btn {
    right: 68px;
    bottom: 14px;
  }
}

/* 全屏灯箱（卡片发放放大动效） */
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
  border-radius: 16px;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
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

.lb-zoom-enter-active {
  transition: opacity 0.24s ease;
}

.lb-zoom-enter-active .lb-img {
  animation: cardDealIn 0.36s cubic-bezier(0.22, 1, 0.36, 1);
}

.lb-zoom-leave-active {
  transition: opacity 0.18s ease;
}

.lb-zoom-enter-from,
.lb-zoom-leave-to {
  opacity: 0;
}

@keyframes cardDealIn {
  from {
    opacity: 0;
    transform: translateY(28px) scale(0.86);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@media (max-width: 640px) {
  .gallery-grid {
    grid-template-columns: repeat(2, 1fr);
    gap: 8px;
  }

  .gallery-day-card {
    padding: 1.1rem 1.15rem;
  }

  .wallet-grid {
    grid-template-columns: 1fr;
  }
}
</style>
