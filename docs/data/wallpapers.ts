export interface WallpaperItem {
  id: string
  name: string
  /** 图床高清壁纸直链；留空则使用下方 CSS 渐变壁纸 */
  imageUrl?: string
  lightGradient: string
  darkGradient: string
}

/**
 * 预设全屏背景壁纸列表（线上访客仅可在以下预设间切换）
 */
export const wallpapers: WallpaperItem[] = [
  {
    id: 'azusa',
    name: '小梓',
    imageUrl: 'https://bu.dusays.com/2026/12/28/6b320e38e9d1e.png',
    lightGradient: 'linear-gradient(135deg, #eef3ff 0%, #f9eff7 100%)',
    darkGradient: 'linear-gradient(135deg, #0b1020 0%, #131831 100%)'
  },
  {
    id: 'nahida',
    name: '纳西妲',
    imageUrl: 'https://bu.dusays.com/2026/12/28/6b320edb6ad47.jpg',
    lightGradient: 'linear-gradient(135deg, #e7fbf4 0%, #eef2ff 100%)',
    darkGradient: 'linear-gradient(135deg, #071a1a 0%, #0f172a 100%)'
  },
  {
    id: 'starry-glacier',
    name: '星河极光',
    lightGradient:
      'radial-gradient(at 12% 18%, rgba(125, 211, 252, 0.75) 0px, transparent 54%), radial-gradient(at 88% 24%, rgba(165, 180, 252, 0.72) 0px, transparent 52%), radial-gradient(at 52% 88%, rgba(167, 243, 208, 0.62) 0px, transparent 55%), linear-gradient(135deg, #e6f4ff 0%, #eef2ff 50%, #e7fbf4 100%)',
    darkGradient:
      'radial-gradient(at 15% 20%, rgba(14, 165, 233, 0.36) 0px, transparent 52%), radial-gradient(at 85% 25%, rgba(99, 102, 241, 0.38) 0px, transparent 52%), radial-gradient(at 50% 90%, rgba(16, 185, 129, 0.24) 0px, transparent 55%), linear-gradient(135deg, #07111e 0%, #0f172a 55%, #071a1a 100%)'
  }
]
