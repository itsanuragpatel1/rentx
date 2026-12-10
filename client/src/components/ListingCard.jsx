import { ArrowUpRight, MapPin, Star, Zap } from 'lucide-react';
import { Link } from 'react-router-dom';
import { money } from '../format.js';

const fallbackImage = '/demo/item.svg';

export default function ListingCard({ listing }) {
  return (
    <Link className="listing-card" to={`/listings/${listing._id}`}>
      <div className="listing-image-wrap">
        <img src={listing.images?.[0]?.url || fallbackImage} alt={listing.title} className="listing-image" />
        <span className="category-chip">{listing.category}</span>
        {listing.bookingMode === 'instant' && (
          <span className="instant-chip"><Zap size={11} /> Instant</span>
        )}
        <span className="listing-arrow"><ArrowUpRight size={17} /></span>
      </div>
      <div className="listing-card-body">
        <div className="listing-card-title">
          <h3>{listing.title}</h3>
          <span className="rating"><Star size={14} fill="currentColor" /> {listing.averageRating ? listing.averageRating.toFixed(1) : 'New'}</span>
        </div>
        <p className="listing-location"><MapPin size={14} /> {listing.location?.city}</p>
        <div className="listing-price"><strong>{money(listing.pricePerDay)}</strong><span> / day</span><span className="deposit-note">{money(listing.deposit)} deposit</span></div>
        {listing.allowBuy && listing.buyPrice && <div className="listing-buy-tag">or Buy Now for <strong>{money(listing.buyPrice)}</strong></div>}
      </div>
    </Link>
  );
}
