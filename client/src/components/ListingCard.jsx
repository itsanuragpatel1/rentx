import { ArrowUpRight, MapPin, Star } from 'lucide-react';
import { Link } from 'react-router-dom';

const fallbackImage = 'https://images.unsplash.com/photo-1581235720704-06d3acfcb36f?auto=format&fit=crop&w=900&q=85';

export default function ListingCard({ listing }) {
  return (
    <Link className="listing-card" to={`/listings/${listing._id}`}>
      <div className="listing-image-wrap">
        <img src={listing.images?.[0]?.url || fallbackImage} alt={listing.title} className="listing-image" />
        <span className="category-chip">{listing.category}</span>
        <span className="listing-arrow"><ArrowUpRight size={17} /></span>
      </div>
      <div className="listing-card-body">
        <div className="listing-card-title">
          <h3>{listing.title}</h3>
          <span className="rating"><Star size={14} fill="currentColor" /> {listing.averageRating ? listing.averageRating.toFixed(1) : 'New'}</span>
        </div>
        <p className="listing-location"><MapPin size={14} /> {listing.location?.city}</p>
        <div className="listing-price"><strong>${listing.pricePerDay}</strong><span> / day</span><span className="deposit-note">${listing.deposit} deposit</span></div>
      </div>
    </Link>
  );
}
