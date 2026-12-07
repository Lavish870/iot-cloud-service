"use client";

import { useEffect, useRef, useState } from "react";

const ArrowUpRight = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M7 17 17 7M7 7h10v10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const ArrowRight = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M4 12h15m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const BrandMark = ({ compact = false }) => (
  <span className={`brand-lockup ${compact ? "brand-lockup--compact" : ""}`}>
    <svg className="brand-mark" viewBox="0 0 52 52" fill="none" aria-hidden="true">
      <path d="M27.2 5.8C15.4 3.9 5.2 12.3 4.1 24c-.9 10.8 7.2 20.1 18 21.1 5.9.6 11.2-1.8 15-6.2" stroke="currentColor" strokeWidth="4.1" strokeLinecap="butt" />
      <path d="M28.2 8.2c9.3-1 17.6 5.7 18.6 15 .5 4.7-1 9.1-4.2 12.4" stroke="currentColor" strokeWidth="4.1" strokeLinecap="butt" />
      <path d="M25.7 13.2c-7.4.4-13 6.7-12.6 14.1.4 7.4 6.7 13 14.1 12.6 6.8-.4 12.1-6 12.2-12.8.1-5.3-2.8-9.7-7.3-11.6" stroke="currentColor" strokeWidth="3.5" strokeLinecap="butt" />
      <circle cx="26.3" cy="26.2" r="4.3" fill="#FF4F00" />
    </svg>
    <span className="brand-word">CURA</span>
  </span>
);

const features = [
  {
    number: "01",
    icon: "nodes",
    title: "Device Management",
    text: "Bring your connected devices into one clear, organised workspace.",
  },
  {
    number: "02",
    icon: "pulse",
    title: "Real-Time Monitoring",
    text: "See live readings, understand device health, and stay close to every signal.",
  },
  {
    number: "03",
    icon: "bell",
    title: "Alerts & Automation",
    text: "Set meaningful thresholds and know when something needs your attention.",
  },
];

function FeatureIcon({ type }) {
  if (type === "nodes") return <svg viewBox="0 0 32 32" fill="none"><circle cx="16" cy="16" r="4" /><circle cx="6" cy="7" r="2.5" /><circle cx="26" cy="7" r="2.5" /><circle cx="6" cy="25" r="2.5" /><circle cx="26" cy="25" r="2.5" /><path d="m8 9 5 5m11-5-5 5M8 23l5-5m11 5-5-5" /></svg>;
  if (type === "pulse") return <svg viewBox="0 0 32 32" fill="none"><path d="M3 17h6l4-9 6 17 4-9h6" /><path d="M3 5v22M29 5v22" opacity=".22" /></svg>;
  return <svg viewBox="0 0 32 32" fill="none"><path d="M24 12a8 8 0 0 0-16 0c0 9-3 9-3 11h22c0-2-3-2-3-11ZM13 27h6" /></svg>;
}

function Reveal({ children, className = "", delay = 0 }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true);
        observer.unobserve(node);
      }
    }, { threshold: 0.16, rootMargin: "0px 0px -35px 0px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className={`reveal ${visible ? "is-visible" : ""} ${className}`} style={{ "--reveal-delay": `${delay}ms` }}>
      {children}
    </div>
  );
}

