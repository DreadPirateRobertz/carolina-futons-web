"use client";

import { useActionState, useId, useState } from "react";
import { useFormStatus } from "react-dom";

import { sendContactForm } from "@/app/contact/actions";
import {
  initialContactActionState,
  type ContactActionState,
} from "@/app/contact/contact-state";
import type { BedSize, ContactErrors, ContactRequest } from "@/lib/contact/contact-schema";
import { TurnstileWidget } from "@/components/captcha/TurnstileWidget";

// cf-contact-form: thin client wrapper around the `sendContactForm` Server
// Action. Validation lives server-side (shared schema is the source of
// truth); on error we echo values + per-field errors back through
// useActionState so the user never loses what they typed.

const BED_SIZES: { value: BedSize; label: string }[] = [
  { value: "twin", label: "Twin" },
  { value: "full", label: "Full" },
  { value: "queen", label: "Queen" },
  { value: "king", label: "King" },
];

const EMPTY_VALUES: ContactRequest = {
  name: "",
  email: "",
  phone: "",
  subject: "",
  message: "",
  sizeOfInterest: undefined,
};

// cfw-sm5y — per-field error UX parity with AccountSignIn (PR #997).
// The keys we auto-clear on edit. Matches the per-field error UI below
// (phone + sizeOfInterest have no inline error <p>, so they don't appear).
type DismissibleField = "name" | "email" | "subject" | "message";

function errorsFrom(state: ContactActionState): ContactErrors {
  return state.status === "error" ? state.errors : {};
}

function valuesFrom(state: ContactActionState): ContactRequest {
  return state.status === "error" ? state.values : EMPTY_VALUES;
}

function transportErrorFrom(state: ContactActionState): string | null {
  return state.status === "error" && state.transportError
    ? state.transportError
    : null;
}

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex h-11 items-center justify-center rounded-md bg-cf-cta px-6 text-sm font-medium text-white shadow-sm transition-colors hover:bg-cf-cta/90 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      {pending ? "Sending…" : "Send message"}
    </button>
  );
}

export type ContactFormProps = {
  // Pre-fills the subject field on the initial render (e.g. "[Press] " on
  // /press) so a routing tag is present even if the visitor doesn't type
  // it. The user can still edit/clear it before submitting. Not enforced
  // server-side — this is a defaults UX nudge, not access control.
  subjectPrefix?: string;
};

