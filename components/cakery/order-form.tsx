'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Camera as Instagram,
  Check,
  Heart,
  LoaderCircle,
  Lock,
  MapPin,
  Store,
  Truck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { business } from '@/lib/cakery';
import {
  ORDER_OCCASIONS,
  WEB3FORMS_ACCESS_KEY,
  WEB3FORMS_ENDPOINT,
  earliestCakeOrderDate,
  formatUkOrderDate,
  validateStep1,
  validateStep2,
  validateStep3,
  type HandoverMethod,
  type OrderFormFields,
} from '@/lib/enquiry';
import './order-form.css';

const INITIAL_FIELDS: OrderFormFields = {
  occasion: '',
  guests: '',
  eventDate: '',
  handover: '',
  address: '',
  postcode: '',
  city: 'Leeds',
  fullName: '',
  phone: '',
  email: '',
  notes: '',
};

const STEPS = [
  { number: 1, title: 'Your Celebration', shortTitle: 'Celebration' },
  { number: 2, title: 'Collection or Delivery', shortTitle: 'Handover' },
  { number: 3, title: 'Your Details', shortTitle: 'Your Details' },
] as const;

function mapUrlOccasion(raw: string): string {
  const lower = raw.toLowerCase();
  if (lower.includes('wedding')) return 'Wedding';
  if (lower.includes('anniversary')) return 'Anniversary';
  if (lower.includes('baby')) return 'Baby Shower';
  if (lower.includes('corporate') || lower.includes('office')) return 'Corporate';
  if (lower.includes('birthday') || lower.includes('kids')) return 'Birthday';
  return 'Other';
}

