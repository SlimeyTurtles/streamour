// The few form and layout pieces the account, social and admin pages share.

import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';

export function Card({ title, children, className = '' }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`bg-gray-900/70 border border-gray-800 rounded-xl p-5 sm:p-6 ${className}`}>
      {title && <h2 className="text-lg font-semibold mb-4">{title}</h2>}
      {children}
    </section>
  );
}

export function Field({
  label,
  hint,
  error,
  id,
  ...props
}: { label: string; hint?: string; error?: string | null; id: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium mb-1.5 text-gray-200">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className={`w-full px-3 py-2.5 bg-gray-800 border rounded-lg focus:outline-none transition-colors disabled:opacity-60 ${
          error ? 'border-red-600 focus:border-red-500' : 'border-gray-700 focus:border-red-500'
        }`}
        {...props}
      />
      {error ? (
        <p id={`${id}-error`} className="text-sm text-red-400 mt-1.5">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-gray-500 mt-1.5">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-red-600 hover:bg-red-700 text-white',
  secondary: 'bg-gray-800 hover:bg-gray-700 text-gray-100',
  danger: 'bg-transparent border border-red-800 text-red-300 hover:bg-red-950',
  ghost: 'bg-transparent text-gray-300 hover:bg-gray-800',
};

export function Button({
  variant = 'primary',
  small = false,
  className = '',
  ...props
}: { variant?: Variant; small?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={`${VARIANTS[variant]} ${
        small ? 'px-3 py-1.5 text-sm' : 'px-4 py-2.5'
      } rounded-lg font-medium whitespace-nowrap transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 ${className}`}
      {...props}
    />
  );
}

export function Notice({ kind, children }: { kind: 'error' | 'success' | 'info'; children: ReactNode }) {
  const styles = {
    error: 'bg-red-950/60 border-red-800 text-red-200',
    success: 'bg-emerald-950/60 border-emerald-800 text-emerald-200',
    info: 'bg-gray-800/60 border-gray-700 text-gray-300',
  }[kind];
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className={`border px-4 py-3 rounded-lg text-sm ${styles}`}>
      {children}
    </div>
  );
}