export function ContactForm({ subjectPrefix }: ContactFormProps = {}) {
  const [state, formAction] = useActionState(
    sendContactForm,
    initialContactActionState,
  );

  const nameId = useId();
  const emailId = useId();
  const phoneId = useId();
  const subjectId = useId();
  const messageId = useId();

  // cfw-sm5y — auto-clear stale per-field errors the moment the user
  // begins correcting input, mirroring AccountSignIn post-#997. The form
  // is uncontrolled (defaultValue + Server Action), so server errors are
  // the source of truth; we layer a local "dismissed" Set on top and
  // mask the field's error once the user starts editing. The set is
  // reset whenever a new server response arrives (identity check on
  // `state`) so a fresh submit re-surfaces fields the user didn't fix.
  // This pattern (conditionally calling setState during render to reset
  // derived state on a prop/value change) is the React-docs-recommended
  // alternative to setState-in-useEffect — important because cfw lint
  // bans setState in useEffect bodies.
  const [dismissed, setDismissed] = useState<Set<DismissibleField>>(
    () => new Set(),
  );
  const [prevState, setPrevState] = useState(state);
  if (prevState !== state) {
    setPrevState(state);
    setDismissed(new Set());
  }

  function dismissError(field: DismissibleField) {
    setDismissed((prev) => {
      if (prev.has(field)) return prev;
      const next = new Set(prev);
      next.add(field);
      return next;
    });
  }

  if (state.status === "success") {
    return (
      <div
        role="status"
        data-testid="contact-success"
        className="rounded-lg border border-cf-cta/30 bg-cf-sand/40 p-6 text-cf-ink"
      >
        <h2 className="font-playfair text-2xl font-semibold tracking-tight">
          Thanks — message received.
        </h2>
        <p className="mt-2 leading-relaxed">
          We read every note. Expect a reply within one business day (usually
          sooner).
        </p>
      </div>
    );
  }

  const rawErrors = errorsFrom(state);
  const values = valuesFrom(state);
  const transportError = transportErrorFrom(state);

  // Apply the dismissed mask so the UI hides errors the user has started
  // correcting. Server `rawErrors` stays unchanged underneath — on the
  // next submit, the server validates fresh and either repopulates the
  // error or clears it.
  const errors: ContactErrors = {
    name: dismissed.has("name") ? undefined : rawErrors.name,
    email: dismissed.has("email") ? undefined : rawErrors.email,
    subject: dismissed.has("subject") ? undefined : rawErrors.subject,
    message: dismissed.has("message") ? undefined : rawErrors.message,
    phone: rawErrors.phone,
    sizeOfInterest: rawErrors.sizeOfInterest,
  };

  const labelClass = "block text-sm font-medium tracking-tight text-cf-ink";
  const inputClass =
    "mt-2 block w-full rounded-md border border-cf-divider bg-white px-3 py-2 text-sm text-cf-ink shadow-sm transition-[border-color,box-shadow] duration-150 focus:border-cf-cta focus:outline-none focus:ring-2 focus:ring-cf-cta/60 aria-invalid:border-red-500 aria-invalid:focus:ring-red-500/40";
  // cfw-sm5y — motion-safe fade+slide-in on error appearance via
  // tw-animate-css utilities. `motion-safe:` defers to
  // prefers-reduced-motion users: they see the message instantly
  // without animation, no jank.
  const errorClass =
    "mt-1 text-xs text-red-700 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-1 motion-safe:duration-150";

  return (
    <form
      action={formAction}
      noValidate
      className="space-y-5"
      aria-label="Contact form"
    >
      <div>
        <label htmlFor={nameId} className={labelClass}>
          Name
        </label>
        <input
          id={nameId}
          name="name"
          type="text"
          autoComplete="name"
          defaultValue={values.name}
          onChange={() => dismissError("name")}
          className={inputClass}
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? `${nameId}-error` : undefined}
          required
        />
        {errors.name ? (
          <p
            id={`${nameId}-error`}
            data-testid="contact-form-name-error"
            className={errorClass}
            role="alert"
          >
            {errors.name}
          </p>
        ) : null}
      </div>

      <div>
        <label htmlFor={emailId} className={labelClass}>
          Email
        </label>
        <input
          id={emailId}
          name="email"
          type="email"
          autoComplete="email"
          defaultValue={values.email}
          onChange={() => dismissError("email")}
          className={inputClass}
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={errors.email ? `${emailId}-error` : undefined}
          required
        />
        {errors.email ? (
          <p
            id={`${emailId}-error`}
            data-testid="contact-form-email-error"
            className={errorClass}
            role="alert"
          >
            {errors.email}
          </p>
        ) : null}
      </div>

      <div>
        <label htmlFor={phoneId} className={labelClass}>
          Phone <span className="text-cf-muted">(optional)</span>
        </label>
        <input
          id={phoneId}
          name="phone"
          type="tel"
          autoComplete="tel"
          defaultValue={values.phone ?? ""}
          className={inputClass}
        />
      </div>

      <fieldset>
        <legend className={labelClass}>
          Bed size of interest{" "}
          <span className="font-normal text-cf-muted">(optional)</span>
        </legend>
        <div className="mt-2 flex flex-wrap gap-4">
          {BED_SIZES.map(({ value, label }) => (
            <label key={value} className="flex cursor-pointer items-center gap-1.5 text-sm">
              <input
                type="radio"
                name="sizeOfInterest"
                value={value}
                defaultChecked={values.sizeOfInterest === value}
                className="h-4 w-4 border-cf-divider text-cf-cta focus:ring-cf-cta"
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label htmlFor={subjectId} className={labelClass}>
          Subject
        </label>
        <input
          id={subjectId}
          name="subject"
          type="text"
          defaultValue={values.subject || subjectPrefix || ""}
          onChange={() => dismissError("subject")}
          className={inputClass}
          aria-invalid={errors.subject ? true : undefined}
          aria-describedby={errors.subject ? `${subjectId}-error` : undefined}
          required
        />
        {errors.subject ? (
          <p
            id={`${subjectId}-error`}
            data-testid="contact-form-subject-error"
            className={errorClass}
            role="alert"
          >
            {errors.subject}
          </p>
        ) : null}
      </div>

      <div>
        <label htmlFor={messageId} className={labelClass}>
          Message
        </label>
        <textarea
          id={messageId}
          name="message"
          rows={6}
          defaultValue={values.message}
          onChange={() => dismissError("message")}
          className={inputClass}
          aria-invalid={errors.message ? true : undefined}
          aria-describedby={errors.message ? `${messageId}-error` : undefined}
          required
        />
        {errors.message ? (
          <p
            id={`${messageId}-error`}
            data-testid="contact-form-message-error"
            className={errorClass}
            role="alert"
          >
            {errors.message}
          </p>
        ) : null}
      </div>

      <TurnstileWidget />

      {transportError ? (
        <p role="alert" className="text-sm text-red-700">
          {transportError}
        </p>
      ) : null}

      <SubmitButton />
    </form>
  );
}
