import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7]/35 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.99] cursor-pointer',
  {
    variants: {
      variant: {
        default:
          'bg-[#0258B6] text-white shadow-[0_1px_2px_rgba(16,42,67,0.2)] hover:bg-[#034793] dark:bg-[#0284C7] dark:hover:bg-[#0369A1]',
        gold:
          'bg-[#D8A84E] text-[#06152E] font-semibold shadow-xs hover:bg-[#c8973d]',
        navy:
          'bg-[#102A43] text-white shadow-xs hover:bg-[#1A3E61]',
        destructive: 'bg-rose-600 text-white shadow-xs hover:bg-rose-700',
        outline:
          'border border-[#D9E2EC] bg-white text-[#102A43] shadow-2xs hover:border-slate-300 hover:bg-[#F5F7FA] dark:border-[#1A3E61] dark:bg-[#0B1B2B] dark:text-slate-200 dark:hover:border-sky-800 dark:hover:bg-[#12263A] dark:hover:text-white',
        secondary:
          'bg-[#EEF2F6] text-[#102A43] hover:bg-slate-200/80 dark:bg-[#12263A] dark:text-slate-200 dark:hover:bg-[#1A3E61]',
        ghost:
          'text-[#486581] hover:bg-[#EEF2F6] hover:text-[#102A43] dark:text-slate-300 dark:hover:bg-[#12263A] dark:hover:text-white',
        link: 'text-[#0258B6] underline-offset-4 hover:underline dark:text-sky-400',
      },
      size: {
        default: 'h-9 px-4 py-2',
        sm: 'h-8 rounded-md px-3 text-xs',
        lg: 'h-10 rounded-lg px-5',
        icon: 'h-9 w-9',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

export { Button, buttonVariants };
