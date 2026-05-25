"use server";

import nodemailer from "nodemailer";
import { optionalEnv } from "@/lib/env";
import { logError } from "@/lib/observability/log";
import { BUSINESS } from "@/lib/business/contact-info";
import {
  coerceContactRequest,
  hasContactErrors,
  validateContactRequest,
  type ContactRequest,
} from "@/lib/contact/contact-schema";
import type { ContactActionState } from "@/app/contact/contact-state";
import type {
  AppointmentActionState,
  AppointmentErrors,
  AppointmentRequest,
} from "@/app/contact/appointment-state";

const TRANSPORT_ERROR_GENERIC =
  "We couldn't send that — please try again in a moment.";
const TRANSPORT_ERROR_RATE_LIMIT =
  "We've received a few from this address recently — please try again in a few minutes.";
const TRANSPORT_ERROR_CAPTCHA_NETWORK =
  "We couldn't verify your request right now — please try again in a moment.";
const VELO_ERROR_MAX_LEN = 200;
const FETCH_TIMEOUT_MS = 8000;
const TURNSTILE_VERIFY_URL =
  "https://challenges.cloudflare.com/turnstile/v0/siteverify";

type VeloResponse = { success: boolean; error?: string };

function transportFailure(
  values: ContactRequest,
  transportError: string,
): ContactActionState {
  return { status: "error", errors: {}, transportError, values };
}

async function verifyTurnstile(
  token: string,
): Promise<{ ok: boolean; networkError?: boolean }> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return { ok: true };
  try {
    const res = await fetch(TURNSTILE_VERIFY_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ secret, response: token }),
      signal: AbortSignal.timeout(5_000),
    });
    const data = (await res.json()) as { success: boolean };
    return { ok: data.success === true };
  } catch (err) {
    logError("contact-form", "Turnstile verify failed", err);
    return { ok: false, networkError: true };
  }
}

