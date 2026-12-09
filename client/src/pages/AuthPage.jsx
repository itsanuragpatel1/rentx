import { ArrowLeft, ArrowRight, Check, Mail, ShieldCheck, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import api, { getErrorMessage } from '../api.js';

export default function AuthPage({ mode, onAuth }) {
  const isRegister = mode === 'register';
  const navigate = useNavigate();
  const location = useLocation();
  const [stage, setStage] = useState(isRegister ? 'details' : 'login');
  const [loginMethod, setLoginMethod] = useState('password');
  const [form, setForm] = useState({ name: '', email: '', password: '', code: '' });
  const [developmentOtp, setDevelopmentOtp] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setStage(isRegister ? 'details' : 'login');
    setLoginMethod('password');
    setForm({ name: '', email: '', password: '', code: '' });
    setDevelopmentOtp('');
    setError('');
  }, [mode]);

  useEffect(() => {
    const oauthError = new URLSearchParams(location.search).get('error');
    if (oauthError === 'google_unavailable') setError('Google sign-in is not configured for this deployment.');
    else if (oauthError === 'google_failed') setError('Google sign-in could not be completed. Please try again.');
  }, [location.search]);

  const update = (key) => (event) => setForm((value) => ({ ...value, [key]: event.target.value }));
  const submit = async (event) => {
    event.preventDefault();
    setBusy(true); setError('');
    try {
      if (stage === 'details') {
        const { data } = await api.post('/auth/register', { name: form.name, email: form.email, password: form.password });
        setDevelopmentOtp(data.developmentOtp || '');
        setStage('verify');
      } else if (stage === 'verify') {
        const { data } = await api.post('/auth/otp/verify', { email: form.email, code: form.code });
        onAuth(data.token, data.user);
        navigate('/dashboard');
      } else if (stage === 'otpSend') {
        const { data } = await api.post('/auth/otp/login', { email: form.email });
        setDevelopmentOtp(data.developmentOtp || '');
        setStage('otpLogin');
      } else if (stage === 'otpLogin') {
        const { data } = await api.post('/auth/otp/login/verify', { email: form.email, code: form.code });
        onAuth(data.token, data.user);
        navigate('/dashboard');
      } else {
        const { data } = await api.post('/auth/login', { email: form.email, password: form.password });
        onAuth(data.token, data.user);
        navigate('/dashboard');
      }
    } catch (requestError) {
      setError(getErrorMessage(requestError));
      if (requestError.response?.status === 403 && requestError.response?.data?.error?.toLowerCase().includes('verify')) setStage('verify');
    } finally { setBusy(false); }
  };
  const resend = async () => {
    setError('');
    try {
      const { data } = await api.post(stage === 'otpLogin' ? '/auth/otp/login' : '/auth/otp/resend', { email: form.email });
      setDevelopmentOtp(data.developmentOtp || '');
    } catch (requestError) { setError(getErrorMessage(requestError)); }
  };

  return <main className="auth-page">
    <div className="auth-side">
      <div className="auth-side-mark"><Sparkles size={18} /> Good things are better shared</div>
      <h1>{stage === 'verify' ? <>Just one<br /><em>little check.</em></> : <>A little less<br /><em>stuff. A lot<br />more life.</em></>}</h1>
      <p>{stage === 'verify' ? 'A quick email check keeps your neighborhood marketplace safe for everyone.' : 'Borrow from your neighbors. Share what you have. Make room for a little more living.'}</p>
      <div className="auth-side-foot"><span><ShieldCheck size={16} /> Protected by thoughtful people</span><span>01 / 03</span></div>
      <div className="auth-decoration">r.</div>
    </div>
    <div className="auth-form-side">
      <Link to="/" className="auth-back"><ArrowLeft size={15} /> Back to the marketplace</Link>
      <div className="auth-form-wrap">
        {stage === 'verify' || stage === 'otpLogin' ? <>
          <div className="auth-icon"><Mail size={21} /></div>
          <span className="eyebrow muted-eyebrow">Check your inbox</span>
          <h2>{stage === 'verify' ? 'Verify your email.' : 'Your sign-in code.'}</h2>
          <p className="auth-description">We sent a six-digit code to <strong>{form.email}</strong>. Pop it in here to continue.</p>
          {developmentOtp && <div className="dev-code">Local development code: <strong>{developmentOtp}</strong></div>}
          <form onSubmit={submit} className="auth-form">
            <label className="field-label">Verification code<input required inputMode="numeric" pattern="[0-9]{6}" maxLength="6" autoComplete="one-time-code" value={form.code} onChange={update('code')} placeholder="000 000" /></label>
            {error && <p className="form-error">{error}</p>}
            <button disabled={busy} className="button button-dark button-wide">{busy ? 'Checking…' : stage === 'verify' ? 'Verify and continue' : 'Sign in securely'} <ArrowRight size={17} /></button>
          </form>
          <button className="text-button resend-button" onClick={resend}>Didn’t get a code? Send a new one</button>
        </> : <>
          <span className="eyebrow muted-eyebrow">{isRegister ? 'Your neighborhood is waiting' : 'Good to have you back'}</span>
          <h2>{isRegister ? 'Join RentX.' : 'Welcome back.'}</h2>
          <p className="auth-description">{isRegister ? 'One account for borrowing and sharing with your community.' : 'Pick up right where you left off.'}</p>
          <a className="google-button" href={`${api.defaults.baseURL}/auth/google`}><span className="google-g">G</span> Continue with Google</a>
          <div className="form-or"><span /> OR WITH EMAIL <span /></div>
          <form onSubmit={submit} className="auth-form">
            {isRegister && <label className="field-label">Your name<input required minLength="2" maxLength="100" autoComplete="name" value={form.name} onChange={update('name')} placeholder="e.g. Alex Morgan" /></label>}
            <label className="field-label">Email address<input required type="email" autoComplete="email" value={form.email} onChange={update('email')} placeholder="you@example.com" /></label>
            {(isRegister || loginMethod === 'password') && <label className="field-label">Password<input required type="password" minLength={isRegister ? 8 : 1} maxLength="128" autoComplete={isRegister ? 'new-password' : 'current-password'} value={form.password} onChange={update('password')} placeholder={isRegister ? 'At least 8 characters' : 'Your password'} /></label>}
            {!isRegister && loginMethod === 'password' && <button type="button" className="text-button auth-alt-method" onClick={() => { setLoginMethod('code'); setStage('otpSend'); }}>Sign in with a one-time email code instead</button>}
            {!isRegister && loginMethod === 'code' && <button type="button" className="text-button auth-alt-method" onClick={() => { setLoginMethod('password'); setStage('login'); }}>Use your password instead</button>}
            {error && <p className="form-error">{error}</p>}
            <button disabled={busy} className="button button-dark button-wide">{busy ? 'One moment…' : isRegister ? 'Create your account' : stage === 'otpSend' ? 'Send sign-in code' : 'Sign in'} <ArrowRight size={17} /></button>
          </form>
          <p className="auth-switch">{isRegister ? 'Already part of the neighborhood?' : 'New to RentX?'} <Link to={isRegister ? '/login' : '/register'}>{isRegister ? 'Sign in' : 'Create an account'}</Link></p>
          <p className="auth-terms">By continuing, you agree to our community guidelines and terms of service.</p>
        </>}
        <div className="auth-points"><span><Check size={14} /> Free to join</span><span><Check size={14} /> Protected rentals</span><span><Check size={14} /> Good neighbors only</span></div>
      </div>
    </div>
  </main>;
}
