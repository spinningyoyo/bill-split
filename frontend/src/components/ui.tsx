import { useEffect, useState, type ReactNode } from 'react';
import { formatPlain, parseMoney } from '../lib/money';

const ICONS = {
  back: <path d="M15 18l-6-6 6-6" />,
  camera: (
    <>
      <path d="M3 8h3.5l2-3h7l2 3H21v11H3z" />
      <circle cx="12" cy="13" r="3.5" />
    </>
  ),
  upload: (
    <>
      <path d="M12 16V4" />
      <path d="M7 9l5-5 5 5" />
      <path d="M5 20h14" />
    </>
  ),
  download: (
    <>
      <path d="M12 4v12" />
      <path d="M7 11l5 5 5-5" />
      <path d="M5 20h14" />
    </>
  ),
  folder: <path d="M3 6h6l2 2h10v11H3z" />,
  plus: (
    <>
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </>
  ),
  close: (
    <>
      <path d="M6 6l12 12" />
      <path d="M18 6L6 18" />
    </>
  ),
  warn: (
    <>
      <path d="M12 3l10 18H2z" />
      <path d="M12 10v5" />
      <path d="M12 18v.5" />
    </>
  ),
  check: <path d="M5 12l5 5 9-10" />,
  copy: (
    <>
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" />
    </>
  ),
  chevronDown: <path d="M6 9l6 6 6-6" />,
  arrow: (
    <>
      <path d="M5 12h14" />
      <path d="M13 6l6 6-6 6" />
    </>
  ),
  trash: (
    <>
      <path d="M4 7h16" />
      <path d="M9 7V4h6v3" />
      <path d="M6 7l1 13h10l1-13" />
    </>
  ),
};

export function Icon({ name, size = 20, className = '' }: { name: keyof typeof ICONS; size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {ICONS[name]}
    </svg>
  );
}

export const STEPS = ['review', 'people', 'assign', 'tip', 'summary'] as const;

export function TopBar({
  title,
  step,
  onBack,
  children,
}: {
  title: string;
  step: (typeof STEPS)[number];
  onBack: () => void;
  children?: ReactNode;
}) {
  const index = STEPS.indexOf(step);
  return (
    <header className="sticky top-0 z-10 border-b border-line bg-white pt-[env(safe-area-inset-top)]">
      <div className="flex items-center gap-1 py-2 pr-4 pl-1">
        <button type="button" onClick={onBack} aria-label="Back" className="flex size-11 items-center justify-center rounded-full hover:bg-ground">
          <Icon name="back" size={24} />
        </button>
        <h1 className="flex-1 text-[17px] font-semibold">{title}</h1>
        <span className="text-[13px] text-muted">
          Step {index + 1} of {STEPS.length}
        </span>
      </div>
      <div className="grid grid-cols-5 gap-1 px-4 pb-2.5" aria-hidden="true">
        {STEPS.map((s, i) => (
          <div key={s} className={`h-1 rounded-full ${i <= index ? 'bg-accent' : 'bg-field'}`} />
        ))}
      </div>
      {children}
    </header>
  );
}

export function BottomBar({ children }: { children: ReactNode }) {
  return (
    <footer className="sticky bottom-0 z-10 mt-auto flex flex-col gap-2 border-t border-line bg-white px-4 pt-3 pb-[max(20px,env(safe-area-inset-bottom))]">
      {children}
    </footer>
  );
}

export const primaryBtn =
  'flex h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-accent text-base font-semibold text-white hover:bg-accent-dark disabled:cursor-not-allowed disabled:bg-[#9DBFA8]';
export const secondaryBtn =
  'flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-field bg-white text-[15px] font-medium text-ink hover:bg-ground';
export const fieldCls =
  'h-11 rounded-lg border border-field bg-white px-2.5 text-base text-ink placeholder:text-[#8A90A0] focus:border-accent focus:outline-2 focus:outline-accent/25';
export const card = 'rounded-[14px] border border-line bg-white';
export const sectionLabel = 'text-xs font-semibold uppercase tracking-[0.06em] text-muted';

export function Avatar({
  label,
  color,
  size = 36,
  on = true,
}: {
  label: string;
  color: string;
  size?: number;
  on?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center rounded-full font-semibold"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.4,
        background: on ? color : '#FFFFFF',
        color: on ? '#FFFFFF' : '#5B6170',
        border: `1.5px solid ${on ? color : '#CBD0DA'}`,
      }}
    >
      {label}
    </span>
  );
}

/** A dollar field that lets you type freely and reports cents (or null when empty/invalid). */
export function MoneyInput({
  cents,
  onChange,
  className = '',
  placeholder = '0.00',
  ...rest
}: {
  cents: number | null;
  onChange: (cents: number | null) => void;
  className?: string;
  placeholder?: string;
  id?: string;
  'aria-label'?: string;
}) {
  const [text, setText] = useState(formatPlain(cents));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setText(formatPlain(cents));
  }, [cents, focused]);

  return (
    <input
      {...rest}
      inputMode="decimal"
      autoComplete="off"
      value={text}
      placeholder={placeholder}
      onFocus={(e) => {
        setFocused(true);
        e.currentTarget.select();
      }}
      onBlur={() => {
        setFocused(false);
        setText(formatPlain(cents));
      }}
      onChange={(e) => {
        setText(e.target.value);
        onChange(parseMoney(e.target.value));
      }}
      className={`${fieldCls} text-right font-mono tabular ${className}`}
    />
  );
}

export function Banner({ tone, children }: { tone: 'warn' | 'ok'; children: ReactNode }) {
  const styles =
    tone === 'warn' ? 'border-warn-line bg-warn-bg text-warn-ink' : 'border-[#BFE3CB] bg-ok-bg text-ok';
  return (
    <div role="status" className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm leading-snug ${styles}`}>
      <Icon name={tone === 'warn' ? 'warn' : 'check'} className="mt-px" />
      <div>{children}</div>
    </div>
  );
}

export function Toast({ message }: { message: string | null }) {
  return (
    <div
      aria-live="polite"
      className={`pointer-events-none fixed inset-x-0 bottom-28 z-20 flex justify-center transition-opacity ${message ? 'opacity-100' : 'opacity-0'}`}
    >
      {message && <span className="rounded-full bg-ink px-4 py-2 text-sm font-medium text-white shadow-lg">{message}</span>}
    </div>
  );
}
