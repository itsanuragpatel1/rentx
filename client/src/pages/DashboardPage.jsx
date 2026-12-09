import { AlertTriangle, ArrowDownToLine, ArrowRight, BadgeCheck, Bell, CalendarDays, Camera, Check, ChevronRight, CircleHelp, HeartHandshake, ImagePlus, LifeBuoy, ListPlus, LockKeyhole, MapPin, Plus, ShieldCheck, Sparkles, Truck, Upload, WalletCards } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { getErrorMessage } from '../api.js';
import Loading from '../components/Loading.jsx';
import { money } from '../format.js';

const date = (value) => new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const humanStatus = (value) => (value || '').replaceAll('_', ' ');

export default function DashboardPage({ user, notifications = [], setNotice }) {
  const [bookings, setBookings] = useState([]);
  const [listings, setListings] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [kyc, setKyc] = useState(null);
  const [activeTab, setActiveTab] = useState(() => {
    if (window.location.hash === '#list') return 'listings';
    if (window.location.hash === '#identity') return 'account';
    return 'overview';
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [codes, setCodes] = useState({});
  const [listingForm, setListingForm] = useState({ title: '', description: '', category: 'outdoor', pricePerDay: '', deposit: '', allowBuy: false, buyPrice: '', city: '', address: '' });
  const [listingFiles, setListingFiles] = useState([]);
  const [kycFile, setKycFile] = useState(null);
  const [supportForm, setSupportForm] = useState({ subject: '', message: '' });
  const [reviews, setReviews] = useState({});

  const load = useCallback(async () => {
    try {
      const [bookingData, listingData, ticketData, kycData] = await Promise.all([
        api.get('/bookings'), api.get('/listings/mine'), api.get('/support'), api.get('/auth/kyc')
      ]);
      setBookings(bookingData.data.bookings);
      setListings(listingData.data.items);
      setTickets(ticketData.data.tickets);
      setKyc(kycData.data);
    } catch (error) {
      setNotice({ type: 'error', message: getErrorMessage(error) });
    } finally { setLoading(false); }
  }, [setNotice]);

  useEffect(() => { load(); }, [load]);

  const runAction = async (action, successMessage = 'Changes saved.') => {
    try {
      const response = await action();
      if (response?.data?.pickupOtp) setNotice({ type: 'success', message: `Payment simulated. Your pickup code is ${response.data.pickupOtp} — show it to the owner.` });
      else if (response?.data?.returnOtp) setNotice({ type: 'success', message: `Return code: ${response.data.returnOtp}. Show it to the owner at handoff.` });
      else setNotice({ type: 'success', message: successMessage });
      await load();
      return true;
    } catch (error) { setNotice({ type: 'error', message: getErrorMessage(error) }); }
    return false;
  };

  const uploadOne = async (file, endpoint, field) => {
    const body = new FormData();
    body.append(field, file);
    return api.post(endpoint, body, { headers: { 'Content-Type': 'multipart/form-data' } });
  };

  const createListing = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const images = await Promise.all(listingFiles.slice(0, 8).map(async (file) => (await uploadOne(file, '/uploads/listing', 'image')).data));
      await api.post('/listings', {
        ...listingForm,
        pricePerDay: Number(listingForm.pricePerDay),
        deposit: Number(listingForm.deposit),
        allowBuy: Boolean(listingForm.allowBuy),
        buyPrice: listingForm.allowBuy ? Number(listingForm.buyPrice) : undefined,
        images
      });
      setNotice({ type: 'success', message: 'Your listing is submitted for approval.' });
      setListingForm({ title: '', description: '', category: 'outdoor', pricePerDay: '', deposit: '', allowBuy: false, buyPrice: '', city: '', address: '' });
      setListingFiles([]);
      setActiveTab('listings');
      await load();
    } catch (error) { setNotice({ type: 'error', message: getErrorMessage(error) }); }
    finally { setSaving(false); }
  };

  const submitKyc = async (event) => {
    event.preventDefault();
    if (!kycFile) return;
    setSaving(true);
    try {
      await uploadOne(kycFile, '/auth/kyc', 'document');
      setNotice({ type: 'success', message: 'Your identity document is submitted privately for review.' });
      setKycFile(null);
      await load();
    } catch (error) { setNotice({ type: 'error', message: getErrorMessage(error) }); }
    finally { setSaving(false); }
  };

  const submitSupport = async (event) => {
    event.preventDefault();
    const success = await runAction(() => api.post('/support', supportForm), 'Your support request is in the queue.');
    if (success) setSupportForm({ subject: '', message: '' });
  };

  const uploadEvidence = async (bookingId, phase, file) => {
    await runAction(() => uploadOne(file, `/bookings/${bookingId}/evidence/${phase}`, 'image'), 'Private condition evidence saved.');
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

  if (loading) return <Loading />;
  const pendingIncoming = bookings.filter((item) => item.status === 'requested' && item.owner?._id === user._id).length;
  const activeCount = bookings.filter((item) => ['confirmed', 'active', 'return_requested', 'overdue'].includes(item.status) && [item.owner?._id, item.renter?._id].includes(user._id)).length;
  const verified = kyc?.status === 'approved';

  return <main className="dashboard-page">
    <div className="dashboard-hero">
      <div className="dashboard-hero-copy"><span className="eyebrow"><span className="eyebrow-dot" /> Your RentX dashboard</span><h1>Good morning,<br /><em>{user.name?.split(' ')[0]}.</em></h1><p>Here’s what’s happening with your rentals and the good things you’re sharing.</p></div>
      <div className="dashboard-art"><div className="dashboard-art-circle"><Sparkles size={30} /></div><div className="dashboard-art-caption">GOOD THINGS<br />ARE IN MOTION <ArrowRight size={13} /></div><span className="dashboard-orbit orbit-a" /><span className="dashboard-orbit orbit-b" /></div>
      <div className="dashboard-stats"><div><span>YOUR RENTALS</span><strong>{bookings.filter((item) => String(item.renter?._id) === user._id).length.toString().padStart(2, '0')}</strong><small>past & present</small></div><div><span>SHARED ITEMS</span><strong>{listings.length.toString().padStart(2, '0')}</strong><small>{listings.filter((item) => item.status === 'approved').length} live in the neighborhood</small></div><div><span>TO YOUR ATTENTION</span><strong>{pendingIncoming.toString().padStart(2, '0')}</strong><small>requests to review</small></div></div>
    </div>
    <div className="dashboard-layout">
      <aside className="dashboard-sidebar">
        <div className="sidebar-user"><span className="avatar avatar-large">{user.name?.slice(0, 1).toUpperCase()}</span><div><strong>{user.name}</strong><small>{verified ? 'Verified community member' : 'Community member'}</small></div><BadgeCheck className={verified ? 'badge-success' : 'badge-muted'} size={17} /></div>
        <nav className="dashboard-nav">
          {[['overview', 'Overview', <Sparkles size={16} />], ['bookings', 'My rentals', <CalendarDays size={16} />], ['listings', 'My listings', <ListPlus size={16} />], ['account', 'Identity & safety', <ShieldCheck size={16} />]].map(([tab, label, icon]) => <button key={tab} onClick={() => setActiveTab(tab)} className={activeTab === tab ? 'dashboard-nav-item selected' : 'dashboard-nav-item'}>{icon}{label}{tab === 'bookings' && activeCount > 0 && <span className="nav-pill">{activeCount}</span>}</button>)}
          <Link to="/support" className="dashboard-nav-item"><LifeBuoy size={16} />Help & support</Link>
        </nav>
        <div className="sidebar-protection"><div><LockKeyhole size={15} /></div><strong>A safer way to share.</strong><p>Photo evidence and verified handoffs help every rental feel right.</p><span>HOW PROTECTION WORKS <ArrowRight size={12} /></span></div>
      </aside>
      <section className="dashboard-content">
        {activeTab === 'overview' && <Overview bookings={bookings} listings={listings} user={user} notifications={notifications} setActiveTab={setActiveTab} />}
        {activeTab === 'bookings' && <section><SectionHeading eyebrow="THE BORROWING & LENDING" title="My rentals." text="Requests, handoffs, returns, and everything in between." /><div className="booking-list">{bookings.length ? bookings.map((booking) => <BookingCard key={booking._id} booking={booking} user={user} codes={codes} setCodes={setCodes} runAction={runAction} uploadEvidence={uploadEvidence} downloadReport={downloadReport} reviews={reviews} setReviews={setReviews} setNotice={setNotice} />) : <EmptyState icon={<CalendarDays size={20} />} title="No rentals yet" text="The best things are just around the corner." action={<Link to="/" className="text-link">Find a rental <ArrowRight size={15} /></Link>} />}</div></section>}
        {activeTab === 'listings' && <section><SectionHeading eyebrow="YOUR LITTLE CORNER OF THE MARKETPLACE" title="Your listings." text="Share something good with the neighborhood." action={<a href="#create-listing" className="button button-dark button-small"><Plus size={15} /> Add a listing</a>} /><div className="owner-listing-grid">{listings.length ? listings.map((listing) => <article key={listing._id} className="owner-listing"><div className="owner-listing-photo"><img src={listing.images?.[0]?.url || '/demo/item.svg'} alt="" /><span className={`status-pill status-${listing.status}`}>{humanStatus(listing.status)}</span></div><div className="owner-listing-body"><span className="eyebrow muted-eyebrow">{listing.category}</span><h3>{listing.title}</h3><div><strong>{money(listing.pricePerDay)}</strong> / day {listing.allowBuy && listing.buyPrice ? <><span>·</span> Buy <strong>{money(listing.buyPrice)}</strong></> : null} <span>·</span> {listing.location?.city}</div>{listing.reviewNote && <p className="review-note">{listing.reviewNote}</p>}</div></article>) : <div className="empty-listings compact-empty"><div className="empty-icon"><ListPlus size={21} /></div><h3>Your next listing starts here.</h3><p>Pass something useful along to a neighbor.</p></div>}</div><ListingForm form={listingForm} setForm={setListingForm} files={listingFiles} setFiles={setListingFiles} verified={verified} onSubmit={createListing} saving={saving} /></section>}
        {activeTab === 'account' && <section><SectionHeading eyebrow="YOU, VERIFIED" title="Identity & safety." text="A little verification helps everyone share with confidence." /><div className="safety-card"><div className="safety-card-head"><div className="safety-icon"><ShieldCheck size={21} /></div><div><span className="eyebrow muted-eyebrow">PRIVATE BY DESIGN</span><h3>Identity verification</h3></div><span className={`status-pill status-${kyc?.status || 'not_submitted'}`}>{humanStatus(kyc?.status || 'not submitted')}</span></div><p>Your document is stored privately and only visible to an administrator reviewing your application. It is never shown on your public profile.</p>{kyc?.status === 'rejected' && kyc.reviewerNote && <div className="review-note">{kyc.reviewerNote}</div>}{kyc?.status !== 'approved' && <form className="kyc-upload-form" onSubmit={submitKyc}><label className="file-drop"><Upload size={19} /><span>{kycFile ? kycFile.name : 'Upload a clear ID photo (JPEG, PNG, WebP)'}</span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setKycFile(event.target.files[0] || null)} required /></label><button disabled={saving || !kycFile} className="button button-dark">{saving ? 'Submitting…' : 'Submit for private review'} <ArrowRight size={15} /></button></form>}{verified && <p className="verified-copy"><Check size={16} /> You’re verified and ready to borrow or share.</p>}</div><div className="privacy-callout"><LockKeyhole size={18} /><div><strong>Your information belongs to you.</strong><p>Identity documents are private. Booking and condition evidence is only visible to the two participants and authorized support staff.</p></div></div></section>}
        {activeTab === 'overview' && <section className="overview-lower"><div className="overview-lower-head"><SectionHeading eyebrow="A LITTLE SOMETHING TO DO" title="Your next steps." text="The easy things that make every rental better." /></div><div className="next-step-grid"><button onClick={() => setActiveTab('account')} className="next-step-card"><span className="next-icon"><ShieldCheck size={18} /></span><span className="next-copy"><strong>Get verified</strong><small>{verified ? 'Identity check complete' : 'A safer community starts here'}</small></span><ChevronRight size={17} /></button><button onClick={() => setActiveTab('listings')} className="next-step-card"><span className="next-icon"><Plus size={18} /></span><span className="next-copy"><strong>Share something good</strong><small>Make your first item available</small></span><ChevronRight size={17} /></button><Link to="/support" className="next-step-card"><span className="next-icon"><CircleHelp size={18} /></span><span className="next-copy"><strong>Need a hand?</strong><small>Our support team is right here</small></span><ChevronRight size={17} /></Link></div></section>}
        {activeTab === 'bookings' && <SupportInline tickets={tickets} form={supportForm} setForm={setSupportForm} onSubmit={submitSupport} />}
      </section>
    </div>
  </main>;
}

