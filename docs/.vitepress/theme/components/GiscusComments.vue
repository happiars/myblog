<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useData, useRoute } from 'vitepress'
import { giscusConfig } from '../../../data/giscus'

const { isDark, page } = useData()
const route = useRoute()
const containerRef = ref<HTMLDivElement | null>(null)

const LIGHT_GLASS_THEME_URL = 'https://happiars.github.io/myblog/giscus-light.css'

function resolveGiscusTheme(): string {
  return isDark.value ? 'transparent_dark' : LIGHT_GLASS_THEME_URL
}

const isConfigured = computed(
  () => Boolean(giscusConfig.repo && giscusConfig.repoId && giscusConfig.categoryId)
)

const shouldShow = computed(() => {
  const rel = page.value.relativePath || ''
  return (
    (rel.startsWith('posts/') && rel !== 'posts/index.md') ||
    rel === 'moments.md' ||
    rel === 'friends.md'
  )
})

function mountGiscus() {
  if (!containerRef.value || !isConfigured.value || !shouldShow.value) return
  containerRef.value.innerHTML = ''

  const script = document.createElement('script')
  script.src = 'https://giscus.app/client.js'
  script.async = true
  script.crossOrigin = 'anonymous'
  script.setAttribute('data-repo', giscusConfig.repo)
  script.setAttribute('data-repo-id', giscusConfig.repoId)
  script.setAttribute('data-category', giscusConfig.category)
  script.setAttribute('data-category-id', giscusConfig.categoryId)
  script.setAttribute('data-mapping', 'pathname')
  script.setAttribute('data-strict', '0')
  script.setAttribute('data-reactions-enabled', '1')
  script.setAttribute('data-emit-metadata', '0')
  script.setAttribute('data-input-position', 'top')
  script.setAttribute('data-theme', resolveGiscusTheme())
  script.setAttribute('data-lang', 'zh-CN')
  containerRef.value.appendChild(script)
}

function syncTheme() {
  const iframe = containerRef.value?.querySelector<HTMLIFrameElement>('iframe.giscus-frame')
  if (!iframe?.contentWindow) return
  iframe.contentWindow.postMessage(
    {
      giscus: {
        setConfig: {
          theme: resolveGiscusTheme()
        }
      }
    },
    'https://giscus.app'
  )
}

onMounted(() => {
  mountGiscus()
})

watch(() => route.path, () => {
  setTimeout(mountGiscus, 60)
})

watch(isDark, () => {
  syncTheme()
})
</script>

<template>
  <section v-if="shouldShow" class="comments-wrap glass-panel">
    <div class="comments-head">
      <span>💬 评论区</span>
      <span class="comments-sub">由 GitHub Discussions (Giscus) 驱动</span>
    </div>

    <div v-if="isConfigured" ref="containerRef" class="giscus-host"></div>

    <div v-else class="giscus-setup-hint">
      <p>评论区已就绪！只需 2 步即可激活（永久免费、免后端）：</p>
      <ol>
        <li>在 GitHub 仓库 <a href="https://github.com/happiars/myblog/settings" target="_blank" rel="noopener noreferrer">Settings</a> 中勾选开启 <strong>Discussions</strong>；</li>
        <li>打开 <a href="https://giscus.app/zh-CN" target="_blank" rel="noopener noreferrer">giscus.app</a> 输入 <code>happiars/myblog</code>，把生成的 <code>repoId</code> 和 <code>categoryId</code> 填入 <code>docs/data/giscus.ts</code> 即可！</li>
      </ol>
    </div>
  </section>
</template>

<style scoped>
.comments-wrap {
  margin-top: 2rem;
  padding: 1.35rem 1.5rem;
  border-radius: 18px;
  background: var(--journal-paper-bg);
  border: 1px solid var(--journal-paper-border);
  box-shadow: var(--journal-shadow);
}

.comments-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-bottom: 1rem;
  font-size: 0.95rem;
  font-weight: 600;
  color: var(--vp-c-text-1);
}

.comments-sub {
  font-size: 0.76rem;
  font-weight: 400;
  color: var(--vp-c-text-3);
}

.giscus-setup-hint {
  font-size: 0.86rem;
  line-height: 1.75;
  color: var(--vp-c-text-2);
}

.giscus-setup-hint p {
  margin: 0 0 0.45rem !important;
}

.giscus-setup-hint ol {
  margin: 0;
  padding-left: 1.25rem;
}

.giscus-setup-hint a {
  color: var(--vp-c-brand-1);
}
</style>
