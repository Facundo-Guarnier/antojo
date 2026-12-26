import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'

import { cn } from '@/lib/utils'

/**
 * Campo multilínea Material 3: mismas variantes que `input` (`outlined` por defecto, `filled`).
 * El error se marca con `aria-invalid="true"`.
 */
const textareaVariants = cva(
  'flex min-h-20 w-full bg-transparent px-4 py-3 text-m3-body-lg text-on-surface transition-[border-color,box-shadow] duration-m3-short ease-m3-standard placeholder:text-on-surface-variant focus-visible:outline-hidden disabled:cursor-not-allowed disabled:opacity-(--md-disabled-content)',
  {
    variants: {
      variant: {
        outlined:
          'rounded-xs border border-outline hover:border-on-surface focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-primary aria-[invalid=true]:border-error aria-[invalid=true]:focus-visible:ring-error',
        filled:
          'rounded-b-none rounded-t-xs border-0 border-b border-on-surface-variant bg-surface-container-highest hover:bg-surface-container-high focus-visible:border-b-2 focus-visible:border-primary aria-[invalid=true]:border-error',
      },
    },
    defaultVariants: { variant: 'outlined' },
  }
)

type TextareaProps = React.ComponentProps<'textarea'> & VariantProps<typeof textareaVariants>

function Textarea({ className, variant, ...props }: TextareaProps) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(textareaVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Textarea, textareaVariants, type TextareaProps }
