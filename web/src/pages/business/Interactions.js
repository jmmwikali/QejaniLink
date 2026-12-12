import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Async, EmptyState, Pagination, StatusBadge, Tabs } from '../../components/common/ui';
import InteractionView from '../../components/interactions/InteractionView';
import { useBusiness } from '../../contexts/BusinessContext';
import { useAsync } from '../../hooks/useAsync';
import { interactionApi } from '../../services/endpoints';
import { TYPE_PLURAL, formatDateTime, formatMoney, timeAgo } from '../../utils/format';
import { typeFor } from './BusinessShell';

const FILTERS = {
  APPOINTMENT: [['', 'All'], ['PENDING_RESPONSE', 'Pending'], ['TIME_PROPOSED', 'Proposed'], ['CONFIRMED', 'Confirmed'], ['COMPLETED', 'Completed'], ['DECLINED', 'Declined'], ['CANCELLED', 'Cancelled']],
  SERVICE_REQUEST: [['', 'All'], ['PENDING_RESPONSE', 'Pending'], ['ACCEPTED_ARRANGEMENTS_PENDING', 'Accepted'], ['CONFIRMED', 'Confirmed'], ['COMPLETED', 'Completed'], ['DECLINED', 'Declined'], ['CANCELLED', 'Cancelled']],
  PRODUCT_ORDER: [['', 'All'], ['PENDING_RESPONSE', 'Pending'], ['ACCEPTED', 'Accepted'], ['READY_FOR_PICKUP', 'Ready'], ['DISPATCHED', 'Dispatched'], ['COMPLETED', 'Completed'], ['DECLINED', 'Declined'], ['CANCELLED', 'Cancelled']],
};
export function InteractionList() {
  const { section } = useParams(); const type = typeFor(section); const { business } = useBusiness();
  const [status, setStatus] = useState(''); const [page, setPage] = useState(1);
  const state = useAsync(() => interactionApi.forBusiness(business.id, { type, status, page }), [business.id, type, status, page]);
  if (!type) return <EmptyState title="Section not found" />;
  return (
    <div>
      <h1 style={{ fontSize: '2rem' }}>{TYPE_PLURAL[type]}</h1>
      <Tabs label="Status filter" value={status} onChange={(v) => { setStatus(v); setPage(1); }} tabs={FILTERS[type].map(([value, label]) => ({ value, label }))} />
      <Async state={state} empty={(d) => !d.interactions.length && <EmptyState glyph="📭" title={status ? 'Nothing with this status' : `No ${TYPE_PLURAL[type].toLowerCase()} yet`}>New ones appear here and you’ll be notified.</EmptyState>}>
        {(d) => (<>{d.interactions.map((i) => (
          <Link key={i.id} to={`/dashboard/interactions/${i.id}`} className="card activity-item">
            <div className="grow"><strong>{i.listingTitle}</strong><div className="small muted">{i.customerName}{i.startsAt ? ` · ${formatDateTime(i.startsAt)}` : ''} · {timeAgo(i.createdAt)}</div></div>
            {i.estimatedTotal !== null && <span className="price small">{formatMoney(i.estimatedTotal)}</span>}<StatusBadge status={i.status} />
          </Link>))}<Pagination pagination={d.pagination} onPage={setPage} /></>)}
      </Async>
    </div>
  );
}
export function BusinessInteractionDetail() {
  const { id } = useParams(); const { reload } = useBusiness();
  const state = useAsync(() => interactionApi.get(id), [id]);
  return (
    <div><Link to="/dashboard" className="small">← Overview</Link>
      <Async state={state}>{(d) => <InteractionView interaction={d.interaction} onChange={(interaction) => { state.setData({ interaction }); reload(); }} />}</Async></div>
  );
}