export async function sendContactForm(
  _prev: ContactActionState | null,
  formData: FormData,
): Promise<ContactActionState> {
  const raw: Record<string, unknown> = {
    name: formData.get("name"),
    email: formData.get("email"),
    phone: formData.get("phone"),
    subject: formData.get("subject"),
    message: formData.get("message"),
    sizeOfInterest: formData.get("sizeOfInterest"),
  };
  const req = coerceContactRequest(raw);
  const errors = validateContactRequest(req);
  if (hasContactErrors(errors)) {
    return { status: "error", errors, values: req };
  }

  // cf-ousj: removed hard-fail for missing TURNSTILE_SECRET_KEY in production.
  // TurnstileWidget already renders DegradedUI ("you may submit without
  // completing a CAPTCHA") when NEXT_PUBLIC_TURNSTILE_SITE_KEY is absent —
  // the server must match that contract instead of blocking valid submissions.
  const turnstileToken = formData.get("cf-turnstile-response");
  const hasSecret = !!process.env.TURNSTILE_SECRET_KEY;
  if (hasSecret) {
    if (typeof turnstileToken !== "string" || !turnstileToken) {
      return transportFailure(req, "Please complete the CAPTCHA.");
    }
    const { ok, networkError } = await verifyTurnstile(turnstileToken);
    if (!ok) {
      return transportFailure(
        req,
        networkError ? TRANSPORT_ERROR_CAPTCHA_NETWORK : "Please complete the CAPTCHA.",
      );
    }
  }

  // cfw-b65n: strip trailing slash before joining the path — sibling
  // velo-client.ts / product-qa.ts / community-gallery already do this;
  // bring this one in line so a deploy with WIX_VELO_SITE_URL=".../"
  // doesn't produce a double-slash URL.
  const endpoint = `${optionalEnv("WIX_VELO_SITE_URL").replace(/\/$/, "")}/_functions/contactSubmissions`;
  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(req),
      cache: "no-store",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
  } catch (err) {
    logError("contact-form", "fetch to Velo failed", err);
    // cf-ousj: Velo unreachable — try SMTP before giving up.
    return (await trySMTPContact(req)) ?? transportFailure(req, TRANSPORT_ERROR_GENERIC);
  }

  if (res.ok) {
    // cfw-b65n (cf-tusv root cause): Velo wraps 200 responses with
    // `{success, error?}`. App-level rejections (duplicate, throttle,
    // downstream failure) come back as 200 { success: false, error: '...' }
    // — without inspecting the body the user saw success UI but the
    // contact form never delivered. 204 No Content is trusted as-is
    // (some Velo handlers return that on success); otherwise require
    // body.success === true.
    if (res.status === 204) {
      return { status: "success" };
    }
    try {
      const body = (await res.json()) as VeloResponse;
      if (body && body.success === true) {
        return { status: "success" };
      }
      logError(
        "contact-form",
        `Velo 200 but body.success !== true`,
        new Error(`Velo body: ${JSON.stringify(body).slice(0, 500)}`),
      );
    } catch (parseErr) {
      logError("contact-form", "Velo 200 but body unparseable", parseErr);
    }
    return transportFailure(req, TRANSPORT_ERROR_GENERIC);
  }

  if (res.status === 429) {
    return transportFailure(req, TRANSPORT_ERROR_RATE_LIMIT);
  }

  // cf-ousj: 4xx client errors surface the Velo message (no SMTP retry — the
  // submission itself is invalid). 5xx server errors try SMTP before giving up.
  if (res.status >= 500) {
    let veloError: string | undefined;
    try {
      const body = (await res.json()) as VeloResponse;
      if (body && typeof body.error === "string") {
        veloError = body.error.slice(0, VELO_ERROR_MAX_LEN);
      }
    } catch (parseErr) {
      logError("contact-form", "failed to parse Velo error body", parseErr);
    }
    logError("contact-form", "Velo 5xx — trying SMTP fallback", res.status, { veloError });
    return (await trySMTPContact(req)) ?? transportFailure(req, TRANSPORT_ERROR_GENERIC);
  }

  let veloError: string | undefined;
  try {
    const body = (await res.json()) as VeloResponse;
    if (body && typeof body.error === "string") {
      veloError = body.error.slice(0, VELO_ERROR_MAX_LEN);
    }
  } catch (parseErr) {
    logError("contact-form", "failed to parse Velo error body", parseErr);
  }
  logError("contact-form", "Velo endpoint rejected submission", res.status, {
    veloError,
  });
  return transportFailure(req, veloError ?? TRANSPORT_ERROR_GENERIC);
}

// cf-ousj: SMTP fallback for the contact form — mirrors the appointment form
// transport so Velo 5xx / network failures don't silently drop submissions.
function buildContactEmailBody(req: ContactRequest): string {
  const lines = [
    "New message from carolinafutons.com contact form.\n",
    `Name: ${req.name}`,
    `Email: ${req.email}`,
  ];
  if (req.phone) lines.push(`Phone: ${req.phone}`);
  if (req.sizeOfInterest) lines.push(`Bed size of interest: ${req.sizeOfInterest}`);
  lines.push(`\nSubject: ${req.subject}`, `\n${req.message}`);
  return lines.join("\n");
}

async function trySMTPContact(req: ContactRequest): Promise<ContactActionState | null> {
  const env = readEnv();
  if (!env) {
    logError("contact-form", "SMTP env vars missing — cannot send");
    return null;
  }
  const transport = nodemailer.createTransport({
    host: env.host,
    port: env.port,
    secure: env.port === 465,
    auth: { user: env.user, pass: env.pass },
    connectionTimeout: FETCH_TIMEOUT_MS,
    socketTimeout: FETCH_TIMEOUT_MS,
  });
  try {
    await transport.sendMail({
      from: `"Carolina Futons Website" <${env.user}>`,
      to: BUSINESS.email,
      replyTo: { name: req.name, address: req.email },
      subject: `[Contact] ${req.subject}`,
      text: buildContactEmailBody(req),
    });
    return { status: "success" };
  } catch (err) {
    logError("contact-form", "SMTP sendMail failed", err);
    return null;
  }
}

