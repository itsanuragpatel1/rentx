import {
  ArrowRight,
  ArrowUpRight,
  Bike,
  Check,
  Compass,
  Home,
  Laptop,
  LayoutGrid,
  MapPin,
  Music,
  PackageCheck,
  Search,
  ShieldCheck,
  Sparkles,
  Truck,
  Wrench
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { getErrorMessage } from '../api.js';
import ListingCard from '../components/ListingCard.jsx';
import Loading from '../components/Loading.jsx';

const categories = [
  { value: 'all', label: 'All items', Icon: LayoutGrid },
  { value: 'outdoor', label: 'Outdoors', Icon: Compass },
  { value: 'tools', label: 'Tools', Icon: Wrench },
  { value: 'electronics', label: 'Electronics', Icon: Laptop },
  { value: 'home', label: 'Home', Icon: Home },
  { value: 'events', label: 'Events', Icon: Music },
  { value: 'vehicles', label: 'Vehicles', Icon: Bike }
];

export default function HomePage({ user, setNotice }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [city, setCity] = useState('');
  const [query, setQuery] = useState({ search: '', city: '', category: 'all' });

  useEffect(() => {
    let active = true;
    setLoading(true);
    api.get('/listings', { params: { ...query, category: query.category === 'all' ? undefined : query.category, limit: 12 } })
      .then(({ data }) => { if (active) setItems(data.items); })
      .catch((error) => { if (active) setNotice({ type: 'error', message: getErrorMessage(error) }); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [query, setNotice]);

  const scrollToListings = () => {
    window.requestAnimationFrame(() => document.getElementById('browse')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  const submitSearch = (event) => {
    event.preventDefault();
    setQuery({ search: search.trim(), city: city.trim(), category });
    scrollToListings();
  };

  const chooseCategory = (value) => {
    setCategory(value);
    setQuery((current) => ({ ...current, category: value }));
  };

  const clearSearch = () => {
    setSearch('');
    setCity('');
    setCategory('all');
    setQuery({ search: '', city: '', category: 'all' });
  };

  const filters = [
    query.search && `for “${query.search}”`,
    query.city && `in ${query.city}`,
    query.category !== 'all' && `under ${categories.find((item) => item.value === query.category)?.label}`
  ].filter(Boolean);

  return (
    <main>
      <section className="hero">
        <div className="hero-inner">
          <div className="hero-content">
            <div className="hero-badge"><span className="eyebrow-dot" /> Peer-to-peer rentals &amp; resale across India</div>
            <h1>Rent what you need.<br /><em>Buy when you love it.</em></h1>
            <p className="hero-copy">
              Cameras, power tools, camping gear, and everyday essentials from verified neighbors—with free direct pickup or doorstep delivery.
            </p>
            <form className="hero-search" onSubmit={submitSearch}>
              <label>
                <Search size={18} />
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search cameras, drills, tents…" />
              </label>
              <span className="search-divider" />
              <label className="location-field">
                <MapPin size={17} />
                <input value={city} onChange={(event) => setCity(event.target.value)} placeholder="City (e.g. Bengaluru, Mumbai)" />
              </label>
              <button type="submit" className="search-submit" aria-label="Search rentals">
                <Search size={18} />
                <span>Search</span>
              </button>
            </form>
            <div className="hero-trust">
              <span><ShieldCheck size={16} /> KYC-verified members</span>
              <span><MapPin size={16} /> Free direct pickup</span>
              <span><Truck size={16} /> Tracked doorstep delivery</span>
            </div>
          </div>

          <div className="hero-visual" aria-hidden="true">
            <HeroIllustration />
          </div>
        </div>
      </section>

      <section className="category-section" id="browse">
        <div className="section-heading-row">
          <div>
            <h2>Browse available gear</h2>
            <p className="section-intro">Verified listings near you with transparent daily rates, refundable deposits, and instant Buy Now pricing.</p>
          </div>
          <Link to={user ? '/dashboard#list' : '/register'} className="button button-quiet button-small">
            List an item <ArrowUpRight size={15} />
          </Link>
        </div>

        <div className="category-tabs" role="tablist" aria-label="Rental categories">
          {categories.map(({ value, label, Icon }) => (
            <button
              key={value}
              role="tab"
              aria-selected={category === value}
              className={category === value ? 'category-tab active' : 'category-tab'}
              onClick={() => chooseCategory(value)}
            >
              <Icon size={15} />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="results-toolbar" aria-live="polite">
          <span>
            {loading ? 'Loading listings…' : `${items.length} ${items.length === 1 ? 'listing' : 'listings'} available`}
            {filters.length > 0 && ` ${filters.join(' ')}`}
          </span>
          {filters.length > 0 && (
            <button type="button" className="text-button" onClick={clearSearch}>
              Reset filters
            </button>
          )}
        </div>

        {loading ? (
          <Loading label="Loading marketplace listings…" />
        ) : items.length ? (
          <div className="listing-grid">
            {items.map((item) => <ListingCard key={item._id} listing={item} />)}
          </div>
        ) : (
          <div className="empty-listings">
            <div className="empty-icon"><Compass size={22} /></div>
            <h3>No matching listings found</h3>
            <p>Try clearing your filters or searching another city.</p>
            <button type="button" className="button button-dark button-small" onClick={clearSearch}>
              Show all listings
            </button>
          </div>
        )}
      </section>

      <section className="how-section">
        <div className="how-intro">
          <span className="how-kicker">How RentX works</span>
          <h2>Simple handoffs.<br /><em>Protected every step.</em></h2>
          <p>Every rental and purchase is backed by identity checks, OTP handoff verification, and tracked pickup-and-drop logistics.</p>
          <Link to={user ? '/dashboard' : '/register'} className="button button-primary">
            {user ? 'Open your dashboard' : 'Create free account'} <ArrowRight size={16} />
          </Link>
        </div>
        <div className="how-steps">
          <article className="how-step">
            <span className="step-number">01</span>
            <div className="step-icon"><Search size={19} /></div>
            <h3>Pick dates or buy outright</h3>
            <p>Choose your rental dates or select Buy Now if the owner offers the item for direct sale.</p>
            <span className="step-check"><Check size={14} /> Transparent INR pricing</span>
          </article>
          <article className="how-step">
            <span className="step-number">02</span>
            <div className="step-icon"><Truck size={19} /></div>
            <h3>Pickup free or get delivery</h3>
            <p>Collect directly from the owner at zero cost, or add tracked pickup and drop delivery for ₹149.</p>
            <span className="step-check"><Check size={14} /> Live admin tracking</span>
          </article>
          <article className="how-step">
            <span className="step-number">03</span>
            <div className="step-icon"><ShieldCheck size={19} /></div>
            <h3>OTP-verified handoff</h3>
            <p>Both sides confirm pickup and return with one-time codes and condition photos for deposit peace of mind.</p>
            <span className="step-check"><Check size={14} /> Dispute &amp; deposit protection</span>
          </article>
        </div>
      </section>

      <section className="share-banner">
        <div>
          <span className="share-kicker">Earn from idle gear</span>
          <h2>Have tools, cameras, or gear<br /><em>sitting on your shelf?</em></h2>
        </div>
        <Link to={user ? '/dashboard#list' : '/register'} className="button button-dark">
          Start listing <ArrowUpRight size={17} />
        </Link>
      </section>
    </main>
  );
}

function HeroIllustration() {
  return (
    <div className="hero-scene">
      <div className="hero-orbit hero-orbit-outer" />
      <div className="hero-orbit hero-orbit-inner" />

      <svg className="hero-route-svg" viewBox="0 0 420 420" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="routeGrad" x1="64" y1="108" x2="348" y2="312" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#718837" stopOpacity="0.25" />
            <stop offset="50%" stopColor="#718837" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#ff755d" stopOpacity="0.85" />
          </linearGradient>
        </defs>
        <circle cx="210" cy="210" r="158" stroke="#cfd8c1" strokeWidth="1.2" strokeDasharray="5 7" />
        <path
          d="M84 128 C 165 68, 285 95, 326 196 C 354 264, 288 332, 160 318 C 98 311, 74 252, 118 206 C 162 160, 268 176, 306 254"
          stroke="url(#routeGrad)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray="7 7"
          className="hero-route-dash"
        />
        <circle cx="84" cy="128" r="7" fill="#718837" />
        <circle cx="84" cy="128" r="15" stroke="#718837" strokeOpacity="0.28" strokeWidth="2" />
        <circle cx="306" cy="254" r="7" fill="#ff755d" />
        <circle cx="306" cy="254" r="15" stroke="#ff755d" strokeOpacity="0.28" strokeWidth="2" />
      </svg>

      <div className="scene-core">
        <div className="scene-core-ring">
          <Sparkles size={28} />
        </div>
        <strong>Rent · Buy · Share</strong>
        <span>Verified local exchange</span>
      </div>

      <div className="scene-node scene-node-top">
        <div className="scene-node-icon"><MapPin size={16} /></div>
        <div>
          <strong>Direct pickup</strong>
          <span>Free · ₹0 handoff</span>
        </div>
      </div>

      <div className="scene-node scene-node-mid">
        <div className="scene-node-icon scene-node-accent"><ShieldCheck size={16} /></div>
        <div>
          <strong>OTP protected</strong>
          <span>Pickup &amp; return verified</span>
        </div>
      </div>

      <div className="scene-node scene-node-bottom">
        <div className="scene-node-icon scene-node-coral"><Truck size={16} /></div>
        <div>
          <strong>Doorstep delivery</strong>
          <span>Tracked pickup &amp; drop</span>
        </div>
      </div>

      <div className="scene-pill">
        <PackageCheck size={15} />
        <span>Instant Buy Now available</span>
      </div>
    </div>
  );
}
