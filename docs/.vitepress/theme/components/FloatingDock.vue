<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useData, useRoute } from 'vitepress'
import { wallpapers } from '../../../data/wallpapers'

type ThemeStyle = 'glass' | 'liquid'
type PanelKey = 'none' | 'toc' | 'theme' | 'wallpaper' | 'music' | 'status' | 'hub'

interface HeadingItem {
  id: string
  text: string
  level: number
}

interface AmbientTrack {
  id: string
  title: string
  subtitle: string
  tempoMs: number
  notes: number[]
  wave: OscillatorType
  chordNotes: number[][]
}

const STORAGE_STYLE_KEY = 'happiars-blog-theme-style'
const STORAGE_ALPHA_KEY = 'happiars-blog-glass-alpha'
const STORAGE_WP_KEY = 'happiars-blog-wallpaper-v2'
const DEFAULT_GLASS_ALPHA = 0.15

const TRACKS: AmbientTrack[] = [
  {
    id: 'starlight-piano',
    title: '星海慢板',
    subtitle: '无版权 · 柔和电钢琴',
    tempoMs: 780,
    wave: 'sine',
    notes: [261.63, 329.63, 392.0, 493.88, 523.25, 493.88, 392.0, 329.63, 293.66, 349.23, 440.0, 523.25, 440.0, 392.0, 329.63, 293.66],
    chordNotes: [
      [130.81, 196.0, 246.94],
      [146.83, 220.0, 261.63],
      [164.81, 246.94, 293.66],
      [174.61, 220.0, 261.63]
    ]
  },
  {
    id: 'rainy-musicbox',
    title: '雨夜八音盒',
    subtitle: '无版权 · 空灵钟琴',
    tempoMs: 620,
    wave: 'triangle',
    notes: [523.25, 659.25, 783.99, 659.25, 587.33, 659.25, 523.25, 440.0, 392.0, 440.0, 523.25, 659.25, 587.33, 523.25, 440.0, 392.0],
    chordNotes: [
      [261.63, 329.63],
      [220.0, 261.63],
      [174.61, 220.0],
      [196.0, 246.94]
    ]
  },
  {
    id: 'afternoon-breeze',
    title: '午后微风',
    subtitle: '无版权 · 治愈氛围弦音',
    tempoMs: 920,
    wave: 'sine',
    notes: [220.0, 261.63, 329.63, 392.0, 329.63, 293.66, 261.63, 220.0, 196.0, 246.94, 293.66, 392.0, 329.63, 293.66, 246.94, 220.0],
    chordNotes: [
      [110.0, 164.81, 196.0],
      [130.81, 196.0, 246.94],
      [146.83, 220.0, 261.63],
      [123.47, 196.0, 246.94]
    ]
  }
]

const STATUS_ITEMS = [
  { icon: '☕', label: '当前心情', value: '慢节奏整理博客中' },
  { icon: '♪', label: '最近在听', value: '无版权氛围纯音乐' },
  { icon: '📖', label: '正在翻看', value: '设计、代码与日常灵感' }
]

const { isDark } = useData()
const route = useRoute()

const dockRef = ref<HTMLElement | null>(null)
const activePanel = ref<PanelKey>('none')
const viewportWidth = ref(1440)

// 小屏折叠阈值：小于 960px 全部整合为「✦ 工具球 + ≡ 目录球」
const isCompact = computed(() => viewportWidth.value < 960)
// 小于 1280px 时右侧原生大纲被隐藏，此时展示右下角「≡」Q 弹目录球
const showTocTrigger = computed(() => viewportWidth.value < 1280 && headings.value.length > 0)

// 1. 主题风格与玻璃透明度状态
const themeStyle = ref<ThemeStyle>('liquid')
const glassAlpha = ref<number>(DEFAULT_GLASS_ALPHA)

function applyThemeStyle(style: ThemeStyle, persist = true) {
  themeStyle.value = style
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme-style', style)
  }
  if (persist) {
    try {
      localStorage.setItem(STORAGE_STYLE_KEY, style)
    } catch {
      // 忽略
    }
  }
}

