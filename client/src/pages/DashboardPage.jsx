import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Bell,
  CalendarDays,
  Check,
  ChevronRight,
  CircleHelp,
  Clock,
  HeartHandshake,
  ImagePlus,
  LifeBuoy,
  ListPlus,
  LockKeyhole,
  MapPin,
  Pencil,
  Plus,
  ShieldCheck,
  Sparkles,
  Truck,
  Upload,
  WalletCards,
  Wifi,
  X,
  Zap
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import api, { getErrorMessage } from '../api.js';
import Loading from '../components/Loading.jsx';
import OrderTimelineModal from '../components/OrderTimelineModal.jsx';
import PaymentDialog from '../components/PaymentDialog.jsx';
import { money } from '../format.js';

const date = (value) => new Date(value).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' });
const humanStatus = (value) => {
  const text = (value || '').replaceAll('_', ' ');
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : '';
};

const emptyListingForm = {
  title: '',
  description: '',
  category: 'outdoor',
  pricePerDay: '',
  deposit: '',
  allowBuy: false,
  buyPrice: '',
  bookingMode: 'approval',
  city: '',
  address: ''
};

export default function DashboardPage({ user, notifications = [], onRefreshNotifications, realtimeConnected = false, setNotice }) {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState(() => {
    if (location.hash === '#list') return 'listings';
    if (location.hash === '#identity') return 'account';
    if (location.hash === '#bookings') return 'bookings';
    return 'overview';
  });
  const [showCreateForm, setShowCreateForm] = useState(() => location.hash === '#list');
  const [editingListingId, setEditingListingId] = useState(null);
  const [bookingFilter, setBookingFilter] = useState('all');
  const [selectedBookingId, setSelectedBookingId] = useState(null);
  const [paymentBooking, setPaymentBooking] = useState(null);
  const [saving, setSaving] = useState(false);
  const MAX_LISTING_PHOTOS = 8;
  const MAX_EVIDENCE_PHOTOS = 8;
  const [listingForm, setListingForm] = useState(emptyListingForm);
  const [listingFiles, setListingFiles] = useState([]);
  const [existingListingImages, setExistingListingImages] = useState([]);
  const [kycFile, setKycFile] = useState(null);
  const [supportForm, setSupportForm] = useState({ subject: '', message: '' });

  const { data: bookings = [], isLoading: bookingsLoading } = useQuery({
    queryKey: ['bookings', user._id],
    queryFn: async () => (await api.get('/bookings')).data.bookings
  });
  const { data: listings = [], isLoading: listingsLoading } = useQuery({
    queryKey: ['listings-mine', user._id],
    queryFn: async () => (await api.get('/listings/mine')).data.items
  });
  const { data: tickets = [] } = useQuery({
    queryKey: ['support-tickets', user._id],
    queryFn: async () => (await api.get('/support')).data.tickets
  });
  const { data: kyc = null } = useQuery({
    queryKey: ['kyc-status', user._id],
    queryFn: async () => (await api.get('/auth/kyc')).data
  });

  const loading = bookingsLoading || listingsLoading;

  const invalidateDashboard = () => {
    queryClient.invalidateQueries({ queryKey: ['bookings', user._id] });
    queryClient.invalidateQueries({ queryKey: ['listings-mine', user._id] });
    queryClient.invalidateQueries({ queryKey: ['support-tickets', user._id] });
    queryClient.invalidateQueries({ queryKey: ['kyc-status', user._id] });
    onRefreshNotifications?.();
  };

  useEffect(() => {
    if (location.hash === '#list') {
      setActiveTab('listings');
      setEditingListingId(null);
      setListingForm(emptyListingForm);
      setListingFiles([]);
      setExistingListingImages([]);
      setShowCreateForm(true);
      window.requestAnimationFrame(() => {
        document.getElementById('create-listing')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    } else if (location.hash === '#identity') {
      setActiveTab('account');
    } else if (location.hash === '#bookings') {
      setActiveTab('bookings');
    }
  }, [location.hash]);

  const openCreateListing = () => {
    setActiveTab('listings');
    setEditingListingId(null);
    setListingForm(emptyListingForm);
    setListingFiles([]);
    setExistingListingImages([]);
    setShowCreateForm(true);
    navigate('/dashboard#list', { replace: true });
    window.requestAnimationFrame(() => {
      document.getElementById('create-listing')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const startEditListing = (listing) => {
    setActiveTab('listings');
    setEditingListingId(listing._id);
    setListingForm({
      title: listing.title || '',
      description: listing.description || '',
      category: listing.category || 'outdoor',
      pricePerDay: String(listing.pricePerDay ?? ''),
      deposit: String(listing.deposit ?? ''),
      allowBuy: Boolean(listing.allowBuy),
      buyPrice: listing.buyPrice ? String(listing.buyPrice) : '',
      bookingMode: listing.bookingMode || 'approval',
      city: listing.location?.city || '',
      address: listing.location?.address || ''
    });
    setExistingListingImages(listing.images || []);
    setListingFiles([]);
    setShowCreateForm(true);
    window.requestAnimationFrame(() => {
      document.getElementById('create-listing')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const runAction = async (action, successMessage = 'Changes saved.') => {
    try {
      const response = await action();
      setNotice({ type: 'success', message: response?.data?.message || successMessage });
      invalidateDashboard();
      return true;
    } catch (error) { setNotice({ type: 'error', message: getErrorMessage(error) }); }
    return false;
  };

  const uploadOne = async (file, endpoint, field) => {
    const body = new FormData();
    body.append(field, file);
    return api.post(endpoint, body, { headers: { 'Content-Type': 'multipart/form-data' } });
  };

  const saveListing = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const slotsForNew = Math.max(0, MAX_LISTING_PHOTOS - existingListingImages.length);
      const uploadedImages = await Promise.all(
        listingFiles.slice(0, slotsForNew).map(async (file) => (await uploadOne(file, '/uploads/listing', 'image')).data)
      );
      const mergedImages = [...existingListingImages, ...uploadedImages].slice(0, MAX_LISTING_PHOTOS);

      const payload = {
        ...listingForm,
        pricePerDay: Number(listingForm.pricePerDay),
        deposit: Number(listingForm.deposit),
        allowBuy: Boolean(listingForm.allowBuy),
        buyPrice: listingForm.allowBuy ? Number(listingForm.buyPrice) : undefined,
        bookingMode: listingForm.bookingMode
      };

      if (editingListingId) {
        const existing = listings.find((item) => item._id === editingListingId);
        const existingUrls = (existing?.images || []).map((img) => img.url);
        const mergedUrls = mergedImages.map((img) => img.url);
        const imagesUnchanged = uploadedImages.length === 0
          && existingUrls.length === mergedUrls.length
          && existingUrls.every((url, index) => url === mergedUrls[index]);

        if (!imagesUnchanged) {
          payload.images = mergedImages;
        }

        const onlySettingsChanged = existing
          && existing.title === payload.title
          && existing.description === payload.description
          && existing.category === payload.category
          && Number(existing.pricePerDay) === payload.pricePerDay
          && Number(existing.deposit) === payload.deposit
          && existing.location?.city === payload.city
          && existing.location?.address === payload.address
          && imagesUnchanged;
        const patchBody = onlySettingsChanged
          ? { bookingMode: payload.bookingMode, allowBuy: payload.allowBuy, buyPrice: payload.buyPrice }
          : payload;
        const { data } = await api.patch(`/listings/${editingListingId}`, patchBody);
        setNotice({
          type: 'success',
          message: data.listing?.status === 'approved'
            ? 'Listing booking & pricing settings updated.'
            : 'Listing updated and sent for admin review.'
        });
      } else {
        payload.images = mergedImages;
        await api.post('/listings', payload);
        setNotice({ type: 'success', message: 'Listing submitted for admin review.' });
      }

      setListingForm(emptyListingForm);
      setListingFiles([]);
      setExistingListingImages([]);
      setEditingListingId(null);
      setShowCreateForm(false);
      setActiveTab('listings');
      invalidateDashboard();
    } catch (error) { setNotice({ type: 'error', message: getErrorMessage(error) }); }
    finally { setSaving(false); }
  };

  const submitKyc = async (event) => {
    event.preventDefault();
    if (!kycFile) return;
    setSaving(true);
    try {
      await uploadOne(kycFile, '/auth/kyc', 'document');
      setNotice({ type: 'success', message: 'Identity document submitted privately for review.' });
      setKycFile(null);
      invalidateDashboard();
    } catch (error) { setNotice({ type: 'error', message: getErrorMessage(error) }); }
    finally { setSaving(false); }
  };

  const submitSupport = async (event) => {
    event.preventDefault();
    const success = await runAction(() => api.post('/support', supportForm), 'Support request submitted.');
    if (success) setSupportForm({ subject: '', message: '' });
  };

  const markAllNotificationsRead = async () => {
    try {
      await api.post('/notifications/read-all');
      onRefreshNotifications?.();
    } catch (error) {
      setNotice({ type: 'error', message: getErrorMessage(error) });
    }
  };

  const uploadEvidence = async (bookingId, phase, fileOrFiles, existingCount = 0) => {
    const incoming = (Array.isArray(fileOrFiles) ? fileOrFiles : [fileOrFiles]).filter(Boolean);
    if (!incoming.length) return false;
    const remainingSlots = Math.max(0, MAX_EVIDENCE_PHOTOS - existingCount);
    if (remainingSlots === 0) {
      setNotice({ type: 'error', message: `Maximum ${MAX_EVIDENCE_PHOTOS} ${phase} photos allowed.` });
      return false;
    }
    const batch = incoming.slice(0, remainingSlots);
    try {
      for (const file of batch) {
        await uploadOne(file, `/bookings/${bookingId}/evidence/${phase}`, 'image');
      }
      const message = incoming.length > batch.length
        ? `Uploaded ${batch.length} photo(s) (maximum ${MAX_EVIDENCE_PHOTOS} reached).`
        : batch.length === 1
          ? 'Condition evidence photo saved.'
          : `${batch.length} condition evidence photos saved.`;
      setNotice({ type: 'success', message });
      invalidateDashboard();
      return true;
    } catch (error) {
      setNotice({ type: 'error', message: getErrorMessage(error) });
      invalidateDashboard();
      return false;
    }
  };

  const downloadReport = async (booking) => {
    try {
      const { data } = await api.get(`/bookings/${booking._id}/recovery-report.pdf`, { responseType: 'blob' });
      const url = URL.createObjectURL(data);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `rental-incident-${booking._id}.pdf`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) { setNotice({ type: 'error', message: getErrorMessage(error) }); }
  };

  if (loading) return <Loading label="Loading your dashboard…" />;

  const bookingNeedsAction = (item) => {
    const isOwner = String(item.owner?._id || item.owner) === user._id;
    const hasPickupPhotos = (item.pickupEvidence?.urls?.length || 0) > 0;
    const hasReturnPhotos = (item.returnEvidence?.urls?.length || 0) > 0;
    if (isOwner) {
      return (
        item.status === 'requested'
        || item.status === 'confirmed'
        || item.status === 'return_requested'
        || item.status === 'overdue'
      );
    }
    return (
      item.status === 'approved'
      || (item.status === 'confirmed' && hasPickupPhotos)
      || (item.status === 'return_requested' && hasReturnPhotos)
      || item.status === 'overdue'
    );
  };

  const verified = kyc?.status === 'approved';
  const pendingIncoming = bookings.filter((item) => item.status === 'requested' && String(item.owner?._id || item.owner) === user._id).length;
  const needsAttentionCount = bookings.filter(bookingNeedsAction).length;
  const activeCount = bookings.filter((item) => ['requested', 'approved', 'confirmed', 'active', 'return_requested', 'overdue'].includes(item.status)).length;
  const liveListingsCount = listings.filter((item) => item.status === 'approved').length;

  const filteredBookings = bookings.filter((booking) => {
    if (bookingFilter === 'rent') return booking.orderType !== 'buy';
    if (bookingFilter === 'buy') return booking.orderType === 'buy';
    if (bookingFilter === 'action') return bookingNeedsAction(booking);
    return true;
  });

  const selectedBooking = bookings.find((b) => b._id === selectedBookingId) || null;
  const navItems = [
    ['overview', 'Overview', <Sparkles size={16} />],
    ['bookings', 'Rentals & orders', <CalendarDays size={16} />],
    ['listings', 'My listings', <ListPlus size={16} />],
    ['account', 'Identity & safety', <ShieldCheck size={16} />]
  ];

  const paymentBookingTotal = paymentBooking
    ? (paymentBooking.payment?.amount || 0) + (paymentBooking.payment?.depositAmount || 0)
    : 0;

  return (
    <main className="dashboard-page">
      <div className="dashboard-hero">
        <div className="dashboard-hero-inner">
          <div className="dashboard-hero-copy">
            <div className="dashboard-badge-row">
              <span className="hero-badge"><span className="eyebrow-dot" /> Member Dashboard</span>
              <span className={realtimeConnected ? 'live-pill online' : 'live-pill'}>
                <Wifi size={12} /> {realtimeConnected ? 'Live sync active' : 'Auto-sync fallback'}
              </span>
            </div>
            <h1>Welcome back, <em>{user.name?.split(' ')[0]}</em></h1>
            <p>Manage your rentals, Buy Now orders, published listings, and identity verification from one place.</p>
            <div className="dashboard-hero-actions">
              <button type="button" className="button button-dark button-small" onClick={openCreateListing}>
                <Plus size={15} /> List an item
              </button>
              <Link to="/" className="button button-quiet button-small">
                Browse marketplace <ArrowUpRight size={15} />
              </Link>
            </div>
          </div>

          <div className="dashboard-stats">
            <div>
              <span>Orders &amp; rentals</span>
              <strong>{bookings.length}</strong>
              <small>{activeCount} active or pending</small>
            </div>
            <div>
              <span>Your listings</span>
              <strong>{listings.length}</strong>
              <small>{liveListingsCount} live on RentX</small>
            </div>
            <div>
              <span>Needs action</span>
              <strong>{needsAttentionCount}</strong>
              <small>{pendingIncoming} incoming requests</small>
            </div>
          </div>
        </div>
      </div>

      <div className="dashboard-layout">
        <aside className="dashboard-sidebar">
          <div className="sidebar-user">
            <span className="avatar avatar-large">{user.name?.slice(0, 1).toUpperCase()}</span>
            <div>
              <strong>{user.name}</strong>
              <small>{verified ? 'ID verified' : 'Verification needed'}</small>
            </div>
            <BadgeCheck className={verified ? 'badge-success' : 'badge-muted'} size={18} />
          </div>

          <nav className="dashboard-nav" aria-label="Dashboard sections">
            {navItems.map(([tab, label, icon]) => (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setActiveTab(tab);
                  if (tab === 'listings' && listings.length === 0) setShowCreateForm(true);
                }}
                className={activeTab === tab ? 'dashboard-nav-item selected' : 'dashboard-nav-item'}
              >
                {icon}
                <span>{label}</span>
                {tab === 'bookings' && needsAttentionCount > 0 && <span className="nav-pill">{needsAttentionCount}</span>}
              </button>
            ))}
            <Link to="/support" className="dashboard-nav-item">
              <LifeBuoy size={16} />
              <span>Help &amp; support</span>
            </Link>
          </nav>

          <div className="sidebar-protection">
            <div><LockKeyhole size={16} /></div>
            <strong>Protected handoffs</strong>
            <p>Condition photos, OTP verification codes, and return inspections keep every booking fair.</p>
            <button type="button" className="text-link" onClick={() => setActiveTab('account')}>
              Check verification <ArrowRight size={13} />
            </button>
          </div>
        </aside>

        <section className="dashboard-content">
          {activeTab === 'overview' && (
            <Overview
              bookings={bookings}
              listings={listings}
              user={user}
              verified={verified}
              kycStatus={kyc?.status}
              needsAttentionCount={needsAttentionCount}
              notifications={notifications}
              onMarkAllRead={markAllNotificationsRead}
              setActiveTab={setActiveTab}
              onOpenCreate={openCreateListing}
              onSelectBooking={(booking) => setSelectedBookingId(booking._id)}
              onOpenPayment={(booking) => setPaymentBooking(booking)}
            />
          )}

          {activeTab === 'bookings' && (
            <section>
              <SectionHeading
                title="Rentals & orders"
                text="Click any order to open its step-by-step timeline, upload handoff photos, unlock OTPs, or complete payment."
              />
              <div className="booking-filter-bar" role="tablist" aria-label="Filter bookings">
                {[
                  ['all', `All (${bookings.length})`],
                  ['rent', `Rentals (${bookings.filter((b) => b.orderType !== 'buy').length})`],
                  ['buy', `Buy Now (${bookings.filter((b) => b.orderType === 'buy').length})`],
                  ['action', `Action needed (${needsAttentionCount})`]
                ].map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={bookingFilter === key}
                    className={bookingFilter === key ? 'category-tab active' : 'category-tab'}
                    onClick={() => setBookingFilter(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="booking-list">
                {filteredBookings.length ? (
                  filteredBookings.map((booking) => (
                    <BookingCard
                      key={booking._id}
                      booking={booking}
                      user={user}
                      runAction={runAction}
                      downloadReport={downloadReport}
                      onOpenTimeline={() => setSelectedBookingId(booking._id)}
                      onOpenPayment={() => setPaymentBooking(booking)}
                    />
                  ))
                ) : (
                  <EmptyState
                    icon={<CalendarDays size={20} />}
                    title={bookingFilter === 'all' ? 'No bookings or orders yet' : 'Nothing in this filter'}
                    text={bookingFilter === 'all' ? 'Browse approved listings to rent or buy from verified owners.' : 'Switch back to All to see your complete order history.'}
                    action={bookingFilter === 'all' ? (
                      <Link to="/" className="button button-dark button-small">Explore listings <ArrowRight size={15} /></Link>
                    ) : (
                      <button type="button" className="button button-quiet button-small" onClick={() => setBookingFilter('all')}>Show all orders</button>
                    )}
                  />
                )}
              </div>

              <SupportInline tickets={tickets} form={supportForm} setForm={setSupportForm} onSubmit={submitSupport} />
            </section>
          )}

          {activeTab === 'listings' && (
            <section>
              <SectionHeading
                title="My listings"
                text="Choose Instant Booking or Owner Approval, set Rent and optional Buy Now pricing, or edit existing listings."
                action={(
                  <button
                    type="button"
                    className={showCreateForm ? 'button button-quiet button-small' : 'button button-dark button-small'}
                    onClick={() => {
                      if (showCreateForm) {
                        setShowCreateForm(false);
                        setEditingListingId(null);
                        setListingForm(emptyListingForm);
                      } else {
                        setEditingListingId(null);
                        setListingForm(emptyListingForm);
                        setShowCreateForm(true);
                      }
                    }}
                  >
                    {showCreateForm ? <><X size={15} /> Close form</> : <><Plus size={15} /> Create listing</>}
                  </button>
                )}
              />

              {(showCreateForm || listings.length === 0) && (
                <ListingForm
                  form={listingForm}
                  setForm={setListingForm}
                  files={listingFiles}
                  setFiles={setListingFiles}
                  existingImages={existingListingImages}
                  setExistingImages={setExistingListingImages}
                  verified={verified}
                  editing={Boolean(editingListingId)}
                  onCancelEdit={() => {
                    setEditingListingId(null);
                    setListingForm(emptyListingForm);
                    setListingFiles([]);
                    setExistingListingImages([]);
                    setShowCreateForm(false);
                  }}
                  onSubmit={saveListing}
                  saving={saving}
                  onGoVerify={() => setActiveTab('account')}
                  setNotice={setNotice}
                />
              )}

              <div className="owner-listing-grid">
                {listings.length ? (
                  listings.map((listing) => (
                    <article key={listing._id} className="owner-listing">
                      <div className="owner-listing-photo">
                        <img src={listing.images?.[0]?.url || '/demo/item.svg'} alt={listing.title} />
                        <span className={`status-pill status-${listing.status}`}>{humanStatus(listing.status)}</span>
                      </div>
                      <div className="owner-listing-body">
                        <div className="owner-listing-meta-row">
                          <span className="owner-listing-category">{humanStatus(listing.category)} · {listing.location?.city}</span>
                          <span className={listing.bookingMode === 'instant' ? 'booking-mode-pill instant' : 'booking-mode-pill'}>
                            {listing.bookingMode === 'instant' ? <><Zap size={11} /> Instant</> : <><Clock size={11} /> Approval</>}
                          </span>
                        </div>
                        <h3>{listing.title}</h3>
                        <div className="owner-listing-price">
                          <strong>{money(listing.pricePerDay)}</strong> / day
                          <span> · {money(listing.deposit)} deposit</span>
                          {listing.allowBuy && listing.buyPrice ? <span> · Buy <strong>{money(listing.buyPrice)}</strong></span> : null}
                        </div>
                        {listing.reviewNote && <p className="review-note">Admin note: {listing.reviewNote}</p>}
                        <div className="owner-listing-actions">
                          <button type="button" className="button button-quiet button-small" onClick={() => startEditListing(listing)}>
                            <Pencil size={13} /> Edit
                          </button>
                          {listing.status === 'approved' && (
                            <Link to={`/listings/${listing._id}`} className="text-link owner-listing-link">
                              View public listing <ArrowUpRight size={14} />
                            </Link>
                          )}
                        </div>
                      </div>
                    </article>
                  ))
                ) : (
                  <div className="empty-listings compact-empty">
                    <div className="empty-icon"><ListPlus size={21} /></div>
                    <h3>No listings published yet</h3>
                    <p>Fill out the form above to submit your first item for approval.</p>
                  </div>
                )}
              </div>
            </section>
          )}

          {activeTab === 'account' && (
            <section>
              <SectionHeading
                title="Identity & safety"
                text="Private identity verification is required before renting, buying, or listing items."
              />
              <div className="safety-card">
                <div className="safety-card-head">
                  <div className="safety-icon"><ShieldCheck size={21} /></div>
                  <div>
                    <span className="safety-kicker">Private verification</span>
                    <h3>Government ID review</h3>
                  </div>
                  <span className={`status-pill status-${kyc?.status || 'not_submitted'}`}>
                    {humanStatus(kyc?.status || 'not submitted')}
                  </span>
                </div>
                <p>
                  Your document is stored in private authenticated storage and reviewed only by an administrator. It is never shown on your public profile.
                </p>
                {kyc?.status === 'rejected' && kyc.reviewerNote && (
                  <div className="review-note">Reviewer feedback: {kyc.reviewerNote}</div>
                )}
                {kyc?.status !== 'approved' && (
                  <form className="kyc-upload-form" onSubmit={submitKyc}>
                    <label className="file-drop">
                      <Upload size={19} />
                      <span>{kycFile ? kycFile.name : 'Choose a clear ID photo (JPEG, PNG, or WebP)'}</span>
                      <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setKycFile(event.target.files[0] || null)} required />
                    </label>
                    <button disabled={saving || !kycFile} className="button button-dark">
                      {saving ? 'Submitting…' : 'Submit for review'} <ArrowRight size={15} />
                    </button>
                  </form>
                )}
                {verified && (
                  <p className="verified-copy">
                    <Check size={16} /> Your identity is verified. You can rent, buy, and list items.
                  </p>
                )}
              </div>

              <div className="privacy-callout">
                <LockKeyhole size={18} />
                <div>
                  <strong>Privacy &amp; evidence protection</strong>
                  <p>Identity documents, condition photos, and dispute evidence are restricted to the transaction participants and authorized administrators.</p>
                </div>
              </div>
            </section>
          )}
        </section>
      </div>

      {/* Interactive Order Timeline Drawer/Modal */}
      <OrderTimelineModal
        booking={selectedBooking}
        user={user}
        onClose={() => setSelectedBookingId(null)}
        runAction={runAction}
        uploadEvidence={uploadEvidence}
        downloadReport={downloadReport}
        onOpenPayment={(booking) => setPaymentBooking(booking)}
      />

      {/* Payment Summary & Processing Dialog for Approved Rentals */}
      <PaymentDialog
        open={Boolean(paymentBooking)}
        title="Complete rental payment"
        subtitle={paymentBooking?.listing?.title}
        lines={paymentBooking ? [
          { label: 'Rental charges', amount: (paymentBooking.payment?.amount || 0) - (paymentBooking.payment?.deliveryFee || 0) },
          {
            label: paymentBooking.fulfillment?.mode === 'delivery' ? 'Pickup & drop delivery' : 'Direct pickup',
            amount: paymentBooking.payment?.deliveryFee || 0,
            display: paymentBooking.payment?.deliveryFee ? money(paymentBooking.payment.deliveryFee) : 'Free (₹0)'
          },
          { label: 'Refundable security deposit', amount: paymentBooking.payment?.depositAmount || 0 }
        ] : []}
        totalAmount={paymentBookingTotal}
        confirmLabel={`Confirm & Pay ${money(paymentBookingTotal)}`}
        successTitle="Payment successful!"
        successMessage="Your booking is confirmed. Once the owner uploads pickup photos, your 6-digit pickup OTP will arrive by email and appear in your Order Timeline."
        onConfirm={async () => {
          const { data } = await api.post(`/bookings/${paymentBooking._id}/pay`);
          invalidateDashboard();
          return data;
        }}
        onClose={() => setPaymentBooking(null)}
        onGoDashboard={() => {
          const id = paymentBooking?._id;
          setPaymentBooking(null);
          if (id) setSelectedBookingId(id);
        }}
      />
    </main>
  );
}

function SectionHeading({ title, text, action }) {
  return (
    <div className="section-heading dashboard-section-heading">
      <div>
        <h2>{title}</h2>
        <p>{text}</p>
      </div>
      {action}
    </div>
  );
}

function Overview({ bookings, listings, user, verified, kycStatus, needsAttentionCount, notifications, onMarkAllRead, setActiveTab, onOpenCreate, onSelectBooking, onOpenPayment }) {
  const recent = bookings.slice(0, 3);
  const unreadCount = notifications.filter((item) => !item.readAt).length;

  return (
    <>
      {!verified && (
        <div className="verify-banner">
          <div className="verify-banner-copy">
            <ShieldCheck size={20} />
            <div>
              <strong>
                {kycStatus === 'pending'
                  ? 'Your identity check is under review'
                  : 'Complete identity verification to unlock renting, buying, and listing'}
              </strong>
              <p>
                {kycStatus === 'pending'
                  ? 'An administrator is reviewing your uploaded ID document.'
                  : 'Upload a clear photo ID once so you can book rentals, Buy Now, or publish items.'}
              </p>
            </div>
          </div>
          <button type="button" className="button button-dark button-small" onClick={() => setActiveTab('account')}>
            {kycStatus === 'pending' ? 'View status' : 'Verify identity'} <ArrowRight size={15} />
          </button>
        </div>
      )}

      <div className="quick-stats">
        <div>
          <div className="quick-icon"><WalletCards size={18} /></div>
          <span>Total orders &amp; rentals</span>
          <strong>{bookings.length}</strong>
          <small>Rentals and Buy Now purchases</small>
        </div>
        <div>
          <div className="quick-icon"><HeartHandshake size={18} /></div>
          <span>Live listings</span>
          <strong>{listings.filter((item) => item.status === 'approved').length}</strong>
          <small>{listings.length} total created by you</small>
        </div>
        <div>
          <div className="quick-icon"><Bell size={18} /></div>
          <span>Needs attention</span>
          <strong>{needsAttentionCount}</strong>
          <small>Approvals, payments, or handoffs</small>
        </div>
      </div>

      {notifications.length > 0 && (
        <div className="dashboard-inbox">
          <div className="recent-header">
            <div>
              <h3>Recent updates</h3>
              <p className="recent-sub">{unreadCount > 0 ? `${unreadCount} unread notifications` : 'All caught up'}</p>
            </div>
            {unreadCount > 0 && (
              <button type="button" className="text-button" onClick={onMarkAllRead}>
                Mark all as read
              </button>
            )}
          </div>
          {notifications.slice(0, 5).map((notification) => (
            <article key={notification._id} className={notification.readAt ? 'inbox-item read' : 'inbox-item'}>
              <span className="inbox-dot" />
              <div>
                <strong>{notification.title}</strong>
                <p>{notification.message}</p>
                <small>{new Date(notification.createdAt).toLocaleString('en-IN')}</small>
              </div>
            </article>
          ))}
        </div>
      )}

      <div className="recent-header">
        <div>
          <h3>Recent activity</h3>
          <p className="recent-sub">Click any item to open its step-by-step order timeline</p>
        </div>
        <button type="button" className="text-link" onClick={() => setActiveTab('bookings')}>
          View all <ArrowRight size={15} />
        </button>
      </div>

      {recent.length ? (
        <div className="booking-list">
          {recent.map((booking) => (
            <BookingCard
              key={booking._id}
              booking={booking}
              user={user}
              runAction={() => {}}
              downloadReport={() => {}}
              onOpenTimeline={() => onSelectBooking(booking)}
              onOpenPayment={() => onOpenPayment(booking)}
              compact
            />
          ))}
        </div>
      ) : (
        <div className="empty-state slim-empty">
          <span className="empty-icon"><CalendarDays size={19} /></span>
          <div>
            <strong>No orders or rentals yet</strong>
            <p>Browse verified listings nearby to get started.</p>
          </div>
          <Link to="/" className="button button-quiet button-small">Browse listings <ArrowRight size={15} /></Link>
        </div>
      )}

      <section className="overview-lower">
        <div className="recent-header">
          <div>
            <h3>Quick actions</h3>
            <p className="recent-sub">Jump directly to common tasks</p>
          </div>
        </div>
        <div className="next-step-grid">
          <button type="button" onClick={onOpenCreate} className="next-step-card">
            <span className="next-icon"><Plus size={18} /></span>
            <span className="next-copy">
              <strong>List an item</strong>
              <small>Set daily rent, booking mode, and Buy Now price</small>
            </span>
            <ChevronRight size={18} />
          </button>
          <button type="button" onClick={() => setActiveTab('account')} className="next-step-card">
            <span className="next-icon"><ShieldCheck size={18} /></span>
            <span className="next-copy">
              <strong>Identity verification</strong>
              <small>{verified ? 'Your ID is verified and active' : 'Submit your ID for marketplace access'}</small>
            </span>
            <ChevronRight size={18} />
          </button>
          <Link to="/support" className="next-step-card">
            <span className="next-icon"><CircleHelp size={18} /></span>
            <span className="next-copy">
              <strong>Help &amp; support</strong>
              <small>Message the RentX operations team</small>
            </span>
            <ChevronRight size={18} />
          </Link>
        </div>
      </section>
    </>
  );
}

function BookingCard({ booking, user, runAction, downloadReport, onOpenTimeline, onOpenPayment, compact = false }) {
  const owner = String(booking.owner?._id || booking.owner) === user._id;
  const status = booking.status;
  const [busy, setBusy] = useState(false);
  const doAction = async (action, message) => { setBusy(true); const success = await runAction(action, message); setBusy(false); return success; };

  const image = booking.listing?.images?.[0]?.url || '/demo/item.svg';
  const isBuy = booking.orderType === 'buy';
  const isDelivery = booking.fulfillment?.mode === 'delivery';
  const deliveryFee = booking.payment?.deliveryFee || 0;
  const pickupLoc = booking.fulfillment?.pickupAddress || [booking.listing?.location?.address, booking.listing?.location?.city].filter(Boolean).join(', ');

  return (
    <article className={`booking-row clickable ${compact ? 'booking-row-compact' : ''}`} onClick={onOpenTimeline}>
      <div className="booking-row-main">
        <img className="booking-thumb" src={image} alt={booking.listing?.title || 'Item'} />
        <div className="booking-row-info">
          <div className="booking-row-title">
            <h3>{booking.listing?.title || 'Rental item'}</h3>
            <span className={`status-pill status-${status}`}>{humanStatus(status)}</span>
            <span className="order-type-pill">{isBuy ? 'Buy Now' : 'Rental'}</span>
            <span className="fulfillment-pill">
              {isDelivery
                ? <><Truck size={13} /> Delivery{deliveryFee > 0 ? ` (${money(deliveryFee)})` : ''}</>
                : <><MapPin size={13} /> Direct pickup (Free)</>}
            </span>
          </div>
          <p>{owner ? `${isBuy ? 'Buyer' : 'Renter'}: ${booking.renter?.name}` : `${isBuy ? 'Seller' : 'Owner'}: ${booking.owner?.name}`}</p>
          <div className="booking-row-meta">
            {!isBuy && <span><CalendarDays size={14} /> {date(booking.startAt)} – {date(booking.endAt)}</span>}
            <span>
              <WalletCards size={14} /> {money(booking.payment?.amount)}
              {booking.payment?.depositAmount > 0 ? ` + ${money(booking.payment?.depositAmount)} deposit` : ''}
            </span>
          </div>
          {!compact && pickupLoc && (
            <div className="booking-logistics">
              <small><strong>Pickup location:</strong> {pickupLoc}</small>
              {isDelivery && booking.fulfillment?.dropAddress && <small><strong>Drop address:</strong> {booking.fulfillment.dropAddress}</small>}
              {isDelivery && (
                <small>
                  <strong>Tracking:</strong> {humanStatus(booking.fulfillment?.trackingStatus)}
                  {booking.fulfillment?.trackingCode ? ` · ${booking.fulfillment.trackingCode}` : ''}
                  {booking.fulfillment?.courierName ? ` (${booking.fulfillment.courierName})` : ''}
                </small>
              )}
            </div>
          )}
        </div>
      </div>

      {!compact && (
        <div className="booking-actions" onClick={(event) => event.stopPropagation()}>
          <button type="button" className="button button-quiet button-small" onClick={onOpenTimeline}>
            Order timeline &amp; handoff <ArrowRight size={14} />
          </button>

          {owner && status === 'requested' && (
            <>
              <button disabled={busy} className="button button-primary button-small" onClick={() => doAction(() => api.post(`/bookings/${booking._id}/decision`, { action: 'approve' }), 'Request approved. Renter can now complete payment.')}>
                Approve
              </button>
              <button disabled={busy} className="button button-quiet button-small" onClick={() => doAction(() => api.post(`/bookings/${booking._id}/decision`, { action: 'decline' }), 'Request declined.')}>
                Decline
              </button>
            </>
          )}

          {!owner && status === 'approved' && (
            <button type="button" className="button button-dark button-small" onClick={onOpenPayment}>
              Pay &amp; confirm <ArrowRight size={14} />
            </button>
          )}

          {['requested', 'approved'].includes(status) && booking.payment?.status === 'unpaid' && (
            <button type="button" className="text-button dispute-button" onClick={() => doAction(() => api.post(`/bookings/${booking._id}/cancel`), 'Unpaid request cancelled.')}>
              Cancel request
            </button>
          )}

          {booking.recoveryCase?.openedAt && (
            <button type="button" className="text-link report-button" onClick={() => downloadReport(booking)}>
              <ArrowDownToLine size={14} /> Incident PDF
            </button>
          )}
        </div>
      )}
    </article>
  );
}

function FilePhotoPreview({ file, onRemove }) {
  const [previewUrl, setPreviewUrl] = useState('');

  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  return (
    <div className="listing-photo-tile">
      {previewUrl && <img src={previewUrl} alt={file.name} />}
      <span className="listing-photo-badge new">New</span>
      <button
        type="button"
        className="listing-photo-remove"
        onClick={onRemove}
        aria-label={`Remove ${file.name}`}
      >
        <X size={13} />
      </button>
    </div>
  );
}

function ListingForm({
  form,
  setForm,
  files,
  setFiles,
  existingImages = [],
  setExistingImages,
  verified,
  editing,
  onCancelEdit,
  onSubmit,
  saving,
  onGoVerify,
  setNotice
}) {
  const MAX_PHOTOS = 8;
  const totalPhotos = existingImages.length + files.length;
  const remainingSlots = Math.max(0, MAX_PHOTOS - totalPhotos);
  const update = (key) => (event) => setForm((value) => ({ ...value, [key]: event.target.value }));

  const handleAddPhotos = (event) => {
    const picked = Array.from(event.target.files || []);
    event.target.value = '';
    if (!picked.length) return;
    if (remainingSlots <= 0) {
      setNotice?.({ type: 'error', message: `Up to ${MAX_PHOTOS} photos are allowed. Remove a photo first to add another.` });
      return;
    }
    const existingKeys = new Set(files.map((item) => `${item.name}:${item.size}:${item.lastModified}`));
    const uniquePicked = picked.filter((item) => !existingKeys.has(`${item.name}:${item.size}:${item.lastModified}`));
    const accepted = uniquePicked.slice(0, remainingSlots);
    if (accepted.length < picked.length) {
      setNotice?.({
        type: 'error',
        message: accepted.length
          ? `Added ${accepted.length} photo(s). Duplicate files are skipped and up to ${MAX_PHOTOS} photos are supported.`
          : `No new photos added (duplicate file or ${MAX_PHOTOS}-photo limit reached).`
      });
    }
    if (accepted.length) {
      setFiles((prev) => [...prev, ...accepted].slice(0, Math.max(0, MAX_PHOTOS - existingImages.length)));
    }
  };

  return (
    <form id="create-listing" className="listing-create-form" onSubmit={onSubmit}>
      <div className="form-section-head">
        <div>
          <h3>{editing ? 'Edit listing' : 'Create a new listing'}</h3>
          <p className="form-section-sub">
            {editing
              ? 'Update booking mode or Buy Now settings right away. Editing text/pricing resubmits for review.'
              : 'Set your rental rate, booking preference, optional Buy Now price, and pickup location.'}
          </p>
        </div>
        <span className={`status-pill ${verified ? 'status-approved' : 'status-pending'}`}>
          {verified ? 'Verified to publish' : 'Verification required'}
        </span>
      </div>

      {!verified && (
        <div className="inline-warning">
          <ShieldCheck size={17} />
          <span>
            Complete identity verification in <button type="button" onClick={onGoVerify}>Identity &amp; safety</button> before publishing a listing.
          </span>
        </div>
      )}

      <div className="form-grid">
        <label className="field-label">
          Item title
          <input value={form.title} onChange={update('title')} minLength="5" maxLength="120" required placeholder="e.g. Canon EOS Mirrorless Camera Kit" />
        </label>
        <label className="field-label">
          Category
          <select value={form.category} onChange={update('category')}>
            <option value="outdoor">Outdoors</option>
            <option value="tools">Tools</option>
            <option value="electronics">Electronics</option>
            <option value="home">Home</option>
            <option value="events">Events</option>
            <option value="vehicles">Vehicles</option>
            <option value="other">Other</option>
          </select>
        </label>
        <label className="field-label">
          Rent price per day (₹)
          <input type="number" min="1" step="1" value={form.pricePerDay} onChange={update('pricePerDay')} required placeholder="e.g. 500" />
        </label>
        <label className="field-label">
          Refundable security deposit (₹)
          <input type="number" min="0" step="1" value={form.deposit} onChange={update('deposit')} required placeholder="e.g. 2000" />
        </label>

        <div className="booking-mode-picker form-full">
          <span className="field-label-title">Booking mode</span>
          <div className="booking-mode-grid">
            <label className={form.bookingMode === 'approval' ? 'booking-mode-card active' : 'booking-mode-card'}>
              <input
                type="radio"
                name="bookingMode"
                value="approval"
                checked={form.bookingMode === 'approval'}
                onChange={update('bookingMode')}
              />
              <Clock size={16} />
              <div>
                <strong>Owner approval required</strong>
                <small>Review requests first; renter pays after you approve.</small>
              </div>
            </label>
            <label className={form.bookingMode === 'instant' ? 'booking-mode-card active' : 'booking-mode-card'}>
              <input
                type="radio"
                name="bookingMode"
                value="instant"
                checked={form.bookingMode === 'instant'}
                onChange={update('bookingMode')}
              />
              <Zap size={16} />
              <div>
                <strong>Instant automatic booking</strong>
                <small>Anyone can book &amp; pay right away when dates are open.</small>
              </div>
            </label>
          </div>
        </div>

        <label className="buy-toggle-row form-full">
          <input
            type="checkbox"
            checked={Boolean(form.allowBuy)}
            onChange={(event) => setForm((value) => ({ ...value, allowBuy: event.target.checked, buyPrice: event.target.checked ? value.buyPrice : '' }))}
          />
          <span>Also allow users to Buy Now (offer this product for direct purchase)</span>
        </label>

        {form.allowBuy && (
          <label className="field-label form-full">
            Final Buy Now price (₹)
            <input type="number" min="1" step="1" value={form.buyPrice} onChange={update('buyPrice')} required placeholder="e.g. 12500" />
          </label>
        )}

        <label className="field-label">
          City
          <input value={form.city} onChange={update('city')} required maxLength="100" placeholder="e.g. Bengaluru, Mumbai, Pune" />
        </label>
        <label className="field-label">
          Pickup address
          <input value={form.address} onChange={update('address')} required maxLength="250" placeholder="Street, area, and landmark" />
        </label>
        <label className="field-label form-full">
          Description
          <textarea
            value={form.description}
            onChange={update('description')}
            required
            minLength="20"
            maxLength="5000"
            rows="4"
            placeholder="Describe condition, included accessories, and any usage notes."
          />
        </label>
      </div>

      <div className="listing-photos-section">
        <div className="listing-photos-head">
          <span className="field-label-title">Product photos ({totalPhotos}/{MAX_PHOTOS})</span>
          <small>Select multiple at once or add photos one by one without replacing previous ones.</small>
        </div>

        {remainingSlots > 0 && (
          <label className="file-drop listing-image-drop">
            <ImagePlus size={19} />
            <span>
              {totalPhotos > 0
                ? `Add another photo (${remainingSlots} slot${remainingSlots === 1 ? '' : 's'} left)`
                : 'Upload up to 8 product photos (JPEG, PNG, or WebP)'}
            </span>
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={handleAddPhotos} />
          </label>
        )}

        {totalPhotos > 0 && (
          <div className="listing-photo-grid">
            {existingImages.map((image, index) => (
              <div key={`${image.url}-${index}`} className="listing-photo-tile">
                <img src={image.url} alt={`Listing photo ${index + 1}`} />
                <span className="listing-photo-badge">Saved</span>
                <button
                  type="button"
                  className="listing-photo-remove"
                  onClick={() => setExistingImages((prev) => prev.filter((_, idx) => idx !== index))}
                  aria-label={`Remove saved photo ${index + 1}`}
                >
                  <X size={13} />
                </button>
              </div>
            ))}
            {files.map((file, index) => (
              <FilePhotoPreview
                key={`${file.name}-${file.size}-${file.lastModified}-${index}`}
                file={file}
                onRemove={() => setFiles((prev) => prev.filter((_, idx) => idx !== index))}
              />
            ))}
            {remainingSlots > 0 && (
              <label className="listing-photo-add-tile">
                <Plus size={18} />
                <span>Add photo</span>
                <input hidden type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={handleAddPhotos} />
              </label>
            )}
          </div>
        )}
      </div>

      <div className="form-submit-row">
        <p>{editing ? 'Booking mode and Buy Now updates apply immediately on approved listings.' : 'Listings are reviewed by an administrator before appearing in public search.'}</p>
        <div className="form-submit-buttons">
          {editing && (
            <button type="button" className="button button-quiet" onClick={onCancelEdit}>Cancel</button>
          )}
          <button disabled={saving || !verified} className="button button-dark">
            {saving ? 'Saving…' : editing ? 'Save changes' : 'Submit listing'} <ArrowRight size={15} />
          </button>
        </div>
      </div>
    </form>
  );
}

function EmptyState({ icon, title, text, action }) {
  return <div className="empty-listings"><div className="empty-icon">{icon}</div><h3>{title}</h3><p>{text}</p>{action}</div>;
}

function SupportInline({ tickets, form, setForm, onSubmit }) {
  const update = (key) => (event) => setForm((value) => ({ ...value, [key]: event.target.value }));
  return (
    <section className="support-inline">
      <SectionHeading title="Support tickets" text="Need help with a booking, delivery, or deposit? Send a message to our team." />
      <form className="support-form" onSubmit={onSubmit}>
        <label className="field-label">Subject<input value={form.subject} onChange={update('subject')} required minLength="4" maxLength="160" placeholder="Short summary of your issue" /></label>
        <label className="field-label">Message<textarea value={form.message} onChange={update('message')} required minLength="10" maxLength="5000" rows="4" placeholder="Include booking details if relevant." /></label>
        <button className="button button-dark">Send to support <ArrowRight size={15} /></button>
      </form>
      <div className="ticket-list">
        {tickets.map((ticket) => (
          <article key={ticket._id}>
            <span className={`status-pill status-${ticket.status}`}>{humanStatus(ticket.status)}</span>
            <strong>{ticket.subject}</strong>
            <small>{date(ticket.createdAt)}</small>
            {ticket.response && <p>{ticket.response}</p>}
          </article>
        ))}
      </div>
    </section>
  );
}
