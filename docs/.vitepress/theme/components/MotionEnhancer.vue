<!-- Lucian UX/UI Prompt #219 & #039 · MIT License (c) 2026 Seokwoooo · 原地增强版（不改动按钮位置） -->
<script lang="ts">
import { nextTick } from 'vue'

let isThemeTransitioning = false

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

export async function runCircularThemeTransition(
  isDarkRef: { value: boolean },
  coords?: { clientX?: number; clientY?: number }
) {
  if (isThemeTransitioning) return

  const canTransition =
    typeof document !== 'undefined' &&
    'startViewTransition' in document &&
    !prefersReducedMotion()

  if (!canTransition) {
    isDarkRef.value = !isDarkRef.value
    return
  }

  let x = coords?.clientX ?? 0
  let y = coords?.clientY ?? 0
  if (!x && !y) {
    const btn = document.querySelector<HTMLElement>('.VPNavBarAppearance .VPSwitchAppearance')
    if (btn) {
      const r = btn.getBoundingClientRect()
      x = r.left + r.width / 2
      y = r.top + r.height / 2
    } else {
      x = window.innerWidth - 60
      y = 32
    }
  }

  const vw = Math.max(window.innerWidth, document.documentElement.clientWidth)
  const vh = Math.max(window.innerHeight, document.documentElement.clientHeight)
  const endRadius = Math.hypot(Math.max(x, vw - x), Math.max(y, vh - y)) + 32

  const clipPath = [
    `circle(0px at ${x.toFixed(0)}px ${y.toFixed(0)}px)`,
    `circle(${endRadius.toFixed(0)}px at ${x.toFixed(0)}px ${y.toFixed(0)}px)`
  ]

  isThemeTransitioning = true
  document.documentElement.classList.add('u219-transitioning')

  try {
    const transition = (document as unknown as {
      startViewTransition: (cb: () => Promise<void>) => { ready: Promise<void>; finished: Promise<void> }
    }).startViewTransition(async () => {
      const nextDark = !isDarkRef.value
      isDarkRef.value = nextDark
      document.documentElement.classList.toggle('dark', nextDark)
      await nextTick()
      void document.documentElement.offsetHeight
    })

    await transition.ready
    const anim = document.documentElement.animate(
      { clipPath },
      {
        duration: 700,
        easing: 'cubic-bezier(.65, 0, .35, 1)',
        fill: 'forwards',
        pseudoElement: '::view-transition-new(root)'
      }
    )
    await anim.finished.catch(() => {})
    await transition.finished.catch(() => {})
  } catch {
    // 忽略浏览器中断异常
  } finally {
    document.documentElement.classList.remove('u219-transitioning')
    isThemeTransitioning = false
  }
}
</script>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, watch } from 'vue'
import { useRoute } from 'vitepress'

const route = useRoute()

let pillEl: HTMLSpanElement | null = null
let prevActiveIndex = -1

function getNavLinks(): HTMLElement[] {
  const menu = document.querySelector<HTMLElement>('.VPNavBarMenu')
  if (!menu) return []
  return Array.from(menu.querySelectorAll<HTMLElement>('.VPNavBarMenuLink'))
}

function findActiveIndex(links: HTMLElement[]): number {
  const activeIdx = links.findIndex((el) => el.classList.contains('active'))
  if (activeIdx >= 0) return activeIdx
  // 文章详情页兜底匹配「文章」栏目
  if (route.path.includes('/posts/')) {
    const postsIdx = links.findIndex((el) => el.getAttribute('href')?.includes('/posts'))
    if (postsIdx >= 0) return postsIdx
  }
  return 0
}

function ensureNativePill(): HTMLSpanElement | null {
  const menu = document.querySelector<HTMLElement>('.VPNavBarMenu')
  if (!menu) return null
  if (pillEl && menu.contains(pillEl)) return pillEl

  const existing = menu.querySelector<HTMLSpanElement>('.u039-native-pill')
  if (existing) {
    pillEl = existing
    return pillEl
  }

  const span = document.createElement('span')
  span.className = 'u039-native-pill'
  span.setAttribute('aria-hidden', 'true')
  menu.prepend(span)
  pillEl = span
  return span
}

