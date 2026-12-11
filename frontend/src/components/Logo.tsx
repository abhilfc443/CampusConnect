import React from 'react';
import { cn } from '@/lib/utils';

interface LogoProps {
  className?: string;
  showWordmark?: boolean;
  compact?: boolean;
}

export const Logo: React.FC<LogoProps> = ({ className, showWordmark = true, compact = false }) => {
  return (
    <div className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <svg
        width={compact ? 28 : 32}
        height={compact ? 28 : 32}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="36" height="36" rx="9" className="fill-indigo-600 dark:fill-indigo-500" />
        <path
          d="M18 7.5L27 12.2L18 16.9L9 12.2L18 7.5Z"
          stroke="white"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M11.5 14.5V21.5C11.5 23.4 14.4 25.5 18 25.5C21.6 25.5 24.5 23.4 24.5 21.5V14.5"
          stroke="white"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx="26.5" cy="24.5" r="2.5" className="fill-emerald-300" />
        <path d="M26.5 12.5V22" stroke="white" strokeWidth="1.75" strokeLinecap="round" />
      </svg>
      {showWordmark && (
        <div className="flex flex-col leading-none">
          <span className="text-base font-semibold tracking-tight text-foreground">
            Campus<span className="text-indigo-600 dark:text-indigo-400">Connect</span>
          </span>
          {!compact && (
            <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground mt-0.5">
              Campus OS
            </span>
          )}
        </div>
      )}
    </div>
  );
};
