import { ArrowDown, ArrowRight, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { AuroraSky } from "../components/landing/aurora-sky";
import styles from "./landing.module.css";

const features = [
  {
    title: "Compare four models",
    description:
      "Send one prompt to DeepSeek, Groq, Cerebras, and Cohere in parallel. Compare their answers and ask follow-up questions in the same chat.",
  },
  {
    title: "See how answers are judged",
    description:
      "The models score each other’s answers for correctness, reasoning, clarity, helpfulness, and the skill the question calls for.",
  },
  {
    title: "Follow the evidence",
    description:
      "Open the run trace to see what each call did and how long it took. The skill leaderboard shows which models score highest across your runs.",
  },
];

export default function Home() {
  return (
    <div className={styles.landing}>
      <AuroraSky />
      <div className={styles.scrim} aria-hidden />
      <header className={styles.header}>
        <Link href="/" aria-label="Kea home" className={styles.brand}>
          Ke<span className={styles.brandAccent}>a</span>
        </Link>
        <nav className={styles.nav} aria-label="Main navigation">
          <a href="#about" className={styles.aboutLink}>
            Notes
          </a>
          <Link href="/benchmark" className={styles.navLink}>
            Benchmark chat <ArrowUpRight size={15} aria-hidden />
          </Link>
        </nav>
      </header>
      <main>
        <section className={styles.hero} aria-labelledby="landing-title">
          <div className={styles.copy}>
            <h1 id="landing-title">Shipping today</h1>
            <form className={styles.prompt} action="/benchmark">
              <label className="sr-only" htmlFor="landing-prompt">Benchmark prompt</label>
              <input
                id="landing-prompt"
                name="prompt"
                placeholder="Ask a question to compare models"
                required
              />
              <button type="submit" className={styles.promptButton} aria-label="Continue to benchmark">
                <ArrowRight size={19} aria-hidden />
              </button>
            </form>
            <div className={styles.actions}>
              <Link href="/workspace" className={styles.cta}>
                Start benchmarking <ArrowUpRight size={18} aria-hidden />
              </Link>
              <a href="#about" className={styles.aboutLink}>
                How it works <ArrowDown size={15} aria-hidden />
              </a>
            </div>
          </div>
        </section>
        <section
          id="about"
          className={styles.about}
          aria-labelledby="about-title"
        >
          <h2 id="about-title">About Kea</h2>
          <p className={styles.intro}>
            Kea is a workspace for testing AI models on the questions you
            actually ask.
          </p>
          <ul className={styles.notes}>
            {features.map(({ title, description }) => (
              <li key={title}>
                <h3>{title}</h3>
                <p>{description}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