function applyGlassAlpha(val: number, persist = true) {
  const num = Number(val)
  const clamped = Number.isNaN(num) ? DEFAULT_GLASS_ALPHA : Math.min(0.95, Math.max(0, num))
  glassAlpha.value = clamped
  if (typeof document !== 'undefined') {
    document.documentElement.style.setProperty('--glass-alpha', String(clamped))
  }
  if (persist) {
    try {
      localStorage.setItem(STORAGE_ALPHA_KEY, String(clamped))
    } catch {
      // 忽略
    }
  }
}

// 2. 壁纸状态
const wallpaperIdx = ref(0)
const activeWallpaper = computed(() => wallpapers[wallpaperIdx.value] || wallpapers[0])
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
function selectWallpaper(idx: number) {
  wallpaperIdx.value = idx
  try {
    localStorage.setItem(STORAGE_WP_KEY, wallpapers[idx].id)
  } catch {
    // 忽略
  }
}

// 3. 纯音乐播放器状态
const isPlaying = ref(false)
const trackIdx = ref(0)
const volume = ref(0.35)
let audioCtx: AudioContext | null = null
let stepTimer: ReturnType<typeof setInterval> | null = null
let stepCount = 0

function ensureAudioCtx(): AudioContext {
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    audioCtx = new Ctx()
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume()
  }
  return audioCtx
}

function playNote(freq: number, durationSec: number, wave: OscillatorType, gainScale: number) {
  if (!audioCtx) return
  const now = audioCtx.currentTime
  const osc = audioCtx.createOscillator()
  const gain = audioCtx.createGain()
  const filter = audioCtx.createBiquadFilter()

  filter.type = 'lowpass'
  filter.frequency.setValueAtTime(1600, now)
  osc.type = wave
  osc.frequency.setValueAtTime(freq, now)

  const peak = Math.max(0.002, volume.value * gainScale)
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.linearRampToValueAtTime(peak, now + 0.04)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec)

  osc.connect(filter)
  filter.connect(gain)
  gain.connect(audioCtx.destination)
  osc.start(now)
  osc.stop(now + durationSec + 0.05)
}

function startPlayback() {
  ensureAudioCtx()
  if (stepTimer) clearInterval(stepTimer)
  isPlaying.value = true
  const track = TRACKS[trackIdx.value]
  const tick = () => {
    const note = track.notes[stepCount % track.notes.length]
    playNote(note, (track.tempoMs / 1000) * 1.9, track.wave, 0.24)
    if (stepCount % 4 === 0) {
      const chord = track.chordNotes[Math.floor(stepCount / 4) % track.chordNotes.length]
      for (const cf of chord) {
        playNote(cf, (track.tempoMs / 1000) * 3.8, 'sine', 0.09)
      }
    }
    stepCount += 1
  }
  tick()
  stepTimer = setInterval(tick, track.tempoMs)
}

function stopPlayback() {
  if (stepTimer) {
    clearInterval(stepTimer)
    stepTimer = null
  }
  isPlaying.value = false
}

function togglePlay() {
  if (isPlaying.value) stopPlayback()
  else startPlayback()
}

function switchTrack(delta: number) {
  trackIdx.value = (trackIdx.value + delta + TRACKS.length) % TRACKS.length
  stepCount = 0
  if (isPlaying.value) startPlayback()
}

// 5. 手机端看板娘联动状态
const companionVisible = ref(false)
function toggleCompanionFromHub() {
  window.dispatchEvent(new CustomEvent('blog-toggle-companion'))
}
function onCompanionState(e: Event) {
  const detail = (e as CustomEvent<{ visible: boolean }>).detail
  if (detail && typeof detail.visible === 'boolean') {
    companionVisible.value = detail.visible
  }
}
// 4. 文章目录（TOC）自动扫描与平滑跳转
const headings = ref<HeadingItem[]>([])
const activeHeadingId = ref('')
const tocQuery = ref('')

const filteredHeadings = computed(() => {
  const q = tocQuery.value.trim().toLowerCase()
  if (!q) return headings.value
  return headings.value.filter((h) => h.text.toLowerCase().includes(q))
})

