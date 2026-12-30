<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { momentsData } from '../../../data/moments'
import { galleryCovers } from '../../../data/galleryCovers'
import {
  formatFileSize,
  getPreviewEntry,
  getPreviewUrl,
  hasPreviewThumb
} from '../utils/imagePreview'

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

interface PointerTilt {
  rx: number
  ry: number
  gx: number
  gy: number
}

const MODE_STORAGE_KEY = 'happiars-gallery-view-mode'
const MAX_VISIBLE_CARDS = 4

// 视图模式：默认 'wallet' 玻璃文件夹卡包抽屉，可随时切换 'grid' 网格视图
const viewMode = ref<'grid' | 'wallet'>('wallet')

// 同页多实例独立状态（每个日期文件夹各自管理展开、悬停、选中索引、视窗起点、回弹与指针倾斜）
const openDays = ref<Record<string, boolean>>({})
const hoveredDays = ref<Record<string, boolean>>({})
const activeCardByDay = ref<Record<string, number>>({})
const windowStartByDay = ref<Record<string, number>>({})
const recoilingDays = ref<Record<string, boolean>>({})
const tiltByDay = ref<Record<string, PointerTilt>>({})
const folderWidths = ref<Record<string, number>>({})

const prefersReducedMotion = ref(false)
let reducedMotionMql: MediaQueryList | null = null

let lastWheelTime = 0
let wheelLockUntil = 0
let isTouchInteraction = false

// 指针 3D 倾斜 RAF 批处理与清理管理
const tiltRafMap = new Map<string, number>()
const recoilTimerMap = new Map<string, number>()
const folderElMap = new Map<string, HTMLElement>()
const triggerElMap = new Map<string, HTMLButtonElement>()
let resizeObserver: ResizeObserver | null = null

// 手机端直接在卡包照片上上下滑动翻牌（类比电脑滚轮）
let cardSwipeDay: string | null = null
let cardSwipeStartY = 0
let cardSwipeLastY = 0
let cardSwipeMoved = false
let swipeResetTimer: number | null = null

// 右侧竖向滑条触摸/指针状态
let activeScrubDay: string | null = null
let activeScrubPointerId = -1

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

// 全屏灯箱状态（秒开已缓存的 WebP 预览图，后台静默升级高清原图）
const activeIndex = ref<number | null>(null)
const activePhoto = computed(() =>
  activeIndex.value !== null ? allPhotos.value[activeIndex.value] || null : null
)
const hdLoadedCache = new Set<string>()
const isLightboxHdReady = ref(false)
const isLightboxHdLoading = ref(false)
let hdLoadToken = 0

const activeLightboxSrc = computed(() => {
  const photo = activePhoto.value
  if (!photo) return ''
  return isLightboxHdReady.value ? photo.url : getPreviewUrl(photo.url)
})

const activeLightboxMeta = computed(() =>
  activePhoto.value ? getPreviewEntry(activePhoto.value.url) : null
)

watch(
  () => activePhoto.value?.url || '',
  (orig) => {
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
  }
)

function isDayOpen(day: string): boolean {
  return Boolean(openDays.value[day])
}

function isDayHovered(day: string): boolean {
  return Boolean(hoveredDays.value[day])
}

function getSelectedIndex(day: string): number {
  return activeCardByDay.value[day] ?? -1
}

function getWindowStart(day: string, total: number): number {
  if (!isDayOpen(day) || total <= MAX_VISIBLE_CARDS) return 0
  const maxStart = Math.max(0, total - MAX_VISIBLE_CARDS)
  return Math.min(maxStart, Math.max(0, windowStartByDay.value[day] ?? 0))
}

function triggerFlapRecoil(day: string) {
  if (prefersReducedMotion.value) return
  const prev = recoilTimerMap.get(day)
  if (prev !== undefined) window.clearTimeout(prev)
  recoilingDays.value = { ...recoilingDays.value, [day]: false }
  requestAnimationFrame(() => {
    recoilingDays.value = { ...recoilingDays.value, [day]: true }
    const timer = window.setTimeout(() => {
      recoilingDays.value = { ...recoilingDays.value, [day]: false }
      recoilTimerMap.delete(day)
    }, 760)
    recoilTimerMap.set(day, timer)
  })
}

function setDayOpen(day: string, open: boolean, restoreFocus = false) {
  const wasOpen = isDayOpen(day)
  if (wasOpen === open) return
  openDays.value = { ...openDays.value, [day]: open }
  if (!open) {
    activeCardByDay.value = { ...activeCardByDay.value, [day]: -1 }
    windowStartByDay.value = { ...windowStartByDay.value, [day]: 0 }
    triggerFlapRecoil(day)
    if (restoreFocus) {
      nextTick(() => {
        triggerElMap.get(day)?.focus({ preventScroll: true })
      })
    }
  } else {
    // 刚展开进入选图待选态，不默认放大第 1 张，让所有扇面卡片平稳展开
    activeCardByDay.value = { ...activeCardByDay.value, [day]: -1 }
    windowStartByDay.value = { ...windowStartByDay.value, [day]: 0 }
  }
}

function toggleDayOpen(day: string) {
  setDayOpen(day, !isDayOpen(day))
}

function setSelectedIndex(day: string, idx: number, total: number, shiftWindow = true) {
  if (total <= 0) return
  if (idx < 0) {
    activeCardByDay.value = { ...activeCardByDay.value, [day]: -1 }
    return
  }
  const normalized = ((idx % total) + total) % total
  const prev = getSelectedIndex(day)
  activeCardByDay.value = { ...activeCardByDay.value, [day]: normalized }

  if (shiftWindow && total > MAX_VISIBLE_CARDS) {
    const curStart = getWindowStart(day, total)
    const maxStart = total - MAX_VISIBLE_CARDS
    let nextStart = curStart
    if (normalized < curStart) {
      nextStart = normalized
    } else if (normalized >= curStart + MAX_VISIBLE_CARDS) {
      nextStart = normalized - MAX_VISIBLE_CARDS + 1
    }
    nextStart = Math.min(maxStart, Math.max(0, nextStart))
    if (nextStart !== curStart) {
      windowStartByDay.value = { ...windowStartByDay.value, [day]: nextStart }
      if (prev !== normalized) triggerFlapRecoil(day)
    }
  }
}

