import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api.js';
import Loading from '../components/Loading.jsx';

export default function AuthCallback({ onAuth }) {
  const navigate = useNavigate();
  const [message, setMessage] = useState('Finishing secure sign-in…');
  useEffect(() => {
    const token = new URLSearchParams(window.location.hash.slice(1)).get('token');
    if (!token) { setMessage('Google sign-in did not complete. Please try again.'); return; }
    localStorage.setItem('rental_token', token);
    api.get('/auth/me').then(({ data }) => {
      onAuth(token, data.user);
      navigate('/dashboard', { replace: true });
    }).catch(() => {
      localStorage.removeItem('rental_token');
      setMessage('Could not verify the sign-in. Please try again.');
    });
  }, [navigate, onAuth]);
  return <Loading label={message} />;
}
