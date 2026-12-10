import { ArrowRight, CheckCircle2, CreditCard, Loader2, ShieldCheck, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getErrorMessage } from '../api.js';
import { money } from '../format.js';

/**
 * Reusable simulated checkout dialog: summary -> processing loader -> confirmation.
 */
export default function PaymentDialog({
  open,
  title = 'Payment summary',
  subtitle = '',
  lines = [],
  totalAmount = 0,
  confirmLabel,
  successTitle = 'Payment successful',
  successMessage = 'Your booking is confirmed.',
  onConfirm,
  onClose,
  onGoDashboard
}) {
  const [stage, setStage] = useState('summary');
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (open) {
      setStage('summary');
      setError('');
      setResult(null);
    }
  }, [open]);

  if (!open) return null;

  const handlePay = async () => {
    setStage('processing');
    setError('');
    try {
      const [response] = await Promise.all([
        onConfirm(),
        new Promise((resolve) => window.setTimeout(resolve, 900))
      ]);
      setResult(response || null);
      setStage('success');
    } catch (requestError) {
      setError(getErrorMessage(requestError));
      setStage('summary');
    }
  };

  const reference = result?.booking?.payment?.reference;
  const trackingCode = result?.booking?.fulfillment?.trackingCode;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="payment-dialog-title">
      <div className="modal-card payment-modal">
        {stage !== 'processing' && (
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close payment dialog">
            <X size={18} />
          </button>
        )}

        {stage === 'summary' && (
          <>
            <div className="modal-head">
              <div className="modal-icon"><CreditCard size={20} /></div>
              <div>
                <h2 id="payment-dialog-title">{title}</h2>
                {subtitle && <p>{subtitle}</p>}
              </div>
            </div>

            <div className="payment-lines">
              {lines.map((line) => (
                <div key={line.label} className="payment-line">
                  <span>{line.label}</span>
                  <strong>{line.display || money(line.amount)}</strong>
                </div>
              ))}
              <div className="payment-line payment-total">
                <span>Total payable</span>
                <strong>{money(totalAmount)}</strong>
              </div>
            </div>

            <div className="payment-method-note">
              <ShieldCheck size={16} />
              <span>RentX Simulated Payment (UPI / Card demo — no real money is charged)</span>
            </div>

            {error && <p className="form-error">{error}</p>}

            <div className="modal-actions">
              <button type="button" className="button button-quiet" onClick={onClose}>Cancel</button>
              <button type="button" className="button button-dark" onClick={handlePay}>
                {confirmLabel || `Pay ${money(totalAmount)}`} <ArrowRight size={16} />
              </button>
            </div>
          </>
        )}

        {stage === 'processing' && (
          <div className="payment-state">
            <div className="payment-spinner"><Loader2 size={34} className="spin-icon" /></div>
            <h3>Processing payment…</h3>
            <p>Confirming your payment of <strong>{money(totalAmount)}</strong> and locking your booking details.</p>
          </div>
        )}

        {stage === 'success' && (
          <div className="payment-state payment-success">
            <div className="success-check"><CheckCircle2 size={42} /></div>
            <h3>{successTitle}</h3>
            <p>{successMessage}</p>
            <div className="payment-receipt">
              <div><span>Amount paid</span><strong>{money(totalAmount)}</strong></div>
              {reference && <div><span>Reference</span><strong>{reference}</strong></div>}
              {trackingCode && <div><span>Tracking ID</span><strong>{trackingCode}</strong></div>}
            </div>
            <div className="modal-actions">
              {onGoDashboard && (
                <button type="button" className="button button-dark" onClick={onGoDashboard}>
                  Manage in Dashboard <ArrowRight size={16} />
                </button>
              )}
              <button type="button" className="button button-quiet" onClick={onClose}>Done</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