function stepPhoto(day: string, total: number, delta: number) {
  if (total <= 0) return
  if (!isDayOpen(day)) setDayOpen(day, true)
  const cur = getSelectedIndex(day)
  if (cur < 0) {
    setSelectedIndex(day, delta > 0 ? 0 : total - 1, total, true)
  } else {
    setSelectedIndex(day, cur + delta, total, true)
  }
}

function bindFolderRef(day: string, el: HTMLElement | null) {
  const prev = folderElMap.get(day)
  if (prev && prev !== el && resizeObserver) {
    resizeObserver.unobserve(prev)
  }
  if (el) {
    folderElMap.set(day, el)
    folderWidths.value[day] = el.clientWidth || 340
    resizeObserver?.observe(el)
  } else {
    folderElMap.delete(day)
  }
}

function bindTriggerRef(day: string, el: HTMLButtonElement | null) {
  if (el) triggerElMap.set(day, el)
  else triggerElMap.delete(day)
}

function onFolderEnter(day: string) {
  if (isTouchInteraction) return
  hoveredDays.value = { ...hoveredDays.value, [day]: true }
}

function onFolderLeave(day: string) {
  if (isTouchInteraction) return
  hoveredDays.value = { ...hoveredDays.value, [day]: false }
  resetTilt(day)
}

function onFolderPointerMove(day: string, e: PointerEvent) {
  if (isTouchInteraction || e.pointerType === 'touch' || prefersReducedMotion.value) return
  const el = folderElMap.get(day)
  if (!el) return
  const rect = el.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return

  const nx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width) * 2 - 1))
  const ny = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height) * 2 - 1))
  const gx = Math.round(((e.clientX - rect.left) / rect.width) * 100)
  const gy = Math.round(((e.clientY - rect.top) / rect.height) * 100)

  const prevRaf = tiltRafMap.get(day)
  if (prevRaf !== undefined) cancelAnimationFrame(prevRaf)
  const rafId = requestAnimationFrame(() => {
    tiltRafMap.delete(day)
    // 轻微 3D 倾斜与玻璃高光随指针流动
    const amp = isDayOpen(day) ? 2.6 : 4.2
    tiltByDay.value = {
      ...tiltByDay.value,
      [day]: {
        rx: Number((-ny * amp * 0.72).toFixed(2)),
        ry: Number((nx * amp).toFixed(2)),
        gx,
        gy
      }
    }
  })
  tiltRafMap.set(day, rafId)
}

function resetTilt(day: string) {
  const prevRaf = tiltRafMap.get(day)
  if (prevRaf !== undefined) {
    cancelAnimationFrame(prevRaf)
    tiltRafMap.delete(day)
  }
  tiltByDay.value = {
    ...tiltByDay.value,
    [day]: { rx: 0, ry: 0, gx: 50, gy: 24 }
  }
}

function onCardMouseEnter(day: string, idx: number, total: number) {
  if (isTouchInteraction || !isDayOpen(day)) return
  if (Date.now() < wheelLockUntil) return
  // 鼠标在当前 4 张展开扇面内移动时只轻盈冒头，不移动窗口，防止热区跳动
  setSelectedIndex(day, idx, total, false)
}

function onCardMouseLeave(day: string) {
  if (isTouchInteraction || !isDayOpen(day)) return
  if (Date.now() < wheelLockUntil) return
  activeCardByDay.value = { ...activeCardByDay.value, [day]: -1 }
}

function onWalletWheel(day: string, total: number, e: WheelEvent) {
  if (total <= 1) return
  // 仅当文件夹已展开，或鼠标明确悬停在卡包内尝试选图时接管滚轮
  if (!isDayOpen(day) && !isDayHovered(day)) return
  e.preventDefault()
  e.stopPropagation()

  const now = Date.now()
  if (now - lastWheelTime < 90) return
  lastWheelTime = now
  wheelLockUntil = now + 420

  const step = e.deltaY > 0 ? 1 : -1
  stepPhoto(day, total, step)
}

function onWalletCardClick(day: string, idx: number, total: number, photo: GalleryPhoto) {
  if (cardSwipeMoved) return
  if (!isDayOpen(day)) {
    setDayOpen(day, true)
    return
  }
  // 触屏端：首次轻点先让该卡丝滑冒头选中；再次点击直接打开全屏灯箱
  if (isTouchInteraction && getSelectedIndex(day) !== idx) {
    setSelectedIndex(day, idx, total, true)
    return
  }
  openLightbox(photo.globalIndex)
}

function onFolderKeyDown(day: string, total: number, e: KeyboardEvent) {
  if (e.key === 'Escape' && isDayOpen(day)) {
    e.preventDefault()
    e.stopPropagation()
    setDayOpen(day, false, true)
    return
  }
  if (!isDayOpen(day)) return
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
    e.preventDefault()
    stepPhoto(day, total, 1)
  } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
    e.preventDefault()
    stepPhoto(day, total, -1)
  } else if (e.key === 'Home') {
    e.preventDefault()
    setSelectedIndex(day, 0, total, true)
  } else if (e.key === 'End') {
    e.preventDefault()
    setSelectedIndex(day, total - 1, total, true)
  }
}

// 右侧竖向滑动选图条（触屏 + 鼠标拖拽双兼容）
function updateFromScrubber(day: string, total: number, el: HTMLElement, clientY: number) {
  if (total <= 1) return
  const rect = el.getBoundingClientRect()
  const ratio = Math.min(1, Math.max(0, (clientY - rect.top) / Math.max(1, rect.height)))
  const idx = Math.min(total - 1, Math.floor(ratio * total))
  wheelLockUntil = Date.now() + 380
  setSelectedIndex(day, idx, total, true)
}

