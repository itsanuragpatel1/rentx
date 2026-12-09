import { ArrowUpRight, Check, ChevronDown, Compass, MapPin, Search, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { getErrorMessage } from '../api.js';
import ListingCard from '../components/ListingCard.jsx';
import Loading from '../components/Loading.jsx';
import { money } from '../format.js';

const categories = [
  { value: 'all', label: 'Everything', icon: '✳' },
  { value: 'outdoor', label: 'Outdoors', icon: '↗' },
  { value: 'tools', label: 'Tools', icon: '⌁' },
  { value: 'electronics', label: 'Tech', icon: '⌘' },
  { value: 'home', label: 'Home', icon: '⌂' },
  { value: 'events', label: 'Events', icon: '✳' },
  { value: 'vehicles', label: 'Vehicles', icon: '↗' }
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
    query.city && `near ${query.city}`,
    query.category !== 'all' && `in ${categories.find((item) => item.value === query.category)?.label.toLowerCase()}`
  ].filter(Boolean);
  const featured = items[0];
  const scrollToListings = () => {
    window.requestAnimationFrame(() => document.getElementById('browse')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  return <main>
    <section className="hero">
      <div className="hero-content">
        <div className="eyebrow hero-eyebrow"><span className="eyebrow-dot" /> RentX, shared locally</div>
        <h1>Own less.<br /><em>Live more.</em></h1>
        <p className="hero-copy">The things you need, from the people just around the corner. A smarter, more human way to get the good stuff.</p>
        <form className="hero-search" onSubmit={submitSearch}>
          <label><Search size={18} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="What are you looking for?" /></label>
          <span className="search-divider" />
          <label className="location-field"><span className="pin-dot" /><input value={city} onChange={(event) => setCity(event.target.value)} placeholder="City or neighborhood" /></label>
          <button type="submit" className="search-submit" aria-label="Search rentals"><Search size={20} /><span>Search</span></button>
        </form>
        <div className="hero-trust"><span><ShieldCheck size={17} /> Clear prices · Local pickup · Verified handoffs</span></div>
      </div>
      <div className="hero-aside">
        <Link to={featured ? `/listings/${featured._id}` : '/#browse'} className="hero-feature-card">
          <div className="hero-feature-image"><img src={featured?.images?.[0]?.url || '/demo/camping.svg'} alt={featured?.title || 'Outdoor gear shared nearby'} /><span>Featured rental</span></div>
          <div className="hero-feature-details"><h2>{featured?.title || 'Good things, shared nearby'}</h2><p><MapPin size={15} /> {featured?.location?.city || 'Your neighborhood'}</p><div className="hero-feature-price"><strong>{featured ? money(featured.pricePerDay) : 'Explore nearby'}</strong><span>{featured ? 'per day' : 'Find your next rental'}</span><ArrowUpRight size={19} /></div></div>
        </Link>
        <div className="hero-feature-note"><ShieldCheck size={17} /> Rentals with clear terms and verified handoffs</div>
      </div>
    </section>

    <section className="category-section" id="browse">
      <div className="section-topline"><span>Find a rental</span><span>Local listings, clear prices</span></div>
      <div className="section-heading-row"><div><p className="eyebrow muted-eyebrow">A GOOD THING IS A SHARED THING</p><h2>Find your <em>next thing.</em></h2></div><p className="section-intro">From weekend projects to once-in-a-while adventures, there’s a little of everything nearby.</p></div>
      <div className="category-tabs" role="tablist" aria-label="Rental categories">
        {categories.map((item) => <button key={item.value} role="tab" aria-selected={category === item.value} className={category === item.value ? 'category-tab active' : 'category-tab'} onClick={() => chooseCategory(item.value)}><span>{item.icon}</span>{item.label}</button>)}
      </div>
      <div className="results-toolbar" aria-live="polite">
        <span>{loading ? 'Finding matching rentals…' : `${items.length} ${items.length === 1 ? 'rental' : 'rentals'} found`}{filters.length > 0 && ` ${filters.join(' ')}`}</span>
        {filters.length > 0 && <button type="button" className="text-button" onClick={clearSearch}>Clear search</button>}
      </div>
      {loading ? <Loading label="Finding good things nearby…" /> : items.length ? <div className="listing-grid">{items.map((item) => <ListingCard key={item._id} listing={item} />)}</div> : <div className="empty-listings"><div className="empty-icon"><Compass size={23} /></div><h3>No listings just yet.</h3><p>Try another search, or be the first to share something useful.</p><Link to={user ? '/dashboard#list' : '/register'} className="text-link">List something useful <ArrowUpRight size={16} /></Link></div>}
      {items.length > 0 && <div className="browse-note"><span className="note-line" /> Good things, close by <ChevronDown size={14} /></div>}
    </section>

    <section className="how-section">
      <div className="how-intro"><span className="eyebrow">A better kind of ownership</span><h2>Less buying.<br /><em>More belonging.</em></h2><p>Why own something you’ll use once? RentX makes borrowing local, simple, and a little more meaningful.</p><Link to="/register" className="button button-dark">Join the neighborhood <ArrowUpRight size={16} /></Link></div>
      <div className="how-steps">
        <article className="how-step"><span className="step-number">01</span><div className="step-icon"><Search size={19} /></div><h3>Find your thing</h3><p>Browse thoughtful finds shared by people nearby. Search by category, city, or whatever you need.</p><span className="step-check"><Check size={14} /> Keep it local</span></article>
        <article className="how-step"><span className="step-number">02</span><div className="step-icon"><ShieldCheck size={19} /></div><h3>Book with confidence</h3><p>Clear dates, transparent deposits, and a real person on the other side. We’ve got the details covered.</p><span className="step-check"><Check size={14} /> Protected, always</span></article>
        <article className="how-step"><span className="step-number">03</span><div className="step-icon"><ArrowUpRight size={19} /></div><h3>Return. Repeat.</h3><p>Pick it up, put it to good use, return it with care. Then pass the good thing along.</p><span className="step-check"><Check size={14} /> Share the good stuff</span></article>
      </div>
    </section>
    <section className="share-banner"><div><span className="eyebrow">Have something to share?</span><h2>Your shelf could be<br /><em>someone’s next adventure.</em></h2></div><Link to={user ? '/dashboard#list' : '/register'} className="button button-primary">Share your stuff <ArrowUpRight size={17} /></Link></section>
  </main>;
}
