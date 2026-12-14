// src/components/ui/Button.tsx
import React from 'react';
import { cn } from '@/lib/utils';
import { Loader2 } from 'lucide-react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'outline' | 'ghost' | 'success';
  size?: 'sm' | 'md' | 'lg' | 'icon';
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'primary',
      size = 'md',
      isLoading = false,
      leftIcon,
      rightIcon,
      children,
      disabled,
      ...props
    },
    ref
  ) => {
    const baseStyles =
      'inline-flex items-center justify-center font-medium transition-colors duration-150 rounded-[10px] focus:outline-none focus-visible:ring-2 focus-visible:ring-ag-blue/60 disabled:opacity-50 disabled:cursor-not-allowed select-none';

    const variants = {
      // Blue is the only action colour. State colours (green/amber/red) are
      // never used for buttons, so they keep meaning "calm / watch / act".
      primary: 'bg-ag-blue text-white hover:bg-[#3D7CF0] font-semibold',
      secondary:
        'bg-ag-surface text-ag-text-primary hover:bg-ag-surface-hover border border-ag-border hover:border-ag-text-secondary/40 shadow-sm',
      // Destructive actions are quiet; the confirmation step carries the weight.
      danger: 'bg-transparent text-ag-text-primary border border-ag-border hover:border-ag-red/60 hover:text-white',
      success: 'bg-ag-blue text-white hover:bg-[#3D7CF0] font-semibold',
      outline:
        'bg-transparent border border-ag-border text-ag-text-primary hover:bg-ag-surface hover:border-ag-blue/40',
      ghost:
        'bg-transparent text-ag-text-secondary hover:text-ag-text-primary hover:bg-ag-surface-hover',
    };

    const sizes = {
      sm: 'text-[13px] px-3 gap-1.5 h-9',
      md: 'text-sm px-4 gap-2 h-11',
      lg: 'text-base px-6 gap-2.5 h-12 font-semibold',
      icon: 'p-2 h-11 w-11',
    };

    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={cn(baseStyles, variants[variant], sizes[size], className)}
        {...props}
      >
        {isLoading ? (
          <Loader2 className="w-4 h-4 animate-spin text-current" />
        ) : (
          leftIcon && <span className="shrink-0">{leftIcon}</span>
        )}
        {children}
        {!isLoading && rightIcon && <span className="shrink-0">{rightIcon}</span>}
      </button>
    );
  }
);

Button.displayName = 'Button';
