import { ArrowLeft, ArrowUpRight, CalendarDays, Check, ChevronLeft, ChevronRight, MapPin, ShieldCheck, ShoppingBag, Star, Truck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api, { getErrorMessage } from '../api.js';
import Loading from '../components/Loading.jsx';
import { DELIVERY_FEE_INR, money } from '../format.js';

const tomorrow = () => {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  return date.toISOString().slice(0, 10);
};
const nextDay = (date) => {
  if (!date) return '';
  const result = new Date(`${date}T12:00:00`);
  result.setDate(result.getDate() + 1);
  return result.toISOString().slice(0, 10);
};

export default function ListingPage({ user, setNotice }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [listing, setListing] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [identityStatus, setIdentityStatus] = useState(user ? 'checking' : null);
  const [startDate, setStartDate] = useState(tomorrow());
  const [endDate, setEndDate] = useState(nextDay(tomorrow()));
  const [fulfillmentMode, setFulfillmentMode] = useState('self_pickup');
  const [dropAddress, setDropAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [buying, setBuying] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([api.get(`/listings/${id}`), api.get(`/listings/${id}/reviews`)]).then(([detail, reviewData]) => {
      if (active) { setListing(detail.data.listing); setReviews(reviewData.data.reviews); }
    }).catch((error) => { if (active) setNotice({ type: 'error', message: getErrorMessage(error) }); });
    return () => { active = false; };
  }, [id, setNotice]);

  useEffect(() => {
    let active = true;
    if (!user) {
      setIdentityStatus(null);
      return () => { active = false; };
    }
    setIdentityStatus('checking');
    api.get('/auth/kyc')
      .then(({ data }) => { if (active) setIdentityStatus(data.status); })
      .catch(() => { if (active) setIdentityStatus('unavailable'); });
    return () => { active = false; };
  }, [user?._id]);

  const days = startDate && endDate ? Math.max(0, Math.ceil((new Date(`${endDate}T12:00:00`) - new Date(`${startDate}T12:00:00`)) / 86400000)) : 0;
  const deliveryFee = fulfillmentMode === 'delivery' ? DELIVERY_FEE_INR : 0;
  const rentSubtotal = listing ? listing.pricePerDay * (days || 1) : 0;
  const rentTotal = listing ? rentSubtotal + deliveryFee + listing.deposit : 0;
  const buyTotal = listing?.buyPrice ? listing.buyPrice + deliveryFee : 0;

  const book = async (event) => {
    event.preventDefault();
    if (!user) { navigate('/login'); return; }
    setBusy(true);
    try {
      await api.post('/bookings', {
        listingId: listing._id,
        startAt: new Date(`${startDate}T10:00:00`).toISOString(),
        endAt: new Date(`${endDate}T10:00:00`).toISOString(),
        fulfillmentMode,
        dropAddress: fulfillmentMode === 'delivery' ? dropAddress.trim() : ''
      });
      setNotice({ type: 'success', message: 'Request sent. The owner will confirm your dates.' });
      navigate('/dashboard');
    } catch (error) {
      if (error.response?.status === 403 && error.response?.data?.error?.toLowerCase().includes('identity verification')) {
        setIdentityStatus('not_submitted');
        return;
      }
      setNotice({ type: 'error', message: getErrorMessage(error) });
    } finally { setBusy(false); }
  };

  const buyNow = async () => {
    if (!user) { navigate('/login'); return; }
    if (fulfillmentMode === 'delivery' && dropAddress.trim().length < 6) {
      setNotice({ type: 'error', message: 'Enter your drop / delivery address above before buying.' });
      return;
    }
    setBuying(true);
    try {
      const { data } = await api.post('/bookings/buy', {
        listingId: listing._id,
        fulfillmentMode,
        dropAddress: fulfillmentMode === 'delivery' ? dropAddress.trim() : ''
      });
      setNotice({
        type: 'success',
        message: `Buy Now confirmed! Handoff code: ${data.pickupOtp}.`
      });
      navigate('/dashboard');
    } catch (error) {
      if (error.response?.status === 403 && error.response?.data?.error?.toLowerCase().includes('identity verification')) {
        setIdentityStatus('not_submitted');
        return;
      }
      setNotice({ type: 'error', message: getErrorMessage(error) });
    } finally { setBuying(false); }
  };

  if (!listing) return <Loading label="Getting the details…" />;
  const heroImage = listing.images?.[0]?.url || '/demo/item.svg';
  const identityMessages = {
    checking: ['Checking your identity status', 'One moment while we check your verification.'],
    not_submitted: ['Verify your identity to book', 'A quick private ID check is needed before you can request a rental.'],
    pending: ['Your ID is under review', 'You can request this rental as soon as your verification is approved.'],
    rejected: ['Your ID needs an update', 'Open your identity settings to review the note and submit a new photo.'],
    unavailable: ['Check your identity status', 'We could not confirm your verification just now. Open your account to check.']
  };
  const identityMessage = identityMessages[identityStatus];

  return <main className="listing-page">
    <div className="listing-page-top"><Link to="/" className="back-link"><ArrowLeft size={16} /> Explore rentals</Link><span className="listing-page-category">{listing.category} <span>·</span> {listing.location?.city}</span></div>
    <div className="listing-layout">
      <section className="listing-main">
        <div className="listing-gallery">
          <div className="gallery-main"><img src={heroImage} alt={listing.title} /><span className="gallery-count">{listing.images?.length || 1} photo{listing.images?.length === 1 ? '' : 's'}</span></div>
          {(listing.images || []).slice(1, 3).map((image, index) => <div className="gallery-secondary" key={image.publicId || image.url}><img src={image.url} alt={`${listing.title} view ${index + 2}`} />{index === 0 && listing.images.length > 3 && <span className="gallery-more">+{listing.images.length - 3} photos</span>}</div>)}
        </div>
        <div className="listing-info">
          <div className="listing-title-row"><div><span className="eyebrow muted-eyebrow">{listing.category} · Ready to borrow</span><h1>{listing.title}</h1></div><div className="listing-rating-large"><Star size={16} fill="currentColor" /><strong>{listing.averageRating ? listing.averageRating.toFixed(1) : 'New'}</strong><span>({listing.reviewCount || 0} reviews)</span></div></div>
          <p className="listing-address"><MapPin size={16} /> {listing.location?.address}, {listing.location?.city}</p>
          <div className="owner-blurb"><span className="avatar owner-avatar">{listing.owner?.name?.slice(0, 1).toUpperCase()}</span><div><span>Shared by</span><strong>{listing.owner?.name}</strong></div><span className="owner-verified"><ShieldCheck size={15} /> Verified community</span></div>
          <div className="listing-description"><h2>About this find</h2><p>{listing.description}</p></div>
          <div className="protection-note"><div className="protection-icon"><ShieldCheck size={19} /></div><div><strong>Thoughtful rentals, protected.</strong><p>Clear handoff verification, condition photos, and an itemized deposit keep the experience fair for both sides.</p></div></div>
          <section className="reviews-section"><div className="reviews-header"><div><span className="eyebrow muted-eyebrow">GOOD NEIGHBOR NOTES</span><h2>What renters say</h2></div><div className="review-pagination"><button aria-label="Previous reviews"><ChevronLeft size={16} /></button><button aria-label="Next reviews"><ChevronRight size={16} /></button></div></div>
            {reviews.length ? <div className="review-list">{reviews.slice(0, 3).map((review) => <article key={review._id} className="review-item"><div className="review-stars">{Array.from({ length: review.rating }, (_, index) => <Star key={index} size={13} fill="currentColor" />)}</div><p>{review.comment || 'A smooth and lovely rental.'}</p><small>{review.renter?.name} · {new Date(review.createdAt).toLocaleDateString()}</small></article>)}</div> : <p className="muted-copy">No reviews yet. Be the first after your rental is complete.</p>}
          </section>
        </div>
      </section>
      <aside className="booking-card">
        <div className="booking-rate"><strong>{money(listing.pricePerDay)}</strong><span> / day</span><span className="rate-tag">A good deal</span></div>
        <form onSubmit={book}>
          <div className="date-fields">
            <label>Pick-up<input required type="date" min={tomorrow()} value={startDate} onChange={(event) => { setStartDate(event.target.value); if (endDate <= event.target.value) setEndDate(nextDay(event.target.value)); }} /></label>
            <label>Return<input required type="date" min={nextDay(startDate)} value={endDate} onChange={(event) => setEndDate(event.target.value)} /></label>
          </div>
          <div className="fulfillment-picker">
            <span className="fulfillment-label">How would you like to get this?</span>
            <div className="fulfillment-options">
              <button
                type="button"
                className={fulfillmentMode === 'self_pickup' ? 'fulfillment-option active' : 'fulfillment-option'}
                onClick={() => setFulfillmentMode('self_pickup')}
              >
                <MapPin size={15} />
                <div>
                  <strong>Direct pickup</strong>
                  <small>Free (₹0) · Collect from {listing.location?.city}</small>
                </div>
              </button>
              <button
                type="button"
                className={fulfillmentMode === 'delivery' ? 'fulfillment-option active' : 'fulfillment-option'}
                onClick={() => setFulfillmentMode('delivery')}
              >
                <Truck size={15} />
                <div>
                  <strong>Pickup & drop delivery</strong>
                  <small>+{money(DELIVERY_FEE_INR)} · Doorstep delivery</small>
                </div>
              </button>
            </div>
            <div className="fulfillment-address-box">
              <small><strong>Pickup location:</strong> {listing.location?.address}, {listing.location?.city}</small>
              {fulfillmentMode === 'delivery' && (
                <label className="field-label">
                  Your drop / delivery address
                  <input
                    required
                    minLength="6"
                    maxLength="300"
                    value={dropAddress}
                    onChange={(event) => setDropAddress(event.target.value)}
                    placeholder="Flat, building, street, landmark, city & PIN"
                  />
                </label>
              )}
            </div>
          </div>
          <div className="booking-summary">
            <div><span>{money(listing.pricePerDay)} × {days || 1} day{days === 1 ? '' : 's'}</span><strong>{money(rentSubtotal)}</strong></div>
            <div><span>{fulfillmentMode === 'delivery' ? 'Pickup & drop delivery' : 'Direct pickup'}</span><strong>{deliveryFee > 0 ? money(deliveryFee) : 'Free (₹0)'}</strong></div>
            <div><span>Refundable deposit</span><strong>{money(listing.deposit)}</strong></div>
          </div>
          <div className="booking-total"><span>Due after owner approval</span><strong>{money(rentTotal)}</strong></div>
          {user && identityStatus !== 'approved' ? <div className="booking-identity-gate"><ShieldCheck size={19} /><div><strong>{identityMessage?.[0] || 'Verify your identity to book'}</strong><p>{identityMessage?.[1] || 'Complete a private identity check before requesting a rental.'}</p><Link to="/dashboard#identity" className="button button-dark button-wide">{identityStatus === 'pending' ? 'View verification status' : 'Go to identity verification'} <ArrowUpRight size={16} /></Link></div></div> : <button disabled={busy || buying || !days} className="button button-dark button-wide">{busy ? 'Sending request…' : user ? `Rent · ${money(rentTotal)}` : 'Sign in to rent'} <ArrowUpRight size={17} /></button>}
        </form>
        {listing.allowBuy && listing.buyPrice && (
          <div className="buy-now-box">
            <div className="buy-now-head">
              <div>
                <span className="eyebrow muted-eyebrow">OR BUY IT OUTRIGHT</span>
                <strong>Final product price: {money(listing.buyPrice)}</strong>
              </div>
              <ShoppingBag size={18} />
            </div>
            <div className="buy-now-breakdown">
              <small>Item {money(listing.buyPrice)} + {deliveryFee > 0 ? `${money(deliveryFee)} delivery` : 'Free direct pickup'}</small>
            </div>
            {(!user || identityStatus === 'approved') && (
              <button type="button" disabled={buying || busy} onClick={buyNow} className="button button-primary button-wide">
                {buying ? 'Confirming purchase…' : user ? `Buy Now · ${money(buyTotal)}` : `Sign in to Buy · ${money(buyTotal)}`} <ArrowUpRight size={17} />
              </button>
            )}
          </div>
        )}
        <p className="booking-caption">You won’t be charged until the owner approves. Payments here are simulated for this demo.</p>
        <div className="booking-perks"><span><Check size={14} /> No hidden fees</span><span><Check size={14} /> Verified handoffs</span><span><Check size={14} /> Deposit settlement protected</span></div>
      </aside>
    </div>
  </main>;
}
