import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Async, EmptyState, Pagination } from '../../components/common/ui';
import { BusinessCard, ListingCard, ListingSkeletonGrid, toneFor } from '../../components/cards/Cards';
import Field from '../../components/forms/Field';
import Sheet from '../../components/common/Sheet';
import { IconClose, IconSearch, IconSliders } from '../../components/common/Icons';
import { CategoryArt, EmptyArt } from '../../components/illustrations/Illustrations';
import { useAsync } from '../../hooks/useAsync';
import { useDebounce } from '../../hooks/useDebounce';
import { useRecentSearches } from '../../hooks/useRecentSearches';
import { catalogApi } from '../../services/endpoints';

const METHODS = { APPOINTMENT: 'Book a slot', SERVICE_REQUEST: 'Send a request', PRODUCT_ORDER: 'Order a product' };
const SORTS = { newest: 'Newest', price_asc: 'Price: low to high', price_desc: 'Price: high to low', rating: 'Top rated' };
const pageOf = (total, page, size = 12) => ({ page, totalPages: Math.max(1, Math.ceil(total / size)) });

export default function Explore() {
  const [params, setParams] = useSearchParams();
  const get = (k) => params.get(k) || '';
  const [q, setQ] = useState(get('q')); const dq = useDebounce(q);
  const [sheet, setSheet] = useState(false); const [focus, setFocus] = useState(false);
  const [recent, addRecent, clearRecent] = useRecentSearches();
  const inputRef = useRef(null);
  const meta = useAsync(async () => { const [u, c] = await Promise.all([catalogApi.universities(), catalogApi.categories()]); return { universities: u.universities, categories: c.categories }; }, []);

  const set = (patch) => { const next = new URLSearchParams(params); Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k))); if (!('page' in patch)) next.delete('page'); setParams(next, { replace: true }); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (dq !== get('q')) set({ q: dq }); }, [dq]);
  // A search started elsewhere (header, home) changes the URL; reflect it in the box without fighting the user's own typing.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { const u = params.get('q') || ''; if (u !== dq) setQ(u); }, [params.get('q')]);

  const key = params.toString();
  const query = Object.fromEntries(params.entries());
  const results = useAsync(() => catalogApi.search({ ...query, pageSize: 12 }), [key]);
  const cats = meta.data?.categories || [];
  const cat = cats.find((c) => c.id === get('categoryId'));
  const uni = meta.data?.universities.find((u) => u.id === get('universityId'));
  const kind = get('kind') || 'all';
  const clear = () => { setQ(''); setParams({}, { replace: true }); };

  // Remember a term only once it has actually found something.
  const d = results.data; const term = get('q');
  const found = d ? ((d.listings?.total || 0) + (d.businesses?.total || 0)) : 0;
  useEffect(() => { if (term && found > 0) addRecent(term); }, [term, found, addRecent]);

  const chips = [
    get('q') && ['q', `“${get('q')}”`, () => { setQ(''); set({ q: '' }); }],
    uni && ['universityId', uni.shortName || uni.name, () => set({ universityId: '' })],
    get('type') && ['type', get('type') === 'SERVICE' ? 'Services' : 'Products', () => set({ type: '' })],
    cat && ['categoryId', cat.name, () => set({ categoryId: '', subcategoryId: '' })],
    cat && get('subcategoryId') && ['subcategoryId', cat.subcategories.find((s) => s.id === get('subcategoryId'))?.name || 'Subcategory', () => set({ subcategoryId: '' })],
    get('method') && ['method', METHODS[get('method')] || get('method'), () => set({ method: '' })],
    (get('minPrice') || get('maxPrice')) && ['price', `KES ${get('minPrice') || '0'}${get('maxPrice') ? ` – ${get('maxPrice')}` : '+'}`, () => set({ minPrice: '', maxPrice: '' })],
    get('minRating') && ['minRating', `${get('minRating')}★ & up`, () => set({ minRating: '' })],
    get('sort') && SORTS[get('sort')] && ['sort', SORTS[get('sort')], () => set({ sort: '' })],
  ].filter(Boolean);
  const filterCount = chips.filter(([k]) => !['q', 'type', 'categoryId', 'sort'].includes(k)).length;
  const submit = (e) => { e.preventDefault(); set({ q: q.trim() }); setFocus(false); inputRef.current?.blur(); };
  const pick = (term2) => { setQ(term2); set({ q: term2 }); setFocus(false); };

  return (
    <div className="container section explore-page">
      <div className="explore-top">
        <h1>Explore</h1>
        <form className="searchbox" onSubmit={submit} role="search">
          <IconSearch width={22} height={22} />
          <input ref={inputRef} type="search" value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => setFocus(true)} onBlur={() => setTimeout(() => setFocus(false), 120)}
            placeholder="Nails, laundry, hoodies…" aria-label="Search listings and businesses" autoComplete="off" />
          {q && <button type="button" className="searchbox-clear" aria-label="Clear search" onClick={() => { setQ(''); set({ q: '' }); inputRef.current?.focus(); }}><IconClose width={16} height={16} /></button>}
          {focus && !q && (recent.length > 0 || cats.length > 0) && (
            <div className="suggest" onMouseDown={(e) => e.preventDefault()}>
              {recent.length > 0 && <div><div className="suggest-head"><span>Your recent searches</span><button type="button" className="linkish" onClick={clearRecent}>Clear</button></div><div className="suggest-chips">{recent.map((r) => <button type="button" key={r} className="chip" onClick={() => pick(r)}>{r}</button>)}</div></div>}
              {cats.length > 0 && <div><div className="suggest-head"><span>Browse a category</span></div><div className="suggest-chips">{cats.slice(0, 8).map((c) => <button type="button" key={c.id} className="chip" onClick={() => { set({ categoryId: c.id, subcategoryId: '' }); setFocus(false); }}>{c.name}</button>)}</div></div>}
            </div>
          )}
        </form>
      </div>

      <div className="cat-rail" role="group" aria-label="Categories">
        <button type="button" className={`cat-pill ${!get('categoryId') ? 'active' : ''}`} aria-pressed={!get('categoryId')} onClick={() => set({ categoryId: '', subcategoryId: '' })}>All</button>
        {cats.map((c, i) => (
          <button type="button" key={c.id} className={`cat-pill ${get('categoryId') === c.id ? 'active' : ''}`} aria-pressed={get('categoryId') === c.id} style={{ '--tile': toneFor(i) }} onClick={() => set({ categoryId: get('categoryId') === c.id ? '' : c.id, subcategoryId: '' })}>
            <CategoryArt name={c.name} kind={c.kind} size={34} /><span>{c.name}</span>
          </button>
        ))}
      </div>

      <div className="toolbar">
        <div className="segmented" role="group" aria-label="Type">
          {[['', 'All'], ['SERVICE', 'Services'], ['PRODUCT', 'Products']].map(([v, l]) => <button type="button" key={v || 'all'} className={get('type') === v ? 'on' : ''} aria-pressed={get('type') === v} onClick={() => set({ type: v })}>{l}</button>)}
        </div>
        <div className="toolbar-right">
          <label className="sort-pick"><span className="sr-only">Sort by</span>
            <select value={get('sort')} onChange={(e) => set({ sort: e.target.value })} aria-label="Sort by"><option value="">Best match</option>{Object.entries(SORTS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          </label>
          <button type="button" className="btn" onClick={() => setSheet(true)}><IconSliders width={18} height={18} />Filters{filterCount > 0 && <span className="count-dot">{filterCount}</span>}</button>
        </div>
      </div>

      {chips.length > 0 && (
        <div className="active-filters" aria-label="Applied filters">
          {chips.map(([k, label, remove]) => <button type="button" key={k} className="fchip" onClick={remove} aria-label={`Remove filter: ${label}`}>{label}<IconClose width={14} height={14} /></button>)}
          <button type="button" className="linkish" onClick={clear}>Clear all</button>
        </div>
      )}

      <div className="kind-tabs" role="group" aria-label="Show">
        {[['all', 'Everything'], ['listings', 'Listings'], ['businesses', 'Businesses']].map(([v, l]) => <button key={v} type="button" className={`chip ${kind === v ? 'active' : ''}`} onClick={() => set({ kind: v === 'all' ? '' : v })} aria-pressed={kind === v}>{l}</button>)}
      </div>

      <Async state={results} skeleton={<><ListingSkeletonGrid n={8} /></>}>
        {(r) => (
          <div className={results.loading ? 'is-refreshing' : ''}>
            {r.suggestions && (
              <EmptyState art={<EmptyArt variant="search" />} title="No matches yet"
                action={<div className="stack" style={{ display: 'grid', justifyItems: 'center', gap: 14 }}>
                  {r.suggestions.categories.length > 0 && <div className="suggest-chips" style={{ justifyContent: 'center' }}>{r.suggestions.categories.map((c) => <button key={c.id} className="chip" onClick={() => { setQ(''); setParams({ categoryId: c.id }); }}>{c.name}</button>)}</div>}
                  {chips.length > 0 && <button className="btn btn-primary" onClick={clear}>Clear all filters</button>}
                </div>}>{r.suggestions.message}</EmptyState>
            )}
            {!r.suggestions && r.businesses && r.businesses.items.length > 0 && kind !== 'listings' && (
              <section className="results-block"><h2 className="results-title">Businesses {kind === 'businesses' && <span className="muted small">({r.businesses.total})</span>}</h2>
                <div className="bgrid">{r.businesses.items.map((b, i) => <BusinessCard key={b.id} business={b} tone={toneFor(i)} />)}</div></section>)}
            {r.listings && (r.listings.items.length > 0 || r.promoted.length > 0) && kind !== 'businesses' && (
              <section className="results-block"><h2 className="results-title">Listings <span className="muted small">({r.listings.total})</span></h2>
                <div className="lgrid">{[...r.promoted, ...r.listings.items].map((l) => <ListingCard key={(l.promoted ? 'p-' : '') + l.id} listing={l} />)}</div></section>)}
            {kind !== 'businesses' && <Pagination pagination={r.pagination} onPage={(p) => { set({ page: String(p) }); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />}
            {kind === 'businesses' && r.businesses && <Pagination pagination={{ ...r.pagination, ...pageOf(r.businesses.total, Number(get('page')) || 1) }} onPage={(p) => { set({ page: String(p) }); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />}
          </div>
        )}
      </Async>

      {sheet && (
        <Sheet title="Filters" onClose={() => setSheet(false)} footer={<><button type="button" className="btn btn-ghost" onClick={clear}>Clear all</button><button type="button" className="btn btn-primary" onClick={() => setSheet(false)}>Show results</button></>}>
          <Field as="select" label="Campus" value={get('universityId')} onChange={(e) => set({ universityId: e.target.value })}><option value="">All campuses</option>{meta.data?.universities.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</Field>
          <Field as="select" label="Category" value={get('categoryId')} onChange={(e) => set({ categoryId: e.target.value, subcategoryId: '' })}><option value="">All categories</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Field>
          {cat && cat.subcategories.length > 0 && <Field as="select" label="Subcategory" value={get('subcategoryId')} onChange={(e) => set({ subcategoryId: e.target.value })}><option value="">All</option>{cat.subcategories.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Field>}
          <Field as="select" label="How you’ll get it" value={get('method')} onChange={(e) => set({ method: e.target.value })}><option value="">Any way</option>{Object.entries(METHODS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Field>
          <div className="form-grid"><Field label="Min price (KES)" type="number" min="0" value={get('minPrice')} onChange={(e) => set({ minPrice: e.target.value })} /><Field label="Max price (KES)" type="number" min="0" value={get('maxPrice')} onChange={(e) => set({ maxPrice: e.target.value })} /></div>
          <Field as="select" label="Sort by" value={get('sort')} onChange={(e) => set({ sort: e.target.value })}><option value="">Best match</option>{Object.entries(SORTS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Field>
          <Field as="select" label="Minimum rating" value={get('minRating')} onChange={(e) => set({ minRating: e.target.value })}><option value="">Any</option><option value="3">3★ & up</option><option value="4">4★ & up</option><option value="4.5">4.5★ & up</option></Field>
        </Sheet>
      )}
    </div>
  );
}
