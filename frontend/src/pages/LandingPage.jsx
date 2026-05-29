import { Link } from "react-router-dom";
import {
  BarChart3,
  BrainCircuit,
  Crown,
  Headphones,
  Mic2,
  ShieldCheck,
  Sparkles,
  UserRoundCheck,
  Target,
  Zap,
} from "lucide-react";

const WINDOWS_APP_URL =
  import.meta.env.VITE_WINDOWS_APP_URL || "/downloads/tezwave-setup.exe";

function LandingPage() {
  return (
    <main className="landing-page">
      <nav className="nav">
        <Link to="/" className="brand">
          TEZWAVE
        </Link>

        <div className="nav-actions">
          <a href={WINDOWS_APP_URL} className="nav-download" download>
            Windows App
          </a>
          <Link to="/pricing">Pricing</Link>
          <Link to="/login">Login</Link>
          <Link to="/signup" className="btn btn-primary">
            Get Started
          </Link>
        </div>
      </nav>

      <section className="hero">
        <div className="hero-copy">
          <div className="hero-badge">
            <Sparkles size={16} /> Professional AI interview workspace
          </div>

          <h1>Build interview confidence before the real call starts.</h1>

          <p>
            TEZWAVE gives candidates a paid-grade AI coach for mock interviews,
            live voice practice, answer feedback, and a floating mini assistant
            for focused rehearsal.
          </p>

          <div className="hero-actions">
            <Link to="/signup" className="btn btn-primary">
              Start Practicing
            </Link>
            <Link to="/pricing" className="btn btn-secondary">
              View Plans
            </Link>
            <a href={WINDOWS_APP_URL} className="btn btn-secondary" download>
              Download Windows App
            </a>
          </div>

          <div className="hero-proof">
            <span><Target size={15} /> Role-wise mock rounds</span>
            <span><BarChart3 size={15} /> Usage tracking</span>
            <span><Mic2 size={15} /> 10-question voice trial</span>
          </div>
        </div>

        <div className="hero-product" aria-label="TEZWAVE interview practice preview">
          <img
            className="hero-suite-image"
            src="/images/tezwave-suite-banner.png"
            alt="TEZWAVE AI interview suite dashboard preview"
            loading="eager"
          />
        </div>
      </section>

      <section className="impact-strip" aria-label="TEZWAVE platform highlights">
        <div>
          <strong>1,200+</strong>
          <span>practice answers reviewed</span>
        </div>
        <div>
          <strong>4.8/5</strong>
          <span>candidate satisfaction score</span>
        </div>
        <div>
          <strong>35%</strong>
          <span>average confidence improvement</span>
        </div>
        <div>
          <strong>24/7</strong>
          <span>practice whenever you need</span>
        </div>
      </section>

      <section className="download-section" aria-label="Download TEZWAVE app">
        <div>
          <span className="eyebrow">Desktop app</span>
          <h2>Use the Windows app for focused interview practice and the mini assistant.</h2>
          <p>
            Install TEZWAVE on Windows to keep your interview workspace close
            while practising with voice sessions and focused prompts.
          </p>
        </div>
        <a href={WINDOWS_APP_URL} className="btn btn-primary" download>
          Download .exe
        </a>
      </section>

      <section className="tool-section">
        <div className="section-heading">
          <span>Why use TEZWAVE</span>
          <h2>Because interviews reward practice, not just knowledge.</h2>
          <p>
            Most candidates know more than they can explain under pressure. We
            help you turn rough ideas into crisp, structured, interview-ready
            answers.
          </p>
        </div>

        <div className="feature-grid">
          <article className="feature-card">
              <BrainCircuit size={26} />
              <h3>Role-based practice</h3>
            <p>
              Prepare for HR, technical, behavioral, and leadership interviews
              with targeted prompts.
            </p>
          </article>

          <article className="feature-card">
              <Sparkles size={26} />
              <h3>AI coaching</h3>
            <p>
              Get clearer phrasing, stronger examples, and structured responses
              you can actually say out loud.
            </p>
          </article>

          <article className="feature-card">
              <Headphones size={26} />
              <h3>Live voice sessions</h3>
            <p>
              Practice speaking under pressure with transcript capture and
              instant answer suggestions.
            </p>
          </article>
        </div>
      </section>

      <section className="success-section">
        <div className="section-heading">
          <span>Candidate outcomes</span>
          <h2>Practice stories that show what consistent rehearsal can change.</h2>
          <p>
            The biggest jump usually comes when candidates stop memorizing and
            start explaining their work clearly. TEZWAVE is built for
            that repeatable improvement loop.
          </p>
        </div>

        <div className="story-grid">
          <article className="story-card">
            <div className="story-avatar">AK</div>
            <p>
              "I practised behavioral answers for one week and finally stopped
              freezing on follow-up questions."
            </p>
            <strong>Ankit K.</strong>
            <span>Placed as Backend Developer</span>
          </article>

          <article className="story-card featured-story">
            <div className="story-avatar">SR</div>
            <p>
              "The mock voice rounds helped me sound confident in my real HR
              interview. I knew exactly how to structure my answers."
            </p>
            <strong>Sneha R.</strong>
            <span>Offer from fintech startup</span>
          </article>

          <article className="story-card">
            <div className="story-avatar">VM</div>
            <p>
              "I used TEZWAVE before every interview and improved my
              project explanation with each attempt."
            </p>
            <strong>Vikram M.</strong>
            <span>Moved into QA Automation</span>
          </article>
        </div>
      </section>

      <section className="workflow-section">
        <div>
          <span className="eyebrow">How it works</span>
          <h2>A simple loop that builds interview muscle.</h2>
        </div>

        <div className="workflow-grid">
          <div>
            <strong>01</strong>
            <p>Choose the interview mode or ask a question manually.</p>
          </div>
          <div>
            <strong>02</strong>
            <p>Answer in chat or voice and get a concise coaching response.</p>
          </div>
          <div>
            <strong>03</strong>
            <p>Save sessions, revisit weak areas, and upgrade when usage grows.</p>
          </div>
        </div>
      </section>

      <section className="pro-section">
        <div className="section-heading">
          <span>Upgrade value</span>
          <h2>Pro and Premium turn TEZWAVE into a serious daily preparation system.</h2>
          <p>
            Free users get only a 10-question voice trial. Paid plans unlock the
            actual workspace: chat coaching, voice page, mini assistant, higher
            limits, and clean utilization visibility.
          </p>
        </div>

        <div className="pro-grid">
          <article>
            <Crown size={28} />
            <strong>Unlock AI workspace</strong>
            <span>Use interview chat, voice sessions, and mini assistant after upgrade.</span>
          </article>
          <article>
            <Zap size={28} />
            <strong>Practice faster</strong>
            <span>Higher prompt limits for daily drills, revision, and follow-up answers.</span>
          </article>
          <article>
            <ShieldCheck size={28} />
            <strong>Desktop privacy tools</strong>
            <span>Mini overlay, privacy mode, and meeting-focused controls for rehearsal.</span>
          </article>
        </div>
      </section>

      <section className="founder-section" id="founder">
        <div className="founder-copy">
          <span className="eyebrow">Founder</span>
          <h2>Built by Tejesh Chowdary for candidates who want a real edge.</h2>
          <p>
            TEZWAVE is shaped as a professional interview suite: focused mock
            practice, voice coaching, mini assistant workflows, and clean usage
            visibility so preparation feels serious, measurable, and fast.
          </p>

          <div className="founder-signals">
            <span>
              <UserRoundCheck size={18} /> Founder-led product direction
            </span>
            <span>
              <ShieldCheck size={18} /> Production-first experience
            </span>
            <span>
              <Crown size={18} /> Premium AI preparation suite
            </span>
          </div>
        </div>

        <div className="founder-card">
          <img
            src="/images/founder-tejesh-chowdary.png"
            alt="Tejesh Chowdary, founder of TEZWAVE"
            loading="lazy"
          />
          <div>
            <strong>Tejesh Chowdary</strong>
            <span>Founder, TEZWAVE</span>
          </div>
        </div>
      </section>

      <section className="closing-cta">
        <div>
          <span className="eyebrow">Ready when you are</span>
          <h2>Walk into interviews with prepared stories, clearer structure, and a calmer voice.</h2>
        </div>
        <Link to="/signup" className="btn btn-primary">
          Start Free Practice
        </Link>
      </section>
    </main>
  );
}

export default LandingPage;