function SectionHeading({ eyebrow, title, text, action }) {
  return <div className="section-heading dashboard-section-heading"><div><span className="eyebrow muted-eyebrow">{eyebrow}</span><h2>{title}</h2><p>{text}</p></div>{action}</div>;
}

function Overview({ bookings, listings, user, notifications, setActiveTab }) {
  const recent = bookings.slice(0, 3);
  return <><div className="content-topline"><span>YOUR LITTLE CORNER OF RENTX</span><span>UPDATED JUST NOW</span></div><div className="overview-welcome"><div><span className="eyebrow muted-eyebrow">THE GOOD STUFF, ALL IN ONE PLACE</span><h2>Make room for<br /><em>more living.</em></h2><p>Everything you borrow, share, and return lives here. Your next good thing is probably just around the corner.</p><button className="button button-dark" onClick={() => setActiveTab('bookings')}>See your rentals <ArrowRight size={16} /></button></div><div className="overview-scribble"><span>less stuff</span><span>more living</span><ArrowRight size={20} /></div></div><div className="quick-stats"><div><div className="quick-icon"><WalletCards size={17} /></div><span>RENTAL REQUESTS</span><strong>{bookings.length}</strong><small>Across your account</small></div><div><div className="quick-icon"><HeartHandshake size={17} /></div><span>LIVE LISTINGS</span><strong>{listings.filter((item) => item.status === 'approved').length}</strong><small>{listings.length} total items</small></div><div><div className="quick-icon"><Bell size={17} /></div><span>GOOD THINGS HAPPENING</span><strong>{bookings.filter((item) => ['requested', 'return_requested', 'overdue'].includes(item.status) && [item.owner?._id, item.renter?._id].includes(user._id)).length}</strong><small>Needs your attention</small></div></div>{notifications.length > 0 && <div className="dashboard-inbox"><div className="recent-header"><div><span className="eyebrow muted-eyebrow">YOUR INBOX</span><h3>Rental updates</h3></div><span className="inbox-unread">{notifications.filter((item) => !item.readAt).length} unread</span></div>{notifications.slice(0, 5).map((notification) => <article key={notification._id} className={notification.readAt ? 'inbox-item read' : 'inbox-item'}><span className="inbox-dot" /><div><strong>{notification.title}</strong><p>{notification.message}</p><small>{new Date(notification.createdAt).toLocaleString()}</small></div></article>)}</div>}<div className="recent-header"><div><span className="eyebrow muted-eyebrow">THE LATEST</span><h3>Recent rentals</h3></div><button className="text-link" onClick={() => setActiveTab('bookings')}>See everything <ArrowRight size={15} /></button></div>{recent.length ? <div className="booking-list">{recent.map((booking) => <BookingCard key={booking._id} booking={booking} user={user} codes={{}} setCodes={() => {}} runAction={() => {}} uploadEvidence={() => {}} downloadReport={() => {}} reviews={{}} setReviews={() => {}} setNotice={() => {}} compact />)}</div> : <div className="empty-state slim-empty"><span className="empty-icon"><CalendarDays size={19} /></span><p>Your rental story starts with something good nearby.</p><Link to="/" className="text-link">Explore the marketplace <ArrowRight size={15} /></Link></div>}</>;
}

