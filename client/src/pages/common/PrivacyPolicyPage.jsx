import React from 'react';
import { Link } from 'react-router-dom';
import logo from '../../assets/branding/logo.png';
import {
  PRIVACY_POLICY_VERSION,
  RETENTION_YEARS,
  DPO_NAME,
  DPO_EMAIL,
  COMPANY_NAME,
} from '../../utils/privacy';



/* One section of the page: a title and some content */
function Section({ title, children }) {
  return (
    <section className="mb-8">
      <h2 className="text-lg font-bold text-navy-main mb-2">{title}</h2>
      <div className="text-sm text-ink-secondary space-y-2 leading-relaxed">{children}</div>
    </section>
  );
}



export default function PrivacyPolicyPage() {
  /* The DPO may not be named yet. Then we say so, so nobody forgets. */
  let dpoText = 'The contact details of our Data Protection Officer will be posted here before the system goes live.';

  if (DPO_NAME !== '' || DPO_EMAIL !== '') {
    dpoText = 'Data Protection Officer: ' + DPO_NAME + ' (' + DPO_EMAIL + ')';
  }

  return (
    <div className="min-h-screen bg-white">

      <header className="border-b border-cyan-pale">
        <div className="max-w-3xl mx-auto px-6 py-4 flex items-center justify-between">
          <Link to="/">
            <img src={logo} alt={COMPANY_NAME} className="h-10 w-auto" />
          </Link>

          <Link to="/" className="text-sm text-sky-primary font-medium hover:underline">
            Back to the website
          </Link>
        </div>
      </header>



      <main className="max-w-3xl mx-auto px-6 py-10">

        <h1 className="text-3xl font-bold text-navy-main mb-1">Privacy Policy</h1>

        <p className="text-xs text-ink-muted mb-8">
          Version {PRIVACY_POLICY_VERSION}. This policy follows the Data Privacy Act of 2012 (Republic Act No. 10173) of the Philippines.
        </p>



        <Section title="1. Who we are">
          <p>
            {COMPANY_NAME} (&quot;we&quot;) is a travel agency. This website lets you look at travel
            packages, book them, pay for them, and ask us questions. This policy explains what
            personal information we collect, why, who can see it, how long we keep it, and what
            rights you have.
          </p>
        </Section>



        <Section title="2. What personal information we collect">
          <ul className="list-disc pl-5 space-y-1">
            <li>Your account: first name, middle name (if you have one), last name, email address, mobile number, and your password. We never see your password. It is stored in a protected (hashed) form by our login service.</li>
            <li>Whether your number is a Philippine number (local) or from another country (international). We use this to know which travel documents you need.</li>
            <li>Your bookings, the installments and payments you make, and the proof of payment you upload (a picture or file).</li>
            <li>Details of each traveler in a booking: name, birth date, and a government ID number (for trips inside the Philippines) or a passport number (for trips outside the Philippines).</li>
            <li>Your questions and messages to us (inquiries), your saved favorite packages, and the notifications we send you.</li>
            <li>What you type in SkyBot or Find My Trip.</li>
          </ul>
        </Section>



        <Section title="3. Why we use it">
          <ul className="list-disc pl-5 space-y-1">
            <li>To create and protect your account.</li>
            <li>To make your booking, check the travel documents, keep the slots of a package correct, and issue your invoice and receipts.</li>
            <li>To check your payments and send you notices about your booking, payments and answers.</li>
            <li>To answer your questions and follow up on unpaid bookings.</li>
            <li>To keep the system safe, for example by limiting wrong login attempts.</li>
            <li>To make reports for the management. Reports show totals and do not show personal information.</li>
          </ul>
        </Section>



        <Section title="4. Government ID and passport (sensitive information)">
          <p>
            A government-issued ID number and a passport number are sensitive personal information
            under the law. We collect them only to book your trip (for example for airlines,
            immigration and accommodation requirements). You will be asked to agree to this before
            you give these details. Our staff screens show these numbers in a hidden form.
          </p>
        </Section>



        <Section title="5. Who can see your information">
          <ul className="list-disc pl-5 space-y-1">
            <li>You can see your own account, bookings, payments and messages.</li>
            <li>Our staff (customer service representatives and administrators) can see the information they need to do their work. Only an administrator can manage accounts.</li>
            <li>Service providers that help us run the system: Supabase (our database, login and file storage) and Google (the Gemini service that writes the answers of SkyBot and Find My Trip).</li>
            <li>We do not sell your personal information.</li>
          </ul>
        </Section>



        <Section title="6. How long we keep it">
          <p>
            We keep your information for {RETENTION_YEARS} years after your last booking, or as
            long as your account is active. After that we delete it or remove the details that
            identify you, unless the law asks us to keep a record (for example, payment records).
          </p>
        </Section>



        <Section title="7. How we protect it">
          <ul className="list-disc pl-5 space-y-1">
            <li>Passwords are hashed. The account is locked for a short time after many wrong passwords.</li>
            <li>Every person has a role (customer, customer service or administrator). Each role can only see what it needs. The rules are checked by the server and again by the database.</li>
            <li>Proof of payment files are kept in a private storage area.</li>
            <li>Government ID and passport numbers are hidden on staff screens, and reports do not include personal information.</li>
            <li>Information is sent over an encrypted connection (HTTPS) when the website is online.</li>
          </ul>
          <p>
            No system is perfect. If a personal data breach happens that puts you at risk, we will
            follow the rules of the National Privacy Commission, including telling you.
          </p>
        </Section>



        <Section title="8. Your rights">
          <p>Under the Data Privacy Act you have the right to:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>be informed about how your information is used (this policy);</li>
            <li>access your information;</li>
            <li>correct wrong information;</li>
            <li>object to the use of your information, or withdraw your consent;</li>
            <li>ask us to delete or block your information, when it is no longer needed or was used unlawfully;</li>
            <li>get a copy of your information in a common format (data portability);</li>
            <li>be paid for damages if you suffered harm because of the wrong use of your information;</li>
            <li>file a complaint with the National Privacy Commission (www.privacy.gov.ph).</li>
          </ul>
        </Section>



        <Section title="9. Browser storage">
          <p>
            The website keeps a login token in your browser so you stay logged in. It is removed
            when you log out. We do not use it for advertising.
          </p>
        </Section>



        <Section title="10. Contact us">
          <p>{dpoText}</p>
          <p>Use this contact to use your rights, to ask a question, or to report a concern about your information.</p>
        </Section>



        <Section title="11. Changes to this policy">
          <p>
            When we change this policy in an important way, we will change the version above and
            ask you to accept it again.
          </p>
        </Section>

      </main>
    </div>
  );
}
