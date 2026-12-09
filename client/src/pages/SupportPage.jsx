import { ArrowLeft, ArrowRight, LifeBuoy, MessageCircle, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { getErrorMessage } from '../api.js';
import Loading from '../components/Loading.jsx';

export default function SupportPage({ setNotice }) {
  const [tickets, setTickets] = useState([]);
  const [form, setForm] = useState({ subject: '', message: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const load = useCallback(() => api.get('/support').then(({ data }) => setTickets(data.tickets)).catch((error) => setNotice({ type: 'error', message: getErrorMessage(error) })).finally(() => setLoading(false)), [setNotice]);
  useEffect(() => { load(); }, [load]);
  const submit = async (event) => {
    event.preventDefault(); setSaving(true);
    try {
      await api.post('/support', form);
      setForm({ subject: '', message: '' });
      setNotice({ type: 'success', message: 'Your support request is in the queue.' });
      await load();
    } catch (error) { setNotice({ type: 'error', message: getErrorMessage(error) }); }
    finally { setSaving(false); }
  };
  if (loading) return <Loading />;
  return <main className="support-page">
    <Link to="/dashboard" className="back-link"><ArrowLeft size={15} /> Back to your dashboard</Link>
    <div className="support-hero"><div className="support-hero-icon"><LifeBuoy size={24} /></div><span className="eyebrow muted-eyebrow">HERE FOR THE NEIGHBORHOOD</span><h1>Need a hand?<br /><em>We’re right here.</em></h1><p>Rental questions, a concern, or just a little unsure? Tell us what’s going on and our team will take a look.</p></div>
    <div className="support-layout"><form className="support-form support-page-form" onSubmit={submit}><div className="support-form-heading"><MessageCircle size={18} /><h2>Send us a note</h2></div><label className="field-label">What’s this about?<input required minLength="4" maxLength="160" value={form.subject} onChange={(event) => setForm((value) => ({ ...value, subject: event.target.value }))} placeholder="A short subject line" /></label><label className="field-label">Tell us a little more<textarea required minLength="10" maxLength="5000" rows="6" value={form.message} onChange={(event) => setForm((value) => ({ ...value, message: event.target.value }))} placeholder="Share whatever feels helpful. We’ll take it from here." /></label><button disabled={saving} className="button button-dark">{saving ? 'Sending…' : 'Send to the team'} <ArrowRight size={16} /></button></form>
      <aside className="support-side"><div className="support-side-card"><ShieldCheck size={19} /><strong>Need help with a rental?</strong><p>Include the listing or booking details, and we’ll route your note to the right people.</p></div><div className="support-side-card"><LifeBuoy size={19} /><strong>Your open notes</strong>{tickets.length ? <div className="support-ticket-list">{tickets.map((ticket) => <article key={ticket._id}><div><strong>{ticket.subject}</strong><span className={`status-pill status-${ticket.status}`}>{ticket.status.replace('_', ' ')}</span></div><small>{new Date(ticket.createdAt).toLocaleDateString()}</small>{ticket.response && <p>{ticket.response}</p>}</article>)}</div> : <p>No open notes. We hope it stays that way.</p>}</div></aside>
    </div>
  </main>;
}
