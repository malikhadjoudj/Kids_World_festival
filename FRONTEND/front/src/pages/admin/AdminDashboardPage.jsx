import { useEffect, useMemo, useState } from 'react';
import AdminSidebar from '../../components/admin/AdminSidebar';
import StatCard from '../../components/admin/StatCard';
import ExposantPreviewModal from '../../components/admin/ExposantPreviewModal';
import AssignStandModal from '../../components/admin/AssignStandModal';
import {
  assignStandToExposant,
  fetchExposants,
  fetchPacks,
  fetchStands,
  getAssetUrl,
  resetTestData,
} from '../../services/api';
import { getStatutLabel } from '../../constants/admin';
import { PACKS as FALLBACK_PACKS } from '../../constants/packs';
import './AdminDashboardPage.css';

const getPackIds = (exposant) => {
  if (Array.isArray(exposant.packIds)) return exposant.packIds;
  if (typeof exposant.selectedPackIds === 'string') {
    const selectedIds = exposant.selectedPackIds.split(',').map((id) => id.trim()).filter(Boolean);
    if (selectedIds.length > 0) return selectedIds;
  }
  return exposant.packId ? [exposant.packId] : [];
};

const getPackNames = (exposant, packs) => {
  return getPackIds(exposant)
    .map((id) => {
      if (exposant.pack?.id === id) return exposant.pack;
      return packs.find((pack) => pack.id === id) || { id, name: id };
    })
    .map((pack) => pack.name?.replace('PACK ', '') || pack.id)
    .join(' + ');
};

const hasReachedValidationStep = (exposant) => {
  return Boolean(
    exposant.hasUploadedDocuments ||
    exposant.documentParticipationNomPrenom ||
    exposant.documentParticipationEntreprise
  );
};

const enrichStandForDisplay = (stand, index) => {
  if (stand.zone) return stand;

  // Derive zone from ID prefix to match ZONES in mockStands.js
  let zone = 'option';
  if (stand.id?.startsWith('SP')) zone = 'sponsor';
  else if (stand.id?.startsWith('C')) zone = 'chapiteau';
  else if (stand.id?.startsWith('NU')) zone = 'option';

  return {
    ...stand,
    zone,
    angle: stand.angle ?? index * 30,
  };
};

const downloadPdf = async (url, fileName) => {
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const file = await response.blob();
    const objectUrl = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);
  } catch (error) {
    console.error('Téléchargement du document impossible :', error);
    window.open(url, '_blank', 'noopener,noreferrer');
  }
};

const readAdminData = async () => {
  const [exposantsData, packsData, standsData] = await Promise.all([
    fetchExposants(),
    fetchPacks(),
    fetchStands(),
  ]);

  return {
    exposants: exposantsData.filter(hasReachedValidationStep),
    packs: packsData.length ? packsData : FALLBACK_PACKS,
    stands: standsData.map(enrichStandForDisplay),
  };
};

