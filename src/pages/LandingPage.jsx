import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import "../styles/landing.css";

const FEATURES = [
  {
    title: "Project & Milestone Tracking",
    desc: "Organize roadmaps, owners, and status updates across teams without spreadsheet chaos.",
  },
  {
    title: "Kanban & Task Workflows",
    desc: "Move tasks across Todo, In Progress, and Completed with priorities and clear deadlines.",
  },
  {
    title: "Team & Role Visibility",
    desc: "See active members, availability, and workload balance in one workspace.",
  },
  {
    title: "AI Assistant",
    desc: "Summarize progress, draft updates, and spot blockers faster during sprints.",
  },
  {
    title: "Live Analytics & Audit Logs",
    desc: "Track completion trends, real-time activity, and workspace changes with accountability.",
  },
];

const STEPS = [
  {
    step: "01",
    title: "Create your workspace",
    desc: "Sign up or open /app to set up your team name, roles, and defaults.",
  },
  {
    step: "02",
    title: "Plan projects & tasks",
    desc: "Break goals into milestones, assign owners, and track them on Kanban or list views.",
  },
  {
    step: "03",
    title: "Ship with live clarity",
    desc: "Monitor calendar deadlines, team activity, and AI summaries in real time.",
  },
];

const PLANS = [
  {
    name: "Starter (Free)",
    price: "$0",
    period: "forever",
    desc: "Ideal for small teams and early-stage projects.",
    items: [
      "Up to 3 active projects",
      "Kanban & list task boards",
      "Shared team calendar",
      "Core workspace settings",
    ],
    cta: "Start Free",
    featured: false,
  },
  {
    name: "Pro (Upcoming)",
    price: "$12",
    period: "per member / month",
    desc: "Built for growing organizations needing deeper automation.",
    items: [
      "Unlimited projects & milestones",
      "AI Assistant workflows",
      "Audit logs & granular roles",
      "Priority support",
    ],
    cta: "Join Waitlist",
    featured: true,
  },
];

const FAQS = [
  {
    q: "What is the difference between / and /app?",
    a: "/ is the public WorkPulse SaaS website. /app is the authenticated workspace containing Dashboard, Projects, Tasks, Team, Calendar, and Settings.",
  },
  {
    q: "Can I try WorkPulse before setting up paid billing?",
    a: "Yes. You can register or sign in to explore the workspace and core boards first.",
  },
  {
    q: "Does WorkPulse support role-based access?",
    a: "Yes, protected routes and workspace permissions are designed for team leads, members, and admins.",
  },
];

