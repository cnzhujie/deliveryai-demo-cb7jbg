import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'
import { applyTheme, getInitialTheme, useTheme } from './useTheme'

const root = () => document.documentElement
const themeColorMeta = () => document.querySelector('meta[name="theme-color"]')

function resetThemeDom() {
  root().classList.remove('dark')
  root().style.colorScheme = ''
  themeColorMeta()?.setAttribute('content', '#fbf5ea')
}

beforeEach(() => {
  localStorage.clear()
  if (!themeColorMeta()) {
    const meta = document.createElement('meta')
    meta.setAttribute('name', 'theme-color')
    document.head.appendChild(meta)
  }
  resetThemeDom()
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  resetThemeDom()
})

describe('getInitialTheme', () => {
  it('无存储时默认浅色', () => {
    expect(getInitialTheme()).toBe('light')
  })

  it('读取持久化的 dark / light', () => {
    localStorage.setItem('theme', 'dark')
    expect(getInitialTheme()).toBe('dark')
    localStorage.setItem('theme', 'light')
    expect(getInitialTheme()).toBe('light')
  })

  it('非法取值回退浅色', () => {
    localStorage.setItem('theme', 'blue')
    expect(getInitialTheme()).toBe('light')
  })

  it('localStorage 读取抛错时回退浅色且不抛出', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage blocked')
    })
    expect(() => getInitialTheme()).not.toThrow()
    expect(getInitialTheme()).toBe('light')
  })
})

describe('applyTheme', () => {
  it('深色：添加 html.dark、color-scheme 与 theme-color', () => {
    applyTheme('dark')
    expect(root().classList.contains('dark')).toBe(true)
    expect(root().style.colorScheme).toBe('dark')
    expect(themeColorMeta()?.getAttribute('content')).toBe('#121110')
  })

  it('浅色：移除 html.dark 并回退主题色', () => {
    applyTheme('dark')
    applyTheme('light')
    expect(root().classList.contains('dark')).toBe(false)
    expect(root().style.colorScheme).toBe('light')
    expect(themeColorMeta()?.getAttribute('content')).toBe('#fbf5ea')
  })

  it('幂等：重复应用同一主题不产生异常状态', () => {
    applyTheme('dark')
    applyTheme('dark')
    expect(root().classList.contains('dark')).toBe(true)
  })

  it('页面缺少 theme-color meta 时不抛错', () => {
    themeColorMeta()?.remove()
    expect(() => applyTheme('dark')).not.toThrow()
    expect(root().classList.contains('dark')).toBe(true)
  })
})

describe('useTheme', () => {
  it('默认浅色，切换后写入 localStorage 并应用 html.dark', () => {
    const { result } = renderHook(() => useTheme())
    expect(result.current.theme).toBe('light')

    act(() => result.current.toggle())
    expect(result.current.theme).toBe('dark')
    expect(localStorage.getItem('theme')).toBe('dark')
    expect(root().classList.contains('dark')).toBe(true)

    act(() => result.current.toggle())
    expect(result.current.theme).toBe('light')
    expect(localStorage.getItem('theme')).toBe('light')
    expect(root().classList.contains('dark')).toBe(false)
  })

  it('初始值从 localStorage 恢复为深色', () => {
    localStorage.setItem('theme', 'dark')
    const { result } = renderHook(() => useTheme())
    expect(result.current.theme).toBe('dark')
    expect(root().classList.contains('dark')).toBe(true)
  })

  it('localStorage 不可用时降级为内存态且切换仍生效', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('storage blocked')
    })
    const { result } = renderHook(() => useTheme())
    expect(result.current.theme).toBe('light')

    expect(() => act(() => result.current.toggle())).not.toThrow()
    expect(result.current.theme).toBe('dark')
    expect(root().classList.contains('dark')).toBe(true)
  })
})
