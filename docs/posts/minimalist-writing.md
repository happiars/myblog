---
title: 极简排版的 Markdown 写作示例
date: 2026-12-27
description: 展示代码块、提示框、引用与列表在浅色和暗黑模式下的排版效果。
tags:
  - 设计
  - Markdown
---

# 极简排版的 Markdown 写作示例

这篇文章用来预览常见 Markdown 元素在当前主题下的呈现效果。你可以点击右上角的外观开关，随时对比浅色与暗黑模式。

## 代码高亮

VitePress 内置 Shiki 代码高亮，默认支持大多数主流语言：

```ts
interface Article {
  title: string
  publishedAt: string
}

export function formatHeadline(article: Article): string {
  return `${article.publishedAt} · ${article.title}`
}
```

## 提示容器

::: tip 小提示
你可以使用 `tip`、`info`、`warning`、`danger` 容器来突出重要说明。
:::

## 列表与引用

好的个人博客往往具备三个特点：

- **加载迅速**：纯静态资源，几乎零等待。
- **易于维护**：文章即纯文本 Markdown，长期可读、不怕迁移。
- **专注阅读**：合理的行宽与留白，让文字本身成为主角。

> 少即是多，留白是为了让重要的内容呼吸。
