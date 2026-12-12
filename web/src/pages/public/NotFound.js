import React from 'react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../../components/common/ui';
export default function NotFound() {
  return <div className="container section"><EmptyState glyph="🧭" title="We couldn’t find that page" action={<Link className="btn btn-primary" to="/">Back to discover</Link>}>The link may be old, or the page may have been removed.</EmptyState></div>;
}
