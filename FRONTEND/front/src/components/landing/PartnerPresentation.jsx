import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import './PartnerPresentation.css';

const PartnerSlideViewer = lazy(() => import('./PartnerSlideViewer'));

function PartnerPresentation() {
  const sectionRef = useRef(null);
  const [viewerReady, setViewerReady] = useState(false);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return undefined;
    if (!('IntersectionObserver' in window)) {
      setViewerReady(true);
      return undefined;
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setViewerReady(true);
        observer.disconnect();
      }
    }, { rootMargin: '220px 0px' });
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      className="partner-presentation"
      id="presentation"
      ref={sectionRef}
      aria-labelledby="partner-presentation-title"
    >
      <div className="container">
        <header className="partner-presentation__header">
          <div>
            <span className="partner-presentation__eyebrow">Kids World Festival · Back to School 2027</span>
            <h2 id="partner-presentation-title">La présentation de l’événement</h2>
            <p>Parcourez les diapositives originales directement sur le site.</p>
          </div>
          <a
            className="partner-presentation__open-pdf"
            href="/documents/dossier-partenaires-kids-world-festival-2027.pdf"
            target="_blank"
            rel="noopener noreferrer"
          >
            Voir la présentation complète <span aria-hidden="true">↗</span>
          </a>
        </header>

        {viewerReady ? (
          <Suspense fallback={<p className="partner-presentation__loading">Préparation des diapositives…</p>}>
            <PartnerSlideViewer />
          </Suspense>
        ) : (
          <p className="partner-presentation__loading">La présentation apparaîtra ici.</p>
        )}
      </div>
    </section>
  );
}

export default PartnerPresentation;
