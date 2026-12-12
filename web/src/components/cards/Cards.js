import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Avatar, Skeleton } from '../common/ui';
import { SaveHeart } from '../common/SaveButton';
import { IconBag, IconCalendar, IconChat, IconCheck, IconPin, IconStarFill } from '../common/Icons';
import { CategoryArt } from '../illustrations/Illustrations';
import { promoApi } from '../../services/endpoints';
import { TYPE_LABEL } from '../../utils/format';

const TONES = ['var(--color-accent)', 'var(--color-action-soft)', 'var(--color-white)', 'var(--color-accent-soft)', 'var(--color-surface-2)'];
export const toneFor = (i = 0) => TONES[i % TONES.length];
const METHOD_ICON = { APPOINTMENT: IconCalendar, SERVICE_REQUEST: IconChat, PRODUCT_ORDER: IconBag };
const METHOD_TEXT = { APPOINTMENT: 'Book a slot', SERVICE_REQUEST: 'Send a request', PRODUCT_ORDER: TYPE_LABEL.PRODUCT_ORDER };

/** Real photo when there is one; otherwise the category illustration on a brand-colour block (never a grey box). */
export function CardImage({ src, label, category, kind, tone }) {
  const [bad, setBad] = useState(false);
  useEffect(() => setBad(false), [src]);
  if (!src || bad) return <div className="card-art" style={{ background: tone || toneFor(String(category || label || '').length) }} role="img" aria-label={label || category || ''}><CategoryArt name={category} kind={kind} size={96} /></div>;
  return <img src={src} alt="" loading="lazy" decoding="async" onError={() => setBad(true)} />;
}

export function Rating({ value, count }) {
  if (!count) return <span className="rating rating-new">New</span>;
  return <span className="rating" aria-label={`${Number(value).toFixed(1)} out of 5 stars from ${count} ratings`}><IconStarFill width={14} height={14} aria-hidden="true" />{Number(value).toFixed(1)}<span className="rating-count">({count})</span></span>;
}
export const VerifiedMark = () => <span className="verified-mark" title="Verified business"><IconCheck width={11} height={11} strokeWidth={3.4} /><span className="sr-only">Verified business</span></span>;

export function ListingCard({ listing, variant }) {
  const l = listing;
  const onClick = () => { if (l.promotionId) promoApi.click(l.promotionId).catch(() => {}); };
  const Method = METHOD_ICON[l.interactionMethod];
  return (
    <article className={`lcard ${variant === 'rail' ? 'lcard-rail' : ''}`}>
      <Link to={`/listings/${l.id}`} className="lcard-link" onClick={onClick}>
        <div className="lcard-media">
          <CardImage src={l.image} label={l.title} category={l.categoryName} kind={l.listingType} />
          {l.promoted ? <span className="tag tag-promoted">{l.promotedLabel || 'Promoted'}</span> : <span className="tag">{l.listingType === 'SERVICE' ? 'Service' : 'Product'}</span>}
          <span className="price-sticker">{l.priceLabel}</span>
        </div>
        <div className="lcard-body">
          <h3 className="lcard-title">{l.title}</h3>
          <div className="lcard-biz"><span className="lcard-biz-name">{l.business.name}</span>{l.business.verified && <VerifiedMark />}</div>
          <div className="lcard-meta"><Rating value={l.business.ratingAvg} count={l.business.ratingCount} />{Method && <span className="method"><Method width={14} height={14} />{METHOD_TEXT[l.interactionMethod]}</span>}</div>
        </div>
      </Link>
      <SaveHeart kind="listing" id={l.id} label={l.title} />
    </article>
  );
}

export function BusinessCard({ business, variant, tone }) {
  const b = business;
  const onClick = () => { if (b.promotionId) promoApi.click(b.promotionId).catch(() => {}); };
  return (
    <article className={`bcard ${variant === 'rail' ? 'bcard-rail' : ''}`}>
      <Link to={`/b/${b.slug}`} className="bcard-link" onClick={onClick}>
        <div className="bcard-cover">
          <CardImage src={b.coverImageUrl} label={b.name} category={b.categoryName} tone={tone} />
          {b.promoted && <span className="tag tag-promoted">{b.promotedLabel || 'Promoted'}</span>}
        </div>
        <div className="bcard-body">
          <Avatar src={b.profileImageUrl} name={b.name} />
          <div className="bcard-text">
            <div className="bcard-name"><strong>{b.name}</strong>{b.verificationStatus === 'VERIFIED' && <VerifiedMark />}</div>
            <div className="bcard-sub">{b.categoryName}{b.locationText && <><span aria-hidden="true"> · </span><IconPin width={13} height={13} />{b.locationText}</>}</div>
            <Rating value={b.ratingAvg} count={b.ratingCount} />
          </div>
        </div>
      </Link>
      <SaveHeart kind="business" id={b.id} label={b.name} />
    </article>
  );
}

/** Skeletons that match the real card silhouettes, so the page doesn't jump when data lands. */
export const ListingSkeleton = () => <div className="lcard lcard-skel" aria-hidden="true"><Skeleton h={160} style={{ borderRadius: 0 }} /><div className="lcard-body"><Skeleton h={18} w="80%" /><Skeleton h={14} w="55%" /><Skeleton h={14} w="70%" /></div></div>;
export const BusinessSkeleton = () => <div className="bcard bcard-skel" aria-hidden="true"><Skeleton h={96} style={{ borderRadius: 0 }} /><div className="bcard-body"><Skeleton h={48} w={48} /><div style={{ flex: 1 }}><Skeleton h={16} w="70%" style={{ marginBottom: 8 }} /><Skeleton h={12} w="50%" /></div></div></div>;
export const ListingSkeletonGrid = ({ n = 8 }) => <div className="lgrid">{Array.from({ length: n }, (_, i) => <ListingSkeleton key={i} />)}</div>;
