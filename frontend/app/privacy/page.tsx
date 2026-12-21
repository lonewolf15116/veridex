import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy notice",
  description: "How Veridex processes your plans, critiques and technical data.",
  alternates: { canonical: "/privacy" },
};

const sections = [
  ["What happens when I run a critique?",
   "You can browse without an account. Veridex does not transmit your draft as you type. To generate a critique, our API on Render receives your text, input mode and any stage you provide. It sends the relevant content to OpenAI for analysis and checking. Refining a critique resends your original idea with your answers. Without the requested text we cannot provide the critique.",
   "Use a redacted summary. Leave out names, client information, sensitive personal details, passwords and trade secrets. AI findings can be wrong. You decide what to do with them. Veridex makes no decisions about your eligibility for services, jobs or funding."],
  ["Where do my words go afterwards?",
   "Veridex processes the text and results in memory and has no saved critique history. We ask OpenAI not to save responses for later retrieval. Under its default API policy, OpenAI may keep inputs and outputs in abuse monitoring logs for up to 30 days, or longer if legally required. OpenAI does not train on API content by default.",
   "Clear this review removes the draft, answers and results from the current page. It cannot recall requests, erase provider logs or remove copies from your clipboard or downloads. We do not use your submissions to build a decision history or train a Veridex model."],
  ["What technical information is used?",
   "Vercel hosts the website. Render hosts the API. They may process IP addresses, browser details, request paths, times and status codes to deliver and protect the service. Hosting logs are separate from critique history. Their availability depends on the hosting plan, log type and security investigations. The app sets no advertising or analytics cookies.",
   "For hourly limits, the API converts your IP address into a temporary identifier using a secret that changes on restart. The counters keep this identifier and request times. Hosting providers may still log IP addresses. A signed refinement token includes a document fingerprint and expires after 24 hours. Used token IDs and expiry times are held in memory to prevent reuse. The server checks for expired counters and token IDs every minute while running. Restarting clears these records."],
  ["Why can Veridex use personal data?",
   "We rely on our legitimate interests to provide the review you request, prevent abuse and keep the service reliable. You can object to this processing. Email us to explain how it affects you."],
  ["How are privacy emails handled?",
   "Namecheap forwards privacy emails to a Gmail inbox operated by the controller. Your sender address, message and any attachments pass through these services. We use this information to meet our legal duties when responding to rights requests and complaints. We review correspondence when we close a case, remove unnecessary attachments and keep only what we need to document our response or resolve an ongoing dispute."],
  ["Where is data processed?",
   "Our API runs on Render in Oregon, United States. When you submit a plan or refinement, its contents are processed there. Other providers may also process data outside the UK. Render and Vercel report participation in the UK Extension to the EU–US Data Privacy Framework. UK adequacy applies only to transfers covered by an active certification. OpenAI’s data processing addendum describes standard contractual clauses with the UK Addendum for UK data. Email us to ask which safeguards apply to your information or request a copy."],
  ["What if someone mentions me in a plan?",
   "A user may include information about you, such as your role or work, despite our request to remove personal details. We process it as part of the submission for the same review purposes. You can contact us even if you have never used Veridex."],
  ["What rights do I have?",
   "Depending on your circumstances, you can ask to access, correct, delete or restrict your data, object to processing or request portability where applicable. Give an approximate date and time and describe your request. Please avoid sending the original plan. Without an account or saved history, we may be unable to identify a particular submission."],
];

export default function Privacy() {
  return <main className="v-page min-h-screen">
    <article className="mx-auto max-w-3xl px-6 py-10 sm:py-16">
      <Link className="v-logo" href="/">veridex<span className="v-logo-dot">.</span></Link>
      <p className="mt-14 text-sm text-[#565e6d]">Updated 20 December 2026</p>
      <h1 className="mt-3 text-5xl font-semibold tracking-tight">Privacy notice</h1>
      <p className="my-7 border-l-4 border-[#214bb3] pl-5 text-xl leading-relaxed">Send only what you need reviewed. OpenAI processes your submission and may retain it for abuse monitoring.</p>
      <p className="leading-7">Mahesh Reddy Pagadala operates Veridex in the UK and is the data controller. For privacy requests, contact <a className="underline" href="mailto:privacy@veridex.fyi">privacy@veridex.fyi</a>. Never post personal information publicly.</p>
      {sections.map(([title, ...paragraphs]) => <section key={title} className="mt-9 border-t border-[#dbdcd6] pt-6">
        <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
        {paragraphs.map(p => <p key={p} className="mt-3 leading-7 text-[#394458]">{p}</p>)}
      </section>)}
      <section className="mt-9 border-t border-[#dbdcd6] pt-6">
        <h2 className="text-2xl font-semibold tracking-tight">Requests and complaints</h2>
        <p className="mt-3 leading-7">Email <a className="underline" href="mailto:privacy@veridex.fyi">privacy@veridex.fyi</a> to exercise your rights or complain about how we use your information. No special form is required. We normally respond to rights requests within one month. If we need more time, we will explain why.</p>
        <p className="mt-3 leading-7">We acknowledge privacy complaints within 30 days, investigate them, keep you informed and explain the outcome without undue delay.</p>
      </section>
      <p className="mt-4 leading-7">You can also <a className="underline" href="https://ico.org.uk/make-a-complaint/">complain to the UK Information Commissioner’s Office</a>.</p>
      <nav aria-label="Provider policies" className="my-10 flex flex-wrap gap-5 text-[#214bb3] underline">
        <a href="https://developers.openai.com/api/docs/guides/your-data">OpenAI data controls</a>
        <a href="https://vercel.com/legal/privacy-policy">Vercel privacy</a>
        <a href="https://render.com/privacy">Render privacy</a>
      </nav>
      <Link href="/">← Back to Veridex</Link>
    </article>
  </main>;
}
