import { Moon, Sun } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import type { Theme } from '@/hooks/useTheme'

interface ThemeToggleProps {
  theme: Theme
  onToggle: () => void
  className?: string
}

/** 主题切换按钮：受控组件，状态与持久化由 App 的 useTheme 持有。 */
export function ThemeToggle({ theme, onToggle, className }: ThemeToggleProps) {
  const { t } = useTranslation()
  const isDark = theme === 'dark'
  return (
    <Button
      variant="outline"
      size="icon"
      onClick={onToggle}
      className={className}
      aria-pressed={isDark}
      aria-label={isDark ? t('common.aria_theme_light') : t('common.aria_theme_dark')}
    >
      {isDark ? <Sun size={18} /> : <Moon size={18} />}
    </Button>
  )
}
