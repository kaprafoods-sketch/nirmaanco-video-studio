import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Pricing — Nirmaanco Video Studio",
  description: "Subscription plans for Nirmaanco Video Studio. Coming soon — v1 is free while we prove the render pipeline.",
};

const PLANS = [
  {
    name: "Test Drive",
    price: "₹0",
    period: "free while in beta",
    features: [
      "Bring your own Claude API key",
      "Paste-your-own-script mode",
      "All 6 cartoon themes",
      "Local MP4 rendering (npm run render)",
    ],
    cta: "Start free",
    comingSoon: false,
  },
  {
    name: "Creator",
    price: "₹499",
    period: "/month · coming soon",
    features: [
      "Everything in Test Drive",
      "Cloud rendering — no install, no AWS setup",
      "30 videos / month",
      "Download history",
    ],
    cta: "Join waitlist",
    comingSoon: true,
  },
  {
    name: "Studio",
    price: "₹1,499",
    period: "/month · coming soon",
    features: [
      "Everything in Creator",
      "Unlimited themes + custom brand kit",
      "200 videos / month",
      "Priority render queue",
    ],
    cta: "Join waitlist",
    comingSoon: true,
  },
];

export default function PricingPage() {
  return (
    <div>
      <h1 className="text-4xl font-black tracking-tight">Pricing</h1>
      <p className="mt-3 max-w-2xl text-lg text-ink/70">
        v1 is free while we prove the pipeline. Paid plans will charge for
        cloud rendering only — your Claude key is always yours, and your cost
        stays yours.
      </p>
      <div className="mt-10 grid gap-6 md:grid-cols-3">
        {PLANS.map((plan) => (
          <div
            key={plan.name}
            className={`rounded-3xl border-2 p-6 ${
              plan.comingSoon ? "border-ink/20" : "border-ink bg-amber/20"
            }`}
          >
            <h2 className="text-xl font-black">{plan.name}</h2>
            <p className="mt-2">
              <span className="text-4xl font-black">{plan.price}</span>
              <span className="ml-1 text-sm text-ink/60">{plan.period}</span>
            </p>
            <ul className="mt-5 space-y-2 text-sm">
              {plan.features.map((f) => (
                <li key={f} className="flex gap-2">
                  <span className="font-bold text-ember">✓</span>
                  <span>{f}</span>
                </li>
              ))}
            </ul>
            <Link
              href="/"
              className={`mt-6 block rounded-full py-3 text-center font-bold ${
                plan.comingSoon
                  ? "bg-ink/10 text-ink/60"
                  : "bg-ember text-white hover:bg-ink"
              }`}
            >
              {plan.cta}
            </Link>
            {plan.comingSoon && (
              <p className="mt-3 text-center text-xs text-ink/50">
                No payments in v1 — this page is a placeholder.
              </p>
            )}
          </div>
        ))}
      </div>
      <p className="mt-10 text-sm text-ink/60">
        Rough cost today, per 30-second cartoon short: Claude script ≈ ₹2 +
        Remotion render ≈ ₹5–9 ≈ <strong>₹7–12 per video</strong>. Bringing
        your own key means you pay Anthropic directly — we never mark it up.
      </p>
    </div>
  );
}