function AdminDashboardPage() {
  const [exposants, setExposants] = useState([]);
  const [packs, setPacks] = useState(FALLBACK_PACKS);
  const [stands, setStands] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeFilter, setActiveFilter] = useState('all');
  const statusFilters = [
    { id: 'all', label: 'Tous' },
    { id: 'recu', label: 'Contrats reçus' },
    { id: 'en_attente', label: 'En attente' },
  ];
  const visiblePackFilters = (packs || []).filter((pack) => pack.id !== 'food');
  const [searchQuery, setSearchQuery] = useState('');
  const [previewExposant, setPreviewExposant] = useState(null);
  const [assignExposant, setAssignExposant] = useState(null);
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [isResetting, setIsResetting] = useState(false);
  const [resetError, setResetError] = useState('');

  const loadAdminData = async () => {
    setLoading(true);
    setError('');

    try {
      const data = await readAdminData();
      setExposants(data.exposants);
      setPacks(data.packs);
      setStands(data.stands);
    } catch (err) {
      console.error(err);
      setError(err.message || 'Impossible de charger les donnees admin.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;

    readAdminData()
      .then((data) => {
        if (cancelled) return;
        setExposants(data.exposants);
        setPacks(data.packs);
        setStands(data.stands);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error(err);
        setError(err.message || 'Impossible de charger les donnees admin.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const assignments = useMemo(() => {
    const map = {};
    exposants.forEach((e) => {
      if (e.standId) map[e.id] = e.standId;
    });
    return map;
  }, [exposants]);

  const filtered = useMemo(() => {
    let list = exposants;

    if (activeFilter !== 'all' && !statusFilters.some((filter) => filter.id === activeFilter)) {
      list = list.filter((e) => getPackIds(e).includes(activeFilter));
    } else if (activeFilter !== 'all') {
      list = list.filter((e) => e.statutContrat === activeFilter);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter((e) => {
        return (
          e.raisonSociale?.toLowerCase().includes(q) ||
          e.nomPrenom?.toLowerCase().includes(q) ||
          e.email?.toLowerCase().includes(q)
        );
      });
    }

    return list;
  }, [exposants, activeFilter, searchQuery]);

  const stats = useMemo(() => {
    const total = exposants.length;
    const contratsRecus = exposants.filter((e) => e.statutContrat === 'recu').length;
    const ca = exposants.reduce((sum, e) => sum + Number(e.totalTTC || 0), 0);
    const byPack = {};

    packs.forEach((pack) => {
      byPack[pack.id] = exposants.filter((e) => getPackIds(e).includes(pack.id)).length;
    });

    return { total, contratsRecus, ca, byPack };
  }, [exposants, packs]);

  const handleAssignStand = async (exposantId, standId) => {
    try {
      const updated = await assignStandToExposant(exposantId, standId);
      setExposants((prev) =>
        prev.map((e) => (e.id === exposantId ? { ...e, ...updated } : e))
      );
    } catch (err) {
      console.error(err);
      setError(err.message || "Impossible d'attribuer l'emplacement.");
    }
  };

  const handleRemoveStand = async (exposantId) => {
    await handleAssignStand(exposantId, null);
  };

  const handleResetTestData = async () => {
    if (resetConfirmText !== 'SUPPRIMER') return;

    setIsResetting(true);
    setResetError('');
    try {
      await resetTestData();
      setShowResetModal(false);
      setResetConfirmText('');
      await loadAdminData();
    } catch (err) {
      console.error(err);
      setResetError(err.message || 'Impossible de réinitialiser les données de test.');
    } finally {
      setIsResetting(false);
    }
  };

  const exportCSV = () => {
    const headers = ['Raison Sociale', 'Gerant', 'Tel', 'Email', 'Pack', 'Statut Contrat', 'Stand', 'Total TTC'];
    const rows = filtered.map((e) => {
      const statut = getStatutLabel(e.statutContrat);
      return [
        e.raisonSociale || '',
        e.nomPrenom || '',
        e.tel || '',
        e.email || '',
        getPackNames(e, packs),
        statut.label,
        e.standId || 'Non attribue',
        e.totalTTC || 0,
      ].join(';');
    });

    const csv = [headers.join(';'), ...rows].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'exposants_kids_world_festival.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const completionRate = stats.total ? Math.round((stats.contratsRecus / stats.total) * 100) : 0;

  return (
    <div className="admin-layout">
      <AdminSidebar />
      <main className="admin-main">
        <div className="admin-main__header">
          <h1>Tableau de bord</h1>
          <p>Gestion des exposants - KIDS WORLD FESTIVAL</p>
        </div>

        {error && (
          <div className="admin-alert">
            {error}
            <button onClick={loadAdminData}>
              Reessayer
            </button>
          </div>
        )}

        <div className="admin-stats">
          <StatCard
            icon="INS"
            label="Total inscrits"
            value={loading ? '...' : stats.total}
            color="var(--color-secondary)"
          />
          <StatCard
            icon="DOC"
            label="Contrats recus"
            value={loading ? '...' : `${stats.contratsRecus} / ${stats.total}`}
            sub={`${completionRate}% completes`}
            color="var(--color-success)"
          />
          <StatCard
            icon="DA"
            label="CA Previsionnel TTC"
            value={loading ? '...' : `${(stats.ca / 1000000).toFixed(1)}M DA`}
            sub={`${stats.ca.toLocaleString('fr-DZ')} DA`}
            color="var(--color-accent-dark)"
          />
          <StatCard
            icon="STD"
            label="Stands attribues"
            value={loading ? '...' : `${Object.keys(assignments).length} / ${stands.length}`}
            color="var(--color-primary)"
          />
        </div>

        <div className="admin-toolbar">
          <div className="admin-filters">
            {statusFilters.map((filter) => (
              <button
                key={filter.id}
                className={`admin-filter ${activeFilter === filter.id ? 'admin-filter--active' : ''}`}
                onClick={() => setActiveFilter(filter.id)}
              >
                {filter.label}
                <span className="admin-filter__count">
                  {filter.id === 'all'
                    ? exposants.length
                    : exposants.filter((e) => e.statutContrat === filter.id).length}
                </span>
              </button>
            ))}
            {visiblePackFilters.map((pack) => (
              <button
                key={pack.id}
                className={`admin-filter ${activeFilter === pack.id ? 'admin-filter--active' : ''}`}
                onClick={() => setActiveFilter(pack.id)}
              >
                {pack.icon} {pack.name?.replace('PACK ', '')}
                <span className="admin-filter__count">{stats.byPack[pack.id] || 0}</span>
              </button>
            ))}
          </div>

          <div className="admin-toolbar__right">
            <div className="admin-search">
              <span className="admin-search__icon">Rech.</span>
              <input
                type="text"
                placeholder="Rechercher par nom..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <button className="admin-export" onClick={exportCSV} disabled={loading}>
              Exporter CSV
            </button>
            <button
              className="admin-danger-btn"
              onClick={() => setShowResetModal(true)}
              disabled={loading}
            >
              Réinitialiser les données de test
            </button>
          </div>
        </div>

        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Raison Sociale</th>
                <th>Gerant</th>
                <th>Telephone</th>
                <th>Pack</th>
                <th>Surface</th>
                <th>Statut Contrat</th>
                <th>Emplacement</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((exposant, i) => {
                const packLabel = getPackNames(exposant, packs);
                const statut = getStatutLabel(exposant.statutContrat);

                return (
                  <tr key={exposant.id}>
                    <td className="admin-table__num">{i + 1}</td>
                    <td>
                      <div className="admin-table__company">
                        <strong>{exposant.raisonSociale}</strong>
                        <span>{exposant.activite}</span>
                        {(exposant.hasUploadedDocuments || exposant.documentTarificationSignedUrl || exposant.documentParticipationSignedUrl) && (
                          <div className="admin-table__documents">
                            {[
                              {
                                label: 'Tarification',
                                url: exposant.documentTarificationSignedUrl || getAssetUrl(exposant.documentTarificationSigneUrl),
                                fileName: `Bon_de_commande_${exposant.raisonSociale || 'exposant'}.pdf`,
                              },
                              {
                                label: 'Participation',
                                url: exposant.documentParticipationSignedUrl || getAssetUrl(exposant.documentParticipationSigneUrl),
                                fileName: `Conditions_participation_${exposant.raisonSociale || 'exposant'}.pdf`,
                              },
                            ].map((document) => (
                              <span className="admin-table__document" key={document.label}>
                                <span>{document.label}</span>
                                {document.url ? (
                                  <>
                                    <a href={document.url} target="_blank" rel="noreferrer">Voir</a>
                                    <button type="button" onClick={() => downloadPdf(document.url, document.fileName)}>Télécharger</button>
                                  </>
                                ) : (
                                  <span className="admin-table__document-missing">Lien indisponible</span>
                                )}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </td>
                    <td>{exposant.nomPrenom}</td>
                    <td>{exposant.tel}</td>
                    <td>
                      <span className="admin-table__pack-badge">
                        {packLabel}
                      </span>
                    </td>
                    <td>
                      {exposant.surface ? `${exposant.surface} m²` : '—'}
                    </td>
                    <td>
                      <span
                        className="admin-table__statut-btn admin-table__statut-btn--readonly"
                        style={{ color: statut.color, background: statut.bg }}
                      >
                        {statut.label}
                      </span>
                    </td>
                    <td>
                      {exposant.standId ? (
                        <span className="admin-table__stand">
                          Stand {exposant.standId}
                          <button
                            className="admin-table__stand-remove"
                            onClick={() => handleRemoveStand(exposant.id)}
                            title="Retirer l'emplacement"
                          >
                            x
                          </button>
                        </span>
                      ) : (
                        <button
                          className="admin-table__assign-btn"
                          onClick={() => setAssignExposant(exposant)}
                        >
                          + Attribuer
                        </button>
                      )}
                    </td>
                    <td>
                      <div className="admin-table__actions">
                        <button
                          className="admin-table__action"
                          onClick={() => setPreviewExposant(exposant)}
                          title={exposant.hasUploadedDocuments ? 'Voir les documents envoyes' : 'Dossier en attente de documents'}
                        >
                          Voir
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {!loading && filtered.length === 0 && (
            <div className="admin-table__empty">
              <span>--</span>
              <p>Aucun exposant trouve pour ce filtre.</p>
            </div>
          )}

          {loading && (
            <div className="admin-table__empty">
              <span>...</span>
              <p>Chargement des vrais dossiers...</p>
            </div>
          )}
        </div>

        {previewExposant && (
          <ExposantPreviewModal
            exposant={previewExposant}
            onClose={() => setPreviewExposant(null)}
          />
        )}

        {assignExposant && (
          <AssignStandModal
            exposant={assignExposant}
            stands={stands}
            assignments={assignments}
            onAssign={handleAssignStand}
            onClose={() => setAssignExposant(null)}
          />
        )}

        {showResetModal && (
          <div
            className="modal-overlay"
            onClick={() => {
              if (!isResetting) {
                setShowResetModal(false);
                setResetConfirmText('');
                setResetError('');
              }
            }}
          >
            <div className="modal-content" style={{ padding: '2rem', maxWidth: '440px' }} onClick={(e) => e.stopPropagation()}>
              <h2 style={{ marginTop: 0 }}>⚠️ Réinitialiser les données de test</h2>
              <p style={{ color: 'var(--color-text-muted)' }}>
                Cette action supprime <strong>définitivement</strong> tous les dossiers exposants
                actuels (données + PDF signés) et remet tous les stands à "disponible".
                Les packs et les stands eux-mêmes ne sont pas supprimés.
              </p>
              <p style={{ color: 'var(--color-text-muted)' }}>
                Cette action est <strong>irréversible</strong>. Pour confirmer, tape{' '}
                <strong>SUPPRIMER</strong> ci-dessous :
              </p>
              <input
                type="text"
                value={resetConfirmText}
                onChange={(e) => setResetConfirmText(e.target.value)}
                placeholder="SUPPRIMER"
                className="doc-field-input"
                style={{ width: '100%', marginBottom: '1rem' }}
                disabled={isResetting}
              />
              {resetError && (
                <p style={{ color: 'var(--color-danger)', marginBottom: '1rem' }}>{resetError}</p>
              )}
              <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
                <button
                  className="admin-export"
                  onClick={() => {
                    setShowResetModal(false);
                    setResetConfirmText('');
                    setResetError('');
                  }}
                  disabled={isResetting}
                >
                  Annuler
                </button>
                <button
                  className="admin-danger-btn"
                  onClick={handleResetTestData}
                  disabled={resetConfirmText !== 'SUPPRIMER' || isResetting}
                >
                  {isResetting ? 'Suppression...' : 'Confirmer la suppression'}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default AdminDashboardPage;