function onScrubTouchStart(day: string, total: number, e: TouchEvent) {
  isTouchInteraction = true
  const touch = e.touches[0]
  if (!touch) return
  if (!isDayOpen(day)) setDayOpen(day, true)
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
  if (!isDayOpen(day)) setDayOpen(day, true)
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

// 手机端：手指直接在已展开的卡包上上下滑动，像滚轮一样一张张翻图
function onStackTouchStart(day: string, total: number, e: TouchEvent) {
  isTouchInteraction = true
  if (!isDayOpen(day) || total <= 1) {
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
  if (cardSwipeDay !== day || !isDayOpen(day) || total <= 1) return
  const touch = e.touches[0]
  if (!touch) return

  if (Math.abs(touch.clientY - cardSwipeStartY) > 8) {
    cardSwipeMoved = true
  }

  e.preventDefault()
  e.stopPropagation()

  const stepPx = 28
  const dy = touch.clientY - cardSwipeLastY
  if (Math.abs(dy) >= stepPx) {
    const step = dy > 0 ? 1 : -1
    stepPhoto(day, total, step)
    cardSwipeLastY = touch.clientY
  }
}

function onStackTouchEnd() {
  cardSwipeDay = null
  if (cardSwipeMoved) {
    if (swipeResetTimer !== null) window.clearTimeout(swipeResetTimer)
    swipeResetTimer = window.setTimeout(() => {
      cardSwipeMoved = false
      swipeResetTimer = null
    }, 90)
  }
}

function getScrubThumbTop(day: string, total: number): string {
  if (total <= 1) return '0%'
  const idx = Math.max(0, getSelectedIndex(day))
  return `${(idx / (total - 1)) * 100}%`
}

/**
 * 文件夹主体 3D 指针倾斜与前板底部铰链 CSS 变量
 * idle: hinge 0deg | hover/focus: hinge -11deg | open: hinge -24deg
 */
function getFolderVars(day: string): Record<string, string> {
  const open = isDayOpen(day)
  const hovered = isDayHovered(day)
  const hinge = open ? -24 : hovered ? -11 : 0
  const tilt = tiltByDay.value[day] || { rx: 0, ry: 0, gx: 50, gy: 24 }
  return {
    '--gf-hinge': `${hinge}deg`,
    '--gf-tilt-x': `${tilt.rx}deg`,
    '--gf-tilt-y': `${tilt.ry}deg`,
    '--gf-glare-x': `${tilt.gx}%`,
    '--gf-glare-y': `${tilt.gy}%`
  }
}

/**
 * Glass Folder Cards 核心运动学（严格对齐三态设计数值 + 多图平滑滑窗）
 * - idle:        hinge 0deg,   lift +42px, spread 0px,  fan 0deg,   stack 15px
 * - hover/focus: hinge -11deg, lift -34px, spread 8px,  fan 1.4deg, stack 10px
 * - open:        hinge -24deg, lift -96px, spread 40px, fan 5deg,   stack 30px
 * - 所有纸张保持 DOM 身份不断裂，按 depth * 40ms 依次错峰入位
 */
function getCardStyle(day: string, index: number, total: number): Record<string, string | number> {
  const open = isDayOpen(day)
  const hovered = isDayHovered(day)
  const selectedIdx = open ? getSelectedIndex(day) : -1
  const winStart = getWindowStart(day, total)
  const visCount = Math.min(MAX_VISIBLE_CARDS, total)
  const rel = index - winStart

  const w = folderWidths.value[day] || 340
  const scaleRatio = Math.min(1.12, Math.max(0.76, w / 340))
  // 375px 窄屏适当收束横向展开幅度，保证零横向溢出
  const spreadScale = w < 330 ? scaleRatio * 0.56 : scaleRatio

  // 不在当前 4 张可见窗口内的照片：柔和收纳在袋底，保持 DOM 身份以便切图时从玻璃袋内丝滑升起
  if (rel < 0 || rel >= visCount) {
    const dir = rel < 0 ? -1 : 1
    return {
      zIndex: rel < 0 ? 1 : 0,
      opacity: 0,
      pointerEvents: 'none',
      transform: `translate3d(${(dir * 22 * spreadScale).toFixed(1)}px, ${(62 * scaleRatio).toFixed(1)}px, 0) rotate(${dir * 4}deg) scale(0.84)`,
      transitionDelay: '0ms'
    }
  }

  const depth = rel // 0 = 最前排（封面/当前窗首张），向后依次 1, 2, 3
  const center = (visCount - 1) / 2
  const fanPos = depth - center

  // 三态核心动力学参数（idle 略露顶缘质感，hover 轻盈预窥，open 优雅扇面展开）
  let lift = 28 - (MAX_VISIBLE_CARDS - visCount) * 5
  let spread = 0
  let fan = 0
  let stack = 15

  if (open) {
    lift = -108
    spread = 40
    fan = 5
    stack = 28
  } else if (hovered) {
    lift = -34
    spread = 8
    fan = 1.4
    stack = 10
  }

  let tx = fanPos * spread * spreadScale
  let ty = (lift - depth * stack) * scaleRatio
  let rot = fanPos * fan
  let cardScale = 1 - depth * (open ? 0.025 : 0.04)
  let zIndex = visCount - depth + 1

  // 展开状态下选中/悬停某张照片：该卡用弹簧曲线丝滑冒头居中摆正，邻卡轻柔左右避让
  const isSelected = open && selectedIdx === index
  if (open && selectedIdx >= 0) {
    const selRel = selectedIdx - winStart
    if (isSelected) {
      ty -= 32 * scaleRatio
      rot = 0
      cardScale = 1.055
      zIndex = visCount + 12
    } else if (selRel >= 0 && selRel < visCount) {
      const side = depth < selRel ? -1 : 1
      tx += side * 14 * spreadScale
      ty += 8 * scaleRatio
      cardScale = Math.max(0.88, cardScale - 0.02)
    }
  }

  // 减少动态效果时保留清晰层级与选中状态，收敛长位移与大幅旋转
  if (prefersReducedMotion.value) {
    ty = open ? (-38 - depth * 12) * scaleRatio : hovered ? (-12 - depth * 6) * scaleRatio : (18 - depth * 8) * scaleRatio
    tx = open ? fanPos * 16 * spreadScale : 0
    rot = 0
    if (isSelected) {
      ty -= 14 * scaleRatio
      cardScale = 1.02
    }
  }

  return {
    zIndex,
    opacity: 1,
    pointerEvents: open ? 'auto' : 'none',
    transform: `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) rotate(${rot.toFixed(2)}deg) scale(${cardScale.toFixed(3)})`,
    transitionDelay: isSelected || prefersReducedMotion.value ? '0ms' : `${depth * 40}ms`
  }
}

function toggleViewMode() {
  viewMode.value = viewMode.value === 'grid' ? 'wallet' : 'grid'
  openDays.value = {}
  hoveredDays.value = {}
  activeCardByDay.value = {}
  windowStartByDay.value = {}
  try {
    localStorage.setItem(MODE_STORAGE_KEY, viewMode.value)
  } catch {
    // 忽略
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

function onGlobalKeyDown(e: KeyboardEvent) {
  if (activeIndex.value !== null) {
    if (e.key === 'Escape') closeLightbox()
    if (e.key === 'ArrowLeft') prevPhoto()
    if (e.key === 'ArrowRight') nextPhoto()
    return
  }
  if (e.key === 'Escape') {
    const opened = Object.keys(openDays.value).filter((d) => openDays.value[d])
    if (opened.length > 0) {
      opened.forEach((d, i) => setDayOpen(d, false, i === opened.length - 1))
    }
  }
}

function onDocOutsidePointer(e: Event) {
  const opened = Object.keys(openDays.value).filter((d) => openDays.value[d])
  if (opened.length === 0) return
  const target = e.target as HTMLElement | null
  if (!target) return
  if (target.closest('.lb-mask')) return
  const hitFolder = target.closest('.gf-folder-unit') as HTMLElement | null
  const hitDay = hitFolder?.dataset.day || null
  for (const day of opened) {
    if (day !== hitDay) {
      setDayOpen(day, false)
    }
  }
}

function onReducedMotionChange(e: MediaQueryListEvent) {
  prefersReducedMotion.value = e.matches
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

  if (typeof window !== 'undefined' && 'matchMedia' in window) {
    reducedMotionMql = window.matchMedia('(prefers-reduced-motion: reduce)')
    prefersReducedMotion.value = reducedMotionMql.matches
    reducedMotionMql.addEventListener?.('change', onReducedMotionChange)
  }

  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const el = entry.target as HTMLElement
        const day = el.dataset.day
        if (day && entry.contentRect.width > 0) {
          folderWidths.value = { ...folderWidths.value, [day]: entry.contentRect.width }
        }
      }
    })
    for (const [day, el] of folderElMap.entries()) {
      folderWidths.value[day] = el.clientWidth || 340
      resizeObserver.observe(el)
    }
  }

  window.addEventListener('keydown', onGlobalKeyDown)
  document.addEventListener('pointerdown', onDocOutsidePointer, { passive: true })
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onGlobalKeyDown)
  document.removeEventListener('pointerdown', onDocOutsidePointer)
  reducedMotionMql?.removeEventListener?.('change', onReducedMotionChange)
  resizeObserver?.disconnect()
  resizeObserver = null
  for (const id of tiltRafMap.values()) cancelAnimationFrame(id)
  tiltRafMap.clear()
  for (const id of recoilTimerMap.values()) window.clearTimeout(id)
  recoilTimerMap.clear()
  if (swipeResetTimer !== null) window.clearTimeout(swipeResetTimer)
})
</script>