function ConnectionGraphic() {
  return (
    <div className="connection-visual" aria-label="CURA connected device network illustration">
      <div className="visual-orbit visual-orbit--one" />
      <div className="visual-orbit visual-orbit--two" />
      <svg className="connection-lines" viewBox="0 0 560 440" fill="none" aria-hidden="true">
        <path className="connection-path" d="M280 220 280 75M280 220 445 155M280 220 430 345M280 220 122 345M280 220 105 150" />
        <path className="connection-path connection-path--muted" d="M280 75 445 155 430 345 122 345 105 150 280 75" />
        <circle cx="280" cy="75" r="3.5" fill="#FF4F00" />
        <circle cx="445" cy="155" r="3.5" fill="#FF4F00" />
        <circle cx="430" cy="345" r="3.5" fill="#FF4F00" />
        <circle cx="122" cy="345" r="3.5" fill="#FF4F00" />
        <circle cx="105" cy="150" r="3.5" fill="#FF4F00" />
      </svg>
      <div className="device-node device-node--factory">
        <svg viewBox="0 0 32 32" fill="none"><path d="M4 27V13l8 5v-5l8 5V7h8v20H4Z" /><path d="M9 22v2m7-2v2m8-11h1m-1 5h1" /></svg>
        <span>Industry</span>
      </div>
      <div className="device-node device-node--sensor">
        <svg viewBox="0 0 32 32" fill="none"><path d="M13 19V7a3 3 0 0 1 6 0v12a7 7 0 1 1-6 0Z" /><path d="M16 14v10" /></svg>
        <span>Sensors</span>
      </div>
      <div className="device-node device-node--camera">
        <svg viewBox="0 0 32 32" fill="none"><path d="M4 11h24v15H4zM10 11l3-4h6l3 4" /><circle cx="16" cy="18.5" r="4" /></svg>
        <span>Security</span>
      </div>
      <div className="device-node device-node--solar">
        <svg viewBox="0 0 32 32" fill="none"><path d="m5 12 22-4-3 14-22 4 3-14Z" /><path d="m12 11-3 14m10-16-3 14M4 19l22-4M14 26v3m-5 0h10" /></svg>
        <span>Energy</span>
      </div>
      <div className="device-node device-node--agri">
        <svg viewBox="0 0 32 32" fill="none"><path d="M16 28V15m0 5C7 20 5 14 5 7c8 0 12 4 11 13Zm0-3c0-8 4-12 11-12 0 7-3 12-11 12Z" /></svg>
        <span>Agriculture</span>
      </div>
      <div className="core-platform">
        <div className="core-platform__inner"><BrandMark compact /></div>
        <span className="core-platform__label">CURA CLOUD</span>
        <span className="core-platform__status"><i /> All systems connected</span>
      </div>
      <span className="visual-caption">ONE CONNECTED ECOSYSTEM</span>
    </div>
  );
}