function collectHeadings() {
  if (typeof document === 'undefined') return
  const nodes = document.querySelectorAll<HTMLElement>('.vp-doc h2[id], .vp-doc h3[id]')
  const list: HeadingItem[] = []
  nodes.forEach((el) => {
    const raw = (el.textContent || '').replace(/#\s*$/, '').trim()
    if (raw && el.id) {
      list.push({
        id: el.id,
        text: raw,
        level: el.tagName === 'H3' ? 3 : 2
      })
    }
  })
  headings.value = list
  updateActiveHeading()
}

function updateActiveHeading() {
  if (headings.value.length === 0) return
  let current = headings.value[0].id
  for (const h of headings.value) {
    const el = document.getElementById(h.id)
    if (el && el.getBoundingClientRect().top <= 120) {
      current = h.id
    }
  }
  activeHeadingId.value = current
}

function jumpToHeading(id: string) {
  const el = document.getElementById(id)
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    activeHeadingId.value = id
    activePanel.value = 'none'
  }
}

function togglePanel(key: PanelKey) {
  activePanel.value = activePanel.value === key ? 'none' : key
  if (activePanel.value === 'toc') {
    tocQuery.value = ''
    collectHeadings()
  }
}

function onOutsideClick(e: PointerEvent) {
  if (activePanel.value === 'none') return
  if (dockRef.value && !dockRef.value.contains(e.target as Node)) {
    activePanel.value = 'none'
  }
}

function onResize() {
  viewportWidth.value = window.innerWidth
}

watch(
  () => route.path,
  () => {
    activePanel.value = 'none'
    nextTick(() => {
      setTimeout(collectHeadings, 120)
    })
  }
)

onMounted(() => {
  viewportWidth.value = window.innerWidth

  // 恢复主题风格与玻璃透明度
  let initialStyle: ThemeStyle = 'liquid'
  let initialAlpha = DEFAULT_GLASS_ALPHA
  try {
    const saved = localStorage.getItem(STORAGE_STYLE_KEY)
    if (saved === 'glass' || saved === 'liquid') initialStyle = saved
    const rawAlpha = localStorage.getItem(STORAGE_ALPHA_KEY)
    const savedAlpha = rawAlpha !== null ? Number(rawAlpha) : NaN
    if (!Number.isNaN(savedAlpha) && savedAlpha >= 0 && savedAlpha <= 0.95) {
      initialAlpha = savedAlpha
    }
    const savedWp = localStorage.getItem(STORAGE_WP_KEY)
    const foundWp = wallpapers.findIndex((w) => w.id === savedWp)
    if (foundWp >= 0) wallpaperIdx.value = foundWp
  } catch {
    // 忽略
  }
  applyThemeStyle(initialStyle, false)
  applyGlassAlpha(initialAlpha, false)

  setTimeout(collectHeadings, 150)
  window.addEventListener('resize', onResize)
  window.addEventListener('scroll', updateActiveHeading, { passive: true })
  window.addEventListener('blog-companion-state', onCompanionState)
  document.addEventListener('pointerdown', onOutsideClick)
})

onBeforeUnmount(() => {
  stopPlayback()
  if (audioCtx) {
    audioCtx.close().catch(() => {})
    audioCtx = null
  }
  window.removeEventListener('resize', onResize)
  window.removeEventListener('scroll', updateActiveHeading)
  window.removeEventListener('blog-companion-state', onCompanionState)
  document.removeEventListener('pointerdown', onOutsideClick)
})
</script>

