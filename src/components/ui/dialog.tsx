import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'

export const Dialog = DialogPrimitive.Root
export const DialogTrigger = DialogPrimitive.Trigger
export const DialogClose = DialogPrimitive.Close

export function DialogContent({ children, className, title }: { children: ReactNode; className?: string; title?: string }) {
  const { t } = useTranslation()
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-charcoal-900/40 backdrop-blur-sm dark:bg-black/60 data-[state=open]:animate-rise" />
      <DialogPrimitive.Content className={cn('fixed bottom-0 left-0 right-0 z-50 max-h-screen overflow-auto rounded-t-3xl bg-rice-50 p-5 shadow-float dark:bg-night-900 dark:ring-1 dark:ring-night-600 focus:outline-none md:bottom-auto md:left-1/2 md:right-auto md:top-1/2 md:w-full md:max-w-lg md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-3xl md:p-6', className)}>
        {title && <DialogPrimitive.Title className="pr-10 text-xl font-bold text-charcoal-900 dark:text-rice-50">{title}</DialogPrimitive.Title>}
        <DialogPrimitive.Close className="absolute right-4 top-4 rounded-full bg-white p-2 text-charcoal-500 shadow-sm transition hover:text-chili-500 dark:bg-night-700 dark:text-warm-400 dark:hover:text-chili-300" aria-label={t("common.aria_close")}><X size={18} /></DialogPrimitive.Close>
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}
