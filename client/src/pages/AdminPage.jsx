import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle, ArrowLeft, ArrowUpRight, Calendar, CheckCircle2,
  ChevronRight, ExternalLink, FileText, Gavel, HelpCircle,
  LayoutDashboard, Lock, LogOut, MapPin, PackageCheck, RefreshCw,
  ShieldCheck, Sparkles, Truck, UserCheck, Users, Wallet, X, XCircle
} from 'lucide-react';
import { adminApi, getErrorMessage } from '../api.js';
import { money } from '../format.js';
import Loading from '../components/Loading.jsx';

const TABS = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard },
  { key: 'listings', label: 'Listings', icon: PackageCheck },
  { key: 'identity', label: 'Identity (KYC)', icon: UserCheck },
  { key: 'deliveries', label: 'Deliveries', icon: Truck },
  { key: 'disputes', label: 'Disputes', icon: Gavel },
  { key: 'recovery', label: 'Recovery', icon: AlertTriangle },
  { key: 'support', label: 'Support', icon: HelpCircle }
];

const TRACKING_STATUS_OPTIONS = [
  { value: 'pending_dispatch', label: 'Pending dispatch' },
  { value: 'pickup_scheduled', label: 'Pickup scheduled' },
  { value: 'out_for_delivery', label: 'Out for delivery' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'return_pickup_scheduled', label: 'Return pickup scheduled' },
  { value: 'returned', label: 'Returned to owner' }
];

const formatShortDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

const formatDateTime = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

const formatStatusLabel = (status) => String(status || 'unknown').replaceAll('_', ' ');

