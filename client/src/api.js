import axios from 'axios';

const baseURL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

const api = axios.create({
  baseURL,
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
    const url = error.config?.url || '';
    const isPublicAuth = ['/auth/login', '/auth/register', '/auth/otp/verify', '/auth/otp/resend', '/auth/otp/login', '/auth/otp/login/verify'].some((path) => url.startsWith(path));
    if (error.response?.status === 401 && !isPublicAuth) {
      localStorage.removeItem('rental_token');
      localStorage.removeItem('rental_user');
      window.dispatchEvent(new Event('rental:unauthorized'));
    }
    return Promise.reject(error);
  }
);

/**
 * Isolated Axios client for the /admin console so admin sessions stay separate from marketplace users.
 */
export const adminApi = axios.create({
  baseURL,
  headers: { 'Content-Type': 'application/json' }
});

adminApi.interceptors.request.use((config) => {
  const token = localStorage.getItem('rental_admin_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

adminApi.interceptors.response.use(
  (response) => response,
  (error) => {
    const url = error.config?.url || '';
    const isAdminLogin = url.startsWith('/auth/admin/login');
    if ((error.response?.status === 401 || error.response?.status === 403) && !isAdminLogin && localStorage.getItem('rental_admin_token')) {
      if (error.response?.status === 401) {
        localStorage.removeItem('rental_admin_token');
        localStorage.removeItem('rental_admin_user');
        window.dispatchEvent(new Event('rental:admin-unauthorized'));
      }
    }
    return Promise.reject(error);
  }
);

export const getErrorMessage = (error) => error.response?.data?.error || error.message || 'Something went wrong.';
export default api;
