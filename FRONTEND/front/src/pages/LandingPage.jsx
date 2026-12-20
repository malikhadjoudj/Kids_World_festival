import { useEffect } from 'react';
import Navbar from '../components/common/Navbar';
import Footer from '../components/common/Footer';
import HeroSection from '../components/landing/HeroSection';
import FestivalIntroSections from '../components/landing/FestivalIntroSections';
import EventLocationSection from '../components/landing/EventLocationSection';
import PacksSection from '../components/landing/PacksSection';
import HowItWorks from '../components/landing/HowItWorks';
import EventHighlights from '../components/landing/EventHighlights';
import PartnerPresentation from '../components/landing/PartnerPresentation';
import CTASection from '../components/landing/CTASection';

function LandingPage() {
  // Scroll-driven 3D stage transitions & staggered section reveals
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const revealTargets = document.querySelectorAll(
      '.fade-in-section, .reveal-on-scroll'
    );
    const stages = document.querySelectorAll('.scroll-stage');

    if (prefersReduced) {
      revealTargets.forEach((el) => el.classList.add('is-visible'));
      stages.forEach((el) => {
        el.style.setProperty('--enter-p', '0');
        el.style.setProperty('--stage-p', '0');
      });
      return undefined;
    }

    // 1. Staggered intersection reveal for section cards & headlines
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -36px 0px' }
    );

    revealTargets.forEach((section) => observer.observe(section));

    // 2. Continuous 60fps 3D scroll-stage progress (--enter-p & --stage-p)
    let rafId = 0;

    const updateStages = () => {
      rafId = 0;
      const vh = window.innerHeight || 1;

      stages.forEach((stage) => {
        const rect = stage.getBoundingClientRect();

        // --enter-p: 1 when entering bottom of viewport, 0 once comfortably visible
        const rawEnter = (rect.top - vh * 0.58) / (vh * 0.42);
        const enterP = Math.max(0, Math.min(1, rawEnter));
        stage.style.setProperty('--enter-p', enterP.toFixed(4));

        // --stage-p: -1 (below) -> 0 (centered) -> +1 (above) for continuous parallax
        const centerOffset = rect.top + rect.height * 0.5 - vh * 0.5;
        const norm = Math.max(-1, Math.min(1, centerOffset / (vh * 0.85)));
        stage.style.setProperty('--stage-p', norm.toFixed(4));
      });
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateStages);
      }
    };

    updateStages();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

    return () => {
      observer.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  return (
    <>
      <Navbar />
      <main className="app__main">
        <div className="scroll-stage scroll-stage--hero">
          <HeroSection />
        </div>
        <FestivalIntroSections />
        <div className="fade-in-section scroll-stage">
          <EventLocationSection />
        </div>
        <div className="fade-in-section scroll-stage">
          <PacksSection />
        </div>
        <div className="fade-in-section scroll-stage">
          <HowItWorks />
        </div>
        <div className="fade-in-section scroll-stage">
          <EventHighlights />
        </div>
        <div className="fade-in-section scroll-stage">
          <PartnerPresentation />
        </div>
        <div className="fade-in-section scroll-stage">
          <CTASection />
        </div>
      </main>
      <Footer />
    </>
  );
}

export default LandingPage;