// Showroom hours: Sun–Tue 10am–5pm. Last slot is 4pm (1hr visit).
// (cfw-lou: flipped from Wed–Sat per Brenda's #475 schedule update; canonical
// hours live in /visit SiteContent fallbacks at src/app/visit/page.tsx.)
const APPOINTMENT_TIMES: Record<string, string> = {
  "10:00": "10:00 AM",
  "11:00": "11:00 AM",
  "12:00": "12:00 PM",
  "13:00": "1:00 PM",
  "14:00": "2:00 PM",
  "15:00": "3:00 PM",
  "16:00": "4:00 PM",
};

function validateAppointment(req: AppointmentRequest): AppointmentErrors {
  const errors: AppointmentErrors = {};
  if (!req.appointmentName.trim()) errors.appointmentName = "Name is required.";
  if (!req.appointmentEmail.trim()) {
    errors.appointmentEmail = "Email is required.";
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(req.appointmentEmail)) {
    errors.appointmentEmail = "Please enter a valid email address.";
  }
  if (!req.appointmentDate) {
    errors.appointmentDate = "Please select a date.";
  } else {
    const d = new Date(req.appointmentDate + "T00:00:00");
    const day = d.getDay(); // 0=Sun, 1=Mon, 2=Tue; open days are 0–2
    if (d < new Date(new Date().toDateString())) {
      errors.appointmentDate = "Please choose a future date.";
    } else if (![0, 1, 2].includes(day)) {
      errors.appointmentDate = "We're open Sunday through Tuesday.";
    }
  }
  if (!APPOINTMENT_TIMES[req.appointmentTime]) {
    errors.appointmentTime = "Please select a time.";
  }
  return errors;
}

function buildAppointmentBody(req: AppointmentRequest): string {
  const timeLabel = APPOINTMENT_TIMES[req.appointmentTime] ?? req.appointmentTime;
  return (
    `New showroom appointment request from carolinafutons.com.\n\n` +
    `Name: ${req.appointmentName}\n` +
    `Email: ${req.appointmentEmail}\n` +
    `Requested date: ${req.appointmentDate}\n` +
    `Requested time: ${timeLabel}\n`
  );
}

function readEnv(): { host: string; port: number; user: string; pass: string } | null {
  const host = process.env.SMTP_HOST;
  const portStr = process.env.SMTP_PORT;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!host || !portStr || !user || !pass) return null;
  return { host, port: Number(portStr), user, pass };
}

export async function bookAppointment(
  _prev: AppointmentActionState | null,
  formData: FormData,
): Promise<AppointmentActionState> {
  const req: AppointmentRequest = {
    appointmentName: String(formData.get("appointmentName") ?? "").trim(),
    appointmentEmail: String(formData.get("appointmentEmail") ?? "").trim(),
    appointmentDate: String(formData.get("appointmentDate") ?? "").trim(),
    appointmentTime: String(formData.get("appointmentTime") ?? "").trim(),
  };

  const errors = validateAppointment(req);
  if (Object.keys(errors).length > 0) {
    return { status: "error", errors, values: req };
  }

  const env = readEnv();
  if (!env) {
    logError("appointment-form", "SMTP env vars missing — cannot send");
    return {
      status: "error",
      errors: {},
      transportError: "Our booking system isn't configured yet — please call us to schedule.",
      values: req,
    };
  }

  const transport = nodemailer.createTransport({
    host: env.host,
    port: env.port,
    secure: env.port === 465,
    auth: { user: env.user, pass: env.pass },
  });

  try {
    await transport.sendMail({
      from: `"Carolina Futons Website" <${env.user}>`,
      to: BUSINESS.email,
      replyTo: { name: req.appointmentName, address: req.appointmentEmail },
      subject: `[Appointment] ${req.appointmentDate} at ${APPOINTMENT_TIMES[req.appointmentTime] ?? req.appointmentTime}`,
      text: buildAppointmentBody(req),
    });
  } catch (err) {
    logError("appointment-form", "sendMail failed", err);
    return {
      status: "error",
      errors: {},
      transportError: "We couldn't send that — please try again or call us directly.",
      values: req,
    };
  }

  return {
    status: "success",
    date: req.appointmentDate,
    time: APPOINTMENT_TIMES[req.appointmentTime] ?? req.appointmentTime,
  };
}
