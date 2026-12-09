import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:4000/api',
  headers: { 'Content-Type': 'application/json' }
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('rental_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('rental_token');
      localStorage.removeItem('rental_user');
      window.dispatchEvent(new Event('rental:unauthorized'));
    }
    return Promise.reject(error);
  }
);

export const getErrorMessage = (error) => error.response?.data?.error || error.message || 'Something went wrong.';
export default api;
