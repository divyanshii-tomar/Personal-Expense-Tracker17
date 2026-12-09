import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B]/40 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98] cursor-pointer',
  {
    variants: {
      variant: {
        default:
          'bg-gradient-to-r from-[#087F5B] via-[#099268] to-[#0CA678] text-white shadow-[0_8px_20px_-8px_rgba(8,127,91,0.65)] hover:from-[#066649] hover:to-[#087F5B] dark:from-[#12B886] dark:to-[#34D399] dark:text-[#051B14] dark:shadow-[0_8px_20px_-8px_rgba(18,184,134,0.45)] dark:hover:from-[#0CA678] dark:hover:to-[#12B886]',
        secondary:
          'bg-[#E8F5EF] text-[#087F5B] border border-[#087F5B]/15 hover:bg-[#d6ede3] dark:bg-[#0D2C23] dark:text-[#6EE7B7] dark:border-[#12B886]/20 dark:hover:bg-[#133b2f]',
        lavender:
          'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-[0_8px_20px_-8px_rgba(124,58,237,0.55)] hover:from-violet-700 hover:to-indigo-700',
        outline:
          'border border-slate-200/90 bg-white/90 text-[#0F2438] shadow-2xs hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0F1E2B]/90 dark:text-slate-100 dark:hover:bg-slate-800',
        ghost:
          'text-[#0F2438] hover:bg-slate-100/90 dark:text-slate-200 dark:hover:bg-slate-800/80',
        destructive:
          'bg-gradient-to-r from-[#E04F5F] to-rose-600 text-white shadow-sm hover:from-[#c93e4e] hover:to-rose-700',
      },
      size: {
        default: 'h-10 px-4 py-2',
        sm: 'h-8.5 rounded-lg px-3 text-xs',
        lg: 'h-11 rounded-xl px-6 text-base',
        icon: 'h-9 w-9',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
    );
  },
);
Button.displayName = 'Button';