<template>
  <div class="gallery-page">
    <!-- 玻璃文件夹共享 SVG 轮廓裁剪（等比缩放至任意容器宽度，真实 backdrop-filter 透过前板模糊背后照片） -->
    <svg class="gf-svg-defs" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id="gf-back-clip" clipPathUnits="objectBoundingBox">
          <path
            d="M0 0.20588 A0.06471 0.08088 0 0 1 0.06471 0.125 L0.42941 0.125 C0.5 0.125 0.50588 0 0.58235 0 L0.93529 0 A0.06471 0.08088 0 0 1 1 0.08088 L1 0.91912 A0.06471 0.08088 0 0 1 0.93529 1 L0.06471 1 A0.06471 0.08088 0 0 1 0 0.91912 Z"
          />
        </clipPath>
        <clipPath id="gf-front-clip" clipPathUnits="objectBoundingBox">
          <path
            d="M0 0.11111 A0.06471 0.11111 0 0 1 0.06471 0 L0.34706 0 C0.42353 0 0.42941 0.16162 0.50588 0.16162 L0.93529 0.16162 A0.06471 0.11111 0 0 1 1 0.27273 L1 0.88889 A0.06471 0.11111 0 0 1 0.93529 1 L0.06471 1 A0.06471 0.11111 0 0 1 0 0.88889 Z"
          />
        </clipPath>
      </defs>
    </svg>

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
            <img
              :src="getPreviewUrl(photo.url)"
              :width="getPreviewEntry(photo.url)?.width"
              :height="getPreviewEntry(photo.url)?.height"
              :alt="photo.caption || group.day"
              loading="lazy"
              decoding="async"
            />
            <div v-if="photo.caption || photo.mood" class="tile-overlay">
              <span v-if="photo.mood" class="tile-mood">{{ photo.mood }}</span>
              <p v-if="photo.caption" class="tile-caption">{{ photo.caption }}</p>
            </div>
          </button>
        </div>
      </section>
    </div>

    <!-- 模式 B：Glass Folder 3D 玻璃文件夹卡包抽屉 -->
    <div v-else class="wallet-grid">
      <article
        v-for="group in dayGroups"
        :key="group.day"
        class="gf-folder-unit"
        :class="{
          'is-hovered': isDayHovered(group.day),
          'is-open': isDayOpen(group.day),
          'is-recoiling': recoilingDays[group.day]
        }"
        :data-day="group.day"
        @mouseenter="onFolderEnter(group.day)"
        @mouseleave="onFolderLeave(group.day)"
        @pointermove="onFolderPointerMove(group.day, $event)"
        @wheel="onWalletWheel(group.day, group.photos.length, $event)"
        @keydown="onFolderKeyDown(group.day, group.photos.length, $event)"
      >
        <div
          :ref="(el) => bindFolderRef(group.day, el as HTMLElement | null)"
          class="gf-stage"
          :data-day="group.day"
          :style="getFolderVars(group.day)"
        >
          <!-- z1: 文件夹后板（严格还原顶部右折页轮廓 + 柔和封面氛围光） -->
          <div class="gf-back" aria-hidden="true">
            <img
              v-if="group.photos[0]"
              :src="getPreviewUrl(group.photos[0].url)"
              alt=""
              class="gf-back-aura"
              loading="lazy"
              decoding="async"
            />
            <div class="gf-back-tint"></div>
            <svg class="gf-stroke-svg" viewBox="0 0 340 272" preserveAspectRatio="none">
              <defs>
                <linearGradient :id="`gf-back-grad-${group.day}`" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stop-color="rgba(255,255,255,0.68)" />
                  <stop offset="100%" stop-color="rgba(255,255,255,0.12)" />
                </linearGradient>
              </defs>
              <path
                d="M0 56A22 22 0 0 1 22 34L146 34C170 34 172 0 198 0L318 0A22 22 0 0 1 340 22L340 250A22 22 0 0 1 318 272L22 272A22 22 0 0 1 0 250Z"
                fill="none"
                :stroke="`url(#gf-back-grad-${group.day})`"
                stroke-width="2"
              />
            </svg>
          </div>

          <!-- z5: 纸张 / 照片卡片层（关闭时 inert，底部沿文件夹底缘精准裁剪，上方与左右自由扇面升起） -->
          <div
            class="gf-cards-layer"
            :inert="!isDayOpen(group.day)"
            @touchstart="onStackTouchStart(group.day, group.photos.length, $event)"
            @touchmove="onStackTouchMove(group.day, group.photos.length, $event)"
            @touchend="onStackTouchEnd"
            @touchcancel="onStackTouchEnd"
          >
            <button
              v-for="(photo, idx) in group.photos"
              :key="`${photo.url}-${photo.globalIndex}`"
              type="button"
              class="gf-card"
              :class="{
                'is-peeking': isDayOpen(group.day) && getSelectedIndex(group.day) === idx
              }"
              :style="getCardStyle(group.day, idx, group.photos.length)"
              :aria-label="`${group.day} 第 ${idx + 1} 张照片${photo.caption ? '：' + photo.caption : ''}`"
              @mouseenter="onCardMouseEnter(group.day, idx, group.photos.length)"
              @mouseleave="onCardMouseLeave(group.day)"
              @focus="setSelectedIndex(group.day, idx, group.photos.length, true)"
              @click.stop="onWalletCardClick(group.day, idx, group.photos.length, photo)"
            >
              <img
                :src="getPreviewUrl(photo.url)"
                :width="getPreviewEntry(photo.url)?.width"
                :height="getPreviewEntry(photo.url)?.height"
                :alt="photo.caption || group.day"
                loading="lazy"
                decoding="async"
              />
              <span class="card-index-badge">
                {{ idx === 0 ? 'COVER' : `#${idx + 1}` }}
              </span>
              <div v-if="photo.caption" class="card-peek-bar">
                <span>{{ photo.caption }}</span>
              </div>
            </button>
          </div>

          <!-- z9: 前板独立柔和投影层（与玻璃本体分离，避免父级 filter 建立 Backdrop Root 阻断真实 backdrop-filter 模糊） -->
          <div class="gf-front-shadow" aria-hidden="true"></div>

          <!-- z10: 真实磨砂玻璃前板（底部铰链 perspective 760px，真实 backdrop-filter 模糊背后照片） -->
          <div class="gf-front-glass" @click="toggleDayOpen(group.day)">
              <!-- 指针随动镜面高光层 -->
              <div class="gf-front-glare" aria-hidden="true"></div>
              <!-- 前板白色渐变轮廓描边 -->
              <svg class="gf-stroke-svg" viewBox="0 0 340 198" preserveAspectRatio="none" aria-hidden="true">
                <defs>
                  <linearGradient :id="`gf-front-grad-${group.day}`" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stop-color="rgba(255,255,255,0.88)" />
                    <stop offset="45%" stop-color="rgba(255,255,255,0.34)" />
                    <stop offset="100%" stop-color="rgba(255,255,255,0.14)" />
                  </linearGradient>
                </defs>
                <path
                  d="M0 22A22 22 0 0 1 22 0L118 0C144 0 146 32 172 32L318 32A22 22 0 0 1 340 54L340 176A22 22 0 0 1 318 198L22 198A22 22 0 0 1 0 176Z"
                  fill="none"
                  :stroke="`url(#gf-front-grad-${group.day})`"
                  stroke-width="2.2"
                />
              </svg>

              <!-- 前板左下标题与滚动计数信息 -->
              <div class="gf-front-content">
                <div class="gf-meta-row">
                  <div class="gf-title-col">
                    <div class="gf-day-title">
                      <span class="day-dot"></span>
                      <time>{{ group.day }}</time>
                    </div>
                    <div class="gf-day-meta">
                      <Transition name="gf-count-roll" mode="out-in">
                        <span
                          :key="`${isDayOpen(group.day)}-${getSelectedIndex(group.day)}`"
                          class="gf-meta-text"
                        >
                          <template v-if="isDayOpen(group.day) && getSelectedIndex(group.day) >= 0">
                            {{ String(getSelectedIndex(group.day) + 1).padStart(2, '0') }} /
                            {{ String(group.photos.length).padStart(2, '0') }} · 点击放大
                          </template>
                          <template v-else-if="isDayOpen(group.day)">
                            {{ group.photos.length }} 张照片 · 悬停或滚轮挑图
                          </template>
                          <template v-else>
                            {{ group.photos.length }} 张照片 · 点击展开
                          </template>
                        </span>
                      </Transition>
                    </div>
                  </div>

                  <!-- z12: 展开/收起主操作按钮（支持 Enter/Space 键盘无障碍） -->
                  <button
                    :ref="(el) => bindTriggerRef(group.day, el as HTMLButtonElement | null)"
                    type="button"
                    class="gf-toggle-btn"
                    :aria-expanded="isDayOpen(group.day)"
                    :aria-label="`${isDayOpen(group.day) ? '收起' : '展开'} ${group.day} 的 ${group.photos.length} 张照片`"
                    @click.stop="toggleDayOpen(group.day)"
                  >
                    <svg class="gf-chevron" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                      <path
                        d="M3.5 9.75L8 5.25L12.5 9.75"
                        stroke="currentColor"
                        stroke-width="1.8"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                      />
                    </svg>
                  </button>
                </div>

                <!-- 袋口快捷切卡条（支持多张快速切换与进度点预览） -->
                <div v-if="group.photos.length > 1" class="pocket-switcher" @click.stop>
                  <button
                    type="button"
                    class="pk-nav"
                    aria-label="上一张"
                    @click="stepPhoto(group.day, group.photos.length, -1)"
                  >
                    ‹
                  </button>
                  <div class="pk-dots">
                    <button
                      v-for="(p, i) in group.photos"
                      :key="`${p.url}-dot-${i}`"
                      type="button"
                      class="pk-dot"
                      :class="{
                        active: getSelectedIndex(group.day) === i,
                        'in-window':
                          isDayOpen(group.day) &&
                          i >= getWindowStart(group.day, group.photos.length) &&
                          i < getWindowStart(group.day, group.photos.length) + MAX_VISIBLE_CARDS
                      }"
                      :aria-label="`挑选第 ${i + 1} 张`"
                      @mouseenter="isDayOpen(group.day) && setSelectedIndex(group.day, i, group.photos.length, true)"
                      @click="!isDayOpen(group.day) && setDayOpen(group.day, true); setSelectedIndex(group.day, i, group.photos.length, true)"
                    ></button>
                  </div>
                  <button
                    type="button"
                    class="pk-nav"
                    aria-label="下一张"
                    @click="stepPhoto(group.day, group.photos.length, 1)"
                  >
                    ›
                  </button>
                </div>
              </div>
          </div>

          <!-- z15: 展开态右侧竖向滑动选图条（原生 touch + pointer 双重支持，手机端内缩避开系统边缘返回） -->
          <Transition name="gf-scrub-fade">
            <div
              v-if="isDayOpen(group.day) && group.photos.length > 1"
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
                  :key="`${p.url}-tick-${i}`"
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
          </Transition>
        </div>
      </article>
    </div>

    <!-- 相册页专属右下角模式切换按钮（不与右下角悬浮坞重叠） -->
    <button
      v-if="dayGroups.length > 0"
      type="button"
      class="gallery-mode-btn glass-panel"
      :class="{ active: viewMode === 'wallet' }"
      :title="viewMode === 'wallet' ? '切换为网格浏览' : '收纳为玻璃文件夹抽屉'"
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
          >
            ‹
          </button>

          <div class="lb-stage" @click.self="closeLightbox">
            <img :src="activeLightboxSrc" :alt="activePhoto.caption" class="lb-img" />
            <div class="lb-meta">
              <div class="lb-meta-top">
                <time>{{ activePhoto.date }}</time>
                <span v-if="activePhoto.mood">· {{ activePhoto.mood }}</span>
                <span v-if="activePhoto.location">· 📍 {{ activePhoto.location }}</span>
                <span class="lb-idx">{{ (activeIndex ?? 0) + 1 }} / {{ allPhotos.length }}</span>
                <span v-if="activeLightboxMeta" class="lb-quality-tag" :class="{ ready: isLightboxHdReady }">
                  {{
                    isLightboxHdReady
                      ? `✦ 高清原图 ${formatFileSize(activeLightboxMeta.origBytes)}`
                      : isLightboxHdLoading
                        ? `预览 ${formatFileSize(activeLightboxMeta.thumbBytes)} · 加载原图中…`
                        : `预览图 ${formatFileSize(activeLightboxMeta.thumbBytes)}`
                  }}
                </span>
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
          >
            ›
          </button>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.gallery-page {
  --gf-ease: cubic-bezier(0.2, 0.8, 0.2, 1);
  --gf-spring: cubic-bezier(0.34, 1.36, 0.5, 1);
  --gf-back-tint: linear-gradient(
    165deg,
    rgba(255, 255, 255, 0.34) 0%,
    rgba(148, 163, 184, 0.16) 52%,
    rgba(15, 23, 42, 0.2) 100%
  );
  --gf-front-bg: linear-gradient(
    160deg,
    rgba(255, 255, 255, 0.48) 0%,
    rgba(248, 250, 252, 0.3) 55%,
    rgba(226, 232, 240, 0.24) 100%
  );
  --gf-front-shadow: 0 20px 36px rgba(15, 23, 42, 0.24);
  --gf-glare: radial-gradient(
    circle at var(--gf-glare-x, 50%) var(--gf-glare-y, 24%),
    rgba(255, 255, 255, 0.34) 0%,
    rgba(255, 255, 255, 0.08) 38%,
    transparent 68%
  );
  --gf-ctrl-border: rgba(255, 255, 255, 0.56);
  --gf-ctrl-bg: rgba(255, 255, 255, 0.36);
  --gf-dot-bg: rgba(100, 116, 139, 0.44);
  --gf-dot-window: rgba(71, 85, 105, 0.78);
  --gf-text-shadow: none;
  margin-top: 0.75rem;
}

