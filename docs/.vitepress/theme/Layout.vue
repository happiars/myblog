<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import DefaultTheme from 'vitepress/theme'
import ArticleHeader from './components/ArticleHeader.vue'
import GiscusComments from './components/GiscusComments.vue'
import WhaleCompanion from './components/WhaleCompanion.vue'
import FloatingDock from './components/FloatingDock.vue'

const { Layout } = DefaultTheme

let swallowNextClickUntil = 0

function onCapturePointerDown(e: PointerEvent) {
  const hamburger = document.querySelector<HTMLButtonElement>(
    '.VPNavBarHamburger[aria-expanded="true"]'
  )
  if (!hamburger) return

  const target = e.target as HTMLElement | null
  if (!target) return
  if (target.closest('.VPNavScreen') || target.closest('.VPNavBarHamburger')) {
    return
  }

  // 点击在右上角导航弹窗框外：拦截本次点击并自动收起导航窗
  e.preventDefault()
  e.stopPropagation()
  swallowNextClickUntil = Date.now() + 280
  hamburger.click()
}

function onCaptureClick(e: MouseEvent) {
  if (Date.now() < swallowNextClickUntil) {
    const target = e.target as HTMLElement | null
    if (!target?.closest('.VPNavBarHamburger')) {
      e.preventDefault()
      e.stopPropagation()
    }
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', onCapturePointerDown, true)
  document.addEventListener('click', onCaptureClick, true)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onCapturePointerDown, true)
  document.removeEventListener('click', onCaptureClick, true)
})
</script>

<template>
  <Layout>
    <template #doc-before>
      <ArticleHeader />
    </template>
    <template #doc-after>
      <GiscusComments />
    </template>
    <template #layout-bottom>
      <WhaleCompanion />
      <FloatingDock />
    </template>
  </Layout>
</template>
