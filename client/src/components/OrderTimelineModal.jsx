import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  KeyRound,
  MapPin,
  PackageCheck,
  ShieldCheck,
  Star,
  Truck,
  X
} from 'lucide-react';
import { useState } from 'react';
import api from '../api.js';
import { money } from '../format.js';

const formatDate = (value) => new Date(value).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' });
const humanStatus = (value = '') => {
  const clean = value.replaceAll('_', ' ');
  return clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : '';
};

/**
 * Interactive step-by-step Order & Rental Timeline drawer/modal for both participants.
 */
export default function OrderTimelineModal({
  booking,
  user,
  onClose,
  runAction,
  uploadEvidence,
  downloadReport,
  onOpenPayment
}) {
  const [pickupOtpInput, setPickupOtpInput] = useState('');
  const [returnOtpInput, setReturnOtpInput] = useState('');
  const [unlockedPickupOtp, setUnlockedPickupOtp] = useState('');
  const [unlockedReturnOtp, setUnlockedReturnOtp] = useState('');
  const [inspectionOutcome, setInspectionOutcome] = useState('no_issue');
  const [damageNote, setDamageNote] = useState('');
  const [reviewRating, setReviewRating] = useState('5');
  const [reviewText, setReviewText] = useState('');
  const [reviewSubmitted, setReviewSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!booking) return null;

  const isOwner = String(booking.owner?._id || booking.owner) === user._id;
  const isBuy = booking.orderType === 'buy';
  const isDelivery = booking.fulfillment?.mode === 'delivery';
  const status = booking.status;
  const pickupPhotos = booking.pickupEvidence?.urls || [];
  const returnPhotos = booking.returnEvidence?.urls || [];
  const pickupLoc = booking.fulfillment?.pickupAddress || [booking.listing?.location?.address, booking.listing?.location?.city].filter(Boolean).join(', ');
  const isPaid = ['paid', 'settled'].includes(booking.payment?.status);

  const exec = async (fn, msg) => {
    setBusy(true);
    try { return await runAction(fn, msg); }
    finally { setBusy(false); }
  };

  const handleUnlockPickupOtp = async () => {
    setBusy(true);
    try {
      const { data } = await api.post(`/bookings/${booking._id}/pickup-code`);
      setUnlockedPickupOtp(data.pickupOtp);
    } catch (error) {
      await runAction(() => Promise.reject(error));
    } finally { setBusy(false); }
  };

  const handleRequestReturnOtp = async () => {
    setBusy(true);
    try {
      const ok = await runAction(async () => {
        const res = await api.post(`/bookings/${booking._id}/return-request`);
        setUnlockedReturnOtp(res.data.returnOtp);
        return res;
      }, 'Return handoff requested.');
      return ok;
    } finally { setBusy(false); }
  };

  const stepDone = {
    placed: true,
    approved: isBuy || booking.listing?.bookingMode === 'instant' || ['approved', 'confirmed', 'active', 'return_requested', 'overdue', 'completed', 'disputed'].includes(status),
    paid: isPaid,
    pickup: ['active', 'return_requested', 'overdue', 'completed', 'disputed'].includes(status),
    returned: ['completed', 'disputed'].includes(status)
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="timeline-modal-title">
      <div className="modal-card timeline-modal">
        <button type="button" className="modal-close" onClick={onClose} aria-label="Close order timeline">
          <X size={18} />
        </button>

        <div className="timeline-header">
          <div className="timeline-title-row">
            <span className="order-type-pill">{isBuy ? 'Buy Now Order' : 'Rental Booking'}</span>
            <span className={`status-pill status-${status}`}>{humanStatus(status)}</span>
          </div>
          <h2 id="timeline-modal-title">{booking.listing?.title || 'Order Timeline'}</h2>
          <p className="timeline-meta">
            {isOwner ? `Customer: ${booking.renter?.name}` : `Owner: ${booking.owner?.name}`}
            {!isBuy && ` · ${formatDate(booking.startAt)} – ${formatDate(booking.endAt)}`}
            {` · Total ${money(booking.payment?.amount)}`}
            {booking.payment?.depositAmount > 0 && ` (+ ${money(booking.payment.depositAmount)} deposit)`}
          </p>
        </div>

        {pickupLoc && (
          <div className="timeline-logistics-banner">
            <div><MapPin size={15} /> <strong>Pickup:</strong> <span>{pickupLoc}</span></div>
            {isDelivery && booking.fulfillment?.dropAddress && (
              <div><Truck size={15} /> <strong>Drop:</strong> <span>{booking.fulfillment.dropAddress}</span></div>
            )}
            {isDelivery && (
              <div>
                <PackageCheck size={15} />
                <strong>Tracking:</strong>
                <span>
                  {humanStatus(booking.fulfillment?.trackingStatus)}
                  {booking.fulfillment?.trackingCode ? ` · ${booking.fulfillment.trackingCode}` : ''}
                  {booking.fulfillment?.courierName ? ` (${booking.fulfillment.courierName})` : ''}
                  {booking.fulfillment?.trackingNote ? ` — ${booking.fulfillment.trackingNote}` : ''}
                </span>
              </div>
            )}
          </div>
        )}

        <ol className="order-timeline">
          {/* Step 1: Placed */}
          <li className="timeline-step done">
            <span className="timeline-marker"><Check size={14} /></span>
            <div className="timeline-step-body">
              <strong>1. {isBuy ? 'Order created' : 'Booking requested'}</strong>
              <p>Placed on {formatDate(booking.createdAt)} · {isDelivery ? `Pickup & drop delivery (${money(booking.payment?.deliveryFee || 0)})` : 'Direct pickup (Free ₹0)'}</p>
            </div>
          </li>

          {/* Step 2: Approval */}
          {!isBuy && (
            <li className={`timeline-step ${stepDone.approved ? 'done' : status === 'requested' ? 'current' : ''}`}>
              <span className="timeline-marker">{stepDone.approved ? <Check size={14} /> : <Clock size={14} />}</span>
              <div className="timeline-step-body">
                <strong>2. Owner approval</strong>
                <p>
                  {booking.listing?.bookingMode === 'instant'
                    ? 'Instant booking enabled — no waiting for approval.'
                    : stepDone.approved
                      ? 'Owner approved your dates.'
                      : status === 'cancelled'
                        ? 'Booking was cancelled.'
                        : 'Waiting for owner to approve or decline.'}
                </p>
                {isOwner && status === 'requested' && (
                  <div className="timeline-step-actions">
                    <button disabled={busy} className="button button-primary button-small" onClick={() => exec(() => api.post(`/bookings/${booking._id}/decision`, { action: 'approve' }), 'Request approved.')}>
                      Approve request
                    </button>
                    <button disabled={busy} className="button button-quiet button-small" onClick={() => exec(() => api.post(`/bookings/${booking._id}/decision`, { action: 'decline' }), 'Request declined.')}>
                      Decline
                    </button>
                  </div>
                )}
              </div>
            </li>
          )}

          {/* Step 3: Payment */}
          <li className={`timeline-step ${stepDone.paid ? 'done' : status === 'approved' ? 'current' : ''}`}>
            <span className="timeline-marker">{stepDone.paid ? <Check size={14} /> : <CreditCard size={14} />}</span>
            <div className="timeline-step-body">
              <strong>{isBuy ? '2' : '3'}. Payment confirmation</strong>
              <p>
                {stepDone.paid
                  ? `Paid ${money(booking.payment?.amount)} (${booking.payment?.reference || 'Simulated Pay'})`
                  : 'Complete payment once approved to lock in handoff.'}
              </p>
              {!isOwner && status === 'approved' && (
                <div className="timeline-step-actions">
                  <button type="button" className="button button-dark button-small" onClick={() => onOpenPayment(booking)}>
                    Open payment summary · {money(booking.payment?.amount + (booking.payment?.depositAmount || 0))} <ArrowRight size={14} />
                  </button>
                </div>
              )}
            </div>
          </li>

          {/* Step 4: Pickup photo + OTP */}
          <li className={`timeline-step ${stepDone.pickup ? 'done' : status === 'confirmed' ? 'current' : ''}`}>
            <span className="timeline-marker">{stepDone.pickup ? <Check size={14} /> : <Camera size={14} />}</span>
            <div className="timeline-step-body">
              <strong>{isBuy ? '3' : '4'}. Pickup photo &amp; OTP verification</strong>
              <p>
                {stepDone.pickup
                  ? 'Pickup condition photo recorded and handoff OTP verified.'
                  : 'Upload at least 1 condition photo before receiving the item to unlock and verify the 6-digit handoff OTP.'}
              </p>

              {pickupPhotos.length > 0 && (
                <div className="evidence-gallery">
                  {pickupPhotos.map((url, idx) => (
                    <a key={idx} href={url} target="_blank" rel="noreferrer">
                      <img src={url} alt={`Pickup condition ${idx + 1}`} />
                      <span>Pickup #{idx + 1}</span>
                    </a>
                  ))}
                </div>
              )}

              {status === 'confirmed' && (
                <div className="timeline-step-panel">
                  <label className="button button-quiet button-small">
                    <Camera size={15} /> {pickupPhotos.length ? 'Add another pickup photo' : 'Upload pickup condition photo (Required)'}
                    <input
                      hidden
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(event) => {
                        const file = event.target.files[0];
                        if (file) uploadEvidence(booking._id, 'pickup', file);
                        event.target.value = '';
                      }}
                    />
                  </label>

                  {pickupPhotos.length === 0 ? (
                    <small className="step-requirement-note">Upload a photo first to unlock the pickup verification code.</small>
                  ) : !isOwner ? (
                    <div className="otp-unlock-row">
                      <button type="button" disabled={busy} className="button button-primary button-small" onClick={handleUnlockPickupOtp}>
                        <KeyRound size={14} /> {unlockedPickupOtp ? 'Refresh Pickup OTP' : 'Show Pickup OTP'}
                      </button>
                      {unlockedPickupOtp && <span className="otp-badge">OTP: <strong>{unlockedPickupOtp}</strong></span>}
                    </div>
                  ) : (
                    <div className="code-action">
                      <input
                        inputMode="numeric"
                        maxLength="6"
                        placeholder="Enter 6-digit OTP"
                        value={pickupOtpInput}
                        onChange={(event) => setPickupOtpInput(event.target.value)}
                      />
                      <button
                        type="button"
                        className="button button-dark button-small"
                        disabled={busy || pickupOtpInput.length !== 6}
                        onClick={() => exec(() => api.post(`/bookings/${booking._id}/pickup`, { otp: pickupOtpInput }), isBuy ? 'Handoff verified. Order completed.' : 'Pickup verified. Rental is now active.')}
                      >
                        {isBuy ? 'Verify handoff' : 'Verify pickup'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </li>

          {/* Step 5 & 6: Return photo + OTP + Inspection (Rentals only) */}
          {!isBuy && (
            <li className={`timeline-step ${stepDone.returned ? 'done' : ['active', 'overdue', 'return_requested'].includes(status) ? 'current' : ''}`}>
              <span className="timeline-marker">{stepDone.returned ? <Check size={14} /> : <ShieldCheck size={14} />}</span>
              <div className="timeline-step-body">
                <strong>5. Return photo, OTP &amp; condition check</strong>
                <p>
                  {stepDone.returned
                    ? booking.returnInspection?.outcome === 'damage_reported'
                      ? `Damage complaint raised: ${booking.returnInspection.note}`
                      : 'Returned with no issues reported. Full deposit released.'
                    : 'Attach a return condition photo before generating the return OTP. Owner checks condition on return (defaults to No issue).'}
                </p>

                {returnPhotos.length > 0 && (
                  <div className="evidence-gallery">
                    {returnPhotos.map((url, idx) => (
                      <a key={idx} href={url} target="_blank" rel="noreferrer">
                        <img src={url} alt={`Return condition ${idx + 1}`} />
                        <span>Return #{idx + 1}</span>
                      </a>
                    ))}
                  </div>
                )}

                {['active', 'overdue', 'return_requested'].includes(status) && (
                  <div className="timeline-step-panel">
                    {['active', 'overdue', 'return_requested'].includes(status) && (
                      <label className="button button-quiet button-small">
                        <Camera size={15} /> {returnPhotos.length ? 'Add another return photo' : 'Attach return condition photo (Required)'}
                        <input
                          hidden
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={(event) => {
                            const file = event.target.files[0];
                            if (file) uploadEvidence(booking._id, 'return', file);
                            event.target.value = '';
                          }}
                        />
                      </label>
                    )}

                    {!isOwner && ['active', 'overdue', 'return_requested'].includes(status) && (
                      returnPhotos.length === 0 ? (
                        <small className="step-requirement-note">Attach a return photo first to generate your return OTP.</small>
                      ) : (
                        <div className="otp-unlock-row">
                          <button type="button" disabled={busy} className="button button-dark button-small" onClick={handleRequestReturnOtp}>
                            <KeyRound size={14} /> {status === 'return_requested' ? 'Refresh Return OTP' : 'Request Return & Get OTP'}
                          </button>
                          {unlockedReturnOtp && <span className="otp-badge">Return OTP: <strong>{unlockedReturnOtp}</strong></span>}
                        </div>
                      )
                    )}

                    {isOwner && status === 'return_requested' && (
                      <div className="inspection-box">
                        <span className="inspection-title">Return condition inspection</span>
                        <div className="inspection-options">
                          <label className={inspectionOutcome === 'no_issue' ? 'inspection-choice active' : 'inspection-choice'}>
                            <input
                              type="radio"
                              name={`inspection-${booking._id}`}
                              checked={inspectionOutcome === 'no_issue'}
                              onChange={() => setInspectionOutcome('no_issue')}
                            />
                            <div>
                              <strong>No issue — release deposit</strong>
                              <small>Default if item is returned in good condition</small>
                            </div>
                          </label>
                          <label className={inspectionOutcome === 'damage_reported' ? 'inspection-choice active damage' : 'inspection-choice'}>
                            <input
                              type="radio"
                              name={`inspection-${booking._id}`}
                              checked={inspectionOutcome === 'damage_reported'}
                              onChange={() => setInspectionOutcome('damage_reported')}
                            />
                            <div>
                              <strong>Report damage / raise complaint</strong>
                              <small>Sends return photos &amp; claim to Admin for deposit settlement</small>
                            </div>
                          </label>
                        </div>

                        {inspectionOutcome === 'damage_reported' && (
                          <label className="field-label">
                            Describe the damage or missing item (min 20 characters)
                            <textarea
                              rows="3"
                              value={damageNote}
                              onChange={(event) => setDamageNote(event.target.value)}
                              placeholder="Explain what was damaged or missing so Admin can settle the deposit…"
                            />
                          </label>
                        )}

                        <div className="code-action">
                          <input
                            inputMode="numeric"
                            maxLength="6"
                            placeholder="Return OTP"
                            value={returnOtpInput}
                            onChange={(event) => setReturnOtpInput(event.target.value)}
                          />
                          <button
                            type="button"
                            className="button button-dark button-small"
                            disabled={busy || returnOtpInput.length !== 6 || (inspectionOutcome === 'damage_reported' && damageNote.trim().length < 20)}
                            onClick={() => exec(
                              () => api.post(`/bookings/${booking._id}/return`, {
                                otp: returnOtpInput,
                                inspectionOutcome,
                                damageNote: inspectionOutcome === 'damage_reported' ? damageNote.trim() : ''
                              }),
                              inspectionOutcome === 'damage_reported'
                                ? 'Return verified and damage complaint sent for admin review.'
                                : 'Return verified with no issues. Deposit released.'
                            )}
                          >
                            Verify return &amp; finish
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </li>
          )}

          {/* Final Step: Settlement / Dispute / Review */}
          {['completed', 'disputed'].includes(status) && (
            <li className={`timeline-step ${status === 'completed' ? 'done' : 'current'}`}>
              <span className="timeline-marker">
                {status === 'completed' ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
              </span>
              <div className="timeline-step-body">
                <strong>{isBuy ? '4' : '6'}. {status === 'disputed' ? 'Dispute under admin review' : 'Completed & settled'}</strong>
                {booking.depositSettlement?.settledAt && (
                  <p>
                    Deposit settled: {money(booking.depositSettlement.amountToRenter)} to renter · {money(booking.depositSettlement.amountToOwner)} to owner.
                  </p>
                )}
                {!isOwner && status === 'completed' && !reviewSubmitted && (
                  <form
                    className="review-inline"
                    onSubmit={async (event) => {
                      event.preventDefault();
                      const ok = await exec(() => api.post(`/bookings/${booking._id}/reviews`, { rating: Number(reviewRating), comment: reviewText }), 'Review posted.');
                      if (ok) setReviewSubmitted(true);
                    }}
                  >
                    <select aria-label="Rating" value={reviewRating} onChange={(event) => setReviewRating(event.target.value)}>
                      <option value="5">★★★★★ (5)</option>
                      <option value="4">★★★★☆ (4)</option>
                      <option value="3">★★★☆☆ (3)</option>
                      <option value="2">★★☆☆☆ (2)</option>
                      <option value="1">★☆☆☆☆ (1)</option>
                    </select>
                    <input placeholder="Share your review…" value={reviewText} onChange={(event) => setReviewText(event.target.value)} maxLength="1500" />
                    <button className="button button-quiet button-small"><Star size={14} /> Post review</button>
                  </form>
                )}
              </div>
            </li>
          )}
        </ol>

        <div className="timeline-footer-actions">
          {booking.recoveryCase?.openedAt && (
            <button type="button" className="button button-quiet button-small" onClick={() => downloadReport(booking)}>
              <ArrowDownToLine size={14} /> Incident PDF
            </button>
          )}
          {['active', 'return_requested', 'overdue', 'completed'].includes(status) && (
            <button
              type="button"
              className="text-button dispute-button"
              onClick={async () => {
                const reason = window.prompt('Describe the damage or complaint (at least 20 characters):');
                if (reason) await exec(() => api.post(`/bookings/${booking._id}/disputes`, { reason }), 'Complaint opened for admin review.');
              }}
            >
              Raise complaint / dispute
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
