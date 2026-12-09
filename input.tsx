import * as React from 'react';
import { cn } from '@/lib/utils';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => (
    <input
      type={type}
      className={cn(
        'flex h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-[#172B3A] shadow-2xs transition-colors placeholder:text-slate-400 focus:border-[#087F5B] focus:outline-none focus:ring-2 focus:ring-[#087F5B]/20 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-[#0B1620] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-[#12B886]',
        className,
      )}
      ref={ref}
      {...props}
    />
  ),
);
Input.displayName = 'Input';
