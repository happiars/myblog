<script setup lang="ts">
import DefaultTheme from 'vitepress/theme'
import ArticleHeader from './components/ArticleHeader.vue'
import StatusWidget from './components/StatusWidget.vue'
import WhaleCompanion from './components/WhaleCompanion.vue'

const { Layout } = DefaultTheme
</script>

<template>
  <Layout>
    <template #doc-before>
      <ArticleHeader />
    </template>
    <template #layout-bottom>
      <WhaleCompanion />
      <StatusWidget />
    </template>
  </Layout>
</template>
