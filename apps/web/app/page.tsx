import type { Metadata } from "next";
import Link from "next/link";
import localFont from "next/font/local";
import { ArrowDownRight, ArrowUpRight, Braces, Check, GitCompareArrows, Radio } from "lucide-react";
import { SetupCommand } from "./setup-command";
import styles from "./overview.module.css";

export const metadata: Metadata = {
  title: "Kea AI — Agent evaluation",
  description: "Turn production traces into evals and catch regressions before you ship.",
};

const displayFont = localFont({
  src: "./fonts/InstrumentSerif-Regular.ttf",
  weight: "400",
  display: "swap",
  variable: "--font-kea-display",
});

const contact = "https://github.com/sudoKrishna";
const stages = [
  { label: "From live traffic", title: "Spot an unsupported answer", detail: "A support agent gives a delivery date the carrier never confirmed.", action: "Inspect the trace", href: "#workflow-step-1" },
  { label: "During review", title: "Save what good looks like", detail: "Save a verified reply and draft a rule for future evaluations.", action: "Review the expected answer", href: "#workflow-step-3" },
  { label: "At release time", title: "Test the new prompt", detail: "Compare both prompt versions on the same saved conversations.", action: "Compare both versions", href: "#workflow-step-4" },
];

const workflow = [
  {
    title: "Bring in a conversation",
    text: "Capture the question, reply, and time spent so you can see exactly what happened.",
    checks: ["Track turns with begin() and end()", "Group activity by conversation or user", "Inspect inputs, outputs, and tool metadata"],
    preview: "Interaction log",
    rows: [["User", "Where is my backpack?"], ["Agent", "It’s in transit. The carrier has no new estimate."], ["Tool", "check_shipment_status"], ["Outcome", "Success · 1,008 ms"]],
    href: "/workspace/logs",
  },
  {
    title: "Score replies from real traffic",
    text: "Use a judge for quality and repeatable checks for requirements you can test exactly.",
    checks: ["Score correctness and helpfulness", "Check for required text or valid JSON", "Review drafts before enabling rules"],
    preview: "Evaluation result",
    rows: [["Case", "Delayed backpack"], ["LLM judge", "4.7 / 5"], ["Rule passed", "Mentions the backpack"], ["Rule passed", "Includes the order ID"]],
    href: "/control/evaluators",
  },
  {
    title: "Save a verified answer",
    text: "Turn a reviewed conversation into a test with an expected answer your team agrees on.",
    checks: ["Review a sampled production reply", "Write the expected answer", "Reuse approved cases across versions"],
    preview: "Golden dataset",
    rows: [["Case", "Delayed backpack"], ["Question", "When will my backpack arrive?"], ["Reference", "Tracking is delayed. No estimate is available yet."], ["Review", "Approved"]],
    href: "/datasets",
  },
  {
    title: "Check what changed before release",
    text: "Evaluate both versions against the same examples and compare quality, latency, and cost.",
    checks: ["Choose a baseline and candidate version", "Inspect cases where quality dropped", "Set cost and latency limits"],
    preview: "Version comparison",
    rows: [["Baseline", "shop-v1 · 4.0 / 5"], ["Candidate", "shop-v2 · 4.6 / 5"], ["Quality change", "+0.6 points"], ["Decision", "No regression in this example"]],
    href: "/control/experiments",
  },
];

const integrations = [
  { label: "TypeScript SDK", href: "/workspace/integrations" },
  { label: "HTTP API", href: "https://github.com/sudoKrishna/kea/blob/main/docs/platform-architecture.md#api-examples" },
  { label: "Command line", href: "https://github.com/sudoKrishna/kea/blob/main/docs/platform-architecture.md#cli" },
  { label: "MCP server", href: "https://github.com/sudoKrishna/kea/blob/main/docs/platform-architecture.md#clients" },
];

