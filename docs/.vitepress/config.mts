import { defineConfig } from 'vitepress'

const base = process.env.BASE_PATH || '/'

export default defineConfig({
  lang: 'zh-CN',
  title: '我的博客',
  description: '记录思考、技术与生活的极简个人空间',

  // 如果部署到 https://<用户名>.github.io/，保持 '/' 即可；
  // 如果部署到项目子路径 https://<用户名>.github.io/<仓库名>/，
  // 请把下面改为 '/<仓库名>/'，或在 GitHub Actions 中设置 BASE_PATH 环境变量。
  base,

  // 启用浅色 / 暗黑模式切换（默认跟随系统，也可手动切换）
  appearance: true,

  // 去掉 URL 中的 .html 后缀，链接更干净
  cleanUrls: true,

  // 显示文章最后更新时间（依赖 Git 提交记录）
  lastUpdated: true,

  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: `${base}favicon.svg` }],
    ['meta', { name: 'theme-color', content: '#6366f1' }],
    [
      'script',
      {},
      `(()=>{try{var s=localStorage.getItem('happiars-blog-theme-style');document.documentElement.setAttribute('data-theme-style',s==='glass'?'glass':'liquid');var r=localStorage.getItem('happiars-blog-glass-alpha');var a=r!==null?Number(r):NaN;document.documentElement.style.setProperty('--glass-alpha',String(!Number.isNaN(a)&&a>=0&&a<=0.95?a:0.15));}catch(e){document.documentElement.setAttribute('data-theme-style','liquid');document.documentElement.style.setProperty('--glass-alpha','0.15');}})();`
    ]
  ],

  themeConfig: {
    siteTitle: '我的博客',

    nav: [
      { text: '首页', link: '/' },
      { text: '文章', link: '/posts/' },
      { text: '说说', link: '/moments' },
      { text: '相册', link: '/gallery' },
      { text: '友链', link: '/friends' },
      { text: '关于', link: '/about' }
    ],

    // 文章右侧目录大纲
    outline: {
      level: [2, 3],
      label: '目录'
    },

    docFooter: {
      prev: '上一篇',
      next: '下一篇'
    },

    lastUpdated: {
      text: '最后更新于',
      formatOptions: {
        dateStyle: 'medium'
      }
    },

    darkModeSwitchLabel: '外观',
    lightModeSwitchTitle: '切换到浅色模式',
    darkModeSwitchTitle: '切换到暗黑模式',
    sidebarMenuLabel: '菜单',
    returnToTopLabel: '回到顶部',

    socialLinks: [
      { icon: 'github', link: 'https://github.com/happiars' }
    ],

    footer: {
      message: '基于 VitePress 构建 · 托管于 GitHub Pages',
      copyright: 'Copyright © 2026-present'
    }
  }
})
