import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import './FestivalIntroSections.css';

const COUNTRIES = [
  { key: 'algeria', nodeX: 165, nodeY: 74 },
  { key: 'italy', nodeX: 450, nodeY: 32 },
  { key: 'turkey', nodeX: 735, nodeY: 70 },
];

function CountryFlag({ country }) {
  if (country === 'italy') {
    return (
      <svg className="festival-intro__flag" viewBox="0 0 90 60" role="img" aria-hidden="true">
        <rect width="30" height="60" fill="#009246" />
        <rect x="30" width="30" height="60" fill="#fff" />
        <rect x="60" width="30" height="60" fill="#ce2b37" />
      </svg>
    );
  }

  if (country === 'turkey') {
    return (
      <svg className="festival-intro__flag" viewBox="0 0 90 60" role="img" aria-hidden="true">
        <rect width="90" height="60" fill="#E30A17" />
        <circle cx="30" cy="30" r="15" fill="#fff" />
        <circle cx="33.75" cy="30" r="12" fill="#E30A17" />
        <polygon
          points="46.25,30 51.43,28.32 51.43,22.87 54.64,27.28 59.82,25.59 56.61,30 59.82,34.41 54.64,32.72 51.43,37.13 51.43,31.68"
          fill="#fff"
        />
      </svg>
    );
  }

  return (
    <svg className="festival-intro__flag" viewBox="0 0 90 60" role="img" aria-hidden="true">
      <rect width="45" height="60" rx="3 0 0 3" fill="#006233" />
      <rect x="45" width="45" height="60" rx="0 3 3 0" fill="#fff" />
      <circle cx="40" cy="30" r="23" fill="#d21034" />
      <circle cx="49" cy="30" r="18" fill="#fff" />
      <path
        d="M53 20.5 55.8 27l7 .5-5.4 4.5 1.8 6.8-6.2-3.7-6.1 3.7 1.7-6.8-5.3-4.5 7-.5z"
        fill="#d21034"
        transform="rotate(18 53 30)"
      />
    </svg>
  );
}

function PlaneMark() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <path
        d="m6 24 34-15-9 33-8-12-10 7 2-12L6 24Zm9 1 9 3 7 10 5-25-21 12Z"
        fill="currentColor"
      />
    </svg>
  );
}

function CompassMark() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <circle
        cx="32"
        cy="32"
        r="27"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeDasharray="3 4"
      />
      <path d="m41 20-6 15-15 9 6-15 15-9Z" fill="currentColor" />
      <circle cx="32" cy="32" r="3" fill="#fff" />
    </svg>
  );
}

