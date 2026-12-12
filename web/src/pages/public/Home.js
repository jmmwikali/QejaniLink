import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Async, Avatar, EmptyState } from '../../components/common/ui';
import { BusinessCard, BusinessSkeleton, ListingCard, ListingSkeleton, toneFor } from '../../components/cards/Cards';
import Rail from '../../components/common/Rail';
import { IconPin, IconSearch } from '../../components/common/Icons';
import { CategoryArt, CurlArrow, Doodle, EmptyArt, HeroScene, Scribble } from '../../components/illustrations/Illustrations';
import { useAsync } from '../../hooks/useAsync';
import { useCampus } from '../../hooks/useCampus';
import { catalogApi } from '../../services/endpoints';
import { useAuth } from '../../contexts/AuthContext';

const qs = (o) => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== '' && v !== undefined && v !== null)).toString();
const exploreTo = (params = {}, campus = '') => { const s = qs({ ...params, universityId: campus }); return `/explore${s ? `?${s}` : ''}`; };

/** Static shortcuts into real searches (nothing here is data; every one is just a pre-set Explore filter). */
const COLLECTIONS = [
  { key: 'slot', title: 'Book a slot', sub: 'Lock in an appointment', doodle: 'calendar', params: { method: 'APPOINTMENT' } },
  { key: 'cheap', title: 'Under KES 500', sub: 'Easy on the pocket', doodle: 'coin', params: { maxPrice: 500, sort: 'price_asc' } },
  { key: 'top', title: 'Top rated', sub: '4 stars and up', doodle: 'star', params: { minRating: 4, sort: 'rating' } },
  { key: 'fresh', title: 'Fresh this week', sub: 'Newest listings first', doodle: 'fresh', params: { sort: 'newest' } },
  { key: 'drop', title: 'Order a drop', sub: 'Pick up or get it delivered', doodle: 'drop', params: { method: 'PRODUCT_ORDER' } },
];

function Section({ title, sub, to, children, tight }) {
  return (
    <section className={`section container ${tight ? 'section-tight' : ''}`}>
      <div className="section-head">
        <div><h2>{title}</h2><Scribble className="scribble-title" />{sub && <p className="muted section-sub">{sub}</p>}</div>
        {to && <Link className="btn btn-sm" to={to}>See all</Link>}
      </div>
      {children}
    </section>
  );
}

function HomeSkeleton() {
  return (
    <div className="container" aria-hidden="true">
      <div className="cat-grid">{Array.from({ length: 8 }, (_, i) => <div key={i} className="cat-tile skeleton" style={{ minHeight: 132 }} />)}</div>
      <div className="section-head" style={{ marginTop: 40 }}><div className="skeleton" style={{ height: 30, width: 240 }} /></div>
      <Rail label="Loading">{Array.from({ length: 4 }, (_, i) => <BusinessSkeleton key={i} />)}</Rail>
      <div className="section-head" style={{ marginTop: 40 }}><div className="skeleton" style={{ height: 30, width: 200 }} /></div>
      <Rail label="Loading">{Array.from({ length: 5 }, (_, i) => <ListingSkeleton key={i} />)}</Rail>
    </div>
  );
}

