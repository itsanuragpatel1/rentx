import { AlertTriangle, ArrowDownToLine, ArrowRight, BadgeCheck, ClipboardCheck, FileText, Gavel, HeartHandshake, LifeBuoy, ListChecks, ShieldCheck, Users, XCircle } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import api, { getErrorMessage } from '../api.js';
import Loading from '../components/Loading.jsx';

const money = (value) => `$${Number(value || 0).toLocaleString()}`;
const date = (value) => new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

export default function AdminPage({ setNotice }) {
  const [tab, setTab] = useState('overview');
  const [data, setData] = useState({ metrics: {}, listings: [], applicants: [], disputes: [], recovery: [], tickets: [] });
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState({});
  const load = useCallback(async () => {
    try {
      const [metrics, listings, kyc, disputes, recovery, tickets] = await Promise.all([
        api.get('/admin/metrics'), api.get('/admin/listings'), api.get('/admin/kyc'), api.get('/admin/disputes'), api.get('/admin/recovery'), api.get('/admin/support')
      ]);
      setData({ metrics: metrics.data.metrics, listings: listings.data.listings, applicants: kyc.data.applicants, disputes: disputes.data.disputes, recovery: recovery.data.bookings, tickets: tickets.data.tickets });
    } catch (error) { setNotice({ type: 'error', message: getErrorMessage(error) }); }
    finally { setLoading(false); }
  }, [setNotice]);
  useEffect(() => { load(); }, [load]);

  const act = async (key, action, success) => {
    setWorking((current) => ({ ...current, [key]: true }));
    try { await action(); setNotice({ type: 'success', message: success }); await load(); }
    catch (error) { setNotice({ type: 'error', message: getErrorMessage(error) }); }
    finally { setWorking((current) => ({ ...current, [key]: false })); }
  };
  const downloadReport = async (booking) => {
    try {
      const { data: file } = await api.get(`/bookings/${booking._id}/recovery-report.pdf`, { responseType: 'blob' });
      const url = URL.createObjectURL(file);
      const anchor = document.createElement('a');
      anchor.href = url; anchor.download = `rental-incident-${booking._id}.pdf`; anchor.click(); URL.revokeObjectURL(url);
    } catch (error) { setNotice({ type: 'error', message: getErrorMessage(error) }); }
  };
  if (loading) return <Loading label="Loading the operations desk…" />;
  const metrics = data.metrics;
  const tabs = [
    ['overview', 'Overview', <ClipboardCheck size={16} />],
    ['listings', `Listings · ${metrics.pendingListings || 0}`, <ListChecks size={16} />],
    ['identity', `Identity · ${data.applicants.length}`, <ShieldCheck size={16} />],
    ['disputes', `Disputes · ${data.disputes.length}`, <Gavel size={16} />],
    ['recovery', `Recovery · ${data.recovery.filter((item) => item.recoveryCase?.status === 'open').length}`, <AlertTriangle size={16} />],
    ['support', `Support · ${data.tickets.length}`, <LifeBuoy size={16} />]
  ];

  return <main className="admin-page">
    <div className="admin-hero"><div><span className="eyebrow"><span className="eyebrow-dot" /> THE PEOPLE BEHIND THE MARKETPLACE</span><h1>Operations<br /><em>desk.</em></h1><p>Keep this little neighborhood thoughtful, safe, and running smoothly.</p></div><div className="admin-hero-badge"><ShieldCheck size={23} /><span>ADMIN<br />CONSOLE</span></div></div>
    <div className="admin-layout">
      <aside className="admin-sidebar"><div className="admin-sidebar-title">MARKETPLACE CARE</div>{tabs.map(([key, label, icon]) => <button key={key} className={tab === key ? 'admin-nav-item selected' : 'admin-nav-item'} onClick={() => setTab(key)}>{icon}{label}</button>)}<div className="admin-sidebar-note"><BadgeCheck size={16} /><p>Every review makes a more trusting marketplace.</p></div></aside>
      <section className="admin-content">
        {tab === 'overview' && <><div className="section-heading dashboard-section-heading"><div><span className="eyebrow muted-eyebrow">DATABASE-DERIVED SNAPSHOT</span><h2>The neighborhood, at a glance.</h2><p>Live totals from the marketplace database. Payments are simulated.</p></div></div><div className="admin-metrics">
          <Metric label="Community members" value={metrics.users} icon={<Users size={18} />} />
          <Metric label="Live listings" value={metrics.listings} icon={<ListChecks size={18} />} />
          <Metric label="Rental journeys" value={metrics.bookings} icon={<HeartHandshake size={18} />} />
          <Metric label="Simulated payments" value={money(metrics.simulatedPaymentVolume)} icon={<ArrowDownToLine size={18} />} />
        </div><div className="admin-queue-grid">
          <QueueCard title="Listing reviews" value={metrics.pendingListings} text="Good things awaiting a closer look." icon={<ListChecks size={18} />} onClick={() => setTab('listings')} />
          <QueueCard title="Private identity checks" value={data.applicants.length} text="Documents visible to admins only." icon={<ShieldCheck size={18} />} onClick={() => setTab('identity')} />
          <QueueCard title="Open disputes" value={metrics.openDisputes} text="Cases waiting for a fair resolution." icon={<Gavel size={18} />} onClick={() => setTab('disputes')} />
          <QueueCard title="Recovery cases" value={metrics.openRecovery} text="Overdue returns that need attention." icon={<AlertTriangle size={18} />} onClick={() => setTab('recovery')} />
        </div></>}
        {tab === 'listings' && <><AdminHeading eyebrow="THE MARKETPLACE" title="Listing reviews." text="A thoughtful look before each item goes live." />{data.listings.length ? <div className="admin-review-list">{data.listings.map((item) => <article className="admin-review-card" key={item._id}><img src={item.images?.[0]?.url || 'https://images.unsplash.com/photo-1581235720704-06d3acfcb36f?auto=format&fit=crop&w=400&q=70'} alt="" /><div className="admin-review-info"><span className="eyebrow muted-eyebrow">{item.category} · {item.location?.city}</span><h3>{item.title}</h3><p>{item.description}</p><small>By {item.owner?.name} · {date(item.createdAt)} · {money(item.pricePerDay)}/day · {money(item.deposit)} deposit</small></div><div className="admin-review-actions"><button disabled={working[item._id]} className="button button-primary button-small" onClick={() => act(item._id, () => api.patch(`/admin/listings/${item._id}`, { action: 'approve' }), 'Listing approved and live.')}>Approve</button><button disabled={working[item._id]} className="button button-quiet button-small" onClick={() => { const note = window.prompt('What should the owner change?'); if (note !== null) act(item._id, () => api.patch(`/admin/listings/${item._id}`, { action: 'reject', note }), 'Listing returned to its owner.'); }}>Request changes</button></div></article>)}</div> : <EmptyQueue title="No listings waiting." text="New submissions will appear here." />}</>}
        {tab === 'identity' && <><AdminHeading eyebrow="PRIVATE REVIEW QUEUE" title="Identity checks." text="Uploaded documents are accessible only to authorized admins. Handle them with care." />{data.applicants.length ? <div className="kyc-admin-list">{data.applicants.map((person) => <article key={person.id} className="kyc-admin-card"><div className="kyc-admin-person"><span className="avatar">{person.name?.slice(0, 1)}</span><div><strong>{person.name}</strong><small>{person.email} · {date(person.submittedAt)}</small></div></div><a href={person.documentUrl} target="_blank" rel="noreferrer" className="button button-quiet button-small"><FileText size={14} /> Review private document</a><div className="admin-review-actions"><button disabled={working[person.id]} className="button button-primary button-small" onClick={() => act(person.id, () => api.patch(`/admin/kyc/${person.id}`, { action: 'approve' }), 'Identity check approved.')}>Approve</button><button disabled={working[person.id]} className="button button-quiet button-small" onClick={() => { const note = window.prompt('What should the member correct?'); if (note !== null) act(person.id, () => api.patch(`/admin/kyc/${person.id}`, { action: 'reject', note }), 'Identity check returned to member.'); }}>Needs changes</button></div></article>)}</div> : <EmptyQueue title="No identity checks waiting." text="New private submissions will appear here." />}</>}
        {tab === 'disputes' && <><AdminHeading eyebrow="FAIRNESS, FIRST" title="Dispute desk." text="Review both sides and settle deposits with a clear, documented decision." />{data.disputes.length ? <div className="admin-review-list">{data.disputes.map((dispute) => <article key={dispute._id} className="case-card"><div className="case-card-top"><span className="status-pill status-disputed">{dispute.status}</span><small>{date(dispute.createdAt)} · {dispute.booking?.listing?.title}</small></div><h3>{dispute.reason}</h3><p>Renter: {dispute.booking?.renter?.name} · Owner: {dispute.booking?.owner?.name}</p><small>Opened by {dispute.openedBy?.name} · Deposit {money(dispute.booking?.payment?.depositAmount)}</small><div className="case-evidence">{[['Pickup', dispute.booking?.pickupEvidence?.urls], ['Return', dispute.booking?.returnEvidence?.urls], ['Dispute', dispute.evidenceUrls]].map(([label, urls]) => urls?.map((url, index) => <a href={url} target="_blank" rel="noreferrer" key={`${label}-${index}`}><FileText size={13} /> {label} evidence {index + 1}</a>))}</div><div className="admin-review-actions"><button disabled={working[dispute._id]} className="button button-dark button-small" onClick={() => { const resolution = window.prompt('Resolution note (at least 20 characters):'); if (!resolution) return; const raw = window.prompt(`Amount to release to the owner (max ${dispute.booking?.payment?.depositAmount}):`, '0'); if (raw === null) return; act(dispute._id, () => api.patch(`/admin/disputes/${dispute._id}`, { resolution, depositToOwner: Number(raw) }), 'Dispute resolved and deposit settled.'); }}>Resolve case <ArrowRight size={14} /></button></div></article>)}</div> : <EmptyQueue title="No open disputes." text="Disputes requiring a decision will appear here." />}</>}
        {tab === 'recovery' && <><AdminHeading eyebrow="OVERDUE RETURNS" title="Recovery cases." text="Monitor late returns, verified handoffs, and downloadable incident reports." />{data.recovery.length ? <div className="admin-review-list">{data.recovery.map((booking) => <article className="case-card recovery-case" key={booking._id}><div className="case-card-top"><span className={`status-pill status-${booking.recoveryCase?.status || 'open'}`}>{booking.recoveryCase?.status || 'open'}</span><small>Opened {date(booking.recoveryCase?.openedAt)}</small></div><h3>{booking.listing?.title || 'Rental item'} · {booking.renter?.name}</h3><p>Owner: {booking.owner?.name} · Scheduled return {date(booking.endAt)}{booking.actualReturnedAt ? ` · Returned ${date(booking.actualReturnedAt)}` : ''}</p><button className="button button-quiet button-small" onClick={() => downloadReport(booking)}><ArrowDownToLine size={14} /> Download incident PDF</button></article>)}</div> : <EmptyQueue title="No recovery cases." text="Overdue active rentals will show here with incident reports." />}</>}
        {tab === 'support' && <><AdminHeading eyebrow="NEIGHBORHOOD HELP DESK" title="Support queue." text="Give members a clear, considered answer." />{data.tickets.length ? <div className="admin-review-list">{data.tickets.map((ticket) => <article className="case-card support-admin-card" key={ticket._id}><div className="case-card-top"><span className={`status-pill status-${ticket.status}`}>{ticket.status.replace('_', ' ')}</span><small>{date(ticket.createdAt)} · {ticket.user?.name} ({ticket.user?.email})</small></div><h3>{ticket.subject}</h3><p>{ticket.message}</p><button className="button button-dark button-small" onClick={() => { const response = window.prompt('Write a response for the member:'); if (response) act(ticket._id, () => api.patch(`/admin/support/${ticket._id}`, { response, status: 'resolved' }), 'Support ticket resolved and member notified.'); }}>Reply & resolve <ArrowRight size={14} /></button></article>)}</div> : <EmptyQueue title="All caught up." text="New member requests will show here." />}</>}
      </section>
    </div>
  </main>;
}

function Metric({ label, value, icon }) {
  return <article className="admin-metric-card"><span className="admin-metric-icon">{icon}</span><span className="eyebrow muted-eyebrow">{label}</span><strong>{value ?? 0}</strong><small>Current marketplace total</small></article>;
}
function QueueCard({ title, value, text, icon, onClick }) {
  return <button className="queue-card" onClick={onClick}><span className="queue-icon">{icon}</span><span className="queue-value">{value ?? 0}</span><strong>{title}</strong><small>{text}</small><ArrowRight size={15} /></button>;
}
function AdminHeading({ eyebrow, title, text }) {
  return <div className="section-heading dashboard-section-heading"><div><span className="eyebrow muted-eyebrow">{eyebrow}</span><h2>{title}</h2><p>{text}</p></div></div>;
}
function EmptyQueue({ title, text }) {
  return <div className="empty-listings"><div className="empty-icon"><XCircle size={20} /></div><h3>{title}</h3><p>{text}</p></div>;
}