.gf-svg-defs {
  position: absolute;
  width: 0;
  height: 0;
  pointer-events: none;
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

/* ====== 经典网格模式 ====== */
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
  flex-shrink: 0;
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

/* ====== Glass Folder 3D 玻璃文件夹卡包模式 ====== */
.wallet-grid {
  margin-top: 1.5rem;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(310px, 1fr));
  gap: 2.2rem 2.4rem;
  align-items: end;
  padding-bottom: 1.25rem;
}

/* 固定顶部升起余量（不靠动画改 padding-top 引起页面高度跳动与回流） */
.gf-folder-unit {
  position: relative;
  padding: 136px 10px 8px;
  display: flex;
  justify-content: center;
  isolation: isolate;
}

.gf-folder-unit.is-open {
  z-index: 20;
}

.gf-stage {
  position: relative;
  width: 100%;
  max-width: 348px;
  aspect-ratio: 340 / 272;
  transform: perspective(1000px) rotateX(var(--gf-tilt-x, 0deg)) rotateY(var(--gf-tilt-y, 0deg));
  transition: transform 0.35s var(--gf-ease);
  will-change: transform;
}

/* z1: 文件夹后板（严格 340×272 折页轮廓） */
.gf-back {
  position: absolute;
  inset: 0;
  z-index: 1;
  clip-path: url(#gf-back-clip);
  -webkit-clip-path: url(#gf-back-clip);
  background: var(--journal-paper-bg);
  box-shadow: 0 22px 48px rgba(15, 23, 42, 0.24);
  overflow: hidden;
}

.gf-back-aura {
  position: absolute;
  inset: -14%;
  width: 128%;
  height: 128%;
  object-fit: cover;
  filter: blur(26px) saturate(1.45);
  opacity: 0.34;
  transform: scale(1.06);
  pointer-events: none;
}

.gf-back-tint {
  position: absolute;
  inset: 0;
  background: var(--gf-back-tint);
  pointer-events: none;
}

.gf-stroke-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 4;
}

/* z5: 照片卡片堆叠与扇面舞台（底部精准裁切至底边圆角，顶部与左右允许纸张丝滑升起展开） */
.gf-cards-layer {
  position: absolute;
  inset: 0;
  z-index: 5;
  clip-path: inset(-260px -140px 0px -140px round 0 0 22px 22px);
  -webkit-clip-path: inset(-260px -140px 0px -140px round 0 0 22px 22px);
  pointer-events: none;
}

.gf-card {
  position: absolute;
  left: 10%;
  top: 35.294%;
  width: 80%;
  aspect-ratio: 272 / 184;
  padding: 0;
  border-radius: 16px;
  border: 1.5px solid rgba(255, 255, 255, 0.76);
  background: var(--vp-c-bg-soft);
  overflow: hidden;
  cursor: pointer;
  transform-origin: 50% 82%;
  box-shadow: 0 12px 28px rgba(15, 23, 42, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.65);
  will-change: transform, opacity;
  transition:
    transform 0.75s var(--gf-ease),
    opacity 0.45s var(--gf-ease),
    box-shadow 0.34s var(--gf-ease),
    border-color 0.26s ease;
}

/* 展开后悬停/选中某张照片时切换弹簧缓动，手感更跟手 Q 弹 */
.gf-folder-unit.is-open .gf-card.is-peeking {
  border-color: #ffffff;
  box-shadow:
    0 24px 48px rgba(15, 23, 42, 0.42),
    0 0 0 2px var(--vp-c-brand-1),
    0 0 22px var(--vp-c-brand-soft);
  transition:
    transform 0.52s var(--gf-spring),
    opacity 0.36s var(--gf-ease),
    box-shadow 0.28s ease,
    border-color 0.22s ease;
}

.gf-card:focus-visible {
  outline: 2px solid var(--vp-c-brand-1);
  outline-offset: 3px;
}

.gf-card img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  pointer-events: none;
}

