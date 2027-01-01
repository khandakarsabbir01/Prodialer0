import React from 'react';

function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'strong' | 'subtle';
}

export const GlassCard: React.FC<GlassCardProps> = ({
  variant = 'default',
  className,
  children,
  ...rest
}) => {
  const surface =
    variant === 'strong'
      ? 'pd-glass-strong'
      : variant === 'subtle'
      ? 'pd-glass-subtle'
      : 'pd-glass';

  return (
    <div
      className={cn('rounded-2xl transition-colors duration-200', surface, className)}
      {...rest}
    >
      {children}
    </div>
  );
};

interface GlassButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'primary' | 'success' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg' | 'icon';
}

export const GlassButton: React.FC<GlassButtonProps> = ({
  variant = 'default',
  size = 'md',
  className,
  type = 'button',
  children,
  ...rest
}) => {
  const variantClasses = {
    default:
      'pd-glass text-[#0B1220] dark:text-white hover:bg-white/80 dark:hover:bg-white/12',
    primary: 'pd-glass-btn-primary text-white hover:brightness-105',
    success: 'pd-glass-btn-success text-white hover:brightness-105',
    danger: 'pd-glass-btn-danger text-white hover:brightness-105',
    ghost:
      'bg-transparent text-slate-600 dark:text-[#AAB7CC] hover:bg-slate-900/5 dark:hover:bg-white/8 border border-transparent',
  }[variant];

  const sizeClasses = {
    sm: 'h-9 px-3 text-xs rounded-xl gap-1.5',
    md: 'h-11 px-4 text-sm rounded-2xl gap-2',
    lg: 'h-13 px-5 text-sm font-semibold rounded-2xl gap-2',
    icon: 'w-11 h-11 rounded-2xl justify-center p-0',
  }[size];

  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center font-medium cursor-pointer select-none transition-transform duration-150 active:scale-[0.97] disabled:opacity-45 disabled:pointer-events-none',
        variantClasses,
        sizeClasses,
        className
      )}
      {...rest}
    >
      {children}
    </button>
  );
};

interface GlassTextFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  leadingIcon?: React.ReactNode;
  trailingSlot?: React.ReactNode;
  containerClassName?: string;
}

export const GlassTextField: React.FC<GlassTextFieldProps> = ({
  leadingIcon,
  trailingSlot,
  containerClassName,
  className,
  ...rest
}) => (
  <div
    className={cn(
      'pd-glass-input flex items-center gap-2 rounded-2xl px-3.5 h-11 transition-colors duration-150 focus-within:border-[#3B82F6]/60 dark:focus-within:border-[#60A5FA]/60',
      containerClassName
    )}
  >
    {leadingIcon && (
      <span className="text-slate-400 dark:text-[#AAB7CC] shrink-0">{leadingIcon}</span>
    )}
    <input
      className={cn(
        'w-full bg-transparent text-sm text-[#0B1220] dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#AAB7CC]/70 focus:outline-none focus-visible:ring-0',
        className
      )}
      {...rest}
    />
    {trailingSlot && <div className="shrink-0">{trailingSlot}</div>}
  </div>
);

interface GlassBottomSheetProps {
  open: boolean;
  onClose?: () => void;
  maxWidthClass?: string;
  children: React.ReactNode;
  label?: string;
}

export const GlassBottomSheet: React.FC<GlassBottomSheetProps> = ({
  open,
  onClose,
  maxWidthClass = 'max-w-md',
  children,
  label,
}) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#060B14]/55 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={label}
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) onClose();
      }}
    >
      <div
        className={cn(
          'pd-glass-strong pd-animate-in w-full rounded-t-3xl sm:rounded-3xl text-[#0B1220] dark:text-white overflow-hidden',
          maxWidthClass
        )}
      >
        <div className="flex justify-center pt-2.5 pb-1 sm:hidden" aria-hidden="true">
          <div className="w-10 h-1 rounded-full bg-slate-400/45 dark:bg-white/25" />
        </div>
        {children}
      </div>
    </div>
  );
};
