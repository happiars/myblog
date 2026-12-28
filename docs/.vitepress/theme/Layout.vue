<script setup lang="ts">
import DefaultTheme from 'vitepress/theme'
import WallpaperBackdrop from './components/WallpaperBackdrop.vue'
import ArticleHeader from './components/ArticleHeader.vue'
import GiscusComments from './components/GiscusComments.vue'
import WhaleCompanion from './components/WhaleCompanion.vue'
import AmbientMusicPlayer from './components/AmbientMusicPlayer.vue'
import StatusWidget from './components/StatusWidget.vue'

const { Layout } = DefaultTheme
</script>

<template>
  <Layout>
    <template #layout-top>
      <WallpaperBackdrop />
    </template>
    <template #doc-before>
      <ArticleHeader />
    </template>
    <template #doc-after>
      <GiscusComments />
    </template>
    <template #layout-bottom>
      <WhaleCompanion />
      <AmbientMusicPlayer />
      <StatusWidget />
    </template>
  </Layout>
</template>
