import type { Metadata } from "next";

import { ForgotPasswordForm } from "@/components/account/ForgotPasswordForm";

export const metadata: Metadata = {
  title: "Forgot Password — Carolina Futons",
  description:
    "Reset your Carolina Futons account password. Enter your email and we'll send you a secure link.",
  // cfw-24ph: noindex this auth utility (account-recovery form, no
  // informational content for search).
  robots: { index: false, follow: false },
};

export default function ForgotPasswordPage() {
  return <ForgotPasswordForm />;
}
