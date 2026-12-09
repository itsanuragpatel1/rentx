import { AlertCircle, CheckCircle2, X } from 'lucide-react';

export default function Notice({ notice, onClose }) {
  if (!notice) return null;
  const Icon = notice.type === 'success' ? CheckCircle2 : AlertCircle;
  return <div className={`notice notice-${notice.type || 'error'}`} role="status">
    <Icon size={18} /><span>{notice.message}</span>{onClose && <button onClick={onClose} aria-label="Dismiss message"><X size={16} /></button>}
  </div>;
}
