import type { Metadata } from "next";
import Link from "next/link";
import { PAMPESA_APP_NAME } from "@pampesa/shared-types";
import { SiteHeader } from "@/components/marketing/site-header";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: `How ${PAMPESA_APP_NAME} collects, uses, and protects your information.`,
};

const EFFECTIVE_DATE = "November 26, 2026";

export default function PrivacyPolicyPage() {
  return (
    <div className="marketing-landing min-h-screen bg-[#0D34D7] text-[#F2F2EE]">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-6 py-12 pb-20">
        <p className="font-mono text-[11px] tracking-[0.2em] text-brand">LEGAL</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Privacy Policy</h1>
        <p className="mt-2 text-sm text-[#F2F2EE]/70">Effective date: {EFFECTIVE_DATE}</p>

        <article className="prose-policy mt-10 space-y-8 text-sm leading-relaxed text-[#F2F2EE]/90">
          <section>
            <h2 className="text-lg font-semibold text-[#F2F2EE]">1. Introduction</h2>
            <p className="mt-2">
              This Privacy Policy describes how {PAMPESA_APP_NAME} (&quot;we&quot;, &quot;us&quot;, or
              &quot;our&quot;) handles information when you use the {PAMPESA_APP_NAME} mobile application
              (Android package <code className="text-brand">com.pampesa.app</code>) and the related{" "}
              {PAMPESA_APP_NAME} station web dashboard (together, the &quot;Services&quot;). The Services
              are fuel station management tools for authorised staff, managers, and organisation owners.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[#F2F2EE]">2. Who this applies to</h2>
            <p className="mt-2">
              The Services are intended for business use by fuel stations and their employees. Accounts are
              created by your organisation or its administrators. If you use the app on behalf of a station,
              your organisation controls much of the business data stored in the system.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[#F2F2EE]">3. Information we collect</h2>
            <ul className="mt-2 list-disc space-y-2 pl-5">
              <li>
                <strong>Account and authentication data:</strong> email address, password (stored and
                processed using industry-standard hashing through our authentication provider), and
                session tokens needed to keep you signed in.
              </li>
              <li>
                <strong>Profile and employment data:</strong> name, employee number, role, station
                assignments, and other details your organisation enters to operate shifts and forecourt
                workflows.
              </li>
              <li>
                <strong>Operational and business data:</strong> shift records, nozzle and meter readings,
                till movements, sales, credit customer records, expenses, inventory, and reports your
                organisation submits through the Services.
              </li>
              <li>
                <strong>Device and app data:</strong> information needed to run the mobile app, including
                authentication tokens stored locally on your device (for example via secure on-device
                storage) so you can stay logged in between sessions.
              </li>
              <li>
                <strong>Web content in the app:</strong> when managers open in-app web views, those pages are
                served from the same {PAMPESA_APP_NAME} station web application and subject to this policy.
              </li>
            </ul>
            <p className="mt-3">
              We do not sell your personal information. We do not use the mobile app for third-party
              advertising or unrelated behavioural tracking.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[#F2F2EE]">4. How we use information</h2>
            <p className="mt-2">We use the information above to:</p>
            <ul className="mt-2 list-disc space-y-2 pl-5">
              <li>Provide, secure, and maintain the Services;</li>
              <li>Authenticate users and enforce organisation-level access controls;</li>
              <li>Record and report station operations for your organisation;</li>
              <li>Respond to support requests and fix errors;</li>
              <li>Comply with applicable law and protect the security of our systems.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[#F2F2EE]">5. How we share information</h2>
            <p className="mt-2">We may share information only in these situations:</p>
            <ul className="mt-2 list-disc space-y-2 pl-5">
              <li>
                <strong>Service providers:</strong> we use hosted infrastructure providers (including database
                and authentication services) to run the Services. They process data on our instructions and
                under contractual safeguards.
              </li>
              <li>
                <strong>Your organisation:</strong> managers and administrators within your organisation can
                access data relevant to their stations and roles.
              </li>
              <li>
                <strong>App distribution:</strong> when you install the Android app from Google Play, Google
                may process information according to Google&apos;s own policies.
              </li>
              <li>
                <strong>Legal requirements:</strong> if required by law, regulation, or valid legal process.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[#F2F2EE]">6. Data retention</h2>
            <p className="mt-2">
              We retain information for as long as your organisation uses the Services and as needed to
              provide features, resolve disputes, and meet legal obligations. Your organisation may export
              or request deletion of business data according to its internal policies and applicable law.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[#F2F2EE]">7. Security</h2>
            <p className="mt-2">
              We use technical and organisational measures designed to protect information, including encrypted
              connections (HTTPS), access controls, and row-level security so each organisation can only
              access its own data. No method of transmission or storage is completely secure; please use a
              strong password and sign out on shared devices.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[#F2F2EE]">8. Your choices and rights</h2>
            <p className="mt-2">
              Depending on your location, you may have rights to access, correct, or delete personal
              information, or to object to certain processing. For account details managed by your employer,
              contact your station manager or organisation administrator first. For other privacy requests
              about {PAMPESA_APP_NAME}, contact us using the details in Section 12.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[#F2F2EE]">9. Children</h2>
            <p className="mt-2">
              The Services are not directed at children under 13 (or the minimum age required in your
              country). We do not knowingly collect personal information from children.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[#F2F2EE]">10. International processing</h2>
            <p className="mt-2">
              Information may be processed and stored in countries other than your own, including where our
              service providers operate data centres. We take steps designed to ensure appropriate
              protections when data is transferred internationally.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[#F2F2EE]">11. Changes to this policy</h2>
            <p className="mt-2">
              We may update this Privacy Policy from time to time. We will post the revised policy on this
              page and update the effective date. Material changes may also be communicated through the
              Services or your organisation where appropriate.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[#F2F2EE]">12. Contact</h2>
            <p className="mt-2">
              For privacy questions about {PAMPESA_APP_NAME}, contact your organisation administrator or
              reach the {PAMPESA_APP_NAME} operator at{" "}
              <a className="text-brand underline" href="mailto:privacy@pampesa.app">
                privacy@pampesa.app
              </a>
              . If that address is not yet active, use the support channel provided by your fuel station
              organisation.
            </p>
          </section>
        </article>

        <p className="mt-12 border-t border-[#F2F2EE]/15 pt-6 text-sm text-[#F2F2EE]/70">
          <Link href="/" className="text-brand hover:underline">
            ← Back to home
          </Link>
        </p>
      </main>
    </div>
  );
}