<template>
  <!-- 全屏壁纸层（纸飞机受保护层） -->
  <div class="wallpaper-layer" data-wallpaper-preserve="true" :style="backdropStyle" aria-hidden="true">
    <div class="wallpaper-veil"></div>
  </div>

  <!-- SVG 液态玻璃折射滤镜 -->
  <svg width="0" height="0" style="position:fixed;pointer-events:none;" aria-hidden="true">
    <defs>
      <filter id="liquid-glass-refract" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.011 0.014" numOctaves="2" seed="7" result="noise" />
        <feGaussianBlur in="noise" stdDeviation="2.5" result="softNoise" />
        <feDisplacementMap in="SourceGraphic" in2="softNoise" scale="16" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </defs>
  </svg>

  <!-- 二级窗口展开时的全屏透明拦截层：点框外任何地方只收起窗口，彻底阻止误触跳转 -->
  <div
    v-if="activePanel !== 'none'"
    class="dock-click-shield"
    aria-hidden="true"
    @pointerdown.stop.prevent="activePanel = 'none'"
    @click.stop.prevent="activePanel = 'none'"
  ></div>

  <!-- 右下角统一悬浮坞（大屏舒展 / 小屏果冻折叠 + 三条杠目录） -->
  <div ref="dockRef" class="floating-dock">
    <!-- 1. 三条杠 ≡ 目录 Q 弹筛选面板 -->
    <Transition name="jelly">
      <div v-if="activePanel === 'toc'" class="dock-panel glass-panel toc-panel">
        <div class="panel-head">
          <span>≡ 文章目录</span>
          <button type="button" class="panel-close" @click="activePanel = 'none'">✕</button>
        </div>
        <input
          v-if="headings.length > 4"
          v-model="tocQuery"
          type="text"
          class="toc-filter"
          placeholder="筛选章节标题…"
        />
        <ul class="toc-list">
          <li v-if="filteredHeadings.length === 0" class="toc-empty">没有匹配的章节</li>
          <li
            v-for="h in filteredHeadings"
            :key="h.id"
            class="toc-item"
            :class="{ 'is-h3': h.level === 3, active: activeHeadingId === h.id }"
          >
            <button type="button" class="toc-link" @click="jumpToHeading(h.id)">
              <span class="toc-dot"></span>
              <span>{{ h.text }}</span>
            </button>
          </li>
        </ul>
      </div>
    </Transition>

    <!-- 2. 小屏整合面板（主题 + 壁纸 + 音乐 + 状态 四合一） -->
    <Transition name="jelly">
      <div v-if="activePanel === 'hub'" class="dock-panel glass-panel hub-panel">
        <div class="panel-head">
          <span>✦ 快捷工具箱</span>
          <button type="button" class="panel-close" @click="activePanel = 'none'">✕</button>
        </div>

        <div class="hub-section">
          <div class="hub-label">主题风格</div>
          <div class="chip-row">
            <button
              type="button"
              class="pill-chip"
              :class="{ active: themeStyle === 'liquid' }"
              @click="applyThemeStyle('liquid')"
            >
              💧 液态玻璃
            </button>
            <button
              type="button"
              class="pill-chip"
              :class="{ active: themeStyle === 'glass' }"
              @click="applyThemeStyle('glass')"
            >
              ❄ 经典毛玻璃
            </button>
          </div>
          <div class="alpha-row">
            <span class="alpha-text">玻璃不透明度 {{ Math.round(glassAlpha * 100) }}%</span>
            <button type="button" class="alpha-reset" @click="applyGlassAlpha(DEFAULT_GLASS_ALPHA)">重置</button>
          </div>
          <input
            :value="glassAlpha"
            type="range"
            min="0"
            max="0.95"
            step="0.02"
            class="vol-slider full-slider"
            aria-label="玻璃不透明度"
            @input="applyGlassAlpha(Number(($event.target as HTMLInputElement).value))"
          />
        </div>

        <div class="hub-section">
          <div class="hub-label">背景壁纸</div>
          <div class="chip-row">
            <button
              v-for="(wp, i) in wallpapers"
              :key="wp.id"
              type="button"
              class="pill-chip"
              :class="{ active: wallpaperIdx === i }"
              @click="selectWallpaper(i)"
            >
              {{ wp.name }}
            </button>
          </div>
        </div>

        <div class="hub-section">
          <div class="hub-label">♪ {{ TRACKS[trackIdx].title }}</div>
          <div class="music-controls">
            <button type="button" class="ctrl-btn" @click="switchTrack(-1)">⏮</button>
            <button type="button" class="ctrl-btn play-btn" @click="togglePlay">
              {{ isPlaying ? '❚❚' : '▶' }}
            </button>
            <button type="button" class="ctrl-btn" @click="switchTrack(1)">⏭</button>
            <input v-model.number="volume" type="range" min="0.05" max="0.8" step="0.05" class="vol-slider" />
          </div>
        </div>

        <div class="hub-section">
          <div class="hub-label">桌面看板娘</div>
          <button
            type="button"
            class="pill-chip"
            :class="{ active: companionVisible }"
            @click="toggleCompanionFromHub"
          >
            {{ companionVisible ? '✨ 已召唤（点击收起）' : '✨ 召唤看板娘' }}
          </button>
        </div>

        <div class="hub-section hub-status-mini">
          <span class="mini-dot"></span>
          <span>☕ 在线 · 慢节奏整理博客中</span>
        </div>
      </div>
    </Transition>

    <!-- 3. 大屏独立面板：主题切换 -->
    <Transition name="jelly">
      <div v-if="activePanel === 'theme'" class="dock-panel glass-panel">
        <div class="panel-head">
          <span>✨ 主题风格</span>
          <button type="button" class="panel-close" @click="activePanel = 'none'">✕</button>
        </div>
        <div class="stack-sm">
          <button
            type="button"
            class="opt-card"
            :class="{ active: themeStyle === 'liquid' }"
            @click="applyThemeStyle('liquid')"
          >
            <span class="opt-icon">💧</span>
            <div class="opt-text">
              <strong>液态玻璃</strong>
              <span>水滴折射 · 镜面高光</span>
            </div>
          </button>
          <button
            type="button"
            class="opt-card"
            :class="{ active: themeStyle === 'glass' }"
            @click="applyThemeStyle('glass')"
          >
            <span class="opt-icon">❄</span>
            <div class="opt-text">
              <strong>经典毛玻璃</strong>
              <span>磨砂柔光 · 沉稳通透</span>
            </div>
          </button>
        </div>
        <div class="alpha-box">
          <div class="alpha-row">
            <span class="alpha-text">玻璃不透明度 {{ Math.round(glassAlpha * 100) }}%</span>
            <button type="button" class="alpha-reset" @click="applyGlassAlpha(DEFAULT_GLASS_ALPHA)">重置</button>
          </div>
          <input
            :value="glassAlpha"
            type="range"
            min="0"
            max="0.95"
            step="0.02"
            class="vol-slider full-slider"
            aria-label="玻璃不透明度"
            @input="applyGlassAlpha(Number(($event.target as HTMLInputElement).value))"
          />
        </div>
      </div>
    </Transition>

    <!-- 4. 大屏独立面板：壁纸切换 -->
    <Transition name="jelly">
      <div v-if="activePanel === 'wallpaper'" class="dock-panel glass-panel">
        <div class="panel-head">
          <span>🖼 切换壁纸</span>
          <button type="button" class="panel-close" @click="activePanel = 'none'">✕</button>
        </div>
        <div class="chip-row">
          <button
            v-for="(wp, i) in wallpapers"
            :key="wp.id"
            type="button"
            class="pill-chip"
            :class="{ active: wallpaperIdx === i }"
            @click="selectWallpaper(i)"
          >
            {{ wp.name }}
          </button>
        </div>
      </div>
    </Transition>

    <!-- 5. 大屏独立面板：无版权纯音乐 -->
    <Transition name="jelly">
      <div v-if="activePanel === 'music'" class="dock-panel glass-panel">
        <div class="panel-head">
          <div class="track-title-wrap">
            <span>♪ {{ TRACKS[trackIdx].title }}</span>
            <small>{{ TRACKS[trackIdx].subtitle }}</small>
          </div>
          <button type="button" class="panel-close" @click="activePanel = 'none'">✕</button>
        </div>
        <div class="music-controls">
          <button type="button" class="ctrl-btn" title="上一首" @click="switchTrack(-1)">⏮</button>
          <button type="button" class="ctrl-btn play-btn" @click="togglePlay">
            {{ isPlaying ? '❚❚' : '▶' }}
          </button>
          <button type="button" class="ctrl-btn" title="下一首" @click="switchTrack(1)">⏭</button>
          <input v-model.number="volume" type="range" min="0.05" max="0.8" step="0.05" class="vol-slider" />
        </div>
      </div>
    </Transition>

    <!-- 6. 大屏独立面板：小角落状态 -->
    <Transition name="jelly">
      <div v-if="activePanel === 'status'" class="dock-panel glass-panel">
        <div class="panel-head">
          <span>DESK NOTE · 小角落</span>
          <button type="button" class="panel-close" @click="activePanel = 'none'">✕</button>
        </div>
        <ul class="status-list">
          <li v-for="item in STATUS_ITEMS" :key="item.label" class="status-row">
            <span class="row-icon">{{ item.icon }}</span>
            <div>
              <div class="row-label">{{ item.label }}</div>
              <div class="row-val">{{ item.value }}</div>
            </div>
          </li>
        </ul>
      </div>
    </Transition>

    <!-- 右下角触发按钮组 -->
    <div class="dock-triggers">
      <!-- 文章目录三条杠 ≡ 球（屏幕 < 1280px 且文章有章节时显示） -->
      <button
        v-if="showTocTrigger"
        type="button"
        class="dock-ball glass-panel toc-ball"
        :class="{ active: activePanel === 'toc' }"
        title="文章目录"
        aria-label="打开文章目录"
        @click="togglePanel('toc')"
      >
        <span class="hamburger-bars" aria-hidden="true">
          <i></i><i></i><i></i>
        </span>
      </button>

      <!-- 小屏模式：所有工具全部折叠进这一颗果冻球 -->
      <template v-if="isCompact">
        <button
          type="button"
          class="dock-ball glass-panel hub-ball"
          :class="{ active: activePanel === 'hub', playing: isPlaying }"
          title="快捷工具箱（主题 / 壁纸 / 音乐 / 状态）"
          @click="togglePanel('hub')"
        >
          <span v-if="isPlaying" class="eq-bars" aria-hidden="true"><i></i><i></i><i></i></span>
          <span v-else>✦</span>
        </button>
      </template>

      <!-- 桌面大屏模式：舒展展示独立工具球 -->
      <template v-else>
        <button
          type="button"
          class="dock-ball glass-panel"
          :class="{ active: activePanel === 'theme' }"
          :title="`切换主题风格（当前：${themeStyle === 'liquid' ? '液态玻璃' : '经典毛玻璃'}）`"
          @click="togglePanel('theme')"
        >
          {{ themeStyle === 'liquid' ? '💧' : '❄' }}
        </button>
        <button
          type="button"
          class="dock-ball glass-panel"
          :class="{ active: activePanel === 'wallpaper' }"
          title="切换背景壁纸"
          @click="togglePanel('wallpaper')"
        >
          🖼
        </button>
        <button
          type="button"
          class="dock-ball glass-panel"
          :class="{ active: activePanel === 'music', playing: isPlaying }"
          title="无版权纯音乐 BGM"
          @click="togglePanel('music')"
        >
          <span v-if="isPlaying" class="eq-bars" aria-hidden="true"><i></i><i></i><i></i></span>
          <span v-else>♪</span>
        </button>
        <button
          type="button"
          class="status-pill glass-panel"
          :class="{ active: activePanel === 'status' }"
          @click="togglePanel('status')"
        >
          <span class="mini-dot"></span>
          <span>☕ 小角落 · 在线</span>
        </button>
      </template>
    </div>
  </div>