function BookingCard({ booking, user, codes, setCodes, runAction, uploadEvidence, downloadReport, reviews, setReviews, setNotice, compact = false }) {
  const owner = String(booking.owner?._id || booking.owner) === user._id;
  const status = booking.status;
  const [busy, setBusy] = useState(false);
  const [reviewText, setReviewText] = useState('');
  const setCode = (key, value) => setCodes((current) => ({ ...current, [`${booking._id}-${key}`]: value }));
  const doAction = async (action, message) => { setBusy(true); const success = await runAction(action, message); setBusy(false); return success; };
  const inputCode = (key) => codes[`${booking._id}-${key}`] || '';
  const uploadInput = (phase) => <label className="evidence-upload"><Camera size={14} /> Add {phase} photo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { const file = event.target.files[0]; if (file) uploadEvidence(booking._id, phase, file); event.target.value = ''; }} /></label>;
  const image = booking.listing?.images?.[0]?.url || '/demo/item.svg';
  const isBuy = booking.orderType === 'buy';
  const isDelivery = booking.fulfillment?.mode === 'delivery';
  const deliveryFee = booking.payment?.deliveryFee || 0;
  const pickupLoc = booking.fulfillment?.pickupAddress || [booking.listing?.location?.address, booking.listing?.location?.city].filter(Boolean).join(', ');
  return <article className={`booking-row ${compact ? 'booking-row-compact' : ''}`}>
    <div className="booking-row-main"><img className="booking-thumb" src={image} alt="" /><div className="booking-row-info"><div className="booking-row-title"><h3>{booking.listing?.title || 'Rental item'}</h3><span className={`status-pill status-${status}`}>{humanStatus(status)}</span><span className="order-type-pill">{isBuy ? 'Buy Now' : 'Rental'}</span><span className="fulfillment-pill">{isDelivery ? <><Truck size={12} /> Delivery{deliveryFee > 0 ? ` (${money(deliveryFee)})` : ''}</> : <><MapPin size={12} /> Direct pickup (Free)</>}</span></div><p>{owner ? `${isBuy ? 'Buyer' : 'Renter'}: ${booking.renter?.name}` : `${isBuy ? 'Seller' : 'Owner'}: ${booking.owner?.name}`}</p><div className="booking-row-meta">{!isBuy && <span><CalendarDays size={13} /> {date(booking.startAt)} – {date(booking.endAt)}</span>}<span><WalletCards size={13} /> {money(booking.payment?.amount)}{booking.payment?.depositAmount > 0 ? ` + ${money(booking.payment?.depositAmount)} deposit` : ''}</span></div>{!compact && pickupLoc && <div className="booking-logistics"><small><strong>Pickup:</strong> {pickupLoc}</small>{isDelivery && booking.fulfillment?.dropAddress && <small><strong>Drop:</strong> {booking.fulfillment.dropAddress}</small>}{isDelivery && <small><strong>Tracking:</strong> {humanStatus(booking.fulfillment?.trackingStatus)}{booking.fulfillment?.trackingCode ? ` · ${booking.fulfillment.trackingCode}` : ''}{booking.fulfillment?.courierName ? ` (${booking.fulfillment.courierName})` : ''}{booking.fulfillment?.trackingNote ? ` — ${booking.fulfillment.trackingNote}` : ''}</small>}</div>}</div></div>
    {!compact && <div className="booking-actions">
      {owner && status === 'requested' && <><button disabled={busy} className="button button-primary button-small" onClick={() => doAction(() => api.post(`/bookings/${booking._id}/decision`, { action: 'approve' }), 'Request approved. The renter can now pay to confirm.')}>Approve</button><button disabled={busy} className="button button-quiet button-small" onClick={() => doAction(() => api.post(`/bookings/${booking._id}/decision`, { action: 'decline' }), 'Request declined.')}>Decline</button></>}
      {!owner && status === 'approved' && <button disabled={busy} className="button button-dark button-small" onClick={() => doAction(() => api.post(`/bookings/${booking._id}/pay`), 'Simulated payment recorded.')}>Pay & confirm <ArrowRight size={14} /></button>}
      {!owner && status === 'confirmed' && <button disabled={busy} className="button button-quiet button-small" onClick={() => doAction(() => api.post(`/bookings/${booking._id}/pickup-code`), 'Pickup code refreshed.')}>Resend pickup code <ArrowRight size={14} /></button>}
      {owner && status === 'confirmed' && <div className="code-action"><input inputMode="numeric" maxLength="6" placeholder="Pickup code" value={inputCode('pickup')} onChange={(event) => setCode('pickup', event.target.value)} /><button className="button button-dark button-small" disabled={busy || inputCode('pickup').length !== 6} onClick={() => doAction(() => api.post(`/bookings/${booking._id}/pickup`, { otp: inputCode('pickup') }), 'Pickup verified. Rental is active.')}>Verify pickup</button></div>}
      {!isBuy && !owner && ['active', 'overdue'].includes(status) && <button disabled={busy} className="button button-dark button-small" onClick={() => doAction(() => api.post(`/bookings/${booking._id}/return-request`), 'Return code generated.')}>Request return <ArrowRight size={14} /></button>}
      {!isBuy && owner && status === 'return_requested' && <div className="code-action"><input inputMode="numeric" maxLength="6" placeholder="Return code" value={inputCode('return')} onChange={(event) => setCode('return', event.target.value)} /><button className="button button-dark button-small" disabled={busy || inputCode('return').length !== 6} onClick={() => doAction(() => api.post(`/bookings/${booking._id}/return`, { otp: inputCode('return') }), 'Return verified. Deposit released to renter.')}>Verify return</button></div>}
      {['requested', 'approved'].includes(status) && booking.payment?.status === 'unpaid' && <button className="text-button dispute-button" onClick={() => doAction(() => api.post(`/bookings/${booking._id}/cancel`), 'Unpaid rental request cancelled.')}>Cancel request</button>}
      {['confirmed', 'active', 'return_requested', 'overdue'].includes(status) && <div className="evidence-actions">{uploadInput('pickup')}{['return_requested', 'overdue'].includes(status) && uploadInput('return')}</div>}
      {(booking.pickupEvidence?.urls?.length > 0 || booking.returnEvidence?.urls?.length > 0) && <div className="evidence-gallery">{[...(booking.pickupEvidence?.urls || []).map((url) => ({ url, phase: 'pickup' })), ...(booking.returnEvidence?.urls || []).map((url) => ({ url, phase: 'return' }))].map((evidence, index) => <a key={`${evidence.phase}-${index}`} href={evidence.url} target="_blank" rel="noreferrer"><img src={evidence.url} alt={`${evidence.phase} condition evidence`} /><span>{evidence.phase}</span></a>)}</div>}
      {booking.recoveryCase?.openedAt && <button className="text-link report-button" onClick={() => downloadReport(booking)}><ArrowDownToLine size={14} /> Incident report</button>}
      {['active', 'return_requested', 'overdue', 'completed'].includes(status) && <button className="text-button dispute-button" onClick={async () => { const reason = window.prompt('Tell us what happened (at least 20 characters):'); if (reason) await doAction(() => api.post(`/bookings/${booking._id}/disputes`, { reason }), 'Dispute opened for review.'); }}>Open dispute</button>}
      {!owner && status === 'completed' && !reviews[booking._id] && <form className="review-inline" onSubmit={async (event) => { event.preventDefault(); const success = await doAction(() => api.post(`/bookings/${booking._id}/reviews`, { rating: Number(reviews[`${booking._id}-rating`] || 5), comment: reviewText }), 'Review posted.'); if (success) setReviews((value) => ({ ...value, [booking._id]: true })); }}><select aria-label="Rating" value={reviews[`${booking._id}-rating`] || 5} onChange={(event) => setReviews((value) => ({ ...value, [`${booking._id}-rating`]: event.target.value }))}><option value="5">★★★★★</option><option value="4">★★★★☆</option><option value="3">★★★☆☆</option><option value="2">★★☆☆☆</option><option value="1">★☆☆☆☆</option></select><input placeholder="Leave a good neighbor note" value={reviewText} onChange={(event) => setReviewText(event.target.value)} maxLength="1500" /><button className="button button-quiet button-small">Review</button></form>}
    </div>}
  </article>;
}

