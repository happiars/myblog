export interface MomentItem {
  id: string
  date: string
  mood?: string
  location?: string
  content: string
  /**
   * 填入 7bu.top 图床（https://7bu.top/user/dashboard）上传后得到的图片直链
   * 支持 1~9 张，自动按单图 / 四宫格 / 九宫格排版
   */
  images?: string[]
  tags?: string[]
  likes?: number
}

/**
 * 说说动态列表（按时间倒序，新发的放在数组最前面）
 * 也可以直接点击页面上的「✎ 写一条说说」生成器，一键复制对象粘贴到这里
 */
export const momentsData: MomentItem[] = [
  {
    id: 'm-20261228-01',
    date: '2026-12-28 15:00',
    mood: '✨ 开心',
    location: '书桌小角落',
    content:
      '个人博客终于加上了专属的「说说」空间！以后日常随手拍的照片传到 7bu.top 图床，把直链贴进来就能像 QQ 空间一样发九宫格动态啦～',
    images: [],
    tags: ['建站日常', 'QQ空间风'],
    likes: 3
  },
  {
    id: 'm-20261227-02',
    date: '2026-12-27 21:30',
    mood: '✈ 摸鱼中',
    location: 'happiars 的手账本',
    content:
      '给左下角请来了魔法少女 Mao 和 DeepSeek 鲸鱼娘，点旁边的 ✈ 按钮还能直接变身纸飞机轰炸当前网页，解压神器！',
    images: [],
    tags: ['Live2D', '小彩蛋'],
    likes: 5
  }
]
