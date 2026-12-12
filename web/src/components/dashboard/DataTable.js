import React from 'react';
import { Async, EmptyState, Pagination } from '../common/ui';

/** columns: [{ key, label, render?(row) }]. `state` is a useAsync result whose data has { items, pagination }. */
export default function DataTable({ state, columns, onPage, empty = 'Nothing here yet', rowKey = 'id' }) {
  return (
    <Async state={state} empty={(d) => !d.items.length && <EmptyState glyph="📋" title={empty} />}>
      {(d) => (<>
        <div className="table-wrap"><table className="table"><thead><tr>{columns.map((c) => <th key={c.key} scope="col">{c.label}</th>)}</tr></thead>
          <tbody>{d.items.map((row) => <tr key={row[rowKey]}>{columns.map((c) => <td key={c.key}>{c.render ? c.render(row) : row[c.key]}</td>)}</tr>)}</tbody></table></div>
        {onPage && <Pagination pagination={d.pagination} onPage={onPage} />}
      </>)}
    </Async>
  );
}