.card-index-badge {
  position: absolute;
  top: 9px;
  left: 10px;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.58);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  color: #fff;
  font-family: var(--vp-font-family-mono);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.04em;
  border: 1px solid rgba(255, 255, 255, 0.24);
}

.card-peek-bar {
  position: absolute;
  inset: auto 0 0 0;
  padding: 1.25rem 0.75rem 0.55rem;
  background: linear-gradient(to top, rgba(15, 23, 42, 0.86), transparent);
  color: #fff;
  font-size: 12.5px;
  line-height: 1.35;
  text-align: left;
  opacity: 0;
  transition: opacity 0.24s ease;
}

.gf-card.is-peeking .card-peek-bar,
.gf-card:focus-visible .card-peek-bar {
  opacity: 1;
}

.card-peek-bar span {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* z9: 前板独立投影层（跟随底部铰链同步旋转，不阻断前板真实 backdrop-filter） */
.gf-front-shadow {
  position: absolute;
  left: 4px;
  right: 4px;
  top: 34%;
  height: 66%;
  z-index: 9;
  border-radius: 22px;
  background: transparent;
  box-shadow: var(--gf-front-shadow);
  transform-origin: 50% 100%;
  transform: perspective(760px) rotateX(var(--gf-hinge, 0deg));
  transition: transform 0.8s var(--gf-ease), box-shadow 0.4s ease;
  pointer-events: none;
}

/* z10: 真实玻璃前板（直接挂载在 .gf-stage 下，确保 backdrop-filter 100% 实时模糊背后 z5 卡片） */
.gf-front-glass {
  position: absolute;
  left: 0;
  right: 0;
  top: 27.206%;
  height: 72.794%;
  z-index: 10;
  pointer-events: auto;
  cursor: pointer;
  clip-path: url(#gf-front-clip);
  -webkit-clip-path: url(#gf-front-clip);
  /* 必须真实模糊背后卡片：blur 22px saturate 1.5 */
  backdrop-filter: blur(22px) saturate(1.5);
  -webkit-backdrop-filter: blur(22px) saturate(1.5);
  background: var(--gf-front-bg);
  transform-origin: 50% 100%;
  transform: perspective(760px) rotateX(var(--gf-hinge, 0deg));
  transition: transform 0.8s var(--gf-ease), background 0.35s ease;
  will-change: transform;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
}

/* 收起或滑窗落入时的前板 0.7s 弹性承重回弹 */
.gf-folder-unit.is-recoiling .gf-front-glass {
  animation: gfFlapRecoil 0.7s var(--gf-spring);
}

@keyframes gfFlapRecoil {
  0% {
    transform: perspective(760px) rotateX(var(--gf-hinge, 0deg)) scaleY(1);
  }
  38% {
    transform: perspective(760px) rotateX(calc(var(--gf-hinge, 0deg) - 4.2deg)) scaleY(0.985);
  }
  72% {
    transform: perspective(760px) rotateX(calc(var(--gf-hinge, 0deg) + 1.4deg)) scaleY(1.005);
  }
  100% {
    transform: perspective(760px) rotateX(var(--gf-hinge, 0deg)) scaleY(1);
  }
}

.gf-front-glare {
  position: absolute;
  inset: 0;
  background: var(--gf-glare);
  opacity: 0.78;
  pointer-events: none;
  transition: opacity 0.3s ease;
}

.gf-front-content {
  position: relative;
  z-index: 3;
  padding: 0 22px 20px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.gf-meta-row {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
}

.gf-title-col {
  min-width: 0;
}

.gf-day-title {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 18px;
  font-weight: 600;
  line-height: 1.15;
  color: var(--vp-c-text-1);
  letter-spacing: -0.01em;
  text-shadow: var(--gf-text-shadow);
}

.gf-day-meta {
  margin-top: 5px;
  height: 18px;
  overflow: hidden;
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  line-height: 18px;
  color: var(--vp-c-text-2);
  text-shadow: var(--gf-text-shadow);
}

.gf-meta-text {
  display: inline-block;
  white-space: nowrap;
}

/* 计数 0.45s 顺滑滚动切换 */
.gf-count-roll-enter-active,
.gf-count-roll-leave-active {
  transition: transform 0.34s var(--gf-ease), opacity 0.26s ease;
}

.gf-count-roll-enter-from {
  opacity: 0;
  transform: translateY(10px);
}

.gf-count-roll-leave-to {
  opacity: 0;
  transform: translateY(-10px);
}

/* z12: 展开/收起按钮（点击时弹簧旋转） */
.gf-toggle-btn {
  position: relative;
  z-index: 12;
  width: 34px;
  height: 34px;
  border-radius: 999px;
  border: 1px solid var(--gf-ctrl-border);
  background: var(--gf-ctrl-bg);
  color: var(--vp-c-text-1);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
  transition:
    transform 0.55s var(--gf-spring),
    background-color 0.22s ease,
    border-color 0.22s ease;
}

.gf-toggle-btn:hover {
  border-color: var(--vp-c-brand-1);
  transform: scale(1.08);
}

.gf-toggle-btn:focus-visible {
  outline: 2px solid var(--vp-c-brand-1);
  outline-offset: 2px;
}

.gf-chevron {
  width: 16px;
  height: 16px;
  transition: transform 0.6s var(--gf-spring);
}

.gf-folder-unit.is-open .gf-chevron {
  transform: rotate(180deg);
}

/* 袋口快捷切卡条 */
.pocket-switcher {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.pk-nav {
  width: 24px;
  height: 24px;
  border-radius: 999px;
  border: 1px solid var(--gf-ctrl-border);
  background: var(--gf-ctrl-bg);
  color: var(--vp-c-text-1);
  font-size: 0.95rem;
  line-height: 1;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.25s var(--gf-spring), border-color 0.18s ease;
}

.pk-nav:hover {
  border-color: var(--vp-c-brand-1);
  transform: scale(1.1);
}

.pk-dots {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 5px;
}

.pk-dot {
  width: 7px;
  height: 7px;
  padding: 0;
  border: none;
  border-radius: 999px;
  background: var(--gf-dot-bg);
  cursor: pointer;
  transition: width 0.28s var(--gf-ease), background-color 0.2s ease, opacity 0.2s ease;
}

.pk-dot.in-window {
  background: var(--gf-dot-window);
}

.pk-dot.active {
  width: 20px;
  background: var(--vp-c-brand-1);
}

/* z15: 右侧竖向滑动选图条（触屏 + 鼠标拖拽兼容，桌面端位于扇面外侧零遮挡） */
.wallet-scrubber {
  position: absolute;
  right: -54px;
  top: -84px;
  bottom: 24px;
  width: 34px;
  z-index: 25;
  display: flex;
  align-items: center;
  justify-content: center;
  touch-action: none;
  user-select: none;
  cursor: ns-resize;
}

.gf-scrub-fade-enter-active,
.gf-scrub-fade-leave-active {
  transition: opacity 0.3s var(--gf-ease), transform 0.35s var(--gf-ease);
}

.gf-scrub-fade-enter-from,
.gf-scrub-fade-leave-to {
  opacity: 0;
  transform: translateX(8px);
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
  transition: top 0.14s ease-out;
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

/* ====== 全屏灯箱（卡片发放放大动效） ====== */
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

.lb-quality-tag {
  padding: 0.1rem 0.55rem;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.12);
  color: rgba(203, 213, 225, 0.92);
  font-family: var(--vp-font-family-mono);
  font-size: 0.74rem;
}

.lb-quality-tag.ready {
  background: rgba(96, 165, 250, 0.2);
  color: #bae6fd;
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

.lb-prev {
  left: 18px;
}

.lb-next {
  right: 18px;
}

.lb-zoom-enter-active {
  transition: opacity 0.24s ease;
}

.lb-zoom-enter-active .lb-img {
  animation: cardDealIn 0.38s var(--gf-spring);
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

/* ====== 响应式适配（375px / 768px / 1440px 零横向溢出） ====== */
@media (max-width: 799px) {
  .wallet-grid {
    grid-template-columns: 1fr;
    gap: 1.5rem;
  }

  .gf-folder-unit {
    padding: 102px 26px 8px 6px;
  }

  .gf-stage {
    max-width: 304px;
  }

  .wallet-scrubber {
    right: -24px;
    top: -68px;
    bottom: 14px;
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

  .gf-front-content {
    padding: 0 18px 16px;
    gap: 10px;
  }

  .gf-day-title {
    font-size: 16px;
  }
}

/* ====== 减少动态效果偏好：保留全部交互状态与真实玻璃质感，收敛长位移与 3D 倾斜 ====== */
@media (prefers-reduced-motion: reduce) {
  .gf-stage,
  .gf-card,
  .gf-front-glass,
  .gf-toggle-btn,
  .gf-chevron,
  .gf-count-roll-enter-active,
  .gf-count-roll-leave-active {
    transition-duration: 0.01ms !important;
    animation-duration: 0.01ms !important;
  }

  .gf-stage {
    transform: none !important;
  }

  .gf-front-glass {
    transform: none !important;
  }
}
</style>

<style>
html.dark .gallery-page {
  --gf-back-tint: linear-gradient(
    165deg,
    rgba(30, 41, 59, 0.58) 0%,
    rgba(15, 23, 42, 0.74) 60%,
    rgba(2, 6, 23, 0.86) 100%
  );
  --gf-front-bg: linear-gradient(
    160deg,
    rgba(22, 32, 56, 0.66) 0%,
    rgba(15, 23, 42, 0.52) 55%,
    rgba(10, 16, 32, 0.44) 100%
  );
  --gf-front-shadow: 0 22px 44px rgba(0, 0, 0, 0.54);
  --gf-glare: radial-gradient(
    circle at var(--gf-glare-x, 50%) var(--gf-glare-y, 24%),
    rgba(186, 230, 253, 0.24) 0%,
    rgba(255, 255, 255, 0.05) 38%,
    transparent 68%
  );
  --gf-ctrl-border: rgba(255, 255, 255, 0.26);
  --gf-ctrl-bg: rgba(15, 23, 42, 0.48);
  --gf-dot-bg: rgba(226, 232, 240, 0.34);
  --gf-dot-window: rgba(226, 232, 240, 0.74);
  --gf-text-shadow: 0 1px 10px rgba(2, 6, 23, 0.65);
}
</style>
