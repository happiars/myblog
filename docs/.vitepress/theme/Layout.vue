<script setup lang="ts">
import DefaultTheme from 'vitepress/theme'
import ArticleHeader from './components/ArticleHeader.vue'
import GiscusComments from './components/GiscusComments.vue'
import WhaleCompanion from './components/WhaleCompanion.vue'
import FloatingDock from './components/FloatingDock.vue'

const { Layout } = DefaultTheme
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