const plans = [
  { name: "Free", price: "$0", term: "/ month", text: "Explore Kea with sample conversations and evaluations.", points: ["Sample workspace", "Example traces and evaluations", "Golden dataset walkthrough"], action: "Start free", href: "/workspace?mode=sample" },
  { name: "Pro", price: "$500", term: "/ month", text: "Talk with us about using Kea to evaluate your team’s agents.", points: ["Discuss production traffic", "Plan your evaluator workflow", "Review team setup"], action: "Discuss Pro", href: contact },
  { name: "Enterprise", price: "Custom", term: "", text: "Discuss deployment, data handling, and support for your organization.", points: ["Deployment requirements", "Data handling requirements", "Support requirements"], action: "Contact us", href: contact },
];

const questions = [
  { question: "How do I get started?", answer: "Open sample mode to explore, or follow the quickstart to send an interaction from your application server." },
  { question: "Can I add my own test cases?", answer: "Yes. Open Golden datasets to add a prompt and reference answer or approve a sampled interaction." },
  { question: "How do I check whether a judge is reliable?", answer: "Use Judge calibration to compare scores from completed evaluations against human reviews." },
  { question: "What is a trace?", answer: "A trace records an interaction with your agent. In Kea it can include the user’s message, the agent’s reply, latency, and details such as tool calls." },
  { question: "How does Kea write an eval?", answer: "After you approve a reference answer in Golden datasets, Kea drafts deterministic checks. You can edit and enable them in Evaluator studio." },
  { question: "Do I need a model provider key?", answer: "Sample mode is available without a model provider key. Live model replies and LLM judge runs use a configured provider. Deterministic rules use standard code checks." },
  { question: "What are offline evals?", answer: "Offline evals compare model or prompt versions against saved examples. They help you spot regressions outside live customer conversations." },
];

