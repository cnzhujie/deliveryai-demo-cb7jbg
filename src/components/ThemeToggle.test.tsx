import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import '@/i18n'
import { ThemeToggle } from './ThemeToggle'

beforeEach(() => {
  localStorage.clear()
})

afterEach(async () => {
  cleanup()
  await i18next.changeLanguage('zh')
})

describe('ThemeToggle', () => {
  it('浅色：可访问名为「切换至深色模式」，aria-pressed=false，点击触发切换', () => {
    const onToggle = vi.fn()
    render(<ThemeToggle theme="light" onToggle={onToggle} />)
    const button = screen.getByRole('button', { name: '切换至深色模式' })
    expect(button.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(button)
    expect(onToggle).toHaveBeenCalledTimes(1)
  })

  it('深色：可访问名为「切换至浅色模式」，aria-pressed=true', () => {
    render(<ThemeToggle theme="dark" onToggle={() => {}} />)
    const button = screen.getByRole('button', { name: '切换至浅色模式' })
    expect(button.getAttribute('aria-pressed')).toBe('true')
  })

  it('英文环境下可访问名同步为英文', async () => {
    await i18next.changeLanguage('en')
    render(<ThemeToggle theme="dark" onToggle={() => {}} />)
    expect(screen.getByRole('button', { name: 'Switch to light mode' })).toBeTruthy()
  })
})
