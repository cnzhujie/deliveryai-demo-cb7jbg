import { test, expect, type Page } from '@playwright/test'

const THEME_DARK_BTN = '切换至深色模式'
const THEME_LIGHT_BTN = '切换至浅色模式'
const DARK_BG = 'rgb(18, 17, 16)' // night-950
const LIGHT_BG = 'rgb(251, 245, 234)' // rice-100
const CARD_BG = 'rgb(30, 27, 24)' // night-800
const PANEL_BG = 'rgb(23, 21, 19)' // night-900

/** 等待全局 250ms 颜色过渡结束后再读取 computed style。 */
async function waitForTransition(page: Page) {
  await page.waitForTimeout(400)
}

/** 收集页面中面积 ≥ 120x40 的纯白实底元素，用于校验深色下无大面积白块。 */
async function largeWhiteBlocks(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const hits: string[] = []
    document.querySelectorAll('*').forEach((element) => {
      const rect = element.getBoundingClientRect()
      if (rect.width < 120 || rect.height < 40) return
      if (getComputedStyle(element).backgroundColor === 'rgb(255, 255, 255)') {
        hits.push(`${element.tagName}:${element.className}`)
      }
    })
    return hits
  })
}

async function gotoDarkHome(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: THEME_DARK_BTN }).click()
  await expect(page.locator('html')).toHaveClass(/dark/)
}

/** 深色下从首页绑定 A08 桌台并进入点餐视图。 */
async function enterMenuDark(page: Page) {
  await gotoDarkHome(page)
  await page.getByRole('button', { name: /A08/ }).first().click()
  await page.getByRole('button', { name: /进入点餐|Enter/ }).click()
  await expect(page).toHaveURL(/#\/menu$/)
}

/** 解析 rgb()/rgba() 颜色为 [r,g,b,a]；背景为半透明时按指定底色混合。 */
function parseColor(color: string): { rgb: [number, number, number]; alpha: number } {
  const match = color.match(/rgba?\(([^)]+)\)/)
  if (!match) throw new Error(`无法解析颜色: ${color}`)
  const parts = match[1].split(',').map((part) => Number.parseFloat(part.trim()))
  return { rgb: [parts[0], parts[1], parts[2]], alpha: parts.length > 3 ? parts[3] : 1 }
}