export default function Home() {
  const nav = useNavigate(); const { user, loading: authLoading } = useAuth();
  const [q, setQ] = useState('');
  const [campus, setCampus] = useCampus();
  const unis = useAsync(() => catalogApi.universities(), []);
  const home = useAsync(() => catalogApi.home(campus ? { universityId: campus } : undefined), [campus], { enabled: !authLoading });
  const campusName = unis.data?.universities.find((u) => u.id === campus);
  const go = (e) => { e.preventDefault(); nav(exploreTo(q.trim() ? { q: q.trim() } : {}, campus)); };
  const sell = user ? (user.role === 'BUSINESS_OWNER' ? '/dashboard' : '/dashboard/new') : '/register';
  const ann = home.data?.announcements?.[0];

  return (
    <>
      {ann && <div className="announce"><div className="container inner"><strong>{ann.title}</strong><span>{ann.body}</span>{ann.link && <a href={ann.link}>Learn more</a>}</div></div>}

      <div className="container hero">
        <div className="hero-grid">
          <div className="hero-copy">
            <label className="campus-pick">
              <IconPin width={18} height={18} />
              <span className="campus-pick-label">Browsing</span>
              <select value={campus} onChange={(e) => setCampus(e.target.value)} aria-label="Choose your campus">
                <option value="">All campuses</option>
                {unis.data?.universities.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </label>
            <h1>Who’s got you covered on campus?</h1>
            <p className="lead">Braiders, laundry pickups, phone fixes, thrift drops and more, all run by people around your campus.</p>
            <form className="hero-search" onSubmit={go} role="search">
              <IconSearch width={22} height={22} />
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Try “nails”, “laundry” or “sneakers”" aria-label="Search QejaniLink" />
              <button className="btn btn-primary">Search</button>
            </form>
            <div className="hero-chips" aria-label="Popular categories">
              {home.data?.categories.slice(0, 5).map((c) => <Link key={c.id} to={exploreTo({ categoryId: c.id }, campus)} className="chip">{c.name}</Link>)}
              {!home.data && <><Link to={exploreTo({ type: 'SERVICE' }, campus)} className="chip">Services</Link><Link to={exploreTo({ type: 'PRODUCT' }, campus)} className="chip">Products</Link></>}
            </div>
          </div>
          <div className="hero-art"><HeroScene className="scene-full" /><HeroScene compact className="scene-compact" /></div>
        </div>
      </div>

      <Async state={home} skeleton={<HomeSkeleton />}>
        {(d) => {
          const nothing = !d.featuredBusinesses.length && !d.services.length && !d.products.length && !d.recentListings.length;
          if (nothing) {
            return (
              <section className="section container">
                <EmptyState art={<EmptyArt variant="box" />} title={campusName ? `Nothing at ${campusName.shortName || campusName.name} yet` : 'No businesses yet'}
                  action={<div className="row" style={{ justifyContent: 'center' }}>{campus && <button className="btn" onClick={() => setCampus('')}>Browse all campuses</button>}<Link className="btn btn-primary" to={sell}>Be the first to sell</Link></div>}>
                  New campus businesses are joining all the time.
                </EmptyState>
              </section>
            );
          }
          const near = campusName ? `Around ${campusName.shortName || campusName.name}` : null;
          return (
            <>
              {d.categories.length > 0 && (
                <section className="section container section-tight" aria-label="Categories">
                  <div className="section-head"><div><h2>Find what you need</h2><Scribble className="scribble-title" /></div></div>
                  <div className="cat-grid">
                    {d.categories.map((c, i) => (
                      <Link key={c.id} to={exploreTo({ categoryId: c.id }, campus)} className="cat-tile" style={{ '--tile': toneFor(i), '--tilt': `${i % 2 ? 1 : -1}deg` }}>
                        <CategoryArt name={c.name} kind={c.kind} size={78} />
                        <span className="cat-name">{c.name}</span>
                        <span className="cat-kind">{c.kind === 'SERVICE' ? 'Services' : c.kind === 'PRODUCT' ? 'Products' : 'Services & products'}</span>
                      </Link>
                    ))}
                    <Link to={exploreTo({}, campus)} className="cat-tile cat-all"><span className="cat-name">See every category</span><span className="hand">there’s more</span><CurlArrow /></Link>
                  </div>
                </section>
              )}

              <section className="section container section-tight" aria-label="Shortcuts">
                <div className="collections">
                  {COLLECTIONS.map((c, i) => (
                    <Link key={c.key} to={exploreTo(c.params, campus)} className="collection" style={{ '--tile': toneFor(i + 1) }}>
                      <span className="collection-text"><strong>{c.title}</strong><small>{c.sub}</small></span>
                      <Doodle name={c.doodle} size={52} />
                    </Link>
                  ))}
                </div>
              </section>

              {d.featuredBusinesses.length > 0 && (
                <Section title="Comrades are making moves." sub={near || 'Discover businesses worth checking out.'} to={exploreTo({ kind: 'businesses' }, campus)}>
                  <Rail label="Featured businesses">{d.featuredBusinesses.map((b, i) => <BusinessCard key={b.id} business={b} variant="rail" tone={toneFor(i)} />)}</Rail>
                </Section>
              )}
              {d.promotedListings.length > 0 && (
                <Section title="Promoted picks" sub="Paid placements from campus businesses.">
                  <Rail label="Promoted listings">{d.promotedListings.map((l) => <ListingCard key={l.id} listing={l} variant="rail" />)}</Rail>
                </Section>
              )}
              {d.services.length > 0 && (
                <Section title="Services on campus" sub="Book a slot or send a request." to={exploreTo({ type: 'SERVICE' }, campus)}>
                  <Rail label="Services">{d.services.map((l) => <ListingCard key={l.id} listing={l} variant="rail" />)}</Rail>
                </Section>
              )}
              {d.products.length > 0 && (
                <Section title="Products to shop" sub="Thrift, snacks, accessories and more." to={exploreTo({ type: 'PRODUCT' }, campus)}>
                  <Rail label="Products">{d.products.map((l) => <ListingCard key={l.id} listing={l} variant="rail" />)}</Rail>
                </Section>
              )}
              {d.recentBusinesses.length > 0 && (
                <Section title="New on campus" sub="Say hi to the newest businesses." to={exploreTo({ kind: 'businesses', sort: 'newest' }, campus)} tight>
                  <div className="newcomers">{d.recentBusinesses.map((b) => (
                    <Link key={b.id} to={`/b/${b.slug}`} className="newcomer"><Avatar src={b.profileImageUrl} name={b.name} /><span className="newcomer-name">{b.name}</span><span className="small muted">{b.categoryName}</span></Link>
                  ))}</div>
                </Section>
              )}
              {d.recentListings.length > 0 && (
                <Section title="Just added" to={exploreTo({ sort: 'newest' }, campus)}>
                  <Rail label="Newest listings">{d.recentListings.map((l) => <ListingCard key={l.id} listing={l} variant="rail" />)}</Rail>
                </Section>
              )}
            </>
          );
        }}
      </Async>

      <section className="section container">
        <div className="sell-band">
          <div><h2>Run something on campus?</h2><p>List your service or products for free and get requests, bookings and orders in one place.</p></div>
          <Link className="btn btn-dark" to={sell}>Start selling</Link>
          <Doodle name="drop" size={84} className="sell-doodle" />
        </div>
      </section>
    </>
  );
}