export default function HomePage() {
  return (
    <div className={`${styles.page} ${displayFont.variable}`}>
      <header className={styles.header}>
        <Link href="/" className={styles.brand}>Kea AI</Link>
        <nav className={styles.headerNav} aria-label="Main navigation">
          <Link href="/playground">[Demo]</Link>
          <a href="#pricing">[Pricing]</a>
          <Link href="/" className={styles.mark} aria-label="Kea AI home"><Braces size={22} aria-hidden /></Link>
          <Link href="/workspace/integrations">[Docs]</Link>
        </nav>
        <a className={styles.button} href={contact}>TALK TO THE CEO <ArrowUpRight size={14} aria-hidden /></a>
      </header>

      <main>
        <section className={styles.hero} aria-labelledby="overview-hero">
          <h1 id="overview-hero">Better evals start with real conversations.</h1>
          <p>Turn the replies your agent gives today into the tests it runs tomorrow.<br />Review suggested checks and catch regressions before release.</p>
          <div className={styles.actions}>
            <a className={styles.button} href={contact}>Talk to the CEO <ArrowUpRight size={14} aria-hidden /></a>
            <Link className={styles.outline} href="/workspace">Try now</Link>
          </div>
          <Link className={styles.heroGuide} href="/workspace/integrations">Connect your agent <ArrowDownRight size={15} aria-hidden /></Link>
          <ul className={styles.stages}>
            {stages.map((stage) => <li key={stage.label}>
              <p className={styles.stageLabel}>{stage.label}</p>
              <h2>{stage.title}</h2>
              <p>{stage.detail}</p>
              <a className={styles.stageLink} href={stage.href}>{stage.action} <ArrowDownRight size={14} aria-hidden /></a>
            </li>)}
          </ul>
        </section>

        <section className={styles.section} aria-labelledby="traces-title">
          <div className={styles.intro}>
            <h2 id="traces-title">Give your production traces a second job.</h2>
            <p>Use real conversations to build a test suite for your agent.</p>
          </div>
          <ol className={styles.workflow}>
            {workflow.map(({ title, text, checks, preview, rows, href }, index) => (
              <li key={title} id={`workflow-step-${index + 1}`} className={styles.traceLayout}>
                <div className={styles.workflowCopy}>
                  <span className={styles.number} aria-label={`Step ${index + 1}`}>0{index + 1}</span>
                  <h3>{title}</h3>
                  <p>{text}</p>
                  <ul className={styles.checks}>
                    {checks.map((check) => <li key={check}><Check size={16} aria-hidden />{check}</li>)}
                  </ul>
                  <Link href={href}>Open {preview.toLowerCase()} <ArrowUpRight size={14} aria-hidden /></Link>
                </div>
                <figure className={styles.pixelPanel}>
                  <div className={styles.pixelGrid} aria-hidden="true">
                    {Array.from({ length: 252 }, (_, pixel) => <span key={pixel} />)}
                  </div>
                  <div className={styles.traceCard}>
                    <figcaption><Radio size={15} aria-hidden /> {preview} <span>Sample</span></figcaption>
                    <dl>{rows.map(([label, value]) => <div className={styles.previewRow} key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
                  </div>
                </figure>
              </li>
            ))}
          </ol>
        </section>

        <section className={styles.section} aria-labelledby="infra-title">
          <div className={styles.intro}><h2 id="infra-title">Everything you need to run an eval.</h2></div>
          <div className={styles.infra}>
            <article><Radio size={21} aria-hidden /><h3>Track evaluation costs</h3><p>Compare judge costs and model costs when your app reports them.</p></article>
            <article><Braces size={21} aria-hidden /><h3>Combine judges with rules</h3><p>Use a configured LLM judge alongside deterministic checks for text and JSON.</p></article>
            <article><GitCompareArrows size={21} aria-hidden /><h3>Work in one workspace</h3><p>Collect traces, review answers, and compare versions in one workspace.</p></article>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="setup-title">
          <div className={styles.setup}>
            <div><h2 id="setup-title">Send your first trace.</h2><p>From your Node.js app, install the SDK from your Kea checkout. The quickstart shows how to send your first trace.</p></div>
            <SetupCommand />
          </div>
          <div className={styles.integrations}>
            <div><h3>Connect your stack</h3><Link href="/workspace/integrations">Open quickstart <ArrowUpRight size={14} aria-hidden /></Link></div>
            <ul>{integrations.map(({ label, href }) => <li key={label}><Link href={href}>{label}<ArrowUpRight size={15} aria-hidden /></Link></li>)}</ul>
          </div>
        </section>

        <section id="pricing" className={`${styles.section} ${styles.pricing}`} aria-labelledby="pricing-title">
          <div className={styles.intro}><h2 id="pricing-title">Explore Kea for free.</h2><p>No key or infrastructure needed to explore sample mode.</p></div>
          <div className={styles.plans}>
            {plans.map(({ name, price, term, text, points, action, href }) => <article key={name}>
              <h3>{name}</h3>
              <p className={styles.price}>{price} <span>{term}</span></p>
              <p>{text}</p>
              <ul>{points.map((point) => <li key={point}>{point}</li>)}</ul>
              <Link className={name === "Free" ? styles.button : styles.outline} href={href}>{action} <ArrowUpRight size={14} aria-hidden /></Link>
            </article>)}
          </div>
        </section>

        <section className={styles.section} aria-labelledby="faq-title">
          <div className={styles.faq}>
            <div><h2 id="faq-title">Questions about Kea</h2><p>Find out how to start tracking, check judge scores, and compare versions.</p><a className={styles.button} href={contact}>Talk to the CEO <ArrowUpRight size={14} aria-hidden /></a></div>
            <div>{questions.map(({ question, answer }) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div>
          </div>
        </section>
      </main>
      <footer className={styles.footer}>
        <div><Link href="/" className={styles.brand}>Kea AI</Link><p>Evaluations built around real agent conversations.</p></div>
        <nav aria-label="Footer">
          <div><h2>Explore</h2><Link href="/playground">Playground</Link><a href="#pricing">Pricing</a><a href={contact}>Contact</a></div>
          <div><h2>Workspace</h2><Link href="/workspace/logs">Logs</Link><Link href="/datasets">Golden datasets</Link><Link href="/control/experiments">Offline evals</Link></div>
          <div><h2>Developers</h2><Link href="/workspace/integrations">Quickstart</Link><a href="https://github.com/sudoKrishna/kea">GitHub</a></div>
        </nav>
      </footer>
    </div>
  );
}