</template>

<style scoped>
.wallpaper-layer {
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  height: 100lvh;
  z-index: -1;
  transform: translateZ(0);
  will-change: transform;
  transition: background-image 0.5s ease;
  pointer-events: none;
}

.dock-click-shield {
  position: fixed;
  inset: 0;
  z-index: 43;
  background: transparent;
  cursor: default;
}

.floating-dock {
  position: fixed;
  right: 18px;
  bottom: 18px;
  z-index: 44;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.65rem;
  pointer-events: none;
}

.dock-triggers {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.55rem;
  pointer-events: auto;
}

.dock-ball,
.status-pill {
  border: 1px solid var(--journal-paper-border);
  background: var(--journal-paper-bg);
  box-shadow: var(--journal-shadow);
  color: var(--vp-c-text-1);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.28s cubic-bezier(0.34, 1.56, 0.64, 1),
    border-color 0.2s ease,
    box-shadow 0.2s ease;
}

.dock-ball {
  width: 42px;
  height: 42px;
  border-radius: 999px;
  font-size: 1rem;
}

.dock-ball:hover,
.status-pill:hover {
  transform: translateY(-2px);
  border-color: var(--journal-paper-hover-border);
}

.dock-ball:active,
.status-pill:active {
  transform: scale(0.96);
}

