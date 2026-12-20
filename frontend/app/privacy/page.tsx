import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy notice",
  description: "How Veridex processes your plans, critiques and technical data.",
  alternates: { canonical: "/privacy" },
};

const sections = [
  ["What happens when I run a critique?",
   "You can browse without an account. Your draft stays on the page until you submit it. To generate a critique, our API on Render receives your text, input mode and any stage you provide. It sends the relevant content to OpenAI for analysis and checking. Refining a critique resends your original idea with your answers. Without the requested text we cannot provide the critique.",
   "Use a redacted summary. Leave out names, client information, sensitive personal details, passwords and trade secrets. AI findings can be wrong. You decide what to do with them. Veridex makes no decisions about your eligibility for services, jobs or funding."],
  ["Where do my words go afterwards?",
   "Veridex processes the text and results in memory and has no saved critique history. We ask OpenAI not to save responses for later retrieval. Under its default API policy, OpenAI may keep inputs and outputs in abuse monitoring logs for up to 30 days, or longer if legally required. OpenAI does not train on API content by default.",
   "Clear this review removes the draft, answers and results from the current page. It cannot recall requests, erase provider logs or remove copies from your clipboard or downloads. We do not use your submissions to build a decision history or train a Veridex model."],
  ["What technical information is used?",
   "Vercel hosts the website. Render hosts the API. They may process IP addresses, browser details, request paths, times and status codes to deliver and protect the service. Hosting logs are separate from the critique and follow each provider’s configured retention periods. The app sets no advertising or analytics cookies.",
   "The API uses IP addresses and timestamps for hourly limits. A signed refinement token includes a document fingerprint and expires after 24 hours. Used token IDs and expiry times are held in memory to prevent reuse. Expired entries are cleared on later checks or when the process restarts."],
  ["Why can Veridex use personal data?",
   "We rely on legitimate interests to provide the review you request, prevent abuse and keep the service reliable. You can object to this processing. Namecheap forwards privacy emails to a Gmail inbox operated by the controller. Your sender address, message and any attachments pass through these services. We use information in privacy correspondence to meet our legal obligations and keep it only as needed to handle the request and demonstrate compliance."],
  ["Where is data processed?",
   "Our API runs on Render in Oregon, United States. When you submit a plan or refinement, its contents are processed there. Other providers may also process data outside the UK. Contact us for details of the applicable international transfer safeguards and how to obtain a copy."],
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
