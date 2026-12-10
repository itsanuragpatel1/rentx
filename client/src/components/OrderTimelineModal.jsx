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
  Lock,
  MapPin,
  PackageCheck,
  ShieldCheck,
  Star,
  Truck,
  X
} from 'lucide-react';
import { useEffect, useState } from 'react';
import api from '../api.js';
import { money } from '../format.js';

const formatDate = (value) => new Date(value).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' });
const humanStatus = (value = '') => {
  const clean = value.replaceAll('_', ' ');
  return clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : '';
};

/**
 * Interactive real-time Order Timeline:
 * - Pickup: Owner uploads pickup photos -> Renter's email-OTP verification unlocks -> status becomes ACTIVE.
 * - Return: Owner uploads return photos (+ optional damage note) -> Renter's return OTP unlocks -> status becomes RETURNED.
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
  const [inspectionOutcome, setInspectionOutcome] = useState('no_issue');
  const [damageNote, setDamageNote] = useState('');
  const [reviewRating, setReviewRating] = useState('5');
  const [reviewText, setReviewText] = useState('');
  const [reviewSubmitted, setReviewSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (booking) {
      setInspectionOutcome(booking.returnInspection?.outcome || 'no_issue');
      setDamageNote(booking.returnInspection?.outcome === 'damage_reported' ? (booking.returnInspection?.note || '') : '');
    }
  }, [booking?._id, booking?.returnInspection?.outcome, booking?.returnInspection?.note]);

  if (!booking) return null;

  const isOwner = String(booking.owner?._id || booking.owner) === user._id;
  const isBuy = booking.orderType === 'buy';
  const isDelivery = booking.fulfillment?.mode === 'delivery';
  const status = booking.status;
  const pickupPhotos = booking.pickupEvidence?.urls || [];
  const returnPhotos = booking.returnEvidence?.urls || [];
  const pickupLoc = booking.fulfillment?.pickupAddress || [booking.listing?.location?.address, booking.listing?.location?.city].filter(Boolean).join(', ');
  const isPaid = ['paid', 'settled'].includes(booking.payment?.status);
  const isFinalDone = ['returned', 'completed'].includes(status);

  const exec = async (fn, msg) => {
    setBusy(true);
    try { return await runAction(fn, msg); }
    finally { setBusy(false); }
  };

  const stepDone = {
    placed: true,
    approved: isBuy || booking.listing?.bookingMode === 'instant' || ['approved', 'confirmed', 'active', 'return_requested', 'overdue', 'returned', 'completed', 'disputed'].includes(status),
    paid: isPaid,
    pickup: ['active', 'return_requested', 'overdue', 'returned', 'completed', 'disputed'].includes(status),
    returned: ['returned', 'completed', 'disputed'].includes(status)
  };

  const pickupOtpReady = status === 'confirmed' && pickupPhotos.length > 0;
  const returnOtpReady = status === 'return_requested' && returnPhotos.length > 0;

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
                    ? 'Instant booking enabled — automatically approved.'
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
                  : 'Complete payment once approved to start handoff.'}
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

          {/* Step 4: Pickup Verification (Owner uploads photo -> Renter verifies emailed OTP) */}
          <li className={`timeline-step ${stepDone.pickup ? 'done' : status === 'confirmed' ? 'current' : ''}`}>
            <span className="timeline-marker">{stepDone.pickup ? <Check size={14} /> : <Camera size={14} />}</span>
            <div className="timeline-step-body">
              <strong>{isBuy ? '3' : '4'}. Pickup photos &amp; OTP verification</strong>
              <p>
                {stepDone.pickup
                  ? 'Pickup verification completed.'
                  : 'Owner uploads product photos before handover. Once uploaded, the renter verifies using the OTP sent to their email.'}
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
                  {isOwner ? (
                    <>
                      <label className="button button-dark button-small">
                        <Camera size={15} /> {pickupPhotos.length ? 'Add another pickup photo' : 'Upload pickup photos (Step 1)'}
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
                        <small className="role-step-hint">Upload at least one photo of the product before handover to email the pickup OTP to the renter.</small>
                      ) : (
                        <small className="role-step-ready">
                          <Check size={14} /> Pickup photos uploaded. The OTP has been emailed to the renter — waiting for renter verification.
                        </small>
                      )}
                    </>
                  ) : (
                    <div className={`otp-verify-panel ${pickupOtpReady ? '' : 'locked'}`}>
                      {!pickupOtpReady ? (
                        <div className="otp-locked-note">
                          <Lock size={15} />
                          <span>Waiting for the owner to upload pickup photos before handover. Your OTP box will unlock automatically.</span>
                        </div>
                      ) : (
                        <div className="otp-ready-note">
                          <KeyRound size={15} />
                          <span>Owner uploaded pickup photos. Check your email for the 6-digit OTP and inspect the item before confirming.</span>
                        </div>
                      )}
                      <div className="code-action">
                        <input
                          inputMode="numeric"
                          maxLength="6"
                          disabled={!pickupOtpReady || busy}
                          placeholder={pickupOtpReady ? 'Enter emailed 6-digit OTP' : 'Waiting for photos…'}
                          value={pickupOtpInput}
                          onChange={(event) => setPickupOtpInput(event.target.value)}
                        />
                        <button
                          type="button"
                          className="button button-dark button-small"
                          disabled={!pickupOtpReady || busy || pickupOtpInput.length !== 6}
                          onClick={() => exec(() => api.post(`/bookings/${booking._id}/pickup`, { otp: pickupOtpInput }), isBuy ? 'Handoff verified.' : 'Pickup verified — rental is now ACTIVE.')}
                        >
                          Verify pickup
                        </button>
                      </div>
                      {pickupOtpReady && (
                        <button
                          type="button"
                          disabled={busy}
                          className="text-button"
                          onClick={() => exec(() => api.post(`/bookings/${booking._id}/pickup-code`), 'A fresh pickup OTP was sent to your email.')}
                        >
                          Didn’t receive the email? Resend pickup OTP
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </li>

          {/* Step 5: Return Verification (Rentals only: Owner uploads return photos -> Renter verifies emailed OTP) */}
          {!isBuy && (
            <li className={`timeline-step ${stepDone.returned ? 'done' : ['active', 'overdue', 'return_requested'].includes(status) ? 'current' : ''}`}>
              <span className="timeline-marker">{stepDone.returned ? <Check size={14} /> : <ShieldCheck size={14} />}</span>
              <div className="timeline-step-body">
                <strong>5. Return photos &amp; OTP verification</strong>
                <p>
                  {stepDone.returned
                    ? booking.returnInspection?.outcome === 'damage_reported'
                      ? `Damage complaint raised: ${booking.returnInspection.note}`
                      : 'Return verification completed with no issues. Deposit settled.'
                    : 'Owner uploads return photos after receiving the item back. Once uploaded, the renter verifies return with the OTP sent to their email.'}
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
                    {isOwner ? (
                      <>
                        <label className="button button-dark button-small">
                          <Camera size={15} /> {returnPhotos.length ? 'Add another return photo' : 'Upload return photos (after receiving item)'}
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

                        <div className="inspection-box">
                          <span className="inspection-title">Return condition inspection (defaults to No issue)</span>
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
                                <small>Full deposit returned on OTP verification</small>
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
                                <strong>Report damage / complaint</strong>
                                <small>Opens admin dispute review with return photos</small>
                              </div>
                            </label>
                          </div>

                          {inspectionOutcome === 'damage_reported' && (
                            <label className="field-label">
                              Describe the damage or issue (min 20 characters)
                              <textarea
                                rows="3"
                                value={damageNote}
                                onChange={(event) => setDamageNote(event.target.value)}
                                placeholder="Describe any damage or missing accessories…"
                              />
                            </label>
                          )}

                          <button
                            type="button"
                            disabled={busy || (inspectionOutcome === 'damage_reported' && damageNote.trim().length < 20)}
                            className="button button-quiet button-small"
                            onClick={() => exec(
                              () => api.patch(`/bookings/${booking._id}/return-inspection`, {
                                inspectionOutcome,
                                damageNote: inspectionOutcome === 'damage_reported' ? damageNote.trim() : ''
                              }),
                              'Return inspection saved.'
                            )}
                          >
                            Save inspection status
                          </button>
                        </div>

                        {returnPhotos.length === 0 ? (
                          <small className="role-step-hint">Upload return photos once you receive the item back to email the return OTP to the renter.</small>
                        ) : (
                          <small className="role-step-ready">
                            <Check size={14} /> Return photos uploaded. Return OTP emailed to the renter — waiting for renter verification.
                          </small>
                        )}
                      </>
                    ) : (
                      <div className={`otp-verify-panel ${returnOtpReady ? '' : 'locked'}`}>
                        {!returnOtpReady ? (
                          <div className="otp-locked-note">
                            <Lock size={15} />
                            <span>Waiting for the owner to upload return photos after receiving the product back.</span>
                          </div>
                        ) : (
                          <div className="otp-ready-note">
                            <KeyRound size={15} />
                            <span>
                              Owner uploaded return photos ({booking.returnInspection?.outcome === 'damage_reported' ? 'Damage reported' : 'No issue noted'}). Enter the return OTP sent to your email.
                            </span>
                          </div>
                        )}
                        <div className="code-action">
                          <input
                            inputMode="numeric"
                            maxLength="6"
                            disabled={!returnOtpReady || busy}
                            placeholder={returnOtpReady ? 'Enter emailed return OTP' : 'Waiting for return photos…'}
                            value={returnOtpInput}
                            onChange={(event) => setReturnOtpInput(event.target.value)}
                          />
                          <button
                            type="button"
                            className="button button-dark button-small"
                            disabled={!returnOtpReady || busy || returnOtpInput.length !== 6}
                            onClick={() => exec(() => api.post(`/bookings/${booking._id}/return`, { otp: returnOtpInput }), 'Return verified.')}
                          >
                            Verify return
                          </button>
                        </div>
                        {returnOtpReady && (
                          <button
                            type="button"
                            disabled={busy}
                            className="text-button"
                            onClick={() => exec(() => api.post(`/bookings/${booking._id}/return-request`), 'A fresh return OTP was sent to your email.')}
                          >
                            Didn’t receive the email? Resend return OTP
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </li>
          )}

          {/* Final Step: Returned / Settled / Disputed / Review */}
          {['returned', 'completed', 'disputed'].includes(status) && (
            <li className={`timeline-step ${isFinalDone ? 'done' : 'current'}`}>
              <span className="timeline-marker">
                {isFinalDone ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
              </span>
              <div className="timeline-step-body">
                <strong>{isBuy ? '4' : '6'}. {status === 'disputed' ? 'Dispute under admin review' : 'Returned & settled'}</strong>
                {booking.depositSettlement?.settledAt && (
                  <p>
                    Deposit settled: {money(booking.depositSettlement.amountToRenter)} to renter · {money(booking.depositSettlement.amountToOwner)} to owner.
                  </p>
                )}
                {!isOwner && isFinalDone && !reviewSubmitted && (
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
          {['active', 'return_requested', 'overdue', 'returned', 'completed'].includes(status) && (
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
