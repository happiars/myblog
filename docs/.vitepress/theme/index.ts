import DefaultTheme from 'vitepress/theme'
import type { Theme } from 'vitepress'
import Layout from './Layout.vue'
import HeroProfile from './components/HeroProfile.vue'
import PostList from './components/PostList.vue'
import MomentsFeed from './components/MomentsFeed.vue'
import './style.css'

export default {
  extends: DefaultTheme,
  Layout,
  enhanceApp({ app }) {
    app.component('HeroProfile', HeroProfile)
    app.component('PostList', PostList)
    app.component('MomentsFeed', MomentsFeed)
  }
} satisfies Theme