export default function AdminPage({ setNotice }) {
  const [admin, setAdmin] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('rental_admin_user') || 'null');
      return saved?.roles?.includes('admin') ? saved : null;
    } catch {
      return null;
    }
  });
  const [authChecking, setAuthChecking] = useState(Boolean(localStorage.getItem('rental_admin_token')));
  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState('');

  const [metrics, setMetrics] = useState(null);
  const [listings, setListings] = useState([]);
  const [applicants, setApplicants] = useState([]);
  const [disputes, setDisputes] = useState([]);
  const [recovery, setRecovery] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [support, setSupport] = useState([]);
  const [deliveryEdits, setDeliveryEdits] = useState({});
  const [actionModal, setActionModal] = useState(null);

  const handleAdminSignOut = useCallback((silent = false) => {
    localStorage.removeItem('rental_admin_token');
    localStorage.removeItem('rental_admin_user');
    setAdmin(null);
    setMetrics(null);
    setListings([]);
    setApplicants([]);
    setDisputes([]);
    setRecovery([]);
    setDeliveries([]);
    setSupport([]);
    setDeliveryEdits({});
    setActionModal(null);
    if (!silent) setNotice({ type: 'success', message: 'Signed out of the Admin Console.' });
  }, [setNotice]);

  useEffect(() => {
    if (!localStorage.getItem('rental_admin_token')) {
      setAuthChecking(false);
      return;
    }
    adminApi.get('/auth/me')
      .then(({ data }) => {
        if (!data.user?.roles?.includes('admin')) {
          handleAdminSignOut(true);
          return;
        }
        localStorage.setItem('rental_admin_user', JSON.stringify(data.user));
        setAdmin(data.user);
      })
      .catch(() => {
        handleAdminSignOut(true);
      })
      .finally(() => setAuthChecking(false));
  }, [handleAdminSignOut]);

  useEffect(() => {
    const onExpired = () => {
      setAdmin(null);
      setNotice({ type: 'error', message: 'Admin session expired. Please sign in again.' });
    };
    window.addEventListener('rental:admin-unauthorized', onExpired);
    return () => window.removeEventListener('rental:admin-unauthorized', onExpired);
  }, [setNotice]);

  const loadData = useCallback(async ({ silent = false } = {}) => {
    if (!admin) return;
    if (silent) setRefreshing(true);
    else setLoading(true);

    try {
      const [m, l, k, d, r, del, s] = await Promise.all([
        adminApi.get('/admin/metrics'),
        adminApi.get('/admin/listings'),
        adminApi.get('/admin/kyc'),
        adminApi.get('/admin/disputes'),
        adminApi.get('/admin/recovery'),
        adminApi.get('/admin/deliveries'),
        adminApi.get('/admin/support')
      ]);

      setMetrics(m.data.metrics);
      setListings(l.data.listings);
      setApplicants(k.data.applicants);
      setDisputes(d.data.disputes);
      setRecovery(r.data.bookings);

      const loadedDeliveries = del.data.bookings || [];
      setDeliveries(loadedDeliveries);
      const nextEdits = {};
      for (const item of loadedDeliveries) {
        nextEdits[item._id] = {
          trackingStatus: item.fulfillment?.trackingStatus || 'pending_dispatch',
          courierName: item.fulfillment?.courierName || '',
          trackingCode: item.fulfillment?.trackingCode || '',
          trackingNote: item.fulfillment?.trackingNote || ''
        };
      }
      setDeliveryEdits(nextEdits);
      setSupport(s.data.tickets);
    } catch (error) {
      setNotice({ type: 'error', message: getErrorMessage(error) });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [admin, setNotice]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const approveListing = async (id) => {
    setBusyId(`listing-${id}`);
    try {
      await adminApi.patch(`/admin/listings/${id}`, { action: 'approve' });
      setNotice({ type: 'success', message: 'Listing approved and published to the marketplace.' });
      await loadData({ silent: true });
    } catch (error) {
      setNotice({ type: 'error', message: getErrorMessage(error) });
    } finally {
      setBusyId('');
    }
  };

  const approveKyc = async (id) => {
    setBusyId(`kyc-${id}`);
    try {
      await adminApi.patch(`/admin/kyc/${id}`, { action: 'approve' });
      setNotice({ type: 'success', message: 'Identity verified successfully.' });
      if (actionModal?.type === 'preview_kyc' && actionModal.applicant?.id === id) {
        setActionModal(null);
      }
      await loadData({ silent: true });
    } catch (error) {
      setNotice({ type: 'error', message: getErrorMessage(error) });
    } finally {
      setBusyId('');
    }
  };

  const updateDeliveryTracking = async (bookingId) => {
    const payload = deliveryEdits[bookingId];
    if (!payload) return;
    setBusyId(`delivery-${bookingId}`);
    try {
      await adminApi.patch(`/admin/deliveries/${bookingId}`, payload);
      setNotice({ type: 'success', message: 'Delivery tracking updated and notifications sent.' });
      await loadData({ silent: true });
    } catch (error) {
      setNotice({ type: 'error', message: getErrorMessage(error) });
    } finally {
      setBusyId('');
    }
  };

  const downloadRecoveryPdf = async (bookingId) => {
    setBusyId(`pdf-${bookingId}`);
    try {
      const response = await adminApi.get(`/bookings/${bookingId}/recovery-report.pdf`, {
        responseType: 'blob'
      });
      const url = URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `recovery-${bookingId}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setNotice({ type: 'error', message: getErrorMessage(error) });
    } finally {
      setBusyId('');
    }
  };

  if (authChecking) return <Loading label="Verifying administrator session…" />;
  if (!admin) return <AdminLoginView onSuccess={setAdmin} setNotice={setNotice} />;

  const counts = {
    listings: listings.length,
    identity: applicants.length,
    deliveries: deliveries.length,
    disputes: disputes.filter((item) => item.status === 'open').length,
    recovery: recovery.length,
    support: support.filter((item) => item.status !== 'resolved').length
  };

  const totalActionNeeded = Object.values(counts).reduce((sum, count) => sum + count, 0);

  return (
    <div className="admin-shell">
      <header className="admin-topbar">
        <div className="admin-topbar-inner">
          <div className="admin-topbar-brand">
            <span className="brand-mark">R</span>
            <div>
              <strong>RentX</strong>
              <span className="admin-console-pill">Operations Console</span>
            </div>
          </div>
          <div className="admin-topbar-actions">
            <button
              type="button"
              className="button button-quiet button-small"
              onClick={() => loadData({ silent: true })}
              disabled={refreshing || loading}
            >
              <RefreshCw size={14} className={refreshing ? 'spin-icon' : ''} />
              {refreshing ? 'Refreshing…' : 'Refresh'}
            </button>
            <div className="admin-user-chip">
              <span className="avatar">{admin.name?.charAt(0)?.toUpperCase() || 'A'}</span>
              <div>
                <strong>{admin.name}</strong>
                <small>{admin.email}</small>
              </div>
            </div>
            <button
              type="button"
              className="button button-quiet button-small"
              onClick={() => handleAdminSignOut(false)}
            >
              <LogOut size={14} /> Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="admin-page">
        <section className="admin-hero">
          <div className="admin-hero-inner">
            <div className="admin-hero-copy">
              <div className="eyebrow">
                <span className="eyebrow-dot" />
                Marketplace Trust &amp; Operations
              </div>
              <h1>Operations <em>workspace.</em></h1>
              <p>
                Review new listings, verify member KYC documents, coordinate Pickup &amp; Drop logistics,
                and resolve escrow disputes from one dedicated console.
              </p>
            </div>
            <div className="admin-hero-status">
              <div className="admin-hero-stat">
                <span>Action queue</span>
                <strong>{totalActionNeeded}</strong>
                <small>{totalActionNeeded === 0 ? 'All queues clear' : 'Items awaiting review'}</small>
              </div>
              <div className="admin-hero-stat">
                <span>Volume tracked</span>
                <strong>{money(metrics?.simulatedPaymentVolume)}</strong>
                <small>{metrics?.bookings ?? 0} total orders</small>
              </div>
            </div>
          </div>
        </section>

        <div className="admin-layout">
          <aside className="admin-sidebar">
            <p className="admin-sidebar-title">Queues &amp; Overview</p>
            <nav className="admin-nav" aria-label="Admin sections">
              {TABS.map(({ key, label, icon: Icon }) => {
                const count = counts[key];
                const hasBadge = typeof count === 'number';
                return (
                  <button
                    key={key}
                    type="button"
                    className={`admin-nav-item ${tab === key ? 'selected' : ''}`}
                    onClick={() => setTab(key)}
                  >
                    <Icon size={16} />
                    <span>{label}</span>
                    {hasBadge && (
                      <span className={`admin-nav-count ${count > 0 ? 'alert' : ''}`}>
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="admin-sidebar-note">
              <div className="admin-sidebar-note-head">
                <ShieldCheck size={16} />
                <strong>Escrow &amp; Audit Policy</strong>
              </div>
              <p>
                Every listing approval, KYC decision, delivery update, and dispute settlement automatically
                notifies members by email and logs to the audit ledger.
              </p>
            </div>
          </aside>

          <section className="admin-content">
            {loading && !metrics ? (
              <Loading label="Loading operations queues…" />
            ) : (
              <>
                {tab === 'overview' && (
                  <div>
                    <AdminHeading
                      title="Marketplace overview"
                      subtitle="Live platform metrics and queues that need moderator review."
                    />
                    <div className="admin-metrics">
                      <Metric icon={Users} label="Registered users" value={metrics?.users ?? 0} sub="Marketplace members" />
                      <Metric icon={PackageCheck} label="Total listings" value={metrics?.listings ?? 0} sub={`${counts.listings} pending approval`} />
                      <Metric icon={Calendar} label="Total orders" value={metrics?.bookings ?? 0} sub={`${counts.deliveries} in delivery queue`} />
                      <Metric icon={Wallet} label="Payment volume" value={money(metrics?.simulatedPaymentVolume)} sub="Escrow + buy-now orders" />
                    </div>

                    <div className="admin-queue-section">
                      <div className="admin-queue-header">
                        <h3>Operational queues</h3>
                        <span>Select any queue to inspect and act on pending items</span>
                      </div>
                      <div className="admin-queue-grid">
                        <QueueCard
                          icon={PackageCheck}
                          title="Pending listings"
                          value={counts.listings}
                          note="Review item photos, descriptions, and pricing before publishing"
                          onClick={() => setTab('listings')}
                        />
                        <QueueCard
                          icon={UserCheck}
                          title="Identity verification"
                          value={counts.identity}
                          note="Inspect submitted government IDs before members book or list"
                          onClick={() => setTab('identity')}
                        />
                        <QueueCard
                          icon={Truck}
                          title="Pickup & Drop deliveries"
                          value={counts.deliveries}
                          note="Manage courier details, tracking codes, and delivery milestones"
                          onClick={() => setTab('deliveries')}
                        />
                        <QueueCard
                          icon={Gavel}
                          title="Disputed bookings"
                          value={counts.disputes}
                          note="Adjudicate condition claims and split or refund security deposits"
                          onClick={() => setTab('disputes')}
                        />
                        <QueueCard
                          icon={AlertTriangle}
                          title="Overdue recovery"
                          value={counts.recovery}
                          note="Track late returns and generate formal PDF recovery reports"
                          onClick={() => setTab('recovery')}
                        />
                        <QueueCard
                          icon={HelpCircle}
                          title="Support inbox"
                          value={counts.support}
                          note="Reply to open member inquiries and mark resolved cases"
                          onClick={() => setTab('support')}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {tab === 'listings' && (
                  <div>
                    <AdminHeading
                      title="Pending listing approvals"
                      subtitle="Verify photos, pricing, and booking rules before publishing to the catalog."
                    />
                    {listings.length === 0 ? (
                      <EmptyQueue
                        icon={CheckCircle2}
                        title="No listings waiting"
                        body="All submitted listings have already been reviewed."
                      />
                    ) : (
                      <div className="admin-review-list">
                        {listings.map((item) => {
                          const isBusy = busyId === `listing-${item._id}`;
                          return (
                            <article key={item._id} className="admin-review-card">
                              <img src={item.images?.[0]} alt={item.title} />
                              <div className="admin-review-info">
                                <div className="admin-chip-row">
                                  <span className="status-pill status-pending">{item.category}</span>
                                  <span className="admin-meta-pill">
                                    {item.bookingMode === 'instant' ? 'Instant booking' : 'Approval required'}
                                  </span>
                                  {item.allowBuy && (
                                    <span className="admin-meta-pill buy">Buy now: {money(item.buyPrice)}</span>
                                  )}
                                </div>
                                <h3>{item.title}</h3>
                                <p>{item.description}</p>
                                <div className="admin-meta-line">
                                  <span><strong>{money(item.pricePerDay)}/day</strong> + {money(item.deposit)} deposit</span>
                                  <span>{item.location}</span>
                                  <span>Owner: {item.owner?.name} ({item.owner?.email})</span>
                                </div>
                              </div>
                              <div className="admin-review-actions">
                                <button
                                  type="button"
                                  className="button button-primary button-small"
                                  onClick={() => approveListing(item._id)}
                                  disabled={isBusy}
                                >
                                  <CheckCircle2 size={14} />
                                  {isBusy ? 'Approving…' : 'Approve & Publish'}
                                </button>
                                <button
                                  type="button"
                                  className="button button-quiet button-small"
                                  onClick={() => setActionModal({ type: 'reject_listing', listing: item })}
                                  disabled={isBusy}
                                >
                                  <XCircle size={14} /> Request changes
                                </button>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {tab === 'identity' && (
                  <div>
                    <AdminHeading
                      title="Identity verification queue"
                      subtitle="Check submitted government ID documents carefully before granting verified status."
                    />
                    {applicants.length === 0 ? (
                      <EmptyQueue
                        icon={UserCheck}
                        title="No identity submissions waiting"
                        body="Every pending KYC submission has been processed."
                      />
                    ) : (
                      <div className="kyc-admin-list">
                        {applicants.map((applicant) => {
                          const isBusy = busyId === `kyc-${applicant.id}`;
                          return (
                            <article key={applicant.id} className="kyc-admin-card">
                              <div className="kyc-admin-person">
                                <span className="avatar avatar-large">
                                  {applicant.name?.charAt(0)?.toUpperCase() || 'U'}
                                </span>
                                <div>
                                  <strong>{applicant.name}</strong>
                                  <span>{applicant.email}</span>
                                  <small>Submitted {formatDateTime(applicant.submittedAt)}</small>
                                </div>
                              </div>

                              <div className="kyc-admin-doc-preview">
                                <button
                                  type="button"
                                  className="button button-quiet button-small"
                                  onClick={() => setActionModal({ type: 'preview_kyc', applicant })}
                                >
                                  <FileText size={14} /> Preview ID document
                                </button>
                                <a
                                  className="button button-quiet button-small"
                                  href={applicant.documentUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  Open tab <ArrowUpRight size={14} />
                                </a>
                              </div>

                              <div className="admin-review-actions">
                                <button
                                  type="button"
                                  className="button button-primary button-small"
                                  onClick={() => approveKyc(applicant.id)}
                                  disabled={isBusy}
                                >
                                  <CheckCircle2 size={14} />
                                  {isBusy ? 'Approving…' : 'Approve ID'}
                                </button>
                                <button
                                  type="button"
                                  className="button button-quiet button-small"
                                  onClick={() => setActionModal({ type: 'reject_kyc', applicant })}
                                  disabled={isBusy}
                                >
                                  <XCircle size={14} /> Needs changes
                                </button>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {tab === 'deliveries' && (
                  <div>
                    <AdminHeading
                      title="Pickup & Drop delivery queue"
                      subtitle="Update courier names, AWB tracking codes, and milestone progress for door-to-door orders."
                    />
                    {deliveries.length === 0 ? (
                      <EmptyQueue
                        icon={Truck}
                        title="No Pickup & Drop deliveries"
                        body="Door-to-door delivery rentals and buy orders will appear here."
                      />
                    ) : (
                      <div className="admin-review-list">
                        {deliveries.map((booking) => {
                          const edit = deliveryEdits[booking._id] || {
                            trackingStatus: booking.fulfillment?.trackingStatus || 'pending_dispatch',
                            courierName: booking.fulfillment?.courierName || '',
                            trackingCode: booking.fulfillment?.trackingCode || '',
                            trackingNote: booking.fulfillment?.trackingNote || ''
                          };
                          const isBusy = busyId === `delivery-${booking._id}`;
                          const orderAmount = booking.orderType === 'buy'
                            ? booking.payment?.rentalSubtotal
                            : booking.payment?.totalCharged;

                          return (
                            <article key={booking._id} className="case-card delivery-case-card">
                              <div className="case-card-top">
                                <div className="admin-chip-row">
                                  <span className="order-type-pill">
                                    {booking.orderType === 'buy' ? 'Buy Order' : 'Rental Order'}
                                  </span>
                                  <span className={`status-pill status-${booking.status}`}>
                                    {formatStatusLabel(booking.status)}
                                  </span>
                                  <span className="admin-meta-pill">
                                    {formatStatusLabel(edit.trackingStatus)}
                                  </span>
                                </div>
                                <span className="case-date">
                                  {booking.orderType === 'buy'
                                    ? `Placed ${formatShortDate(booking.startAt)}`
                                    : `${formatShortDate(booking.startAt)} → ${formatShortDate(booking.endAt)}`}
                                </span>
                              </div>

                              <div className="delivery-head-row">
                                <h3>{booking.listing?.title || 'Marketplace item'}</h3>
                                {orderAmount ? (
                                  <strong className="delivery-amount">{money(orderAmount)}</strong>
                                ) : null}
                              </div>

                              <div className="delivery-route-box">
                                <div className="delivery-stop">
                                  <MapPin size={16} />
                                  <div>
                                    <span>Pickup from owner</span>
                                    <strong>{booking.owner?.name} ({booking.owner?.email})</strong>
                                    <p>{booking.fulfillment?.pickupAddress || booking.listing?.location || 'Address not provided'}</p>
                                  </div>
                                </div>
                                <div className="delivery-stop">
                                  <Truck size={16} />
                                  <div>
                                    <span>Deliver to {booking.orderType === 'buy' ? 'buyer' : 'renter'}</span>
                                    <strong>{booking.renter?.name} ({booking.renter?.email})</strong>
                                    <p>{booking.fulfillment?.dropAddress || 'Drop address missing'}</p>
                                  </div>
                                </div>
                              </div>

                              <div className="delivery-tracking-form">
                                <label className="field-label">
                                  Tracking status
                                  <select
                                    value={edit.trackingStatus}
                                    onChange={(e) => setDeliveryEdits((prev) => ({
                                      ...prev,
                                      [booking._id]: { ...edit, trackingStatus: e.target.value }
                                    }))}
                                  >
                                    {TRACKING_STATUS_OPTIONS.map((option) => (
                                      <option key={option.value} value={option.value}>{option.label}</option>
                                    ))}
                                  </select>
                                </label>
                                <label className="field-label">
                                  Courier partner
                                  <input
                                    value={edit.courierName}
                                    onChange={(e) => setDeliveryEdits((prev) => ({
                                      ...prev,
                                      [booking._id]: { ...edit, courierName: e.target.value }
                                    }))}
                                    placeholder="e.g. Delhivery Express"
                                  />
                                </label>
                                <label className="field-label">
                                  Tracking ID / AWB
                                  <input
                                    value={edit.trackingCode}
                                    onChange={(e) => setDeliveryEdits((prev) => ({
                                      ...prev,
                                      [booking._id]: { ...edit, trackingCode: e.target.value }
                                    }))}
                                    placeholder="e.g. RX-IND-88412"
                                  />
                                </label>
                                <label className="field-label delivery-note-field">
                                  Tracking update note (visible to both parties)
                                  <input
                                    value={edit.trackingNote}
                                    onChange={(e) => setDeliveryEdits((prev) => ({
                                      ...prev,
                                      [booking._id]: { ...edit, trackingNote: e.target.value }
                                    }))}
                                    placeholder="e.g. Rider assigned for afternoon slot, ETA 4:30 PM"
                                  />
                                </label>
                              </div>

                              <div className="admin-case-footer">
                                <small>
                                  {booking.fulfillment?.updatedAt
                                    ? `Last updated ${formatDateTime(booking.fulfillment.updatedAt)}`
                                    : 'No tracking updates pushed yet'}
                                </small>
                                <button
                                  type="button"
                                  className="button button-primary button-small"
                                  onClick={() => updateDeliveryTracking(booking._id)}
                                  disabled={isBusy}
                                >
                                  {isBusy ? 'Saving…' : 'Save & Notify Members'}
                                </button>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {tab === 'disputes' && (
                  <div>
                    <AdminHeading
                      title="Disputes & security deposits"
                      subtitle="Inspect handover photos and deposit hold details before issuing a settlement."
                    />
                    {disputes.length === 0 ? (
                      <EmptyQueue
                        icon={Gavel}
                        title="No disputes logged"
                        body="Any damage claim or booking dispute opened by a member will appear here."
                      />
                    ) : (
                      <div className="admin-review-list">
                        {disputes.map((dispute) => {
                          const depositAmount = dispute.booking?.payment?.depositAmount ?? 0;
                          return (
                            <article key={dispute._id} className="case-card">
                              <div className="case-card-top">
                                <span className={`status-pill status-${dispute.status}`}>
                                  {formatStatusLabel(dispute.status)}
                                </span>
                                <span className="case-date">Opened {formatDateTime(dispute.createdAt)}</span>
                              </div>
                              <h3>{dispute.booking?.listing?.title || 'Disputed booking'}</h3>
                              <p className="case-reason">{dispute.reason}</p>

                              <div className="case-meta-grid">
                                <div>
                                  <span>Opened by</span>
                                  <strong>{dispute.openedBy?.name || 'Member'}</strong>
                                </div>
                                <div>
                                  <span>Renter</span>
                                  <strong>{dispute.booking?.renter?.name || '—'}</strong>
                                </div>
                                <div>
                                  <span>Owner</span>
                                  <strong>{dispute.booking?.owner?.name || '—'}</strong>
                                </div>
                                <div>
                                  <span>Escrow deposit held</span>
                                  <strong>{money(depositAmount)}</strong>
                                </div>
                              </div>

                              {(dispute.evidenceUrls?.length > 0 ||
                                dispute.booking?.pickupEvidence?.length > 0 ||
                                dispute.booking?.returnEvidence?.length > 0) && (
                                <div className="case-evidence-section">
                                  <span className="case-evidence-label">Attached evidence &amp; condition photos</span>
                                  <div className="case-evidence">
                                    {(dispute.evidenceUrls || []).map((url, idx) => (
                                      <a key={`ev-${idx}`} href={url} target="_blank" rel="noreferrer">
                                        <ExternalLink size={13} /> Dispute Evidence {idx + 1}
                                      </a>
                                    ))}
                                    {(dispute.booking?.pickupEvidence || []).map((url, idx) => (
                                      <a key={`pu-${idx}`} href={url} target="_blank" rel="noreferrer">
                                        <ExternalLink size={13} /> Pickup Photo {idx + 1}
                                      </a>
                                    ))}
                                    {(dispute.booking?.returnEvidence || []).map((url, idx) => (
                                      <a key={`ret-${idx}`} href={url} target="_blank" rel="noreferrer">
                                        <ExternalLink size={13} /> Return Photo {idx + 1}
                                      </a>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {dispute.resolution && (
                                <div className="case-resolution-box">
                                  <strong>Settlement recorded:</strong> {dispute.resolution}
                                </div>
                              )}

                              {dispute.status === 'open' && (
                                <div className="admin-case-footer">
                                  <small>Resolution sends an itemized receipt to both renter and owner.</small>
                                  <button
                                    type="button"
                                    className="button button-dark button-small"
                                    onClick={() => setActionModal({ type: 'resolve_dispute', dispute })}
                                  >
                                    <Gavel size={14} /> Resolve &amp; Settle Deposit
                                  </button>
                                </div>
                              )}
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {tab === 'recovery' && (
                  <div>
                    <AdminHeading
                      title="Overdue recovery cases"
                      subtitle="Monitor late rentals and download formal recovery documentation for escalation."
                    />
                    {recovery.length === 0 ? (
                      <EmptyQueue
                        icon={CheckCircle2}
                        title="No active recovery cases"
                        body="All active rentals are within their scheduled return window."
                      />
                    ) : (
                      <div className="admin-review-list">
                        {recovery.map((booking) => {
                          const isBusy = busyId === `pdf-${booking._id}`;
                          return (
                            <article key={booking._id} className="case-card recovery-case">
                              <div className="case-card-top">
                                <span className="status-pill status-overdue">
                                  {formatStatusLabel(booking.recoveryCase?.status || 'overdue')}
                                </span>
                                <span className="case-date">Due {formatDateTime(booking.endAt)}</span>
                              </div>
                              <h3>{booking.listing?.title || 'Overdue item'}</h3>
                              <div className="case-meta-grid">
                                <div>
                                  <span>Renter</span>
                                  <strong>{booking.renter?.name}</strong>
                                  <small>{booking.renter?.email}</small>
                                </div>
                                <div>
                                  <span>Owner</span>
                                  <strong>{booking.owner?.name}</strong>
                                  <small>{booking.owner?.email}</small>
                                </div>
                                <div>
                                  <span>Late fee accrued</span>
                                  <strong>{money(booking.recoveryCase?.lateFeeAmount ?? 0)}</strong>
                                </div>
                                <div>
                                  <span>Actual return</span>
                                  <strong>{booking.actualReturnedAt ? formatShortDate(booking.actualReturnedAt) : 'Not returned'}</strong>
                                </div>
                              </div>
                              <div className="admin-case-footer">
                                <small>Includes full timeline, contact summary, and payment ledger.</small>
                                <button
                                  type="button"
                                  className="button button-dark button-small"
                                  onClick={() => downloadRecoveryPdf(booking._id)}
                                  disabled={isBusy}
                                >
                                  <FileText size={14} />
                                  {isBusy ? 'Generating PDF…' : 'Download Recovery PDF'}
                                </button>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {tab === 'support' && (
                  <div>
                    <AdminHeading
                      title="Member support inbox"
                      subtitle="Respond clearly to member inquiries and mark completed threads as resolved."
                    />
                    {support.length === 0 ? (
                      <EmptyQueue
                        icon={HelpCircle}
                        title="Support inbox is empty"
                        body="New tickets submitted from member dashboards or the Help page will appear here."
                      />
                    ) : (
                      <div className="admin-review-list">
                        {support.map((ticket) => (
                          <article key={ticket._id} className="case-card support-admin-card">
                            <div className="case-card-top">
                              <span className={`status-pill status-${ticket.status}`}>
                                {formatStatusLabel(ticket.status)}
                              </span>
                              <span className="case-date">{formatDateTime(ticket.createdAt)}</span>
                            </div>
                            <h3>{ticket.subject}</h3>
                            <p className="case-reason">{ticket.message}</p>

                            <div className="case-meta-grid">
                              <div>
                                <span>Submitted by</span>
                                <strong>{ticket.user?.name || 'Member'}</strong>
                                <small>{ticket.user?.email || '—'}</small>
                              </div>
                              {ticket.booking && (
                                <div>
                                  <span>Related booking</span>
                                  <strong>{ticket.booking?.listing?.title || ticket.booking?._id}</strong>
                                </div>
                              )}
                            </div>

                            {ticket.adminResponse && (
                              <div className="case-resolution-box">
                                <strong>Admin response:</strong> {ticket.adminResponse}
                              </div>
                            )}

                            <div className="admin-case-footer">
                              <small>
                                {ticket.status === 'resolved'
                                  ? 'Ticket marked resolved — you can still send an updated reply.'
                                  : 'Replying emails the member and updates their support history.'}
                              </small>
                              <button
                                type="button"
                                className="button button-primary button-small"
                                onClick={() => setActionModal({ type: 'reply_support', ticket })}
                              >
                                <Sparkles size={14} />
                                {ticket.status === 'resolved' ? 'Send Follow-up' : 'Reply & Update Status'}
                              </button>
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      </main>

      {actionModal && (
        <AdminActionModal
          modal={actionModal}
          onClose={() => setActionModal(null)}
          onDone={async (message) => {
            setActionModal(null);
            setNotice({ type: 'success', message });
            await loadData({ silent: true });
          }}
          onApproveKyc={approveKyc}
          busy={Boolean(busyId)}
          setNotice={setNotice}
        />
      )}
    </div>
  );
}

function AdminActionModal({ modal, onClose, onDone, onApproveKyc, busy, setNotice }) {
  const maxDeposit = modal.dispute?.booking?.payment?.depositAmount ?? 0;

  const [note, setNote] = useState(
    modal.type === 'reject_listing'
      ? 'Please upload clearer daylight photos and verify item specifications before resubmitting.'
      : modal.type === 'reject_kyc'
        ? 'The uploaded government ID image is blurry or cut off. Please upload a clear, full-frame photo.'
        : ''
  );
  const [depositToOwner, setDepositToOwner] = useState('0');
  const [resolution, setResolution] = useState('');
  const [supportReply, setSupportReply] = useState(modal.ticket?.adminResponse || '');
  const [supportStatus, setSupportStatus] = useState('resolved');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, submitting]);

  const ownerShare = Math.min(maxDeposit, Math.max(0, Number(depositToOwner) || 0));
  const renterRefund = Math.max(0, maxDeposit - ownerShare);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError('');

    if (modal.type === 'reject_listing') {
      if (!note.trim()) {
        setFormError('Please explain what the owner needs to change before resubmitting.');
        return;
      }
      setSubmitting(true);
      try {
        await adminApi.patch(`/admin/listings/${modal.listing._id}`, {
          action: 'reject',
          note: note.trim()
        });
        await onDone('Changes requested and owner notified.');
      } catch (error) {
        setFormError(getErrorMessage(error));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (modal.type === 'reject_kyc') {
      if (!note.trim()) {
        setFormError('Please provide clear feedback so the member knows what to re-upload.');
        return;
      }
      setSubmitting(true);
      try {
        await adminApi.patch(`/admin/kyc/${modal.applicant.id}`, {
          action: 'reject',
          note: note.trim()
        });
        await onDone('Identity resubmission requested and member notified.');
      } catch (error) {
        setFormError(getErrorMessage(error));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (modal.type === 'resolve_dispute') {
      const trimmedResolution = resolution.trim();
      const parsedOwnerAmount = Number(depositToOwner);
      if (Number.isNaN(parsedOwnerAmount) || parsedOwnerAmount < 0 || parsedOwnerAmount > maxDeposit) {
        setFormError(`Deposit award to owner must be between ₹0 and ${money(maxDeposit)}.`);
        return;
      }
      if (trimmedResolution.length < 20) {
        setFormError('Please write at least 20 characters explaining the resolution decision.');
        return;
      }
      setSubmitting(true);
      try {
        await adminApi.patch(`/admin/disputes/${modal.dispute._id}`, {
          depositToOwner: parsedOwnerAmount,
          resolution: trimmedResolution
        });
        await onDone('Dispute resolved and deposit settlement recorded.');
      } catch (error) {
        const message = getErrorMessage(error);
        setFormError(message);
        setNotice({ type: 'error', message });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (modal.type === 'reply_support') {
      if (!supportReply.trim()) {
        setFormError('Please enter a response before saving.');
        return;
      }
      setSubmitting(true);
      try {
        await adminApi.patch(`/admin/support/${modal.ticket._id}`, {
          response: supportReply.trim(),
          status: supportStatus
        });
        await onDone(`Support ticket marked as ${formatStatusLabel(supportStatus)}.`);
      } catch (error) {
        setFormError(getErrorMessage(error));
      } finally {
        setSubmitting(false);
      }
    }
  };

  return (
    <div className="modal-backdrop" onClick={() => !submitting && onClose()}>
      <div
        className={`modal-card ${modal.type === 'preview_kyc' ? 'admin-preview-modal' : 'admin-action-modal'}`}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <button
          type="button"
          className="modal-close"
          onClick={onClose}
          disabled={submitting}
          aria-label="Close dialog"
        >
          <X size={18} />
        </button>

        {modal.type === 'preview_kyc' && (
          <>
            <div className="modal-head">
              <div className="modal-icon"><UserCheck size={20} /></div>
              <div>
                <h2>Identity document preview</h2>
                <p>{modal.applicant.name} · {modal.applicant.email}</p>
              </div>
            </div>

            <div className="kyc-preview-frame">
              {!imgFailed ? (
                <img
                  src={modal.applicant.documentUrl}
                  alt={`${modal.applicant.name} ID document`}
                  onError={() => setImgFailed(true)}
                />
              ) : (
                <div className="kyc-preview-fallback">
                  <FileText size={32} />
                  <strong>Preview unavailable inline</strong>
                  <p>This document appears to be a PDF or non-image file. Open it in a new tab to inspect.</p>
                </div>
              )}
            </div>

            <div className="modal-actions">
              <a
                className="button button-quiet button-small"
                href={modal.applicant.documentUrl}
                target="_blank"
                rel="noreferrer"
              >
                Open original <ExternalLink size={14} />
              </a>
              <button
                type="button"
                className="button button-primary button-small"
                onClick={() => onApproveKyc(modal.applicant.id)}
                disabled={busy}
              >
                <CheckCircle2 size={14} /> {busy ? 'Approving…' : 'Approve Identity'}
              </button>
            </div>
          </>
        )}

        {modal.type === 'reject_listing' && (
          <form onSubmit={handleSubmit}>
            <div className="modal-head">
              <div className="modal-icon"><PackageCheck size={20} /></div>
              <div>
                <h2>Request listing changes</h2>
                <p>{modal.listing.title} · Owned by {modal.listing.owner?.name}</p>
              </div>
            </div>

            <label className="field-label">
              Feedback for owner (emailed directly)
              <textarea
                rows="4"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={500}
                placeholder="Describe missing photos, pricing clarification, or prohibited items..."
                required
              />
            </label>
            <div className="admin-field-help">{note.trim().length} / 500 characters</div>

            {formError && <p className="form-error">{formError}</p>}

            <div className="modal-actions">
              <button type="button" className="button button-quiet" onClick={onClose} disabled={submitting}>
                Cancel
              </button>
              <button type="submit" className="button button-dark" disabled={submitting}>
                {submitting ? 'Sending feedback…' : 'Send Change Request'}
              </button>
            </div>
          </form>
        )}

        {modal.type === 'reject_kyc' && (
          <form onSubmit={handleSubmit}>
            <div className="modal-head">
              <div className="modal-icon"><UserCheck size={20} /></div>
              <div>
                <h2>Request KYC resubmission</h2>
                <p>{modal.applicant.name} · {modal.applicant.email}</p>
              </div>
            </div>

            <label className="field-label">
              Reason for rejection
              <textarea
                rows="4"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={500}
                placeholder="Explain why the ID document could not be verified..."
                required
              />
            </label>
            <div className="admin-field-help">{note.trim().length} / 500 characters</div>

            {formError && <p className="form-error">{formError}</p>}

            <div className="modal-actions">
              <button type="button" className="button button-quiet" onClick={onClose} disabled={submitting}>
                Cancel
              </button>
              <button type="submit" className="button button-dark" disabled={submitting}>
                {submitting ? 'Submitting…' : 'Request Resubmission'}
              </button>
            </div>
          </form>
        )}

        {modal.type === 'resolve_dispute' && (
          <form onSubmit={handleSubmit}>
            <div className="modal-head">
              <div className="modal-icon"><Gavel size={20} /></div>
              <div>
                <h2>Resolve dispute &amp; settle deposit</h2>
                <p>{modal.dispute.booking?.listing?.title} · Held deposit: {money(maxDeposit)}</p>
              </div>
            </div>

            <div className="dispute-split-box">
              <div className="dispute-split-presets">
                <button
                  type="button"
                  className={`button button-quiet button-small ${ownerShare === 0 ? 'active-preset' : ''}`}
                  onClick={() => setDepositToOwner('0')}
                >
                  Full refund ({money(maxDeposit)} to renter)
                </button>
                {maxDeposit > 0 && (
                  <>
                    <button
                      type="button"
                      className={`button button-quiet button-small ${ownerShare === Math.round(maxDeposit / 2) ? 'active-preset' : ''}`}
                      onClick={() => setDepositToOwner(String(Math.round(maxDeposit / 2)))}
                    >
                      50 / 50 split
                    </button>
                    <button
                      type="button"
                      className={`button button-quiet button-small ${ownerShare === maxDeposit ? 'active-preset' : ''}`}
                      onClick={() => setDepositToOwner(String(maxDeposit))}
                    >
                      Full award ({money(maxDeposit)} to owner)
                    </button>
                  </>
                )}
              </div>

              <label className="field-label">
                Amount awarded to owner (INR)
                <input
                  type="number"
                  min="0"
                  max={maxDeposit}
                  step="1"
                  value={depositToOwner}
                  onChange={(e) => setDepositToOwner(e.target.value)}
                  required
                />
              </label>

              <div className="dispute-split-summary">
                <div>
                  <span>Owner payout</span>
                  <strong>{money(ownerShare)}</strong>
                </div>
                <div>
                  <span>Refunded to renter</span>
                  <strong>{money(renterRefund)}</strong>
                </div>
              </div>
            </div>

            <label className="field-label" style={{ marginTop: 14 }}>
              Official resolution explanation
              <textarea
                rows="4"
                value={resolution}
                onChange={(e) => setResolution(e.target.value)}
                maxLength={3000}
                placeholder="Summarize inspected photo evidence and explain the final deposit allocation (minimum 20 characters)..."
                required
              />
            </label>
            <div className="admin-field-help">
              {resolution.trim().length} characters {resolution.trim().length < 20 ? '(minimum 20 required)' : '· Ready to settle'}
            </div>

            {formError && <p className="form-error">{formError}</p>}

            <div className="modal-actions">
              <button type="button" className="button button-quiet" onClick={onClose} disabled={submitting}>
                Cancel
              </button>
              <button type="submit" className="button button-dark" disabled={submitting}>
                {submitting ? 'Settling…' : 'Confirm Settlement'}
              </button>
            </div>
          </form>
        )}

        {modal.type === 'reply_support' && (
          <form onSubmit={handleSubmit}>
            <div className="modal-head">
              <div className="modal-icon"><HelpCircle size={20} /></div>
              <div>
                <h2>Reply to support ticket</h2>
                <p>{modal.ticket.subject} · From {modal.ticket.user?.name}</p>
              </div>
            </div>

            <div className="support-quote-box">
              <strong>Member message:</strong>
              <p>{modal.ticket.message}</p>
            </div>

            <div className="support-status-picker">
              <label className={`support-status-option ${supportStatus === 'in_progress' ? 'active' : ''}`}>
                <input
                  type="radio"
                  name="ticketStatus"
                  checked={supportStatus === 'in_progress'}
                  onChange={() => setSupportStatus('in_progress')}
                />
                <div>
                  <strong>In Progress</strong>
                  <small>Keep ticket open while investigating</small>
                </div>
              </label>
              <label className={`support-status-option ${supportStatus === 'resolved' ? 'active' : ''}`}>
                <input
                  type="radio"
                  name="ticketStatus"
                  checked={supportStatus === 'resolved'}
                  onChange={() => setSupportStatus('resolved')}
                />
                <div>
                  <strong>Resolved</strong>
                  <small>Close ticket with final answer</small>
                </div>
              </label>
            </div>

            <label className="field-label">
              Admin reply
              <textarea
                rows="4"
                value={supportReply}
                onChange={(e) => setSupportReply(e.target.value)}
                maxLength={5000}
                placeholder="Write a clear response for the member..."
                required
              />
            </label>

            {formError && <p className="form-error">{formError}</p>}

            <div className="modal-actions">
              <button type="button" className="button button-quiet" onClick={onClose} disabled={submitting}>
                Cancel
              </button>
              <button type="submit" className="button button-primary" disabled={submitting}>
                {submitting ? 'Sending reply…' : 'Send Reply'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

function AdminLoginView({ onSuccess, setNotice }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const { data } = await adminApi.post('/auth/admin/login', { email, password });
      localStorage.setItem('rental_admin_token', data.token);
      localStorage.setItem('rental_admin_user', JSON.stringify(data.user));
      onSuccess(data.user);
      setNotice({ type: 'success', message: 'Signed in to the RentX Admin Console.' });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="admin-auth-page">
      <div className="admin-auth-card">
        <div className="admin-auth-head">
          <div className="admin-auth-icon"><Lock size={22} /></div>
          <div className="eyebrow">
            <span className="eyebrow-dot" />
            Restricted Operations Access
          </div>
          <h1>Admin Console <em>Sign In</em></h1>
          <p>
            Use your administrator credentials. Admin sessions are isolated from marketplace user accounts.
          </p>
        </div>

        {error && (
          <div className="notice notice-error">
            <AlertTriangle size={16} />
            <span>{error}</span>
          </div>
        )}

        <form className="auth-form" onSubmit={handleSubmit}>
          <label className="field-label">
            Admin email address
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@rentx.app"
              autoComplete="email"
              required
            />
          </label>
          <label className="field-label">
            Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter administrator password"
              autoComplete="current-password"
              required
            />
          </label>
          <button type="submit" className="button button-dark button-wide" disabled={submitting}>
            <span>{submitting ? 'Verifying credentials…' : 'Enter Admin Console'}</span>
            <ChevronRight size={17} />
          </button>
        </form>

        <div className="admin-auth-foot">
          <Link to="/" className="back-link"><ArrowLeft size={15} /> Back to RentX marketplace</Link>
        </div>
      </div>
    </main>
  );
}

function Metric({ icon: Icon, label, value, sub }) {
  return (
    <div className="admin-metric-card">
      <div className="admin-metric-top">
        <span>{label}</span>
        <div className="admin-metric-icon"><Icon size={16} /></div>
      </div>
      <strong>{value}</strong>
      <small>{sub}</small>
    </div>
  );
}

function QueueCard({ icon: Icon, title, value, note, onClick }) {
  const needsAttention = Number(value) > 0;
  return (
    <button type="button" className="queue-card" onClick={onClick}>
      <div className="queue-card-top">
        <div className="queue-icon"><Icon size={18} /></div>
        <span className={`queue-badge ${needsAttention ? 'active' : ''}`}>
          {needsAttention ? `${value} waiting` : 'Clear'}
        </span>
      </div>
      <div className="queue-card-body">
        <span className="queue-value">{value}</span>
        <strong>{title}</strong>
        <p>{note}</p>
      </div>
      <div className="queue-card-foot">
        <span>Open queue</span>
        <ChevronRight size={15} />
      </div>
    </button>
  );
}

function AdminHeading({ title, subtitle }) {
  return (
    <div className="dashboard-section-heading admin-section-heading">
      <div>
        <h2>{title}</h2>
        <p>{subtitle}</p>
      </div>
    </div>
  );
}

function EmptyQueue({ icon: Icon, title, body }) {
  return (
    <div className="admin-empty-card">
      <div className="admin-empty-icon"><Icon size={24} /></div>
      <h3>{title}</h3>
      <p>{body}</p>
    </div>
  );
}
