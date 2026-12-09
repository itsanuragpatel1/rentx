import { ArrowDown, ArrowRight, ArrowUpRight, Check, ChevronDown, Compass, Search, ShieldCheck, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { getErrorMessage } from '../api.js';
import ListingCard from '../components/ListingCard.jsx';
import Loading from '../components/Loading.jsx';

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
  };
  const chooseCategory = (value) => {
    setCategory(value);
    setQuery((current) => ({ ...current, category: value }));
  };

  return <main>
    <section className="hero">
      <div className="hero-orb hero-orb-one" /><div className="hero-orb hero-orb-two" />
      <div className="hero-content">
        <div className="eyebrow"><span className="eyebrow-dot" /> THE NEIGHBORHOOD, SHARED</div>
        <h1>Own less.<br /><em>Live more.</em></h1>
        <p className="hero-copy">The things you need, from the people just around the corner. A smarter, more human way to get the good stuff.</p>
        <form className="hero-search" onSubmit={submitSearch}>
          <label><Search size={18} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="What are you looking for?" /></label>
          <span className="search-divider" />
          <label className="location-field"><span className="pin-dot" /><input value={city} onChange={(event) => setCity(event.target.value)} placeholder="City or neighborhood" /></label>
          <button type="submit" className="search-submit" aria-label="Search rentals"><ArrowRight size={20} /></button>
        </form>
        <div className="hero-trust"><div className="avatar-stack"><span>J</span><span>M</span><span>A</span><span>+</span></div><span>Made for people, not stuff.</span><span className="trust-separator">·</span><span><ShieldCheck size={15} /> Protected rentals</span></div>
      </div>
      <div className="hero-aside">
        <div className="hero-sticker"><Sparkles size={16} /><span>Good things<br />get shared.</span></div>
        <div className="hero-caption"><span className="caption-line" /> A little more local.<br />A lot less waste.</div>
      </div>
      <a href="#browse" className="scroll-cue">SCROLL TO EXPLORE <ArrowDown size={14} /></a>
    </section>

    <section className="category-section" id="browse">
      <div className="section-topline"><span>THE RENTAL EDIT</span><span>01 — FIND YOUR NEXT THING</span></div>
      <div className="section-heading-row"><div><p className="eyebrow muted-eyebrow">A GOOD THING IS A SHARED THING</p><h2>Find your <em>next thing.</em></h2></div><p className="section-intro">From weekend projects to once-in-a-while adventures, there’s a little of everything nearby.</p></div>
      <div className="category-tabs" role="tablist" aria-label="Rental categories">
        {categories.map((item) => <button key={item.value} role="tab" aria-selected={category === item.value} className={category === item.value ? 'category-tab active' : 'category-tab'} onClick={() => chooseCategory(item.value)}><span>{item.icon}</span>{item.label}</button>)}
      </div>
      {loading ? <Loading label="Finding good things nearby…" /> : items.length ? <div className="listing-grid">{items.map((item) => <ListingCard key={item._id} listing={item} />)}</div> : <div className="empty-listings"><div className="empty-icon"><Compass size={23} /></div><h3>No listings just yet.</h3><p>Try another search, or be the first to share something useful.</p><Link to={user ? '/dashboard#list' : '/register'} className="text-link">List something useful <ArrowUpRight size={16} /></Link></div>}
      {items.length > 0 && <div className="browse-note"><span className="note-line" /> ALL GOOD THINGS, CLOSE BY <ChevronDown size={14} /></div>}
    </section>

    <section className="how-section">
      <div className="how-intro"><span className="eyebrow">A BETTER KIND OF OWNERSHIP</span><h2>Less buying.<br /><em>More belonging.</em></h2><p>Why own something you’ll use once? Rental House makes borrowing local, simple, and a little more meaningful.</p><Link to="/register" className="button button-dark">Join the neighborhood <ArrowUpRight size={16} /></Link></div>
      <div className="how-steps">
        <article className="how-step"><span className="step-number">01</span><div className="step-icon"><Search size={19} /></div><h3>Find your thing</h3><p>Browse thoughtful finds shared by people nearby. Search by category, city, or whatever you need.</p><span className="step-check"><Check size={14} /> Keep it local</span></article>
        <article className="how-step"><span className="step-number">02</span><div className="step-icon"><ShieldCheck size={19} /></div><h3>Book with confidence</h3><p>Clear dates, transparent deposits, and a real person on the other side. We’ve got the details covered.</p><span className="step-check"><Check size={14} /> Protected, always</span></article>
        <article className="how-step"><span className="step-number">03</span><div className="step-icon"><ArrowUpRight size={19} /></div><h3>Return. Repeat.</h3><p>Pick it up, put it to good use, return it with care. Then pass the good thing along.</p><span className="step-check"><Check size={14} /> Share the good stuff</span></article>
      </div>
    </section>
    <section className="share-banner"><div><span className="eyebrow">GOT SOMETHING GOOD?</span><h2>Your shelf could be<br /><em>someone’s next adventure.</em></h2></div><Link to={user ? '/dashboard#list' : '/register'} className="button button-primary">Share your stuff <ArrowUpRight size={17} /></Link></section>
  </main>;
}