.dock-ball.active,
.status-pill.active {
  border-color: var(--vp-c-brand-1);
  box-shadow: 0 0 0 3px var(--vp-c-brand-soft), var(--journal-hover-shadow);
}

.status-pill {
  gap: 0.45rem;
  padding: 0.5rem 0.92rem;
  border-radius: 999px;
  font-size: 0.82rem;
  font-weight: 500;
}

.mini-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: var(--vp-c-brand-1);
  box-shadow: 0 0 0 3px var(--vp-c-brand-soft);
}

/* 三条杠目录图标 */
.hamburger-bars {
  display: flex;
  flex-direction: column;
  gap: 3.5px;
  width: 16px;
}

.hamburger-bars i {
  display: block;
  height: 2px;
  border-radius: 2px;
  background: var(--vp-c-text-1);
  transition: transform 0.22s ease, width 0.22s ease;
}

.hamburger-bars i:nth-child(2) {
  width: 12px;
  margin-left: auto;
}

.toc-ball.active .hamburger-bars i:nth-child(2) {
  width: 16px;
}

/* 弹出面板（果冻 Q 弹容器） */
.dock-panel {
  width: 262px;
  padding: 0.95rem 1.05rem;
  border-radius: 22px;
  background: var(--journal-paper-bg);
  border: 1px solid var(--journal-paper-border);
  box-shadow: var(--journal-hover-shadow);
  transform-origin: bottom right;
  pointer-events: auto;
}