export default function LandingPage() {
  const { isAuthenticated } = useAuth();
  const [openFaq, setOpenFaq] = useState(0);
  const [contact, setContact] = useState({ name: "", email: "", message: "" });
  const [submitted, setSubmitted] = useState(false);

  const handleContactSubmit = (e) => {
    e.preventDefault();
    if (!contact.name.trim() || !contact.email.trim() || !contact.message.trim()) {
      return;
    }
    setSubmitted(true);
    setContact({ name: "", email: "", message: "" });
  };

  return (
    <div className="lp-page">
      {/* Top Navigation */}
      <header className="lp-header">
        <div className="lp-container lp-nav">
          <Link to="/" className="lp-brand">
            WorkPulse
          </Link>

          <nav className="lp-nav-links" aria-label="Landing sections">
            <a href="#preview">Preview</a>
            <a href="#features">Features</a>
            <a href="#how-it-works">How It Works</a>
            <a href="#pricing">Pricing</a>
            <a href="#faq">FAQ</a>
            <a href="#contact">Contact</a>
          </nav>

          <div className="lp-nav-actions">
            {isAuthenticated ? (
              <Link to="/app" className="lp-btn lp-btn-primary">
                Open Dashboard
              </Link>
            ) : (
              <>
                <Link to="/login" className="lp-btn lp-btn-ghost">
                  Log in
                </Link>
                <Link to="/register" className="lp-btn lp-btn-primary">
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        {/* 1. Hero Section */}
        <section className="lp-hero">
          <div className="lp-container lp-hero-grid">
            <div>
              <span className="lp-badge">Team Operations SaaS</span>
              <h1>Ship projects faster with calm, live team visibility.</h1>
              <p className="lp-lead">
                WorkPulse brings projects, Kanban tasks, team schedules, and AI-assisted
                summaries into one focused workspace—so nothing slips between standups.
              </p>
              <div className="lp-hero-cta">
                <Link
                  to={isAuthenticated ? "/app" : "/register"}
                  className="lp-btn lp-btn-primary lp-btn-lg"
                >
                  {isAuthenticated ? "Go to /app" : "Start Free Workspace"}
                </Link>
                <a href="#preview" className="lp-btn lp-btn-secondary lp-btn-lg">
                  Explore Preview
                </a>
              </div>
            </div>

            <div className="lp-hero-card" aria-hidden="true">
              <div className="lp-mock-top">
                <span className="lp-dot" />
                <span className="lp-dot" />
                <span className="lp-dot" />
                <span className="lp-mock-title">WorkPulse Live Overview</span>
              </div>
              <div className="lp-mock-stats">
                <div className="lp-stat">
                  <strong>12</strong>
                  <span>Active Projects</span>
                </div>
                <div className="lp-stat">
                  <strong>94%</strong>
                  <span>Sprint On-Track</span>
                </div>
                <div className="lp-stat">
                  <strong>8</strong>
                  <span>Online Members</span>
                </div>
              </div>
              <div className="lp-mock-rows">
                <div className="lp-mock-row">
                  <span>API Auth Hardening</span>
                  <span className="lp-pill lp-pill-ok">Done</span>
                </div>
                <div className="lp-mock-row">
                  <span>Public Landing & SEO</span>
                  <span className="lp-pill lp-pill-blue">In Progress</span>
                </div>
                <div className="lp-mock-row">
                  <span>Q1 Release Checklist</span>
                  <span className="lp-pill">Scheduled</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Product Preview */}
        <section id="preview" className="lp-section lp-section-muted">
          <div className="lp-container">
            <div className="lp-section-head">
              <span className="lp-eyebrow">Product Preview</span>
              <h2>One workspace for executive snapshots and daily boards</h2>
              <p>
                Switch seamlessly between high-level KPIs, project roadmaps, and Kanban
                columns without losing context.
              </p>
            </div>

            <div className="lp-preview-grid">
              <div className="lp-preview-panel">
                <h3>Dashboard Snapshot</h3>
                <p className="lp-muted">
                  Track totals, live work streams, recent projects, and real-time activity logs.
                </p>
                <div className="lp-bars">
                  <div style={{ width: "82%" }} />
                  <div style={{ width: "64%" }} />
                  <div style={{ width: "91%" }} />
                </div>
              </div>
              <div className="lp-preview-panel">
                <h3>Task Board</h3>
                <p className="lp-muted">
                  Filter by priority, enforce WIP limits, and move cards across stages.
                </p>
                <div className="lp-board-cols">
                  <div>
                    <strong>Todo</strong>
                    <span>4 items</span>
                  </div>
                  <div>
                    <strong>In Progress</strong>
                    <span>3 items</span>
                  </div>
                  <div>
                    <strong>Completed</strong>
                    <span>19 items</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Features */}
        <section id="features" className="lp-section">
          <div className="lp-container">
            <div className="lp-section-head">
              <span className="lp-eyebrow">Features</span>
              <h2>Everything your team needs to execute</h2>
              <p>
                Designed for clarity across engineering, product, and operations teams.
              </p>
            </div>

            <div className="lp-grid-3">
              {FEATURES.map((item) => (
                <article key={item.title} className="lp-card">
                  <h3>{item.title}</h3>
                  <p>{item.desc}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 4. How It Works */}
        <section id="how-it-works" className="lp-section lp-section-muted">
          <div className="lp-container">
            <div className="lp-section-head">
              <span className="lp-eyebrow">How It Works</span>
              <h2>Up and running in three steps</h2>
            </div>

            <div className="lp-grid-3">
              {STEPS.map((s) => (
                <div key={s.step} className="lp-card">
                  <span className="lp-step">{s.step}</span>
                  <h3>{s.title}</h3>
                  <p>{s.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 5. Pricing */}
        <section id="pricing" className="lp-section">
          <div className="lp-container">
            <div className="lp-section-head">
              <span className="lp-eyebrow">Pricing</span>
              <h2>Simple plans that grow with your team</h2>
            </div>

            <div className="lp-pricing-grid">
              {PLANS.map((plan) => (
                <div
                  key={plan.name}
                  className={`lp-card lp-price-card ${plan.featured ? "is-featured" : ""}`}
                >
                  <h3>{plan.name}</h3>
                  <div className="lp-price">
                    <span>{plan.price}</span>
                    <small>{plan.period}</small>
                  </div>
                  <p>{plan.desc}</p>
                  <ul>
                    {plan.items.map((pt) => (
                      <li key={pt}>{pt}</li>
                    ))}
                  </ul>
                  <Link
                    to={plan.featured ? "/register" : "/app"}
                    className={`lp-btn ${plan.featured ? "lp-btn-primary" : "lp-btn-secondary"}`}
                  >
                    {plan.cta}
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 6. FAQ */}
        <section id="faq" className="lp-section lp-section-muted">
          <div className="lp-container lp-narrow">
            <div className="lp-section-head">
              <span className="lp-eyebrow">FAQ</span>
              <h2>Common questions</h2>
            </div>

            <div className="lp-faq-list">
              {FAQS.map((item, idx) => {
                const active = openFaq === idx;
                return (
                  <div key={item.q} className="lp-faq-item">
                    <button
                      type="button"
                      className="lp-faq-q"
                      aria-expanded={active}
                      onClick={() => setOpenFaq(active ? -1 : idx)}
                    >
                      <span>{item.q}</span>
                      <span>{active ? "−" : "+"}</span>
                    </button>
                    {active && <p className="lp-faq-a">{item.a}</p>}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 7. Contact */}
        <section id="contact" className="lp-section">
          <div className="lp-container lp-narrow">
            <div className="lp-section-head">
              <span className="lp-eyebrow">Contact</span>
              <h2>Talk to the WorkPulse team</h2>
              <p>Questions about deployment, team onboarding, or custom plans?</p>
            </div>

            <form className="lp-form" onSubmit={handleContactSubmit}>
              <div className="lp-form-row">
                <input
                  type="text"
                  placeholder="Your name"
                  value={contact.name}
                  onChange={(e) => setContact({ ...contact, name: e.target.value })}
                  required
                />
                <input
                  type="email"
                  placeholder="Work email"
                  value={contact.email}
                  onChange={(e) => setContact({ ...contact, email: e.target.value })}
                  required
                />
              </div>
              <textarea
                rows={4}
                placeholder="How can we help?"
                value={contact.message}
                onChange={(e) => setContact({ ...contact, message: e.target.value })}
                required
              />
              <button type="submit" className="lp-btn lp-btn-primary">
                Send Message
              </button>
              {submitted && (
                <p className="lp-form-ok">
                  Thanks! Your message has been noted locally.
                </p>
              )}
            </form>
          </div>
        </section>
      </main>

      {/* 8. Footer */}
      <footer className="lp-footer">
        <div className="lp-container lp-footer-inner">
          <div>
            <strong>WorkPulse</strong>
            <p>Collaborative project &amp; workflow workspace.</p>
          </div>
          <div className="lp-footer-links">
            <a href="#features">Documentation</a>
            <Link to="/app">Privacy Policy</Link>
            <Link to="/app">Terms</Link>
            <a
              href="https://github.com/Motiursd/workpulse"
              target="_blank"
              rel="noreferrer"
            >
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