function blend(fg: { rgb: [number, number, number]; alpha: number }, bg: [number, number, number]): [number, number, number] {
  return [0, 1, 2].map((index) => fg.rgb[index] * fg.alpha + bg[index] * (1 - fg.alpha)) as [number, number, number]
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const channel = (value: number) => {
    const normalized = value / 255
    return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

async function contrastOf(page: Page, fgSelector: string, bgSelector: string, base: [number, number, number] = [18, 17, 16]) {
  const { fg, bg } = await page.evaluate(([fgSel, bgSel]) => {
    const fgEl = document.querySelector(fgSel)
    const bgEl = document.querySelector(bgSel)
    if (!fgEl || !bgEl) throw new Error(`未找到元素: ${fgSel} / ${bgSel}`)
    return {
      fg: getComputedStyle(fgEl).color,
      bg: getComputedStyle(bgEl).backgroundColor,
    }
  }, [fgSelector, bgSelector] as const)
  const fgColor = parseColor(fg)
  const bgColor = parseColor(bg)
  const bgRgb = blend(bgColor, base)
  const fgRgb = blend(fgColor, bgRgb)
  const l1 = relativeLuminance(fgRgb)
  const l2 = relativeLuminance(bgRgb)
  const lighter = Math.max(l1, l2)
  const darker = Math.min(l1, l2)
  return (lighter + 0.05) / (darker + 0.05)
}

test.describe('暗黑模式 - 主题切换与可读性', () => {
  test('REQ-001: 默认浅色，首页/欢迎页/主流程均有可访问的主题切换按钮', async ({ page }) => {
    await page.goto('/')
    const toggle = page.getByRole('button', { name: THEME_DARK_BTN })
    await expect(toggle).toBeVisible()
    await expect(toggle).toHaveAttribute('aria-pressed', 'false')
    await expect(page.locator('html')).not.toHaveClass(/dark/)

    await page.getByRole('button', { name: /A08/ }).first().click()
    await expect(page.getByRole('button', { name: THEME_DARK_BTN })).toBeVisible()

    await page.getByRole('button', { name: /进入点餐|Enter/ }).click()
    await expect(page.getByRole('button', { name: THEME_DARK_BTN })).toBeVisible()
  })

  test('REQ-002: 点击切换为深色，html/color-scheme/theme-color 同步更新', async ({ page }) => {
    await gotoDarkHome(page)
    await expect(page.getByRole('button', { name: THEME_LIGHT_BTN })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#121110')
    const colorScheme = await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)
    expect(colorScheme).toBe('dark')
    expect(await page.evaluate(() => localStorage.getItem('theme'))).toBe('dark')
  })

  test('REQ-003: 深色选择持久化，刷新后仍为深色且首帧生效', async ({ page }) => {
    await gotoDarkHome(page)
    await page.reload()
    await expect(page.locator('html')).toHaveClass(/dark/)
    await waitForTransition(page)
    const bodyBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
    expect(bodyBg).toBe(DARK_BG)
  })

  test('REQ-002: 深色首帧由内联脚本在 React 挂载前应用（阻断 main.tsx）', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('theme', 'dark'))
    // 阻断 React 入口，页面仅剩 index.html 内联脚本；若 html 仍为深色则证明首帧先于挂载生效
    await page.route('**/src/main.tsx', (route) => route.abort())
    await page.goto('/')
    await expect(page.locator('html')).toHaveClass(/dark/)
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#121110')
    const colorScheme = await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)
    expect(colorScheme).toBe('dark')
  })

  test('REQ-002/REQ-006: 再次切换回浅色，状态与背景完全回退', async ({ page }) => {
    await gotoDarkHome(page)
    await page.getByRole('button', { name: THEME_LIGHT_BTN }).click()
    await expect(page.locator('html')).not.toHaveClass(/dark/)
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#fbf5ea')
    expect(await page.evaluate(() => localStorage.getItem('theme'))).toBe('light')
    await waitForTransition(page)
    const bodyBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
    expect(bodyBg).toBe(LIGHT_BG)
  })

  test('REQ-004: 深色下正文/次级文字/价格对比度达到 WCAG AA', async ({ page }) => {
    await enterMenuDark(page)
    await waitForTransition(page)
    const firstCard = 'article'
    const name = await contrastOf(page, `${firstCard} h3`, firstCard)
    const desc = await contrastOf(page, `${firstCard} h3 + p`, firstCard)
    const price = await contrastOf(page, `${firstCard} p.text-xl`, firstCard)
    expect(name).toBeGreaterThanOrEqual(4.5)
    expect(desc).toBeGreaterThanOrEqual(4.5)
    expect(price).toBeGreaterThanOrEqual(4.5)
  })

  test('REQ-005: 深色下 menu/order/checkout 卡片统一深色且无大面积纯白色块', async ({ page }) => {
    await enterMenuDark(page)
    await waitForTransition(page)
    await expect(page.locator('article').first()).toHaveCSS('background-color', CARD_BG)
    expect(await largeWhiteBlocks(page)).toEqual([])

    // 加一道菜并提交，进入订单与结账视图
    await page.locator('article').first().locator('button').last().click()
    await page.getByRole('button', { name: '加入本桌购物车' }).click()
    await page.getByRole('button', { name: '确认并提交订单' }).click()
    await expect(page).toHaveURL(/#\/order$/)
    await waitForTransition(page)
    await expect(page.getByRole('heading', { name: '这一锅，正在抵达' })).toBeVisible()
    const orderCards = await page.locator('main section').evaluateAll((sections) =>
      sections.map((section) => getComputedStyle(section).backgroundColor),
    )
    expect(orderCards).toContain(CARD_BG)
    expect(await largeWhiteBlocks(page)).toEqual([])

    await page.getByRole('button', { name: '去结账' }).click()
    await expect(page).toHaveURL(/#\/checkout$/)
    await waitForTransition(page)
    const checkoutCards = await page.locator('main section').evaluateAll((sections) =>
      sections.map((section) => getComputedStyle(section).backgroundColor),
    )
    expect(checkoutCards).toContain(CARD_BG)

    expect(await largeWhiteBlocks(page)).toEqual([])
  })

  test('REQ-005: 深色下弹层（服务/演示控制台）使用深色面板', async ({ page }) => {
    await enterMenuDark(page)
    await page.getByRole('button', { name: '呼叫服务' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCSS('background-color', PANEL_BG)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).not.toBeVisible()

    await page.getByRole('button', { name: '演示控制台' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCSS('background-color', PANEL_BG)
    await waitForTransition(page)
    const sectionBg = await page.getByRole('dialog').locator('section').first().evaluate((element) => getComputedStyle(element).backgroundColor)
    expect(sectionBg).toBe(CARD_BG)
  })

  test('REQ-005: 深色下菜品规格弹窗与购物车 Dialog 使用深色面板', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await enterMenuDark(page)

    // 菜品规格弹窗：面板 night-900，内部详情块 night-700
    await page.locator('article').first().locator('button').last().click()
    const specDialog = page.getByRole('dialog')
    await expect(specDialog).toBeVisible()
    await expect(specDialog).toHaveCSS('background-color', PANEL_BG)
    const specDetail = specDialog.locator('div.rounded-2xl.bg-white').first()
    await expect(specDetail).toBeVisible()
    await expect(specDetail).toHaveCSS('background-color', 'rgb(39, 35, 32)') // night-700
    await page.getByRole('button', { name: '加入本桌购物车' }).click()
    await expect(specDialog).not.toBeVisible()

    // 移动端购物车弹层：面板 night-900，内部购物车卡片 night-800
    await page.getByRole('button', { name: /查看购物车/ }).click()
    const cartDialog = page.getByRole('dialog')
    await expect(cartDialog).toBeVisible()
    await expect(cartDialog).toHaveCSS('background-color', PANEL_BG)
    const cartCard = cartDialog.locator('section').first()
    await expect(cartCard).toBeVisible()
    await expect(cartCard).toHaveCSS('background-color', CARD_BG)
    expect(await largeWhiteBlocks(page)).toEqual([])
  })

  test('REQ-005: 移动端深色下底部导航为深色半透明', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await enterMenuDark(page)
    // 页面内有两个 nav：顶栏桌面导航（隐藏）与底部移动导航，取 DOM 中最后一个
    const nav = page.locator('nav').last()
    await expect(nav).toBeVisible()
    const navBg = await nav.evaluate((element) => getComputedStyle(element).backgroundColor)
    expect(navBg).toBe('rgba(23, 21, 19, 0.95)')
  })

  test('REQ-001/REQ-006: 深色 + 英文组合下切换按钮可访问名同步', async ({ page }) => {
    await enterMenuDark(page)
    await page.getByRole('button', { name: '切换语言' }).click()
    const toggle = page.getByRole('button', { name: 'Switch to light mode' })
    await expect(toggle).toBeVisible()
    await expect(toggle).toHaveAttribute('aria-pressed', 'true')
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow).toBeLessThanOrEqual(0)
  })

  test('REQ-005/REQ-006: 深色 + 老人模式可同时生效且主题按钮保持可用', async ({ page }) => {
    await enterMenuDark(page)
    await page.getByRole('button', { name: '切换至老人模式' }).click()
    const html = page.locator('html')
    await expect(html).toHaveClass(/dark/)
    await expect(html).toHaveClass(/elderly/)
    await expect(page.getByRole('button', { name: THEME_LIGHT_BTN })).toBeVisible()
    await waitForTransition(page)
    const titleColor = await page.getByRole('heading', { name: '想吃什么，一起点。' }).evaluate((element) => getComputedStyle(element).color)
    expect(titleColor).toBe('rgb(255, 255, 255)')
  })

  test('REQ-006: 不跟随系统深色设置（非目标校验）', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.goto('/')
    await expect(page.locator('html')).not.toHaveClass(/dark/)
    expect(await page.evaluate(() => localStorage.getItem('theme'))).toBeNull()
  })

  test('REQ-003: localStorage 不可用时页面正常渲染且切换在当前会话生效', async ({ page }) => {
    await page.addInitScript(() => {
      Storage.prototype.getItem = () => { throw new Error('storage blocked') }
      Storage.prototype.setItem = () => { throw new Error('storage blocked') }
    })
    await page.goto('/')
    await expect(page.getByRole('button', { name: THEME_DARK_BTN })).toBeVisible()
    await page.getByRole('button', { name: THEME_DARK_BTN }).click()
    await expect(page.locator('html')).toHaveClass(/dark/)
    await expect(page.getByRole('heading', { name: /热气升腾/ })).toBeVisible()
  })
})
