import React from 'react';
import { Link } from 'react-router-dom';

/** Provisional brand mark + wordmark. Replace this one component (or swap src/assets) when the final logo is approved. */
export function LogoMark({ size = 30 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="var(--color-ink)" />
      <path d="M8 17.5 16 9l8 8.5V24h-5.5v-5h-5v5H8z" fill="var(--color-action)" />
      <circle cx="24" cy="9" r="3" fill="var(--color-accent)" />
    </svg>
  );
}
export default function Logo({ to = '/' }) {
  return <Link to={to} className="logo" aria-label="QejaniLink home"><LogoMark /><span>Qejani<span className="link">Link</span></span></Link>;
}