function ListingForm({ form, setForm, files, setFiles, verified, onSubmit, saving }) {
  const update = (key) => (event) => setForm((value) => ({ ...value, [key]: event.target.value }));
  return <form id="create-listing" className="listing-create-form" onSubmit={onSubmit}>
    <div className="form-section-head"><div><span className="eyebrow muted-eyebrow">PASS IT ALONG</span><h3>Create a listing</h3></div><span className={`status-pill ${verified ? 'status-approved' : 'status-pending'}`}>{verified ? 'verified to share' : 'verification required'}</span></div>
    {!verified && <div className="inline-warning"><ShieldCheck size={16} /> Verify your identity in <button type="button" onClick={() => document.querySelector('.dashboard-nav-item:nth-child(4)')?.click()}>Identity & safety</button> before publishing a listing.</div>}
    <div className="form-grid"><label className="field-label">What are you sharing?<input value={form.title} onChange={update('title')} minLength="5" maxLength="120" required placeholder="e.g. Weekend-ready camping kit" /></label><label className="field-label">Category<select value={form.category} onChange={update('category')}><option value="outdoor">Outdoors</option><option value="tools">Tools</option><option value="electronics">Tech</option><option value="home">Home</option><option value="events">Events</option><option value="vehicles">Vehicles</option><option value="other">Other</option></select></label><label className="field-label">Price per day (₹)<input type="number" min="1" step="0.01" value={form.pricePerDay} onChange={update('pricePerDay')} required /></label><label className="field-label">Refundable deposit (₹)<input type="number" min="0" step="0.01" value={form.deposit} onChange={update('deposit')} required /></label><label className="buy-toggle-row form-full"><input type="checkbox" checked={Boolean(form.allowBuy)} onChange={(event) => setForm((value) => ({ ...value, allowBuy: event.target.checked, buyPrice: event.target.checked ? value.buyPrice : '' }))} /><span>Also allow users to Buy Now (sell this product outright)</span></label>{form.allowBuy && <label className="field-label form-full">Final Buy Now price (₹)<input type="number" min="1" step="0.01" value={form.buyPrice} onChange={update('buyPrice')} required placeholder="e.g. 6500" /></label>}<label className="field-label">City<input value={form.city} onChange={update('city')} required maxLength="100" placeholder="Neighborhood or city" /></label><label className="field-label">Pickup address<input value={form.address} onChange={update('address')} required maxLength="250" /></label><label className="field-label form-full">A little more about it<textarea value={form.description} onChange={update('description')} required minLength="20" maxLength="5000" rows="4" placeholder="Share the useful details, what's included, and anything a neighbor should know." /></label></div>
    <label className="file-drop listing-image-drop"><ImagePlus size={19} /><span>{files.length ? `${files.length} photo${files.length === 1 ? '' : 's'} selected` : 'Add up to 8 listing photos (JPEG, PNG, WebP)'}</span><input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(event) => setFiles(Array.from(event.target.files || []).slice(0, 8))} /></label>
    <div className="form-submit-row"><p>New listings are reviewed by our team before they appear publicly.</p><button disabled={saving || !verified} className="button button-dark">{saving ? 'Uploading & submitting…' : 'Submit for review'} <ArrowRight size={15} /></button></div>
  </form>;
}

