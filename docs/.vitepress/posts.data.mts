import { createContentLoader } from 'vitepress'

export interface Post {
  title: string
  url: string
  date: {
    time: number
    string: string
  }
  description?: string
  tags: string[]
  wordCount: number
  readingMinutes: number
}

declare const data: Post[]
export { data }

export default createContentLoader('posts/*.md', {
  includeSrc: true,
  transform(raw): Post[] {
    return raw
      .filter(({ url }) => url !== '/posts/' && url !== '/posts/index.html')
      .map(({ url, frontmatter, src }) => {
        const wordCount = countWords(src || '')
        const readingMinutes = Math.max(1, Math.ceil(wordCount / 300))

        return {
          title: frontmatter.title || '未命名文章',
          url,
          description: frontmatter.description || '',
          tags: Array.isArray(frontmatter.tags) ? frontmatter.tags : [],
          date: formatDate(frontmatter.date),
          wordCount,
          readingMinutes
        }
      })
      .sort((a, b) => b.date.time - a.date.time)
  }
})

function countWords(markdown: string): number {
  const withoutFrontmatter = markdown.replace(/^---[\s\S]*?---\s*/, '')
  const plainText = withoutFrontmatter
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_~|-]/g, ' ')

  const cjkChars = (plainText.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) || []).length
  const latinWords = (plainText.replace(/[\u4e00-\u9fff\u3400-\u4dbf]/g, ' ').match(/[a-zA-Z0-9]+/g) || []).length
  return cjkChars + latinWords
}

function formatDate(raw: string | Date | undefined): Post['date'] {
  if (!raw) {
    return { time: 0, string: '' }
  }
  const date = raw instanceof Date ? raw : new Date(raw)
  if (Number.isNaN(date.getTime())) {
    return { time: 0, string: String(raw) }
  }
  const year = date.getUTCFullYear()
  const month = String(date.getUTCMonth() + 1).padStart(2, '0')
  const day = String(date.getUTCDate()).padStart(2, '0')
  return {
    time: +date,
    string: `${year}-${month}-${day}`
  }
}
