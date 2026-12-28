import DefaultTheme from 'vitepress/theme'
import type { Theme } from 'vitepress'
import Layout from './Layout.vue'
import HeroProfile from './components/HeroProfile.vue'
import PostList from './components/PostList.vue'
import MomentsFeed from './components/MomentsFeed.vue'
import ActivityHeatmap from './components/ActivityHeatmap.vue'
import FriendsWall from './components/FriendsWall.vue'
import PhotoGallery from './components/PhotoGallery.vue'
import './style.css'
import './liquid-glass.css'

export default {
  extends: DefaultTheme,
  Layout,
  enhanceApp({ app }) {
    app.component('HeroProfile', HeroProfile)
    app.component('PostList', PostList)
    app.component('MomentsFeed', MomentsFeed)
    app.component('ActivityHeatmap', ActivityHeatmap)
    app.component('FriendsWall', FriendsWall)
    app.component('PhotoGallery', PhotoGallery)
  }
} satisfies Theme