function EmptyState({ icon, title, text, action }) {
  return <div className="empty-listings"><div className="empty-icon">{icon}</div><h3>{title}</h3><p>{text}</p>{action}</div>;
}

function SupportInline({ tickets, form, setForm, onSubmit }) {
  const update = (key) => (event) => setForm((value) => ({ ...value, [key]: event.target.value }));
  return <section className="support-inline"><SectionHeading eyebrow="HERE WHEN YOU NEED US" title="A helping hand." text="Questions about a rental? We're right here." /><form className="support-form" onSubmit={onSubmit}><label className="field-label">Subject<input value={form.subject} onChange={update('subject')} required minLength="4" maxLength="160" placeholder="What can we help with?" /></label><label className="field-label">Message<textarea value={form.message} onChange={update('message')} required minLength="10" maxLength="5000" rows="4" placeholder="Tell us what’s going on." /></label><button className="button button-dark">Send to support <ArrowRight size={15} /></button></form><div className="ticket-list">{tickets.map((ticket) => <article key={ticket._id}><span className={`status-pill status-${ticket.status}`}>{humanStatus(ticket.status)}</span><strong>{ticket.subject}</strong><small>{date(ticket.createdAt)}</small>{ticket.response && <p>{ticket.response}</p>}</article>)}</div></section>;
}
