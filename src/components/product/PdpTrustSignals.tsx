import { ShieldCheck, Truck, Clock } from "lucide-react";

const SIGNALS = [
  {
    icon: ShieldCheck,
    label: "15-year frame warranty",
    "data-testid": "trust-warranty",
  },
  {
    icon: Truck,
    label: "Free white-glove delivery available",
    "data-testid": "trust-delivery",
  },
  {
    icon: Clock,
    label: "In-stock ships same day",
    "data-testid": "trust-shipping",
  },
] as const;

export function PdpTrustSignals() {
  return (
    <ul
      data-slot="pdp-trust-signals"
      aria-label="Purchase guarantees"
      className="flex flex-col gap-1.5"
    >
      {SIGNALS.map(({ icon: Icon, label, ...rest }) => (
        <li key={label} className="flex items-center gap-2 text-sm text-cf-espresso/70" {...rest}>
          <Icon className="h-4 w-4 shrink-0 text-cf-cta" aria-hidden="true" />
          <span>{label}</span>
        </li>
      ))}
    </ul>
  );
}
