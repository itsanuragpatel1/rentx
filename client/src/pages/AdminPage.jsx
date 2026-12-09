import { AlertTriangle, ArrowDownToLine, ArrowLeft, ArrowRight, BadgeCheck, ClipboardCheck, FileText, Gavel, HeartHandshake, LifeBuoy, ListChecks, LockKeyhole, LogOut, MapPin, ShieldCheck, Truck, Users, XCircle } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminApi, getErrorMessage } from '../api.js';
import Loading from '../components/Loading.jsx';
import { money } from '../format.js';

const date = (value) => new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const emptyData = { metrics: {}, listings: [], applicants: [], disputes: [], recovery: [], deliveries: [], tickets: [] };
const trackingStatuses = [
  ['pending_dispatch', 'Pending dispatch'],
  ['pickup_scheduled', 'Pickup scheduled'],
  ['out_for_delivery', 'Out for delivery'],
  ['delivered', 'Delivered'],
  ['return_pickup_scheduled', 'Return pickup scheduled'],
  ['returned', 'Returned']
];

export default function AdminPage({ setNotice }) {
  const [adminUser, setAdminUser] = useState(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('rental_admin_user') || 'null');
      return stored?.roles?.includes('admin') ? stored : null;
    } catch { return null; }
  });
  const [authChecking, setAuthChecking] = useState(Boolean(localStorage.getItem('rental_admin_token')));
  const [tab, setTab] = useState('overview');
  const [data, setData] = useState(emptyData);
  const [loading, setLoading] = useState(false);
  const [working, setWorking] = useState({});
  const [trackingDrafts, setTrackingDrafts] = useState({});

  const clearAdminSession = useCallback((message) => {
    localStorage.removeItem('rental_admin_token');
    localStorage.removeItem('rental_admin_user');
    setAdminUser(null);
    setData(emptyData);
    setTab('overview');
    if (message) setNotice({ type: 'info', message });
  }, [setNotice]);

  useEffect(() => {
    const onUnauthorized = () => clearAdminSession('Admin session expired. Please sign in again.');
    window.addEventListener('rental:admin-unauthorized', onUnauthorized);
    return () => window.removeEventListener('rental:admin-unauthorized', onUnauthorized);
  }, [clearAdminSession]);

  useEffect(() => {
    if (!localStorage.getItem('rental_admin_token')) { setAuthChecking(false); return; }
    adminApi.get('/auth/me').then(({ data: me }) => {
      if (!me.user?.roles?.includes('admin')) throw new Error('Administrator privileges required.');
      localStorage.setItem('rental_admin_user', JSON.stringify(me.user));
      setAdminUser(me.user);
    }).catch(() => {
      localStorage.removeItem('rental_admin_token');
      localStorage.removeItem('rental_admin_user');
      setAdminUser(null);
    }).finally(() => setAuthChecking(false));
  }, []);

  const load = useCallback(async () => {
    if (!adminUser) return;
    setLoading(true);
    try {
      const [metrics, listings, kyc, disputes, recovery, deliveries, tickets] = await Promise.all([
        adminApi.get('/admin/metrics'),
        adminApi.get('/admin/listings'),
        adminApi.get('/admin/kyc'),
        adminApi.get('/admin/disputes'),
        adminApi.get('/admin/recovery'),
        adminApi.get('/admin/deliveries'),
        adminApi.get('/admin/support')
      ]);
      const deliveryRows = deliveries.data.bookings || [];
      setData({
        metrics: metrics.data.metrics,
        listings: listings.data.listings,
        applicants: kyc.data.applicants,
        disputes: disputes.data.disputes,
        recovery: recovery.data.bookings,
        deliveries: deliveryRows,
        tickets: tickets.data.tickets
      });
      setTrackingDrafts(Object.fromEntries(deliveryRows.map((booking) => [
        booking._id,
        {
          trackingStatus: booking.fulfillment?.trackingStatus === 'not_required' ? 'pending_dispatch' : (booking.fulfillment?.trackingStatus || 'pending_dispatch'),
          courierName: booking.fulfillment?.courierName || '',
          trackingCode: booking.fulfillment?.trackingCode || '',
          trackingNote: booking.fulfillment?.trackingNote || ''
        }
      ])));
    } catch (error) { setNotice({ type: 'error', message: getErrorMessage(error) }); }
    finally { setLoading(false); }
  }, [adminUser, setNotice]);

  useEffect(() => {
    if (adminUser) load();
  }, [adminUser, load]);

  const act = async (key, action, success) => {
    setWorking((current) => ({ ...current, [key]: true }));
    try { await action(); setNotice({ type: 'success', message: success }); await load(); }
    catch (error) { setNotice({ type: 'error', message: getErrorMessage(error) }); }
    finally { setWorking((current) => ({ ...current, [key]: false })); }
  };

  const downloadReport = async (booking) => {
    try {
      const { data: file } = await adminApi.get(`/bookings/${booking._id}/recovery-report.pdf`, { responseType: 'blob' });
      const url = URL.createObjectURL(file);
      const anchor = document.createElement('a');
      anchor.href = url; anchor.download = `rental-incident-${booking._id}.pdf`; anchor.click(); URL.revokeObjectURL(url);
    } catch (error) { setNotice({ type: 'error', message: getErrorMessage(error) }); }
  };

  if (authChecking) return <Loading label="Verifying administrator session…" />;

  if (!adminUser) {
    return (
      <AdminLoginView
        onSuccess={(token, user) => {
          localStorage.setItem('rental_admin_token', token);
          localStorage.setItem('rental_admin_user', JSON.stringify(user));
          setAdminUser(user);
          setNotice({ type: 'success', message: 'Signed in to RentX Admin Console.' });
        }}
      />
    );
  }

  if (loading && !data.metrics.users && data.metrics.users !== 0) {
    return <Loading label="Loading the operations desk…" />;
  }

  const metrics = data.metrics;
  const tabs = [
    ['overview', 'Overview', <ClipboardCheck size={16} />],
    ['listings', `Listings · ${metrics.pendingListings || 0}`, <ListChecks size={16} />],
    ['identity', `Identity · ${data.applicants.length}`, <ShieldCheck size={16} />],
    ['deliveries', `Deliveries · ${data.deliveries.length}`, <Truck size={16} />],
    ['disputes', `Disputes · ${data.disputes.length}`, <Gavel size={16} />],
    ['recovery', `Recovery · ${data.recovery.filter((item) => item.recoveryCase?.status === 'open').length}`, <AlertTriangle size={16} />],
    ['support', `Support · ${data.tickets.length}`, <LifeBuoy size={16} />]
  ];

  return (
    <div className="admin-shell">
      <header className="admin-topbar">
        <div className="admin-topbar-inner">
          <div className="admin-topbar-brand">
            <span className="brand-mark">R</span>
            <div>
              <strong>RentX</strong>
              <span className="admin-console-pill">Admin Console</span>
            </div>
          </div>
          <div className="admin-topbar-actions">
            <div className="admin-user-chip">
              <span className="avatar">{adminUser.name?.slice(0, 1).toUpperCase() || 'A'}</span>
              <div>
                <strong>{adminUser.name}</strong>
                <small>{adminUser.email}</small>
              </div>
            </div>
            <button
              type="button"
              className="button button-quiet button-small"
              onClick={() => clearAdminSession('Signed out of Admin Console.')}
            >
              <LogOut size={15} /> Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="admin-page">
        <div className="admin-hero">
          <div>
            <span className="eyebrow"><span className="eyebrow-dot" /> OPERATIONS CONTROL</span>
            <h1>Operations<br /><em>desk.</em></h1>
            <p>Review listings, verify member identities, settle disputes, and manage marketplace safety.</p>
          </div>
          <div className="admin-hero-badge"><ShieldCheck size={23} /><span>ADMIN<br />CONSOLE</span></div>
        </div>

        <div className="admin-layout">
          <aside className="admin-sidebar">
            <div className="admin-sidebar-title">ADMIN WORKSPACE</div>
            {tabs.map(([key, label, icon]) => (
              <button key={key} className={tab === key ? 'admin-nav-item selected' : 'admin-nav-item'} onClick={() => setTab(key)}>
                {icon}{label}
              </button>
            ))}
            <div className="admin-sidebar-note">
              <BadgeCheck size={16} />
              <p>Protected admin workspace. Actions are logged to the database.</p>
            </div>
          </aside>

          <section className="admin-content">
            {tab === 'overview' && (
              <>
                <div className="section-heading dashboard-section-heading">
                  <div>
                    <span className="eyebrow muted-eyebrow">DATABASE-DERIVED SNAPSHOT</span>
                    <h2>Marketplace overview.</h2>
                    <p>Live totals from the marketplace database. Payments are simulated in INR.</p>
                  </div>
                </div>
                <div className="admin-metrics">
                  <Metric label="Community members" value={metrics.users} icon={<Users size={18} />} />
                  <Metric label="Live listings" value={metrics.listings} icon={<ListChecks size={18} />} />
                  <Metric label="Rental journeys" value={metrics.bookings} icon={<HeartHandshake size={18} />} />
                  <Metric label="Simulated payments" value={money(metrics.simulatedPaymentVolume)} icon={<ArrowDownToLine size={18} />} />
                </div>
                <div className="admin-queue-grid">
                  <QueueCard title="Listing reviews" value={metrics.pendingListings} text="New listings awaiting approval." icon={<ListChecks size={18} />} onClick={() => setTab('listings')} />
                  <QueueCard title="Private identity checks" value={data.applicants.length} text="KYC documents visible to admins only." icon={<ShieldCheck size={18} />} onClick={() => setTab('identity')} />
                  <QueueCard title="Pickup & drop deliveries" value={metrics.activeDeliveries ?? data.deliveries.length} text="Manage pickup/drop addresses and live tracking." icon={<Truck size={18} />} onClick={() => setTab('deliveries')} />
                  <QueueCard title="Open disputes" value={metrics.openDisputes} text="Cases waiting for deposit settlement." icon={<Gavel size={18} />} onClick={() => setTab('disputes')} />
                  <QueueCard title="Recovery cases" value={metrics.openRecovery} text="Overdue returns needing attention." icon={<AlertTriangle size={18} />} onClick={() => setTab('recovery')} />
                </div>
              </>
            )}

            {tab === 'listings' && (
              <>
                <AdminHeading eyebrow="THE MARKETPLACE" title="Listing reviews." text="Review submitted items before they appear publicly." />
                {data.listings.length ? (
                  <div className="admin-review-list">
                    {data.listings.map((item) => (
                      <article className="admin-review-card" key={item._id}>
                        <img src={item.images?.[0]?.url || '/demo/item.svg'} alt="" />
                        <div className="admin-review-info">
                          <span className="eyebrow muted-eyebrow">{item.category} · {item.location?.city}</span>
                          <h3>{item.title}</h3>
                          <p>{item.description}</p>
                          <small>By {item.owner?.name} · {date(item.createdAt)} · {money(item.pricePerDay)}/day · {money(item.deposit)} deposit{item.allowBuy && item.buyPrice ? ` · Buy ${money(item.buyPrice)}` : ''}</small>
                        </div>
                        <div className="admin-review-actions">
                          <button
                            disabled={working[item._id]}
                            className="button button-primary button-small"
                            onClick={() => act(item._id, () => adminApi.patch(`/admin/listings/${item._id}`, { action: 'approve' }), 'Listing approved and live.')}
                          >
                            Approve
                          </button>
                          <button
                            disabled={working[item._id]}
                            className="button button-quiet button-small"
                            onClick={() => {
                              const note = window.prompt('What should the owner change?');
                              if (note !== null) act(item._id, () => adminApi.patch(`/admin/listings/${item._id}`, { action: 'reject', note }), 'Listing returned to its owner.');
                            }}
                          >
                            Request changes
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : <EmptyQueue title="No listings waiting." text="New submissions will appear here." />}
              </>
            )}

            {tab === 'identity' && (
              <>
                <AdminHeading eyebrow="PRIVATE REVIEW QUEUE" title="Identity checks." text="Uploaded documents are accessible only to authorized admins." />
                {data.applicants.length ? (
                  <div className="kyc-admin-list">
                    {data.applicants.map((person) => (
                      <article key={person.id} className="kyc-admin-card">
                        <div className="kyc-admin-person">
                          <span className="avatar">{person.name?.slice(0, 1).toUpperCase()}</span>
                          <div>
                            <strong>{person.name}</strong>
                            <small>{person.email} · {date(person.submittedAt)}</small>
                          </div>
                        </div>
                        <a href={person.documentUrl} target="_blank" rel="noreferrer" className="button button-quiet button-small">
                          <FileText size={14} /> Review private document
                        </a>
                        <div className="admin-review-actions">
                          <button
                            disabled={working[person.id]}
                            className="button button-primary button-small"
                            onClick={() => act(person.id, () => adminApi.patch(`/admin/kyc/${person.id}`, { action: 'approve' }), 'Identity check approved.')}
                          >
                            Approve
                          </button>
                          <button
                            disabled={working[person.id]}
                            className="button button-quiet button-small"
                            onClick={() => {
                              const note = window.prompt('What should the member correct?');
                              if (note !== null) act(person.id, () => adminApi.patch(`/admin/kyc/${person.id}`, { action: 'reject', note }), 'Identity check returned to member.');
                            }}
                          >
                            Needs changes
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : <EmptyQueue title="No identity checks waiting." text="New private submissions will appear here." />}
              </>
            )}

            {tab === 'deliveries' && (
              <>
                <AdminHeading eyebrow="LOGISTICS & DISPATCH" title="Pickup & drop deliveries." text="View pickup/drop addresses and assign courier tracking updates." />
                {data.deliveries.length ? (
                  <div className="admin-review-list">
                    {data.deliveries.map((booking) => {
                      const draft = trackingDrafts[booking._id] || {
                        trackingStatus: 'pending_dispatch',
                        courierName: '',
                        trackingCode: '',
                        trackingNote: ''
                      };
                      const updateDraft = (key, value) => setTrackingDrafts((current) => ({
                        ...current,
                        [booking._id]: { ...draft, [key]: value }
                      }));
                      return (
                        <article key={booking._id} className="case-card delivery-admin-card">
                          <div className="case-card-top">
                            <span className={`status-pill status-${booking.status}`}>{booking.status.replaceAll('_', ' ')}</span>
                            <small>{booking.orderType === 'buy' ? 'Buy Now' : 'Rental'} · {date(booking.startAt)} – {date(booking.endAt)} · {money(booking.payment?.amount)}{booking.payment?.deliveryFee ? ` (incl. ${money(booking.payment.deliveryFee)} delivery)` : ''}</small>
                          </div>
                          <h3>{booking.listing?.title || 'Rental item'}</h3>
                          <p>Renter: {booking.renter?.name} ({booking.renter?.email}) · Owner: {booking.owner?.name} ({booking.owner?.email})</p>
                          <div className="delivery-route-box">
                            <div><MapPin size={14} /> <strong>Pickup address:</strong> <span>{booking.fulfillment?.pickupAddress || 'Not specified'}</span></div>
                            <div><Truck size={14} /> <strong>Drop address:</strong> <span>{booking.fulfillment?.dropAddress || 'Not specified'}</span></div>
                          </div>
                          <div className="delivery-tracking-form">
                            <label className="field-label">
                              Tracking status
                              <select value={draft.trackingStatus} onChange={(event) => updateDraft('trackingStatus', event.target.value)}>
                                {trackingStatuses.map(([val, label]) => <option key={val} value={val}>{label}</option>)}
                              </select>
                            </label>
                            <label className="field-label">
                              Courier / Rider
                              <input
                                value={draft.courierName}
                                onChange={(event) => updateDraft('courierName', event.target.value)}
                                placeholder="e.g. Porter / Delhivery / RentX Rider"
                                maxLength="120"
                              />
                            </label>
                            <label className="field-label">
                              Tracking ID
                              <input
                                value={draft.trackingCode}
                                onChange={(event) => updateDraft('trackingCode', event.target.value)}
                                placeholder="e.g. RX-AB12CD34"
                                maxLength="80"
                              />
                            </label>
                            <label className="field-label delivery-note-field">
                              Tracking note / ETA
                              <input
                                value={draft.trackingNote}
                                onChange={(event) => updateDraft('trackingNote', event.target.value)}
                                placeholder="e.g. Rider assigned, arriving between 2 PM - 4 PM"
                                maxLength="500"
                              />
                            </label>
                          </div>
                          <div className="admin-review-actions">
                            <button
                              disabled={working[booking._id]}
                              className="button button-dark button-small"
                              onClick={() => act(booking._id, () => adminApi.patch(`/admin/deliveries/${booking._id}`, draft), 'Delivery tracking updated and participants notified.')}
                            >
                              {working[booking._id] ? 'Saving…' : 'Update tracking'} <ArrowRight size={14} />
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                ) : <EmptyQueue title="No delivery bookings yet." text="Bookings requesting pickup & drop delivery will appear here." />}
              </>
            )}

            {tab === 'disputes' && (
              <>
                <AdminHeading eyebrow="FAIRNESS, FIRST" title="Dispute desk." text="Review both sides and settle deposits with a clear, documented decision." />
                {data.disputes.length ? (
                  <div className="admin-review-list">
                    {data.disputes.map((dispute) => (
                      <article key={dispute._id} className="case-card">
                        <div className="case-card-top">
                          <span className="status-pill status-disputed">{dispute.status}</span>
                          <small>{date(dispute.createdAt)} · {dispute.booking?.listing?.title}</small>
                        </div>
                        <h3>{dispute.reason}</h3>
                        <p>Renter: {dispute.booking?.renter?.name} · Owner: {dispute.booking?.owner?.name}</p>
                        <small>Opened by {dispute.openedBy?.name} · Deposit {money(dispute.booking?.payment?.depositAmount)}</small>
                        <div className="case-evidence">
                          {[['Pickup', dispute.booking?.pickupEvidence?.urls], ['Return', dispute.booking?.returnEvidence?.urls], ['Dispute', dispute.evidenceUrls]].map(([label, urls]) =>
                            urls?.map((url, index) => (
                              <a href={url} target="_blank" rel="noreferrer" key={`${label}-${index}`}>
                                <FileText size={13} /> {label} evidence {index + 1}
                              </a>
                            ))
                          )}
                        </div>
                        <div className="admin-review-actions">
                          <button
                            disabled={working[dispute._id]}
                            className="button button-dark button-small"
                            onClick={() => {
                              const resolution = window.prompt('Resolution note (at least 20 characters):');
                              if (!resolution) return;
                              const raw = window.prompt(`Amount in ₹ to release to the owner (max ${money(dispute.booking?.payment?.depositAmount)}):`, '0');
                              if (raw === null) return;
                              const amount = Number(raw);
                              if (!Number.isFinite(amount) || amount < 0) {
                                setNotice({ type: 'error', message: 'Enter a valid non-negative rupee amount.' });
                                return;
                              }
                              act(dispute._id, () => adminApi.patch(`/admin/disputes/${dispute._id}`, { resolution, depositToOwner: amount }), 'Dispute resolved and deposit settled.');
                            }}
                          >
                            Resolve case <ArrowRight size={14} />
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : <EmptyQueue title="No open disputes." text="Disputes requiring a decision will appear here." />}
              </>
            )}

            {tab === 'recovery' && (
              <>
                <AdminHeading eyebrow="OVERDUE RETURNS" title="Recovery cases." text="Monitor late returns, verified handoffs, and downloadable incident reports." />
                {data.recovery.length ? (
                  <div className="admin-review-list">
                    {data.recovery.map((booking) => (
                      <article className="case-card recovery-case" key={booking._id}>
                        <div className="case-card-top">
                          <span className={`status-pill status-${booking.recoveryCase?.status || 'open'}`}>{booking.recoveryCase?.status || 'open'}</span>
                          <small>Opened {date(booking.recoveryCase?.openedAt)}</small>
                        </div>
                        <h3>{booking.listing?.title || 'Rental item'} · {booking.renter?.name}</h3>
                        <p>Owner: {booking.owner?.name} · Scheduled return {date(booking.endAt)}{booking.actualReturnedAt ? ` · Returned ${date(booking.actualReturnedAt)}` : ''}</p>
                        <button className="button button-quiet button-small" onClick={() => downloadReport(booking)}>
                          <ArrowDownToLine size={14} /> Download incident PDF
                        </button>
                      </article>
                    ))}
                  </div>
                ) : <EmptyQueue title="No recovery cases." text="Overdue active rentals will show here with incident reports." />}
              </>
            )}

            {tab === 'support' && (
              <>
                <AdminHeading eyebrow="NEIGHBORHOOD HELP DESK" title="Support queue." text="Respond to member support requests." />
                {data.tickets.length ? (
                  <div className="admin-review-list">
                    {data.tickets.map((ticket) => (
                      <article className="case-card support-admin-card" key={ticket._id}>
                        <div className="case-card-top">
                          <span className={`status-pill status-${ticket.status}`}>{ticket.status.replace('_', ' ')}</span>
                          <small>{date(ticket.createdAt)} · {ticket.user?.name} ({ticket.user?.email})</small>
                        </div>
                        <h3>{ticket.subject}</h3>
                        <p>{ticket.message}</p>
                        <button
                          className="button button-dark button-small"
                          onClick={() => {
                            const response = window.prompt('Write a response for the member:');
                            if (response) act(ticket._id, () => adminApi.patch(`/admin/support/${ticket._id}`, { response, status: 'resolved' }), 'Support ticket resolved and member notified.');
                          }}
                        >
                          Reply & resolve <ArrowRight size={14} />
                        </button>
                      </article>
                    ))}
                  </div>
                ) : <EmptyQueue title="All caught up." text="New member requests will show here." />}
              </>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

function AdminLoginView({ onSuccess }) {
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { data } = await adminApi.post('/auth/admin/login', form);
      onSuccess(data.token, data.user);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="admin-auth-page">
      <div className="admin-auth-card">
        <div className="admin-auth-head">
          <div className="admin-auth-icon"><LockKeyhole size={20} /></div>
          <span className="eyebrow muted-eyebrow">RESTRICTED ACCESS</span>
          <h1>RentX <em>Admin Console</em></h1>
          <p>Sign in with an administrator account to review listings, verify identities, and settle disputes.</p>
        </div>
        <form onSubmit={submit} className="auth-form">
          <label className="field-label">
            Admin email
            <input
              required
              type="email"
              autoComplete="email"
              value={form.email}
              onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))}
              placeholder="admin@rentx.app"
            />
          </label>
          <label className="field-label">
            Password
            <input
              required
              type="password"
              autoComplete="current-password"
              value={form.password}
              onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))}
              placeholder="Administrator password"
            />
          </label>
          {error && <p className="form-error">{error}</p>}
          <button disabled={busy} className="button button-dark button-wide">
            {busy ? 'Signing in…' : 'Sign in to Admin Console'} <ArrowRight size={17} />
          </button>
        </form>
        <div className="admin-auth-foot">
          <Link to="/" className="text-link"><ArrowLeft size={14} /> Return to marketplace</Link>
        </div>
      </div>
    </main>
  );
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
