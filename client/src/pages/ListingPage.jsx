import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  MapPin,
  MessageSquareText,
  ShieldCheck,
  ShoppingBag,
  Star,
  Truck
} from 'lucide-react';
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
const formatCategory = (value = '') => value.charAt(0).toUpperCase() + value.slice(1);

export default function ListingPage({ user, setNotice }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [listing, setListing] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [reviewPage, setReviewPage] = useState(0);
  const [identityStatus, setIdentityStatus] = useState(user ? 'checking' : null);
  const [startDate, setStartDate] = useState(tomorrow());
  const [endDate, setEndDate] = useState(nextDay(tomorrow()));
  const [fulfillmentMode, setFulfillmentMode] = useState('self_pickup');
  const [dropAddress, setDropAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [buying, setBuying] = useState(false);

  useEffect(() => {
    let active = true;
    setReviewPage(0);
    Promise.all([api.get(`/listings/${id}`), api.get(`/listings/${id}/reviews`)]).then(([detail, reviewData]) => {
      if (active) { setListing(detail.data.listing); setReviews(reviewData.data.reviews || []); }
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

  if (!listing) return <Loading label="Loading listing details…" />;

  const images = listing.images?.length ? listing.images : [{ url: '/demo/item.svg' }];
  const hasMultipleImages = images.length > 1;
  const totalReviewPages = Math.max(1, Math.ceil(reviews.length / 3));
  const visibleReviews = reviews.slice(reviewPage * 3, reviewPage * 3 + 3);

  const identityMessages = {
    checking: ['Checking your verification status', 'One moment while we confirm your account status.'],
    not_submitted: ['Verify your identity to book or buy', 'Complete a quick private ID check in your dashboard before placing an order.'],
    pending: ['Identity verification under review', 'You can rent or buy as soon as your verification is approved.'],
    rejected: ['Update your identity document', 'Open your identity settings to review the feedback and upload a clearer photo.'],
    unavailable: ['Check your verification status', 'Open your account settings to confirm your identity verification status.']
  };
  const identityMessage = identityMessages[identityStatus];

  return (
    <main className="listing-page">
      <div className="listing-page-top">
        <Link to="/" className="back-link"><ArrowLeft size={16} /> Back to all listings</Link>
        <span className="listing-page-category">{formatCategory(listing.category)} · {listing.location?.city}</span>
      </div>

      <div className="listing-layout">
        <section className="listing-main">
          <div className={`listing-gallery ${hasMultipleImages ? '' : 'listing-gallery-single'}`}>
            <div className="gallery-main">
              <img src={images[0].url} alt={listing.title} />
              <span className="gallery-count">{images.length} {images.length === 1 ? 'photo' : 'photos'}</span>
            </div>
            {hasMultipleImages && images.slice(1, 3).map((image, index) => (
              <div className="gallery-secondary" key={image.publicId || image.url}>
                <img src={image.url} alt={`${listing.title} view ${index + 2}`} />
                {index === 1 && images.length > 3 && <span className="gallery-more">+{images.length - 3} more</span>}
              </div>
            ))}
          </div>

          <div className="listing-info">
            <div className="listing-title-row">
              <div>
                <span className="listing-category-pill">{formatCategory(listing.category)} · Available in {listing.location?.city}</span>
                <h1>{listing.title}</h1>
              </div>
              <div className="listing-rating-large">
                <Star size={16} fill="currentColor" />
                <strong>{listing.averageRating ? listing.averageRating.toFixed(1) : 'New'}</strong>
                <span>({listing.reviewCount || 0} {listing.reviewCount === 1 ? 'review' : 'reviews'})</span>
              </div>
            </div>

            <p className="listing-address">
              <MapPin size={16} />
              <span>Pickup location: {listing.location?.address}, {listing.location?.city}</span>
            </p>

            <div className="owner-blurb">
              <span className="avatar owner-avatar">{listing.owner?.name?.slice(0, 1).toUpperCase()}</span>
              <div>
                <span>Listed by</span>
                <strong>{listing.owner?.name}</strong>
              </div>
              <span className="owner-verified"><ShieldCheck size={15} /> Verified owner</span>
            </div>

            <div className="listing-description">
              <h2>About this item</h2>
              <p>{listing.description}</p>
            </div>

            <div className="protection-note">
              <div className="protection-icon"><ShieldCheck size={19} /></div>
              <div>
                <strong>RentX handoff &amp; deposit protection</strong>
                <p>One-time verification codes, pickup and return condition photos, and clear deposit settlement protect both renter and owner.</p>
              </div>
            </div>

            <section className="reviews-section">
              <div className="reviews-header">
                <div>
                  <h2>Reviews</h2>
                  <p className="reviews-sub">
                    {reviews.length
                      ? `Rated ${listing.averageRating ? listing.averageRating.toFixed(1) : '5.0'} out of 5 from ${reviews.length} verified ${reviews.length === 1 ? 'rental' : 'rentals'}`
                      : 'Verified feedback from completed rentals'}
                  </p>
                </div>
                {reviews.length > 3 && (
                  <div className="review-pagination">
                    <button
                      type="button"
                      disabled={reviewPage === 0}
                      onClick={() => setReviewPage((page) => Math.max(0, page - 1))}
                      aria-label="Previous reviews"
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <button
                      type="button"
                      disabled={reviewPage >= totalReviewPages - 1}
                      onClick={() => setReviewPage((page) => Math.min(totalReviewPages - 1, page + 1))}
                      aria-label="Next reviews"
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>
                )}
              </div>

              {visibleReviews.length ? (
                <div className="review-list">
                  {visibleReviews.map((review) => (
                    <article key={review._id} className="review-item">
                      <div className="review-stars">
                        {Array.from({ length: review.rating }, (_, index) => <Star key={index} size={14} fill="currentColor" />)}
                      </div>
                      <p>{review.comment || 'Smooth rental and timely handoff.'}</p>
                      <small>{review.renter?.name} · {new Date(review.createdAt).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}</small>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="reviews-empty-card">
                  <MessageSquareText size={18} />
                  <div>
                    <strong>No reviews yet</strong>
                    <p>This item hasn’t been reviewed yet. Verified renters can leave a rating and review after completing a booking.</p>
                  </div>
                </div>
              )}
            </section>
          </div>
        </section>

        <aside className="booking-card">
          <div className="booking-rate">
            <div>
              <strong>{money(listing.pricePerDay)}</strong>
              <span> / day</span>
            </div>
            <span className="rate-tag">{money(listing.deposit)} refundable deposit</span>
          </div>

          <form onSubmit={book}>
            <div className="date-fields">
              <label>
                <span><CalendarDays size={13} /> Pick-up</span>
                <input
                  required
                  type="date"
                  min={tomorrow()}
                  value={startDate}
                  onChange={(event) => {
                    setStartDate(event.target.value);
                    if (endDate <= event.target.value) setEndDate(nextDay(event.target.value));
                  }}
                />
              </label>
              <label>
                <span><CalendarDays size={13} /> Return</span>
                <input
                  required
                  type="date"
                  min={nextDay(startDate)}
                  value={endDate}
                  onChange={(event) => setEndDate(event.target.value)}
                />
              </label>
            </div>

            <div className="fulfillment-picker">
              <span className="fulfillment-label">Pickup or delivery</span>
              <div className="fulfillment-options">
                <button
                  type="button"
                  className={fulfillmentMode === 'self_pickup' ? 'fulfillment-option active' : 'fulfillment-option'}
                  onClick={() => setFulfillmentMode('self_pickup')}
                >
                  <MapPin size={16} />
                  <div>
                    <strong>Direct pickup</strong>
                    <small>Free (₹0) · From {listing.location?.city}</small>
                  </div>
                </button>
                <button
                  type="button"
                  className={fulfillmentMode === 'delivery' ? 'fulfillment-option active' : 'fulfillment-option'}
                  onClick={() => setFulfillmentMode('delivery')}
                >
                  <Truck size={16} />
                  <div>
                    <strong>Pickup &amp; drop</strong>
                    <small>+{money(DELIVERY_FEE_INR)} · Doorstep delivery</small>
                  </div>
                </button>
              </div>
              <div className="fulfillment-address-box">
                <small><strong>Pickup address:</strong> {listing.location?.address}, {listing.location?.city}</small>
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
              <div>
                <span>{money(listing.pricePerDay)} × {days || 1} {days === 1 ? 'day' : 'days'}</span>
                <strong>{money(rentSubtotal)}</strong>
              </div>
              <div>
                <span>{fulfillmentMode === 'delivery' ? 'Pickup & drop delivery' : 'Direct pickup'}</span>
                <strong>{deliveryFee > 0 ? money(deliveryFee) : 'Free (₹0)'}</strong>
              </div>
              <div>
                <span>Refundable deposit</span>
                <strong>{money(listing.deposit)}</strong>
              </div>
            </div>

            <div className="booking-total">
              <span>Total due after owner approval</span>
              <strong>{money(rentTotal)}</strong>
            </div>

            {user && identityStatus !== 'approved' ? (
              <div className="booking-identity-gate">
                <ShieldCheck size={19} />
                <div>
                  <strong>{identityMessage?.[0] || 'Verify your identity to book'}</strong>
                  <p>{identityMessage?.[1] || 'Complete a private identity check before requesting a rental.'}</p>
                  <Link to="/dashboard#identity" className="button button-dark button-wide">
                    {identityStatus === 'pending' ? 'View verification status' : 'Verify identity'} <ArrowUpRight size={16} />
                  </Link>
                </div>
              </div>
            ) : (
              <button disabled={busy || buying || !days} className="button button-dark button-wide">
                <span>{busy ? 'Sending request…' : user ? `Rent · ${money(rentTotal)}` : `Sign in to rent · ${money(rentTotal)}`}</span>
                <ArrowUpRight size={17} />
              </button>
            )}
          </form>

          {listing.allowBuy && listing.buyPrice && (
            <div className="buy-now-box">
              <div className="buy-now-head">
                <div>
                  <span className="buy-now-kicker">Or buy this item</span>
                  <strong>{money(listing.buyPrice)}</strong>
                </div>
                <ShoppingBag size={19} />
              </div>
              <div className="buy-now-breakdown">
                <small>
                  Final product price {money(listing.buyPrice)} + {deliveryFee > 0 ? `${money(deliveryFee)} delivery` : 'Free direct pickup'}
                </small>
              </div>
              {(!user || identityStatus === 'approved') && (
                <button
                  type="button"
                  disabled={buying || busy}
                  onClick={buyNow}
                  className="button button-primary button-wide"
                >
                  <span>{buying ? 'Confirming purchase…' : user ? `Buy Now · ${money(buyTotal)}` : `Sign in to Buy · ${money(buyTotal)}`}</span>
                  <ArrowUpRight size={17} />
                </button>
              )}
            </div>
          )}

          <p className="booking-caption">Rentals are only charged after owner approval. Payments are simulated for demo testing.</p>
          <div className="booking-perks">
            <span><Check size={14} /> No hidden fees</span>
            <span><Check size={14} /> OTP-verified handoffs</span>
            <span><Check size={14} /> Protected deposit settlement</span>
          </div>
        </aside>
      </div>
    </main>
  );
}