function syncNavPill(animate: boolean): number {
  const links = getNavLinks()
  const pill = ensureNativePill()
  if (!pill || links.length === 0) return -1

  const idx = findActiveIndex(links)
  const target = links[idx]
  if (!target) return idx

  const padX = 4
  const left = target.offsetLeft + padX
  const width = Math.max(24, target.offsetWidth - padX * 2)

  if (!animate) pill.style.transition = 'none'
  pill.style.setProperty('--x', `${left}px`)
  pill.style.setProperty('--w', `${width}px`)
  pill.style.opacity = '1'
  if (!animate) {
    void pill.offsetWidth
    pill.style.transition = ''
  }
  return idx
}

function playDirectionalSlide(dir: number) {
  if (dir === 0 || prefersReducedMotion()) return
  const content = document.querySelector<HTMLElement>('.VPContent .VPDoc, .VPContent main')
  if (!content) return

  content.animate(
    [
      { transform: `translateX(${dir * 32}px)`, opacity: 0.35 },
      { transform: 'translateX(0px)', opacity: 1 }
    ],
    {
      duration: 550,
      easing: 'cubic-bezier(.34, 1.45, .64, 1)'
    }
  )
}

function onResize() {
  syncNavPill(false)
}

watch(
  () => route.path,
  async () => {
    await nextTick()
    setTimeout(() => {
      const nextIdx = syncNavPill(true)
      if (prevActiveIndex >= 0 && nextIdx >= 0 && nextIdx !== prevActiveIndex) {
        playDirectionalSlide(nextIdx > prevActiveIndex ? 1 : -1)
      }
      prevActiveIndex = nextIdx
    }, 30)
  }
)

onMounted(async () => {
  await nextTick()
  setTimeout(() => {
    prevActiveIndex = syncNavPill(false)
  }, 60)
  window.addEventListener('resize', onResize)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize)
  pillEl?.remove()
  pillEl = null
})
</script>

<template>
  <!-- 零占位纯动效增强组件，不改变页面中任何按钮的位置 -->
  <span style="display:none" aria-hidden="true"></span>
</template>

<style>
/* 1. Prompt #219：圆形扩散深浅色切换期间的 View Transition 规则 */
html.u219-transitioning *,
html.u219-transitioning *::before,
html.u219-transitioning *::after {
  transition: none !important;
}

html.u219-transitioning::view-transition-old(root),
html.u219-transitioning::view-transition-new(root) {
  animation: none;
  mix-blend-mode: normal;
}

html.u219-transitioning::view-transition-old(root) {
  z-index: 1;
}

html.u219-transitioning::view-transition-new(root) {
  z-index: 999999;
}

/* 2. Prompt #039：在不改动 .VPNavBarMenu 原位的前提下，注入底层弹性滑动胶囊 */
.VPNavBarMenu {
  position: relative;
  isolation: isolate;
}

.VPNavBarMenu .VPNavBarMenuLink {
  position: relative;
  z-index: 1;
}

.u039-native-pill {
  position: absolute;
  left: 0;
  top: 50%;
  height: 32px;
  width: var(--w, 48px);
  border-radius: 999px;
  background: var(--vp-c-brand-soft, rgba(79, 110, 247, 0.16));
  border: 1px solid var(--journal-paper-border, rgba(255, 255, 255, 0.6));
  box-shadow: 0 6px 14px -8px rgba(15, 23, 42, 0.25);
  transform: translate(var(--x, 0px), -50%);
  opacity: 0;
  z-index: 0;
  pointer-events: none;
  transition: transform 0.5s cubic-bezier(0.34, 1.45, 0.64, 1),
    width 0.5s cubic-bezier(0.34, 1.45, 0.64, 1),
    opacity 0.25s ease;
}

@media (prefers-reduced-motion: reduce) {
  .u039-native-pill {
    transition: none !important;
  }
}
</style>