function GlobeSketch() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="22" fill="none" stroke="currentColor" strokeWidth="2" />
      <ellipse cx="32" cy="32" rx="10" ry="22" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M10 32h44M14 21h36M14 43h36" fill="none" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function FestivalIntroSections() {
  const { t } = useTranslation();
  const [hoveredCountry, setHoveredCountry] = useState('italy');

  const programTeasers = t('festivalIntro.programTeasers', { returnObjects: true }) || [];
  const activeNode =
    COUNTRIES.find((c) => c.key === hoveredCountry) || COUNTRIES[1];

  return (
    <div className="festival-intro">
      {/* ===================================================
          SECTION 1 : DÉCOUVREZ LE KIDS WORLD FESTIVAL
          =================================================== */}
      <section className="festival-intro__about scroll-stage" id="decouvrir">
        <div className="festival-intro__about-decor" aria-hidden="true">
          <span className="festival-intro__orb festival-intro__orb--warm" />
          <span className="festival-intro__orb festival-intro__orb--sky" />
          <span className="festival-intro__decor-globe">
            <GlobeSketch />
          </span>
          <span className="festival-intro__decor-plane">
            <PlaneMark />
          </span>
          <span className="festival-intro__decor-stamp">
            <CompassMark />
          </span>
          <span className="festival-intro__decor-sparkle festival-intro__decor-sparkle--1">✦</span>
          <span className="festival-intro__decor-sparkle festival-intro__decor-sparkle--2">✦</span>
        </div>

        <div className="container festival-intro__about-inner scroll-stage__inner">
          <div className="festival-intro__eyebrow" aria-hidden="true">
            <span>✦</span>
            <PlaneMark />
            <span>✦</span>
          </div>
          <span className="section-badge">{t('festivalIntro.aboutBadge')}</span>
          <h2 className="section-title">{t('festivalIntro.aboutTitle')}</h2>
          <p className="festival-intro__description">
            {t('festivalIntro.aboutDescription')}
          </p>
        </div>
      </section>

      {/* ===================================================
          SECTION 2 : UN VOYAGE AUTOUR DU MONDE
          =================================================== */}
      <section className="festival-intro__countries scroll-stage" id="voyage">
        <div className="container scroll-stage__inner">
          <div className="section-header">
            <span className="section-badge">{t('festivalIntro.countriesBadge')}</span>
            <h2 className="section-title">{t('festivalIntro.countriesTitle')}</h2>
          </div>

          <div className="festival-intro__route" aria-hidden="true">
            <svg viewBox="0 0 900 105" preserveAspectRatio="none">
              <path
                d="M165 74 Q 308 10 450 32 T 735 70"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeDasharray="7 7"
              />
              {COUNTRIES.map((c) => (
                <circle
                  key={c.key}
                  cx={c.nodeX}
                  cy={c.nodeY}
                  r={hoveredCountry === c.key ? 7 : 4.5}
                  className={`festival-intro__route-node ${
                    hoveredCountry === c.key ? 'is-active' : ''
                  }`}
                />
              ))}
            </svg>
            <div
              className="festival-intro__route-plane"
              style={{
                left: `${(activeNode.nodeX / 900) * 100}%`,
                top: `${(activeNode.nodeY / 105) * 100}%`,
              }}
            >
              <PlaneMark />
            </div>
          </div>

          <div className="festival-intro__country-grid">
            {COUNTRIES.map(({ key }) => (
              <article
                className={`festival-intro__country-card festival-intro__country-card--${key} ${
                  hoveredCountry === key ? 'is-highlighted' : ''
                }`}
                key={key}
                tabIndex={0}
                onMouseEnter={() => setHoveredCountry(key)}
                onFocus={() => setHoveredCountry(key)}
                onClick={() => setHoveredCountry(key)}
              >
                <span
                  className="festival-intro__country-flag"
                  role="img"
                  aria-label={t(`festivalIntro.countries.${key}`)}
                >
                  <CountryFlag country={key} />
                </span>
                <h3>{t(`festivalIntro.countries.${key}`)}</h3>
                <span className="festival-intro__country-sparkle" aria-hidden="true">
                  ✦
                </span>
              </article>
            ))}
          </div>

          <div className="festival-intro__luggage" aria-hidden="true">
            <span />
            <span />
          </div>
        </div>
      </section>

      {/* ===================================================
          SECTION 3 : AU PROGRAMME
          =================================================== */}
      <section className="festival-intro__program scroll-stage" id="programme">
        <div className="container section-header scroll-stage__inner">
          <span className="section-badge">{t('festivalIntro.programBadge')}</span>
          <h2 className="section-title">{t('festivalIntro.programTitle')}</h2>
          <p className="section-subtitle">{t('festivalIntro.programSubtitle')}</p>

          {programTeasers.length > 0 && (
            <div className="festival-intro__program-teasers">
              {programTeasers.map((teaser, index) => (
                <span
                  key={index}
                  className="festival-intro__teaser-pill"
                  style={{ '--pill-delay': `${index * 80}ms` }}
                >
                  <span className="festival-intro__teaser-dot" aria-hidden="true" />
                  {teaser}
                </span>
              ))}
            </div>
          )}

          <span className="festival-intro__program-route" aria-hidden="true">
            <PlaneMark />
          </span>
        </div>
      </section>
    </div>
  );
}

export default FestivalIntroSections;
