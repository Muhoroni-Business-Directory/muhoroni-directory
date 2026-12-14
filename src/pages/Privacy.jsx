// Privacy Policy written for the Kenya Data Protection Act, 2019 (DPA) and the
// Data Protection (General) Regulations, 2021. Items in [brackets] must be filled in
// by the operator before launch.
const OPERATOR = '[Operator / organisation name]'
const CONTACT = '[privacy contact email / WhatsApp number]'
const UPDATED = '14 December 2026'

export default function Privacy() {
  return (
    <article className="card prose-sm space-y-4 p-5 text-sm leading-relaxed text-stone-800">
      <h1 className="h1">Privacy Policy</h1>
      <p className="text-stone-500">Last updated {UPDATED} • Version 1.0</p>

      <Sec t="1. Who we are">
        The Muhoroni Business & Services Directory ("the Directory") is operated by {OPERATOR}, the <b>data controller</b> under
        the Kenya Data Protection Act, 2019. Contact our data protection contact at {CONTACT}.
      </Sec>

      <Sec t="2. What we collect and why">
        <ul className="list-disc space-y-1 pl-5">
          <li><b>Residents:</b> name, WhatsApp number, ward and (optional) sub-location, a PIN, saved listings and reviews. <i>Purpose:</i> to create your account, let you contact listed businesses and post reviews, and measure membership in each ward.</li>
          <li><b>Business owners:</b> business name, owner name, phone, location (GPS), prices, opening hours and photos. <i>Purpose:</i> to publish a public listing so residents can find and contact the business.</li>
          <li><b>Client references:</b> a client's name and phone given by a business. <i>Purpose:</i> so our staff can call to confirm the work. These are never shown publicly.</li>
          <li><b>Field agents:</b> name, phone, assigned wards and records they capture. <i>Purpose:</i> to manage onboarding work.</li>
          <li><b>Location:</b> your phone's GPS is used <i>only on your phone</i> to sort results by distance ("Near me"). We do not store your location.</li>
          <li><b>Payments (future):</b> if subscriptions are switched on, payment is handled by a licensed payment provider. We keep only the payment reference and status, never your M-Pesa PIN or card number.</li>
        </ul>
      </Sec>

      <Sec t="3. Legal basis">
        We process personal data on the basis of your <b>consent</b> (Section 30 of the DPA), which you give by ticking the consent box when you
        join, when a business is registered, or when you post a review. Optional WhatsApp news is a separate consent you can refuse. You can withdraw
        consent at any time; this does not affect processing already done.
      </Sec>

      <Sec t="4. What is public">
        Business listings (name, phone, location, prices, photos) are visible to members. Reviews show your <b>first name only</b>, rating, text
        and photos. Resident phone numbers, PINs, and client reference contacts are never shown publicly.
      </Sec>

      <Sec t="5. Who we share data with">
        We do not sell personal data. We use service providers to run the app: Supabase (database and photo storage) and Vercel (website hosting),
        and, if switched on, a payment provider (Safaricom M-Pesa, Paystack or IntaSend). Some of these providers store data outside Kenya. We use them only
        with appropriate safeguards as required by Sections 48–50 of the DPA and the Data Protection (General) Regulations, 2021.
      </Sec>

      <Sec t="6. How long we keep data">
        Account data is kept while your account is active. If you delete your account, your profile, reviews and saved list are deleted
        immediately from the app and from backups within 30 days. Inactive resident accounts are deleted after 24 months. Business listings are kept
        until the business asks for removal.
      </Sec>

      <Sec t="7. Your rights (Section 26 of the DPA)">
        <ul className="list-disc space-y-1 pl-5">
          <li>To be informed of how your data is used (this policy).</li>
          <li>To access your data: use <b>Me → Download my data</b>.</li>
          <li>To correct false or misleading data.</li>
          <li>To delete your data: use <b>Me → Delete my account</b>, or contact us.</li>
          <li>To object to processing, including WhatsApp news.</li>
        </ul>
        We respond to requests within 14 days. If you are not satisfied, you may complain to the <b>Office of the Data Protection Commissioner (ODPC)</b>,
        www.odpc.go.ke.
      </Sec>

      <Sec t="8. Security">
        Data is sent over encrypted connections (HTTPS). Access is controlled by role-based security rules, so residents, businesses and field agents can
        only see and change what they are allowed to. Photos are compressed and stripped of location tags before upload.
      </Sec>

      <Sec t="9. Children">
        The Directory is for adults aged 18 and over. We do not knowingly collect data from children. Photos of children should not be uploaded.
      </Sec>

      <Sec t="10. Field data collection">
        When an onboarding assistant registers you or your business in person, they must read you the purpose notice and get your consent before
        saving. Drafts saved offline stay on the agent's phone only until they are uploaded, and are then removed from the phone.
      </Sec>

      <Sec t="11. Changes">
        We will notify members on WhatsApp or in the app before material changes take effect.
      </Sec>
    </article>
  )
}

function Sec({ t, children }) {
  return (
    <section>
      <h2 className="mb-1 font-bold text-stone-900">{t}</h2>
      <div>{children}</div>
    </section>
  )
}