export default function Home() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeStep, setActiveStep] = useState(0);
  const [scrollProgress, setScrollProgress] = useState(0);

  useEffect(() => {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setScrollProgress(max > 0 ? window.scrollY / max : 0);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const steps = document.querySelectorAll("[data-step]");
    if (!steps.length) return;
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) setActiveStep(Number(entry.target.getAttribute("data-step")));
      });
    }, { threshold: 0.55 });
    steps.forEach((step) => observer.observe(step));
    return () => observer.disconnect();
  }, []);

  const closeMenu = () => setMenuOpen(false);

  return (
    <main className="cura-site">
      <div className="scroll-progress" style={{ transform: `scaleX(${scrollProgress})` }} />
      <header className="site-header">
        <nav className="nav-shell" aria-label="Main navigation">
          <a href="#home" className="nav-brand" onClick={closeMenu}>
            <BrandMark />
            <span className="brand-divider" />
            <span className="brand-descriptor">IoT Cloud Platform</span>
          </a>
          <button className="mobile-menu-toggle" aria-label="Toggle navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
            <span /><span />
          </button>
          <div className={`nav-links ${menuOpen ? "nav-links--open" : ""}`}>
            <a className="nav-link nav-link--active" href="#home" onClick={closeMenu}>Home</a>
            <a className="nav-link" href="#platform" onClick={closeMenu}>Platform</a>
            <a className="nav-link" href="#capabilities" onClick={closeMenu}>Capabilities</a>
            <a className="nav-link" href="#how-it-works" onClick={closeMenu}>How it works</a>
          </div>
          <div className="nav-actions">
            <a href="/login" className="button button--quiet button--small">Log in</a>
            <a href="#get-started" className="button button--primary button--small">Get started <ArrowUpRight size={14} /></a>
          </div>
        </nav>
      </header>

      <section className="hero section-wrap" id="home">
        <div className="hero-copy">
          <Reveal>
            <div className="eyebrow-pill"><span className="status-dot" /> A clearer way to manage IoT</div>
          </Reveal>
          <Reveal delay={90}>
            <h1>One Platform.<br />Every <span>Connection.</span></h1>
          </Reveal>
          <Reveal delay={170}>
            <p className="hero-description">Connect, monitor, and manage your IoT devices with a secure, scalable, and intelligent cloud platform.</p>
          </Reveal>
          <Reveal delay={240}>
            <div className="hero-actions">
              <a href="/login" className="button button--primary">Get started free <ArrowRight /></a>
              <a href="#platform" className="button button--secondary">Explore platform</a>
            </div>
          </Reveal>
          <Reveal delay={310}>
            <div className="hero-proof">
              <div className="proof-item"><span className="proof-icon">⌁</span><span>Connect<br /><strong>Any device</strong></span></div>
              <div className="proof-item"><span className="proof-icon">⌁</span><span>Monitor<br /><strong>In real time</strong></span></div>
              <div className="proof-item"><span className="proof-icon">⌁</span><span>Understand<br /><strong>Your data</strong></span></div>
            </div>
          </Reveal>
        </div>
        <Reveal className="hero-art-reveal" delay={180}>
          <ConnectionGraphic />
        </Reveal>
        <div className="hero-bottom-note"><span /> BUILT FOR CONNECTED THINGS <span /></div>
      </section>

      <section className="industry-strip section-wrap" aria-label="Industries">
        <p>One platform for<br /><strong>many environments.</strong></p>
        <div className="industry-items">
          <span><i className="industry-symbol">▦</i> Manufacturing</span>
          <span><i className="industry-symbol">♧</i> Agriculture</span>
          <span><i className="industry-symbol">ϟ</i> Energy</span>
          <span><i className="industry-symbol">▥</i> Smart spaces</span>
        </div>
      </section>

      <section className="platform-section section-wrap" id="platform">
        <Reveal className="platform-copy">
          <span className="section-kicker">THE PLATFORM</span>
          <h2>Everything connected.<br /><span>One clear view.</span></h2>
          <p>From device connectivity to meaningful insights, CURA gives you the tools to bring your IoT ecosystem together.</p>
          <a className="text-link" href="#capabilities">Discover the platform <ArrowRight /></a>
        </Reveal>
        <Reveal className="dashboard-wrap" delay={120}>
          <div className="dashboard-card">
            <div className="dashboard-topbar">
              <div className="dashboard-brand"><BrandMark compact /><span>Workspace</span></div>
              <div className="dashboard-topmeta"><span className="live-indicator" /> LIVE OVERVIEW <span className="dashboard-period">Last 24 hours⌄</span></div>
            </div>
            <div className="dashboard-content">
              <aside className="dashboard-sidebar">
                <span className="sidebar-item sidebar-item--active">▦ <b>Overview</b></span>
                <span className="sidebar-item">◇ <b>Devices</b></span>
                <span className="sidebar-item">⌁ <b>Telemetry</b></span>
                <span className="sidebar-item">♧ <b>Integrations</b></span>
              </aside>
              <div className="dashboard-main">
                <div className="dashboard-heading"><div><span>Good morning</span><strong>Your ecosystem at a glance</strong></div><span className="dashboard-date">MON, 09:41 AM</span></div>
                <div className="metric-grid">
                  <div className="metric-card"><span>Connected devices</span><strong>248</strong><small><i /> 12 added this month</small></div>
                  <div className="metric-card"><span>Online now</span><strong>236</strong><small><i /> 95.2% availability</small></div>
                  <div className="metric-card"><span>Active alerts</span><strong>03</strong><small className="metric-warn">Needs attention</small></div>
                </div>
                <div className="chart-card">
                  <div className="chart-heading"><div><strong>Device activity</strong><span>Incoming telemetry across your devices</span></div><span className="chart-legend"><i /> Activity</span></div>
                  <svg className="activity-chart" viewBox="0 0 560 140" preserveAspectRatio="none" aria-label="Illustrative device activity chart">
                    <defs><linearGradient id="chartFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#FF4F00" stopOpacity=".22" /><stop offset="100%" stopColor="#FF4F00" stopOpacity="0" /></linearGradient></defs>
                    {[25, 60, 95, 130].map(y => <path key={y} d={`M0 ${y}H560`} className="chart-grid" />)}
                    <path className="chart-area" d="M0 95 C25 90 30 62 60 72 S98 105 125 78 S170 42 200 58 S246 100 275 73 S320 34 350 54 S395 94 425 67 S465 48 490 64 S530 35 560 43 V140 H0Z" />
                    <path className="chart-line" d="M0 95 C25 90 30 62 60 72 S98 105 125 78 S170 42 200 58 S246 100 275 73 S320 34 350 54 S395 94 425 67 S465 48 490 64 S530 35 560 43" />
                    <circle cx="350" cy="54" r="4" className="chart-point" />
                  </svg>
                  <div className="chart-axis"><span>08:00</span><span>10:00</span><span>12:00</span><span>14:00</span><span>16:00</span></div>
                </div>
              </div>
            </div>
            <div className="dashboard-foot"><span><i /> All systems operational</span><span>Illustrative dashboard preview</span></div>
          </div>
        </Reveal>
      </section>

      <section className="capabilities-section section-wrap" id="capabilities">
        <Reveal className="section-heading">
          <span className="section-kicker">KEY CAPABILITIES</span>
          <h2>Everything you need for IoT.</h2>
          <p>Less complexity between your devices and the decisions that matter.</p>
        </Reveal>
        <div className="feature-grid">
          {features.map((feature, index) => (
            <Reveal key={feature.number} delay={index * 100}>
              <article className="feature-card">
                <div className="feature-card-top"><span className="feature-icon"><FeatureIcon type={feature.icon} /></span><span className="feature-number">{feature.number}</span></div>
                <h3>{feature.title}</h3>
                <p>{feature.text}</p>
                <span className="feature-arrow"><ArrowUpRight size={17} /></span>
              </article>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="workflow-section section-wrap" id="how-it-works">
        <Reveal className="section-heading section-heading--center">
          <span className="section-kicker">HOW IT WORKS</span>
          <h2>From device to insight in 3 steps.</h2>
          <p>A simple path from your connected hardware to useful information.</p>
        </Reveal>
        <div className="workflow">
          <div className="workflow-track"><span className="workflow-track-base" /><span className="workflow-track-fill" style={{ width: `${activeStep * 50}%` }} /></div>
          {[
            { n: "01", title: "Connect", text: "Bring your devices onto CURA through a straightforward setup.", icon: "↗" },
            { n: "02", title: "Collect", text: "Stream device readings into one organised cloud workspace.", icon: "⌁" },
            { n: "03", title: "Act", text: "Monitor activity, understand patterns, and respond with confidence.", icon: "↗" },
          ].map((step, index) => (
            <div className={`workflow-step ${activeStep === index ? "workflow-step--active" : ""}`} data-step={index} key={step.n}>
              <div className="workflow-icon">{step.icon}</div>
              <span className="workflow-number">STEP {step.n}</span>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="cta-section section-wrap" id="get-started">
        <Reveal>
          <div className="cta-card">
            <div className="cta-copy"><span className="section-kicker">MAKE THE CONNECTION</span><h2>Bring your devices<br />together with CURA.</h2><p>Start with one device. Build an ecosystem around it.</p></div>
            <a href="/login" className="button button--primary">Get started free <ArrowRight /></a>
            <div className="cta-orbit cta-orbit--one" /><div className="cta-orbit cta-orbit--two" />
          </div>
        </Reveal>
      </section>

      <footer className="site-footer section-wrap">
        <div className="footer-main">
          <div className="footer-brand-block"><a href="#home"><BrandMark /></a><p>One Platform. Every Connection.</p></div>
          <div className="footer-column"><strong>Platform</strong><a href="#platform">Overview</a><a href="#capabilities">Capabilities</a><a href="#how-it-works">How it works</a></div>
          <div className="footer-column"><strong>Explore</strong><a href="#capabilities">Device management</a><a href="#capabilities">Monitoring</a><a href="#capabilities">Alerts</a></div>
          <div className="footer-column"><strong>Account</strong><a href="/login">Log in</a><a href="#get-started">Get started</a></div>
        </div>
        <div className="footer-bottom"><span>© {new Date().getFullYear()} CURA. All rights reserved.</span><span>Built for a more connected world.</span></div>
      </footer>
    </main>
  );
}
