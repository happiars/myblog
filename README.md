# 我的个人博客

基于 **VitePress** 构建的极简现代风静态博客，支持浅色 / 暗黑模式切换，并通过 GitHub Actions 自动部署到 GitHub Pages。

## 本地运行

```bash
npm install
npm run dev
```

启动后在浏览器访问终端提示的本地地址（默认 `http://localhost:5173`）。

## 日常写作

在 `docs/posts/` 目录下新建 `.md` 文件，顶部添加：

```yaml
---
title: 你的文章标题
date: 2026-12-28
description: 简短摘要
---
```

首页与文章列表页会自动按日期倒序展示，无需手动维护目录。

## 部署到 GitHub Pages

1. 在 GitHub 上创建一个新仓库：
   - 推荐命名为 `<你的用户名>.github.io`（访问地址：`https://<你的用户名>.github.io/`）；
   - 或任意名称如 `my-blog`（访问地址：`https://<你的用户名>.github.io/my-blog/`，工作流会自动适配路径）。
2. 将本项目推送到 `main` 分支：
   ```bash
   git init -b main
   git add .
   git commit -m "init: 初始化个人博客"
   git remote add origin https://github.com/<你的用户名>/<仓库名>.git
   git push -u origin main
   ```
3. 打开 GitHub 仓库的 **Settings → Pages**，将 **Build and deployment → Source** 设为 **GitHub Actions**。
4. 等待 Actions 运行完成即可访问你的博客。
