import { useEffect, useRef, useState } from 'react';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const PDF_URL = '/documents/dossier-partenaires-kids-world-festival-2027.pdf';

function PartnerSlideViewer() {
  const canvasRef = useRef(null);
  const stageRef = useRef(null);
  const touchStartX = useRef(null);
  const [pdf, setPdf] = useState(null);
  const [pageCount, setPageCount] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [slideDirection, setSlideDirection] = useState('next');
  const [stageWidth, setStageWidth] = useState(0);
  const [loading, setLoading] = useState(true);
  const [rendering, setRendering] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    let disposed = false;
    const loadingTask = getDocument({ url: PDF_URL });

    loadingTask.promise.then((document) => {
      if (disposed) {
        document.destroy();
        return;
      }
      setPdf(document);
      setPageCount(document.numPages);
      setLoading(false);
    }).catch(() => {
      if (!disposed) {
        setError(true);
        setLoading(false);
      }
    });

    return () => {
      disposed = true;
      loadingTask.destroy();
    };
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return undefined;
    const observer = new ResizeObserver(([entry]) => setStageWidth(entry.contentRect.width));
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!pdf || !canvasRef.current || stageWidth < 1) return undefined;

    let cancelled = false;
    let renderTask;
    setRendering(true);

    pdf.getPage(pageNumber).then((page) => {
      if (cancelled) return;
      const baseViewport = page.getViewport({ scale: 1 });
      const outputScale = Math.min(window.devicePixelRatio || 1, 2);
      const cssScale = Math.min(
        (stageWidth - 8) / baseViewport.width,
        Math.min(window.innerHeight * 0.7, 720) / baseViewport.height,
        1.5
      );
      const viewport = page.getViewport({ scale: cssScale * outputScale });
      const canvas = canvasRef.current;
      const context = canvas.getContext('2d', { alpha: false });

      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      canvas.style.width = `${Math.ceil(baseViewport.width * cssScale)}px`;
      canvas.style.height = `${Math.ceil(baseViewport.height * cssScale)}px`;
      renderTask = page.render({ canvasContext: context, viewport });
      return renderTask.promise;
    }).then(() => {
      if (!cancelled) setRendering(false);
    }).catch((renderError) => {
      if (!cancelled && renderError?.name !== 'RenderingCancelledException') {
        setError(true);
        setRendering(false);
      }
    });

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdf, pageNumber, stageWidth]);

  const goToSlide = (nextPage) => {
    const target = Math.max(1, Math.min(pageCount, nextPage));
    if (target !== pageNumber) {
      setSlideDirection(target > pageNumber ? 'next' : 'previous');
      setPageNumber(target);
    }
  };

  return (
    <div className="partner-slide-viewer">
      <div
        className="partner-slide-viewer__stage"
        ref={stageRef}
        tabIndex={0}
        aria-label="Diapositive originale. Flèches du clavier ou balayage pour naviguer."
        onKeyDown={(event) => {
          if (event.key === 'ArrowRight') goToSlide(pageNumber + 1);
          if (event.key === 'ArrowLeft') goToSlide(pageNumber - 1);
        }}
        onPointerDown={(event) => { touchStartX.current = event.clientX; }}
        onPointerUp={(event) => {
          if (touchStartX.current === null) return;
          const distance = event.clientX - touchStartX.current;
          if (Math.abs(distance) > 45) goToSlide(pageNumber + (distance < 0 ? 1 : -1));
          touchStartX.current = null;
        }}
      >
        {loading && <p className="partner-slide-viewer__status">Chargement de la présentation…</p>}
        {error && (
          <p className="partner-slide-viewer__status partner-slide-viewer__status--error">
            L’aperçu n’a pas pu être affiché. Utilisez « Voir la présentation complète » pour ouvrir le PDF.
          </p>
        )}
        {!loading && !error && (
          <div className={`partner-slide-viewer__visual is-${slideDirection}`} key={pageNumber}>
            <canvas
              className={`partner-slide-viewer__canvas ${rendering ? 'is-rendering' : ''}`}
              ref={canvasRef}
              aria-label={`Diapositive ${pageNumber} sur ${pageCount}`}
              aria-busy={rendering}
            />
          </div>
        )}
      </div>
      <div className="partner-slide-viewer__controls">
        <button type="button" onClick={() => goToSlide(pageNumber - 1)} disabled={pageNumber <= 1} aria-label="Diapositive précédente">←</button>
        <div className="partner-slide-viewer__progress" aria-label={`Diapositive ${pageNumber} sur ${pageCount}`}>
          <span style={{ width: pageCount ? `${(pageNumber / pageCount) * 100}%` : '0%' }} />
        </div>
        <span className="partner-slide-viewer__count">{pageCount ? `${String(pageNumber).padStart(2, '0')} / ${String(pageCount).padStart(2, '0')}` : '— / —'}</span>
        <button type="button" onClick={() => goToSlide(pageNumber + 1)} disabled={!pageCount || pageNumber >= pageCount} aria-label="Diapositive suivante">→</button>
      </div>
      <p className="partner-slide-viewer__hint">Faites défiler les diapositives avec les flèches ou par balayage.</p>
    </div>
  );
}

export default PartnerSlideViewer;