.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  font-size: 0.84rem;
  font-weight: 600;
  color: var(--vp-c-text-1);
  margin-bottom: 0.7rem;
}

.panel-close {
  border: none;
  background: transparent;
  color: var(--vp-c-text-3);
  cursor: pointer;
  font-size: 0.82rem;
}

/* 目录筛选栏 */
.toc-panel {
  width: 278px;
}

.toc-filter {
  width: 100%;
  box-sizing: border-box;
  padding: 0.42rem 0.72rem;
  border-radius: 10px;
  border: 1px solid var(--journal-paper-border);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
  font-size: 0.8rem;
  outline: none;
  margin-bottom: 0.6rem;
}

.toc-filter:focus {
  border-color: var(--vp-c-brand-1);
}

.toc-list {
  list-style: none;
  margin: 0;
  padding: 0;
  max-height: 260px;
  overflow-y: auto;
  overflow-x: hidden;
  scrollbar-width: thin;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.toc-empty {
  text-align: center;
  font-size: 0.8rem;
  color: var(--vp-c-text-3);
  padding: 0.75rem 0;
}

.toc-link {
  width: 100%;
  text-align: left;
  border: none;
  background: transparent;
  padding: 0.4rem 0.6rem;
  border-radius: 10px;
  font-size: 0.82rem;
  color: var(--vp-c-text-2);
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 0.45rem;
  transition: background-color 0.16s ease, color 0.16s ease, transform 0.16s ease;
}

.toc-item.is-h3 .toc-link {
  padding-left: 1.25rem;
  font-size: 0.78rem;
}

.toc-link:hover {
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-text-1);
}

.toc-item.active .toc-link {
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
  font-weight: 600;
}

.toc-dot {
  flex-shrink: 0;
  width: 5px;
  height: 5px;
  border-radius: 999px;
  background: currentColor;
  opacity: 0.65;
}

/* 通用选项卡片与胶囊 */
.stack-sm {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.opt-card {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 0.65rem;
  padding: 0.55rem 0.72rem;
  border-radius: 13px;
  border: 1px solid var(--journal-paper-border);
  background: var(--vp-c-bg-soft);
  text-align: left;
  cursor: pointer;
  transition: transform 0.18s ease, border-color 0.18s ease;
}

.opt-card:hover {
  transform: translateY(-1px);
  border-color: var(--journal-paper-hover-border);
}

.opt-card.active {
  background: var(--vp-c-brand-1);
  border-color: transparent;
  color: #fff;
}

.opt-icon {
  font-size: 1.15rem;
}

.opt-text {
  display: flex;
  flex-direction: column;
}

.opt-text strong {
  font-size: 0.84rem;
  line-height: 1.3;
}

.opt-text span {
  font-size: 0.72rem;
  opacity: 0.78;
}

.chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.42rem;
}

