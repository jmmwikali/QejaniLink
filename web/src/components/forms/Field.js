import React, { useId } from 'react';

/** Accessible labelled field with hint + error. `as` can be input | select | textarea. */
export default function Field({ label, error, hint, as = 'input', children, className = '', ...props }) {
  const id = useId();
  const Tag = as;
  const cls = as === 'input' ? 'input' : as === 'select' ? 'select' : 'textarea';
  return (
    <div className={`field ${error ? 'invalid' : ''} ${className}`}>
      <label className="label" htmlFor={id}>{label}</label>
      <Tag id={id} className={cls} aria-invalid={!!error} aria-describedby={error ? `${id}-err` : hint ? `${id}-hint` : undefined} {...props}>{children}</Tag>
      {hint && !error && <div className="hint" id={`${id}-hint`}>{hint}</div>}
      {error && <div className="error-text" id={`${id}-err`} role="alert">{error}</div>}
    </div>
  );
}
