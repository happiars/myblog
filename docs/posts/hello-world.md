---
title: 欢迎来到我的博客
date: 2026-12-28
description: 第一篇示例文章，介绍如何用 Markdown 写新文章并自动发布到 GitHub Pages。
tags:
  - 随笔
  - 建站指南
---

# 欢迎来到我的博客

这是你的第一篇博客文章。这个站点基于 **VitePress** 构建，主打极简现代的排版体验，并支持一键切换浅色与暗黑模式。

## 如何发布新文章

1. 在 `docs/posts/` 目录下新建一个 `.md` 文件，例如 `my-first-note.md`。
2. 在文件顶部写上 Frontmatter 元信息：

```yaml
---
title: 文章标题
date: 2026-12-28
description: 一句话摘要，会显示在首页和文章列表中。
---
```

3. 写完正文后，提交并推送到 GitHub：

```bash
git add .
git commit -m "post: 新增文章"
git push
```

GitHub Actions 会自动重新构建并部署，大约 1 分钟后即可在线访问。

> 写作不需要复杂的工具，把注意力留给内容本身。