.pill-chip {
  padding: 0.28rem 0.72rem;
  border-radius: 999px;
  border: 1px solid var(--journal-paper-border);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-2);
  font-size: 0.78rem;
  cursor: pointer;
  transition: all 0.16s ease;
}

.pill-chip.active {
  background: var(--vp-c-brand-1);
  color: #fff;
  border-color: transparent;
}

/* 音乐控制 */
.track-title-wrap {
  display: flex;
  flex-direction: column;
}

.track-title-wrap small {
  font-size: 0.72rem;
  font-weight: 400;
  color: var(--vp-c-text-3);
}

.music-controls {
  display: flex;
  align-items: center;
  gap: 0.42rem;
}

.ctrl-btn {
  width: 30px;
  height: 30px;
  border-radius: 9px;
  border: 1px solid var(--journal-paper-border);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
  font-size: 0.76rem;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.play-btn {
  background: var(--vp-c-brand-1);
  color: #fff;
  border-color: transparent;
}

.vol-slider {
  flex: 1;
  min-width: 0;
  accent-color: var(--vp-c-brand-1);
}

.full-slider {
  width: 100%;
  display: block;
  margin-top: 0.25rem;
}

.alpha-box {
  margin-top: 0.75rem;
  padding-top: 0.65rem;
  border-top: 1px dashed var(--vp-c-divider);
}

.alpha-row {
  margin-top: 0.5rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.74rem;
  color: var(--vp-c-text-2);
}

.alpha-box .alpha-row {
  margin-top: 0;
}

.alpha-reset {
  border: none;
  background: transparent;
  color: var(--vp-c-brand-1);
  font-size: 0.72rem;
  cursor: pointer;
  padding: 0;
}

/* 小屏四合一面板分节 */
.hub-panel {
  width: 272px;
}

.hub-section {
  padding: 0.55rem 0;
  border-top: 1px dashed var(--vp-c-divider);
}

.hub-section:first-of-type {
  border-top: none;
  padding-top: 0;
}

.hub-label {
  font-size: 0.74rem;
  font-weight: 600;
  color: var(--vp-c-text-3);
  margin-bottom: 0.42rem;
}

.hub-status-mini {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  font-size: 0.78rem;
  color: var(--vp-c-text-2);
  padding-bottom: 0.1rem;
}

/* 状态列表 */
.status-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.status-row {
  display: flex;
  align-items: flex-start;
  gap: 0.6rem;
}

.row-icon {
  width: 26px;
  height: 26px;
  border-radius: 8px;
  background: var(--badge-bg);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 0.84rem;
  flex-shrink: 0;
}

.row-label {
  font-size: 0.72rem;
  color: var(--vp-c-text-3);
}

.row-val {
  font-size: 0.82rem;
  color: var(--vp-c-text-1);
}

/* 音律动画 */
.eq-bars {
  display: inline-flex;
  align-items: flex-end;
  gap: 2px;
  height: 14px;
}

.eq-bars i {
  display: block;
  width: 3px;
  border-radius: 2px;
  background: var(--vp-c-brand-1);
  animation: eqPulse 0.9s ease-in-out infinite;
}

.eq-bars i:nth-child(1) { height: 6px; animation-delay: 0s; }
.eq-bars i:nth-child(2) { height: 13px; animation-delay: 0.2s; }
.eq-bars i:nth-child(3) { height: 9px; animation-delay: 0.4s; }

@keyframes eqPulse {
  0%, 100% { transform: scaleY(0.45); }
  50% { transform: scaleY(1); }
}

/* 丝滑克制的玻璃阻尼进出场动画 */
.jelly-enter-active {
  transform-origin: 100% 100%;
  animation: glassPanelIn 0.22s cubic-bezier(0.16, 1, 0.3, 1);
}

.jelly-leave-active {
  transform-origin: 100% 100%;
  animation: glassPanelOut 0.15s ease-in forwards;
}

@media (max-width: 640px) {
  .floating-dock {
    right: 14px;
    bottom: 14px;
  }

  .dock-panel,
  .toc-panel,
  .hub-panel {
    width: min(278px, calc(100vw - 28px));
  }
}
</style>