export function OrderForm({ standalone = false }: { standalone?: boolean }) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [fields, setFields] = useState<OrderFormFields>(INITIAL_FIELDS);
  const [minDate, setMinDate] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [submittedSummary, setSubmittedSummary] = useState<OrderFormFields | null>(null);

  const statusRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMinDate(earliestCakeOrderDate());

    const params = new URLSearchParams(window.location.search);
    const idea = params.get('inspiration');
    const occasionParam = params.get('occasion');

    if (idea || occasionParam) {
      setFields((prev) => ({
        ...prev,
        occasion: occasionParam ? mapUrlOccasion(occasionParam) : prev.occasion,
        notes: idea ? `I love the style of “${idea}”. ` : prev.notes,
      }));
    }

    const timer = window.setInterval(() => {
      setMinDate(earliestCakeOrderDate());
    }, 60000);
    return () => clearInterval(timer);
  }, []);

  function updateField<K extends keyof OrderFormFields>(key: K, value: OrderFormFields[K]) {
    setFields((prev) => ({ ...prev, [key]: value }));
    if (error) setError('');
  }

  function scrollPanelToTop() {
    panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function handleNextStep() {
    setError('');
    if (step === 1) {
      const invalid = validateStep1(fields);
      if (invalid) {
        setError(invalid);
        return;
      }
      setStep(2);
      scrollPanelToTop();
      return;
    }
    if (step === 2) {
      const invalid = validateStep2(fields);
      if (invalid) {
        setError(invalid);
        return;
      }
      setStep(3);
      scrollPanelToTop();
    }
  }

  function handleBackStep() {
    setError('');
    if (step === 3) setStep(2);
    else if (step === 2) setStep(1);
    scrollPanelToTop();
  }

  function handleJumpToStep(target: 1 | 2 | 3) {
    if (target >= step) return;
    setError('');
    setStep(target);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;

    // Re-validate all 3 steps cleanly before submission
    const s1 = validateStep1(fields);
    if (s1) {
      setStep(1);
      setError(s1);
      return;
    }
    const s2 = validateStep2(fields);
    if (s2) {
      setStep(2);
      setError(s2);
      return;
    }
    const s3 = validateStep3(fields);
    if (s3) {
      setError(s3);
      return;
    }

    if (honeypot.trim()) {
      setError('Your request could not be verified. Please contact Aryana Cakery directly.');
      return;
    }

    setError('');
    setBusy(true);

    const formSource = standalone ? 'Order Page (/order)' : 'Homepage (#order-form)';
    const cleanPostcode = fields.postcode.trim().toUpperCase();
    const handoverLabel =
      fields.handover === 'collection'
        ? `Collection — ${business.address}`
        : `Delivery — ${fields.address.trim()}, ${cleanPostcode}, Leeds`;

    const payload: Record<string, string | boolean> = {
      access_key: WEB3FORMS_ACCESS_KEY,
      subject: `New Cake Order Request (${fields.occasion}) — ${standalone ? 'Order Page' : 'Homepage'}`,
      from_name: fields.fullName.trim(),
      'Form Source': formSource,
      Occasion: fields.occasion,
      'Number of Guests': fields.guests.trim(),
      'Event Date': `${fields.eventDate} (${formatUkOrderDate(fields.eventDate)})`,
      'Collection or Delivery': fields.handover === 'collection' ? 'Collection' : 'Delivery',
      'Handover Details': handoverLabel,
      'Full Name': fields.fullName.trim(),
      'Phone Number': fields.phone.trim(),
      'Email Address': fields.email.trim() || 'Not provided',
      'Additional Cake Requirements or Notes': fields.notes.trim() || 'None provided',
      'Confirmation Policy Shown':
        'Customer notified that a 50% non-refundable deposit is required and no changes are accepted once confirmed.',
      botcheck: false,
    };

    if (fields.email.trim()) {
      payload.replyto = fields.email.trim();
    }

    if (fields.handover === 'delivery') {
      payload['Delivery Street Address'] = fields.address.trim();
      payload['Delivery Postcode'] = cleanPostcode;
      payload['Delivery City'] = 'Leeds';
    }

    try {
      const response = await fetch(WEB3FORMS_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const data = (await response.json()) as { success?: boolean; message?: string };

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || 'We could not send your request just now. Please try again.'
        );
      }

      setSubmittedSummary({ ...fields, postcode: cleanPostcode, city: 'Leeds' });
      window.setTimeout(() => statusRef.current?.focus(), 0);
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message} Your details are still saved here — please try again or message us on Instagram.`
          : 'We could not send your request just now. Your details are still here; please try again or contact us on Instagram.'
      );
    } finally {
      setBusy(false);
    }
  }

  function handleReset() {
    setSubmittedSummary(null);
    setFields(INITIAL_FIELDS);
    setStep(1);
    setError('');
    setHoneypot('');
  }

  const progressWidth = `${(step / 3) * 100}%`;

  return (
    <section
      id="order-form"
      className={`section order-section ${standalone ? 'standalone-order' : ''}`}
    >
      <div className="wrap order-grid">
        {/* Left Introductory Column */}
        <div className="order-intro">
          <div className="eyebrow">
            <Heart aria-hidden="true" /> LET’S MAKE IT YOURS
          </div>
          {standalone ? (
            <h1>
              Your next lovely
              <br />
              celebration starts here.
            </h1>
          ) : (
            <h2>
              Dream it.
              <br />
              We’ll cake it.
            </h2>
          )}
          <p>
            Tell us a little about your occasion, when you need your cake and how you’d like to
            collect or receive it in Leeds.
          </p>

          <div className="notice">
            <CalendarDays aria-hidden="true" />
            <p>
              <strong>A little time for a little magic.</strong>
              Bespoke cake requests require at least 3 days’ notice (the earliest selectable date
              is 3 days from today).
            </p>
          </div>

          <p className="order-fine">
            Submitting your request starts the conversation. Your booking is confirmed only after we
            check availability, agree final details and arrange your 50% non-refundable deposit.
          </p>

          <div className="order-photo">
            <img
              src="/images/butterfly-celebration-cakes.webp"
              alt="Pastel butterfly cakes made by Aryana Cakery in Leeds"
              width="721"
              height="772"
              loading="lazy"
            />
            <span>
              From your imagination
              <br />
              to your celebration ♡
            </span>
          </div>
        </div>

        {/* Right 3-Step Order Request Panel */}
        <div className="order-panel" ref={panelRef}>
          {submittedSummary ? (
            <div className="form-success" ref={statusRef} tabIndex={-1} role="status">
              <span className="success-icon">
                <Check aria-hidden="true" />
              </span>
              <h2>Your cake request is in!</h2>
              <p>
                Thank you, <strong>{submittedSummary.fullName}</strong>. We have received your
                bespoke cake request for your{' '}
                <strong>{submittedSummary.occasion.toLowerCase()}</strong> celebration.
              </p>
              <p className="reference">
                Aryana Cakery will contact you on <strong>{submittedSummary.phone}</strong> to
                confirm availability, finalise your cake details and pricing, and arrange your 50%
                deposit.
              </p>
              <p className="text-sm text-[#775762]">
                Please note your order is not confirmed yet until we have spoken with you and
                confirmed the booking.
              </p>
              <a
                className="btn btn-primary"
                href={business.instagram}
                target="_blank"
                rel="noreferrer"
              >
                <Instagram aria-hidden="true" /> Message @aryana_cakery{' '}
                <ArrowUpRight aria-hidden="true" />
              </a>
              <button type="button" className="text-link" onClick={handleReset}>
                Send another cake request
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="cake-form" noValidate>
              {/* Progress Indicator */}
              <nav className="order-stepper" aria-label="Cake order form progress">
                <ol className="order-stepper-list">
                  {STEPS.map((s) => {
                    const isActive = step === s.number;
                    const isDone = step > s.number;
                    return (
                      <li key={s.number} className="order-step-item">
                        <button
                          type="button"
                          className={`order-step-pill ${isActive ? 'is-active' : ''} ${
                            isDone ? 'is-done' : ''
                          }`}
                          data-clickable={isDone ? 'true' : 'false'}
                          aria-current={isActive ? 'step' : undefined}
                          disabled={!isDone && !isActive}
                          onClick={() => handleJumpToStep(s.number)}
                        >
                          <span className="order-step-num" aria-hidden="true">
                            {isDone ? <Check /> : s.number}
                          </span>
                          <span className="order-step-label">{s.shortTitle}</span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
                <div className="order-progress-track" aria-hidden="true">
                  <div className="order-progress-fill" style={{ width: progressWidth }} />
                </div>
              </nav>

              {/* STEP 1 — YOUR CELEBRATION */}
              {step === 1 && (
                <div>
                  <div className="order-step-header">
                    <span className="order-step-kicker">Step 1 of 3</span>
                    <h3>Your Celebration</h3>
                    <p>Tell us what you’re celebrating, when it is and how many guests to expect.</p>
                  </div>

                  <div className="form-fields">
                    <div className="field full">
                      <Label id="occasion-group-label">
                        Occasion <span>*</span>
                      </Label>
                      <div
                        className="occasion-grid"
                        role="radiogroup"
                        aria-labelledby="occasion-group-label"
                      >
                        {ORDER_OCCASIONS.map((occasion) => {
                          const isSelected = fields.occasion === occasion;
                          return (
                            <button
                              key={occasion}
                              type="button"
                              role="radio"
                              aria-checked={isSelected}
                              className={`choice-card ${isSelected ? 'is-selected' : ''}`}
                              onClick={() => updateField('occasion', occasion)}
                            >
                              <span>{occasion}</span>
                              <span className="choice-card-check" aria-hidden="true">
                                <Check />
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="field">
                      <Label htmlFor="order-guests">
                        Number of guests <span>*</span>
                      </Label>
                      <Input
                        id="order-guests"
                        name="guests"
                        type="number"
                        min={1}
                        max={2000}
                        inputMode="numeric"
                        value={fields.guests}
                        onChange={(e) => updateField('guests', e.target.value)}
                        placeholder="e.g. 25"
                        required
                      />
                    </div>

                    <div className="field">
                      <Label htmlFor="order-date">
                        Event date <span>*</span>
                      </Label>
                      <Input
                        id="order-date"
                        name="eventDate"
                        type="date"
                        min={minDate}
                        value={fields.eventDate}
                        onFocus={() => setMinDate(earliestCakeOrderDate())}
                        onChange={(e) => updateField('eventDate', e.target.value)}
                        required
                        aria-describedby="order-date-help"
                      />
                      <small id="order-date-help">
                        Earliest available date is 3 days from today.
                      </small>
                    </div>
                  </div>

                  {error && (
                    <p role="alert" className="form-error">
                      {error}
                    </p>
                  )}

                  <div className="order-step-actions is-single">
                    <Button
                      type="button"
                      className="btn btn-primary order-next-btn"
                      onClick={handleNextStep}
                    >
                      <span>Continue</span>
                      <ArrowRight aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              )}

              {/* STEP 2 — COLLECTION OR DELIVERY */}
              {step === 2 && (
                <div>
                  <div className="order-step-header">
                    <span className="order-step-kicker">Step 2 of 3</span>
                    <h3>Collection or Delivery</h3>
                    <p>Choose whether you’d like to collect from our Leeds cakery or request delivery.</p>
                  </div>

                  <div
                    className="handover-grid"
                    role="radiogroup"
                    aria-label="Collection or delivery preference"
                  >
                    {(
                      [
                        {
                          value: 'collection' as HandoverMethod,
                          title: 'Collection',
                          desc: 'Collect from 314 Stanningley Road, Leeds, LS13 3EG',
                          Icon: Store,
                        },
                        {
                          value: 'delivery' as HandoverMethod,
                          title: 'Delivery',
                          desc: 'Leeds only · Additional delivery fees apply',
                          Icon: Truck,
                        },
                      ] as const
                    ).map(({ value, title, desc, Icon }) => {
                      const isSelected = fields.handover === value;
                      return (
                        <button
                          key={value}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          className={`handover-card ${isSelected ? 'is-selected' : ''}`}
                          onClick={() => updateField('handover', value)}
                        >
                          <div className="handover-card-top">
                            <span className="handover-icon-wrap" aria-hidden="true">
                              <Icon />
                            </span>
                            <span className="choice-card-check" aria-hidden="true">
                              <Check />
                            </span>
                          </div>
                          <div>
                            <strong>{title}</strong>
                            <span>{desc}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {fields.handover === 'collection' && (
                    <div className="handover-info-box">
                      <MapPin aria-hidden="true" />
                      <div>
                        <strong>Collection from Aryana Cakery</strong>
                        <p className="m-0">
                          314 Stanningley Road, Leeds, LS13 3EG
                          <br />
                          We’ll agree your collection day and time with you directly when we confirm
                          your order.
                        </p>
                      </div>
                    </div>
                  )}

                  {fields.handover === 'delivery' && (
                    <div>
                      <div className="delivery-notice-box" role="note">
                        <Truck aria-hidden="true" />
                        <div>
                          <strong>Leeds delivery only</strong>
                          Delivery is available within Leeds only and additional delivery fees apply.
                        </div>
                      </div>

                      <div className="form-fields">
                        <div className="field full">
                          <Label htmlFor="order-address">
                            Delivery address <span>*</span>
                          </Label>
                          <Input
                            id="order-address"
                            name="address"
                            value={fields.address}
                            onChange={(e) => updateField('address', e.target.value)}
                            placeholder="House number and street name"
                            autoComplete="street-address"
                            required
                            maxLength={200}
                          />
                        </div>

                        <div className="field">
                          <Label htmlFor="order-postcode">
                            Postcode <span>*</span>
                          </Label>
                          <Input
                            id="order-postcode"
                            name="postcode"
                            value={fields.postcode}
                            onChange={(e) => updateField('postcode', e.target.value)}
                            placeholder="e.g. LS13 3EG"
                            autoComplete="postal-code"
                            required
                            maxLength={12}
                          />
                        </div>

                        <div className="field">
                          <Label htmlFor="order-city">City</Label>
                          <div className="locked-input-wrap">
                            <Input
                              id="order-city"
                              name="city"
                              value="Leeds"
                              readOnly
                              aria-readonly="true"
                              tabIndex={-1}
                            />
                            <Lock className="locked-input-icon" aria-hidden="true" />
                          </div>
                          <small>Locked to Leeds (Leeds delivery only).</small>
                        </div>
                      </div>
                    </div>
                  )}

                  {error && (
                    <p role="alert" className="form-error">
                      {error}
                    </p>
                  )}

                  <div className="order-step-actions">
                    <button
                      type="button"
                      className="btn btn-secondary order-back-btn"
                      onClick={handleBackStep}
                    >
                      <ArrowLeft aria-hidden="true" />
                      <span>Back</span>
                    </button>
                    <Button
                      type="button"
                      className="btn btn-primary order-next-btn"
                      onClick={handleNextStep}
                    >
                      <span>Continue</span>
                      <ArrowRight aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              )}

              {/* STEP 3 — YOUR DETAILS */}
              {step === 3 && (
                <div>
                  <div className="order-step-header">
                    <span className="order-step-kicker">Step 3 of 3</span>
                    <h3>Your Details</h3>
                    <p>Let us know how to reach you so we can confirm availability and pricing.</p>
                  </div>

                  <div className="form-fields">
                    <div className="field full">
                      <Label htmlFor="order-name">
                        Full name <span>*</span>
                      </Label>
                      <Input
                        id="order-name"
                        name="fullName"
                        value={fields.fullName}
                        onChange={(e) => updateField('fullName', e.target.value)}
                        placeholder="First and last name"
                        autoComplete="name"
                        required
                        maxLength={120}
                      />
                    </div>

                    <div className="field">
                      <Label htmlFor="order-phone">
                        Phone number <span>*</span>
                      </Label>
                      <Input
                        id="order-phone"
                        name="phone"
                        type="tel"
                        value={fields.phone}
                        onChange={(e) => updateField('phone', e.target.value)}
                        placeholder="Your contact number"
                        autoComplete="tel"
                        required
                        maxLength={30}
                      />
                    </div>

                    <div className="field">
                      <Label htmlFor="order-email">
                        Email <span className="optional">(optional)</span>
                      </Label>
                      <Input
                        id="order-email"
                        name="email"
                        type="email"
                        value={fields.email}
                        onChange={(e) => updateField('email', e.target.value)}
                        placeholder="you@example.com"
                        autoComplete="email"
                        maxLength={254}
                      />
                    </div>

                    <div className="field full">
                      <Label htmlFor="order-notes">
                        Additional cake requirements or notes{' '}
                        <span className="optional">(optional)</span>
                      </Label>
                      <Textarea
                        id="order-notes"
                        name="notes"
                        rows={3}
                        value={fields.notes}
                        onChange={(e) => updateField('notes', e.target.value)}
                        placeholder="Flavours, colours, theme, inscription, allergies or anything else we should know…"
                        maxLength={5000}
                      />
                    </div>

                    {/* Honeypot */}
                    <div className="honeypot" aria-hidden="true">
                      <label htmlFor="order-website-check">Leave this empty</label>
                      <input
                        type="text"
                        id="order-website-check"
                        name="botcheck"
                        value={honeypot}
                        onChange={(e) => setHoneypot(e.target.value)}
                        tabIndex={-1}
                        autoComplete="off"
                      />
                    </div>
                  </div>

                  {/* Summary of Request */}
                  <div className="order-summary-card" aria-label="Summary of your cake order request">
                    <div className="order-summary-header">
                      <h4>Summary of your request</h4>
                      <button
                        type="button"
                        className="order-summary-edit"
                        onClick={() => handleJumpToStep(1)}
                      >
                        Edit details
                      </button>
                    </div>
                    <dl className="order-summary-rows">
                      <div className="order-summary-row">
                        <dt>Occasion</dt>
                        <dd>{fields.occasion}</dd>
                      </div>
                      <div className="order-summary-row">
                        <dt>Guests</dt>
                        <dd>{fields.guests} guests</dd>
                      </div>
                      <div className="order-summary-row">
                        <dt>Event date</dt>
                        <dd>{formatUkOrderDate(fields.eventDate)}</dd>
                      </div>
                      <div className="order-summary-row">
                        <dt>Handover</dt>
                        <dd>
                          {fields.handover === 'collection'
                            ? 'Collection (314 Stanningley Road, Leeds, LS13 3EG)'
                            : `Delivery — ${fields.address.trim()}, ${fields.postcode
                                .trim()
                                .toUpperCase()}, Leeds`}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {/* Mandatory Order Confirmation Notice */}
                  <div className="order-policy-notice" role="note">
                    <div className="order-policy-lead">
                      <AlertCircle aria-hidden="true" />
                      <p>
                        Your order is not confirmed yet. A{' '}
                        <strong>50% non-refundable deposit</strong> is required to secure your
                        booking. We&apos;ll contact you after receiving your request to confirm
                        availability, final details, pricing and arrange the deposit.
                      </p>
                    </div>
                    <p className="order-policy-title">Please note:</p>
                    <ul className="order-policy-list">
                      <li>The deposit is non-refundable.</li>
                      <li>No changes are accepted after your booking is confirmed.</li>
                      <li>
                        When collecting your cake, please check it carefully, including spelling,
                        numbers, decorations and all other details. If anything needs correcting,
                        let us know immediately before taking the cake.
                      </li>
                    </ul>
                  </div>

                  {error && (
                    <p role="alert" className="form-error">
                      {error}
                    </p>
                  )}

                  <div className="order-step-actions">
                    <button
                      type="button"
                      className="btn btn-secondary order-back-btn"
                      onClick={handleBackStep}
                      disabled={busy}
                    >
                      <ArrowLeft aria-hidden="true" />
                      <span>Back</span>
                    </button>
                    <Button
                      type="submit"
                      disabled={busy}
                      className="btn btn-primary order-next-btn"
                    >
                      {busy ? (
                        <>
                          <LoaderCircle className="animate-spin" aria-hidden="true" />
                          <span>Sending request…</span>
                        </>
                      ) : (
                        <>
                          <span>Send Cake Request</span>
                          <ArrowRight aria-hidden="true" />
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              )}

              <p className="form-privacy">
                By submitting, you ask us to use these details to discuss your cake request.{' '}
                <a href="/privacy-policy">Privacy Policy</a>.
              </p>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
