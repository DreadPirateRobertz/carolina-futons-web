import { ShieldCheck, Truck, Award } from "lucide-react";

import { BUSINESS } from "@/lib/business/contact-info";

const SIGNALS = [
  {
    icon: ShieldCheck,
    label: `${BUSINESS.warrantyYears}-year frame warranty`,
    testId: "trust-warranty",
  },
  {
    icon: Truck,
    label: "White-glove delivery on orders $1,500+",
    testId: "trust-delivery",
  },
  {
    icon: Award,
    label: "In business since 1991",
    testId: "trust-experience",
  },
];

export function PdpTrustSignals() {
  return (
    <ul
      role="list"
      data-slot="pdp-trust-signals"
      aria-label="Purchase guarantees"
      className="flex flex-col gap-1.5"
    >
      {SIGNALS.map(({ icon: Icon, label, testId }) => (
        <li key={testId} data-testid={testId} className="flex items-center gap-2 text-sm text-cf-espresso/70">
          <Icon className="h-4 w-4 shrink-0 text-cf-cta" aria-hidden="true" />
          <span>{label}</span>
        </li>
      ))}
    </ul>
  );
}
