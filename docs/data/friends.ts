export interface FriendItem {
  name: string
  url: string
  avatar?: string
  bio: string
  tag?: string
}

/**
 * 友情链接列表（可随时在这里新增朋友的小站）
 */
export const friendsList: FriendItem[] = [
  {
    name: 'Yuimi Lab',
    url: 'https://yuimi-chaya.github.io/',
    bio: '像一个能被慢慢翻的房间，多主题 Astro 个人博客灵感来源。',
    tag: '灵感参考'
  },
  {
    name: '雨月空间站',
    url: 'https://www.mintimate.cn/',
    bio: '记录折腾技术与生活的小站，左下角看板娘与纸飞机的灵感来源。',
    tag: '灵感参考'
  },
  {
    name: 'VitePress',
    url: 'https://vitepress.dev/',
    bio: '由 Vite 与 Vue 驱动的现代静态站点生成器，本站构建引擎。',
    tag: '技术驱动'
  }
]
