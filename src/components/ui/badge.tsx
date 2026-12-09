import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold transition-colors',
  {
    variants: {
      variant: {
        default:
          'border border-emerald-200/80 bg-[#E8F5EF] text-[#087F5B] dark:border-emerald-800/60 dark:bg-[#0D2C23] dark:text-[#34D399]',
        expense:
          'border border-rose-200/80 bg-rose-50 text-[#E04F5F] dark:border-rose-900/60 dark:bg-rose-950/60 dark:text-rose-300',
        lavender:
          'border border-violet-200/80 bg-violet-50 text-violet-700 dark:border-violet-800/60 dark:bg-violet-950/60 dark:text-violet-300',
        gold:
          'border border-amber-200/80 bg-amber-50 text-[#B07E1D] dark:border-amber-800/60 dark:bg-amber-950/60 dark:text-[#FBBF24]',
        neutral:
          'border border-slate-200/80 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
