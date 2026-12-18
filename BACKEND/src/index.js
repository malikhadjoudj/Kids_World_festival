require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { PrismaClient } = require('@prisma/client');
const supabase = require('./supabase');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { sendAdminNotification, sendNewVisitorNotification } = require('./mailer');
const { login, requireAdmin } = require('./auth');
const app = express();
const prisma = new PrismaClient();
const port = process.env.PORT || 3000;
const DOCUMENTS_BUCKET = process.env.SUPABASE_BUCKET || 'signed-documents';
console.info(`Stockage des documents Supabase : bucket "${DOCUMENTS_BUCKET}"`);

const normalizePackIds = (value, fallbackPackId) => {
  const rawIds = Array.isArray(value)
    ? value.flatMap((id) => String(id).split(','))
    : typeof value === 'string'
      ? value.split(',')
      : [];

  const ids = rawIds.map((id) => id.trim()).filter(Boolean);
  if (ids.length === 0 && fallbackPackId) ids.push(fallbackPackId);

  return [...new Set(ids)].join(',');
};

const hasValue = (value) => value !== undefined && value !== null && String(value).trim() !== '';

const validateExposantData = (data, { requireAll = false } = {}) => {
  const errors = {};
  const requiredFields = ['nomPrenom', 'fonction', 'raisonSociale', 'adresse', 'tel', 'contact', 'email', 'rc', 'nif', 'art', 'nis', 'activite'];

  for (const field of requiredFields) {
    const value = data[field];
    if (requireAll && !hasValue(value)) {
      errors[field] = 'Ce champ est obligatoire.';
      continue;
    }

    if (!hasValue(value)) continue;

    const trimmed = String(value).trim();

    switch (field) {
      case 'email':
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
          errors[field] = 'Veuillez saisir une adresse e-mail valide.';
        }
        break;
      case 'tel':
        if (!/^\d{10}$/.test(trimmed)) {
          errors[field] = 'Le téléphone doit contenir exactement 10 chiffres.';
        }
        break;
      case 'rc':
        if (trimmed.length < 16) {
          errors[field] = `Il manque ${16 - trimmed.length} caractère(s).`;
        } else if (trimmed.length > 16) {
          errors[field] = 'Le RC doit contenir exactement 16 caractères.';
        }
        break;
      case 'nif':
        if (!/^\d{20}$/.test(trimmed)) {
          errors[field] = 'Le NIF doit contenir exactement 20 chiffres.';
        }
        break;
      case 'art':
        if (!/^\d{11}$/.test(trimmed)) {
          errors[field] = 'L’ART doit contenir exactement 11 chiffres.';
        }
        break;
      case 'nis':
        if (!/^\d{15}$/.test(trimmed)) {
          errors[field] = 'Le NIS doit contenir exactement 15 chiffres.';
        }
        break;
      default:
        break;
    }
  }

  return errors;
};

app.use(cors());
app.use(express.json());

// ─── ADMIN LOGIN ──────────────────────────────────────────
 
app.post('/api/admin/login', (req, res) => {
  const { username, password } = req.body || {};
  try {
    const token = login(username, password);
    if (!token) {
      return res.status(401).json({ error: 'Identifiants incorrects.' });
    }
    res.json({ token });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message || 'Erreur serveur.' });
  }
});
// ─── Static uploads ─────────────────────────────────────────
// RAILWAY_VOLUME_MOUNT_PATH is set automatically by Railway once a Volume
// is attached to this service. UPLOADS_DIR is a manual override if needed.
// Without either, it falls back to the local folder — same as before,
// nothing changes for local dev.

const storage = multer.memoryStorage();
const MAX_PDF_SIZE_BYTES = 50 * 1024 * 1024;

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_PDF_SIZE_BYTES, // 50 Mo maximum par PDF
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error('Seuls les fichiers PDF sont acceptés.'));
    }
  },
});

const parseDocumentUpload = (req, res, next) => {
  upload.fields([
    { name: 'documentTarification', maxCount: 1 },
    { name: 'documentParticipation', maxCount: 1 },
  ])(req, res, (error) => {
    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'Chaque fichier PDF doit faire 50 Mo maximum.' });
    }
    if (error) {
      return res.status(400).json({ error: error.message || 'Les fichiers PDF sont invalides.' });
    }
    next();
  });
};


// ─── PACKS ────────────────────────────────────────────────

app.get('/api/packs', async (req, res) => {
  try {
    const packs = await prisma.pack.findMany();
    res.json(packs);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Impossible de récupérer les packs.' });
  }
});

// ─── STANDS ───────────────────────────────────────────────

app.get('/api/stands',requireAdmin, async (req, res) => {
  try {
    const stands = await prisma.stand.findMany();
    res.json(
      stands.sort((a, b) =>
        a.id.localeCompare(b.id, undefined, { numeric: true, sensitivity: 'base' })
      )
    );
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Impossible de récupérer les stands.' });
  }
});

app.patch('/api/stands/:id',requireAdmin, async (req, res) => {
  const { id } = req.params;
  const { x, y, surface, status, packCompatible } = req.body;
  const data = {};

  if (x !== undefined) {
    const parsedX = Number(x);
    if (!Number.isFinite(parsedX)) {
      return res.status(400).json({ error: 'Position X invalide.' });
    }
    data.x = parsedX;
  }

  if (y !== undefined) {
    const parsedY = Number(y);
    if (!Number.isFinite(parsedY)) {
      return res.status(400).json({ error: 'Position Y invalide.' });
    }
    data.y = parsedY;
  }

  if (surface !== undefined) {
    const parsedSurface = Number(surface);
    if (!Number.isFinite(parsedSurface) || parsedSurface <= 0) {
      return res.status(400).json({ error: 'Surface invalide.' });
    }
    data.surface = parsedSurface;
  }

  if (status !== undefined) data.status = status;
  if (packCompatible !== undefined) data.packCompatible = packCompatible;

  try {
    const stand = await prisma.stand.update({ where: { id }, data });
    res.json(stand);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Impossible de modifier le stand.' });
  }
});

// POST create stand
app.post('/api/stands', requireAdmin, async (req, res) => {
  const { id, surface, x, y, packCompatible } = req.body;
  if (!id) return res.status(400).json({ error: 'ID du stand obligatoire.' });
  const surfaceVal = Number(surface) || 12;
  const xVal = Number(x) || 100;
  const yVal = Number(y) || 100;

  try {
    const existing = await prisma.stand.findUnique({ where: { id } });
    if (existing) return res.status(400).json({ error: 'Ce stand existe déjà.' });

    const stand = await prisma.stand.create({
      data: {
        id,
        surface: surfaceVal,
        x: xVal,
        y: yVal,
        packCompatible: packCompatible || 'all'
      }
    });
    res.json(stand);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Impossible de créer le stand.' });
  }
});

// DELETE stand
app.delete('/api/stands/:id', requireAdmin, async (req, res) => {
  const { id } = req.params;
  try {
    const exposant = await prisma.exposant.findFirst({ where: { standId: id } });
    if (exposant) {
      await prisma.exposant.update({
        where: { id: exposant.id },
        data: { standId: null }
      });
    }

    await prisma.stand.delete({ where: { id } });
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Impossible de supprimer le stand.' });
  }
});

// ─── EXPOSANTS ────────────────────────────────────────────

// GET all exposants

// GET all exposants — réservé à l'administration
app.get('/api/exposants', requireAdmin, async (req, res) => {
  try {
    const bucket = DOCUMENTS_BUCKET;

    const exposants = await prisma.exposant.findMany({
      include: { pack: true, stand: true },
      orderBy: { createdAt: 'desc' }
    });

    const exposantsAvecDocuments = await Promise.all(
      exposants.map(async (exposant) => {
        const {
          documentTarificationSigneUrl,
          documentParticipationSigneUrl,
          ...autresDonnees
        } = exposant;

        const canSignTarification =
          Boolean(documentTarificationSigneUrl) &&
          !documentTarificationSigneUrl.startsWith('/uploads/');
        const canSignParticipation =
          Boolean(documentParticipationSigneUrl) &&
          !documentParticipationSigneUrl.startsWith('/uploads/');

        const [tarification, participation] = await Promise.all([
          canSignTarification && bucket
            ? supabase.storage.from(bucket).createSignedUrl(
                documentTarificationSigneUrl,
                600
              )
            : Promise.resolve({ data: null, error: null }),

          canSignParticipation && bucket
            ? supabase.storage.from(bucket).createSignedUrl(
                documentParticipationSigneUrl,
                600
              )
            : Promise.resolve({ data: null, error: null })
        ]);

        if (tarification.error) {
          console.warn('Signed URL tarification indisponible :', tarification.error.message);
        }
        if (participation.error) {
          console.warn('Signed URL participation indisponible :', participation.error.message);
        }

        return {
          ...autresDonnees,
          documentTarificationSigneUrl: canSignTarification ? undefined : documentTarificationSigneUrl,
          documentParticipationSigneUrl: canSignParticipation ? undefined : documentParticipationSigneUrl,
          documentTarificationSignedUrl: tarification.data?.signedUrl || null,
          documentParticipationSignedUrl: participation.data?.signedUrl || null
        };
      })
    );

    res.json(exposantsAvecDocuments);
  } catch (error) {
    console.error('Erreur récupération exposants :', error);
    res.status(500).json({
      error: 'Impossible de récupérer les exposants.'
    });
  }
});

// DELETE all exposants — one-time "reset test data" wipe before launch.
// Requires an explicit confirmation string in the body to avoid accidents.
// Deletes every Exposant row, resets every Stand back to "disponible",
// and empties the uploads folder (signed PDFs) on disk.
app.delete('/api/exposants', requireAdmin, async (req, res) => {
  if (req.body?.confirm !== 'SUPPRIMER') {
    return res.status(400).json({ error: 'Confirmation manquante ou incorrecte.' });
  }

  try {
    const { count: deletedExposants } = await prisma.exposant.deleteMany({});
    const { count: resetStands } = await prisma.stand.updateMany({
      data: { status: 'disponible' },
    });

  

    res.json({ success: true, deletedExposants, resetStands });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Impossible de réinitialiser les données de test.' });
  }
});

// GET single exposant
app.get('/api/exposants/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const exposant = await prisma.exposant.findUnique({
      where: { id },
      include: { pack: true, stand: true }
    });
    if (!exposant) return res.status(404).json({ error: 'Exposant introuvable.' });

const {
  documentTarificationSigneUrl,
  documentParticipationSigneUrl,
  ...donneesPubliques
} = exposant;

res.json(donneesPubliques);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Impossible de récupérer l\'exposant.' });
  }
});

// POST create exposant (soumission du bon de commande)
app.post('/api/exposants', async (req, res) => {
  try {
    const data = req.body;
    const validationErrors = validateExposantData(data, { requireAll: true });

    if (Object.keys(validationErrors).length > 0) {
      return res.status(400).json({ error: 'Données invalides.', details: validationErrors });
    }
    
    // Fetch the pack to get its price
    const pack = await prisma.pack.findUnique({
      where: { id: data.packId }
    });

    if (!pack) {
      return res.status(400).json({ error: 'Pack invalide.' });
    }

    // Logic for calculating the price
    let packPrice = pack.price;
    const DROITS_INTERVENTION = 15000;
    
    // If the pack is 'espace-nu', the price might depend on surface. 
    // Currently the DB sets price = 0 for espace-nu (based on mock data). If it's 12000 DA / m2:
    if (pack.id === 'espace-nu' && data.surface) {
      packPrice = parseInt(data.surface) * 12000;
    }
    // PACK DISCOVER & FUN / PACK SELL & WIN : prix par palier de surface (16m² ou 24m²).
    if ((pack.id === 'discover-fun' || pack.id === 'sell-win') && data.surface) {
      const sqMeters = parseInt(data.surface);
      packPrice = sqMeters === 24 ? 380000 : 220000;
    }
    const fallbackTotalHT = packPrice + DROITS_INTERVENTION;
    const fallbackTva = fallbackTotalHT * 0.19;
    const fallbackTotalTTC = fallbackTotalHT + fallbackTva;

    const submittedTotalHT = Number.parseFloat(data.totalHT);
    const submittedTva = Number.parseFloat(data.tva);
    const submittedTotalTTC = Number.parseFloat(data.totalTTC);
    const totalHT = Number.isFinite(submittedTotalHT) ? submittedTotalHT : fallbackTotalHT;
    const tva = Number.isFinite(submittedTva) ? submittedTva : fallbackTva;
    const totalTTC = Number.isFinite(submittedTotalTTC) ? submittedTotalTTC : fallbackTotalTTC;
    const selectedPackIds = normalizePackIds(data.selectedPackIds || data.packIds, data.packId);

    const exposant = await prisma.exposant.create({
      data: {
        nomPrenom: data.nomPrenom,
        fonction: data.fonction,
        raisonSociale: data.raisonSociale,
        adresse: data.adresse,
        tel: data.tel,
        contact: data.contact,
        email: data.email,
        rc: data.rc,
        nif: data.nif,
        art: data.art,
        nis: data.nis,
        activite: data.activite,
        packId: data.packId,
        selectedPackIds,
        surface: data.surface ? parseInt(data.surface) : null,
        packSurfaces: data.packSurfaces || null,
        totalHT: totalHT,
        tva: tva,
        totalTTC: totalTTC,
      },
    });
    sendAdminNotification(exposant, 'inscription');
    res.status(201).json(exposant);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Impossible de créer l\'exposant.' });
  }
});

// PATCH update exposant (save document steps)
app.patch('/api/exposants/:id', async (req, res) => {
  const { id } = req.params;
  const data = req.body;

  try {
    const validationErrors = validateExposantData(data, { requireAll: false });

    if (Object.keys(validationErrors).length > 0) {
      return res.status(400).json({ error: 'Données invalides.', details: validationErrors });
    }

    const exposant = await prisma.exposant.update({
      where: { id },
      data: {
        nomPrenom: data.nomPrenom,
        fonction: data.fonction,
        raisonSociale: data.raisonSociale,
        adresse: data.adresse,
        tel: data.tel,
        contact: data.contact,
        email: data.email,
        rc: data.rc,
        nif: data.nif,
        art: data.art,
        nis: data.nis,
        activite: data.activite,
        packId: data.packId,
        selectedPackIds:
          data.selectedPackIds !== undefined || data.packIds !== undefined
            ? normalizePackIds(data.selectedPackIds || data.packIds, data.packId)
            : undefined,
        surface: data.surface !== undefined && data.surface !== null ? parseInt(data.surface) : undefined,
        packSurfaces: data.packSurfaces !== undefined ? data.packSurfaces : undefined,
        totalHT: data.totalHT !== undefined ? parseFloat(data.totalHT) : undefined,
        tva: data.tva !== undefined ? parseFloat(data.tva) : undefined,
        totalTTC: data.totalTTC !== undefined ? parseFloat(data.totalTTC) : undefined,
        documentTarificationNomPrenom: data.documentTarificationNomPrenom,
        documentTarificationFonction: data.documentTarificationFonction,
        documentTarificationRaisonSociale: data.documentTarificationRaisonSociale,
        documentTarificationAdresse: data.documentTarificationAdresse,
        documentTarificationTel: data.documentTarificationTel,
        documentTarificationContact: data.documentTarificationContact,
        documentTarificationEmail: data.documentTarificationEmail,
        documentTarificationRc: data.documentTarificationRc,
        documentTarificationNif: data.documentTarificationNif,
        documentTarificationArt: data.documentTarificationArt,
        documentTarificationNis: data.documentTarificationNis,
        documentTarificationActivite: data.documentTarificationActivite,
        documentParticipationNomPrenom: data.documentParticipationNomPrenom,
        documentParticipationEntreprise: data.documentParticipationEntreprise,
      }
    });
    res.json(exposant);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Impossible de mettre à jour l\'exposant.' });
  }
});

// PATCH update statut contrat (admin)
app.patch('/api/exposants/:id/statut', requireAdmin, async (req, res) => {
  const { id } = req.params;
  const { statutContrat } = req.body;
  try {
    const exposant = await prisma.exposant.update({
      where: { id },
      data: { statutContrat }
    });
    res.json(exposant);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Impossible de modifier le statut.' });
  }
});

// PATCH assign stand (admin)
app.patch('/api/exposants/:id/stand', requireAdmin, async (req, res) => {
  const { id } = req.params;
  const { standId } = req.body;
  try {
    const updated = await prisma.$transaction(async (tx) => {
      const currentExposant = await tx.exposant.findUnique({
        where: { id },
        select: { id: true, standId: true }
      });

      if (!currentExposant) {
        const error = new Error('Exposant introuvable.');
        error.statusCode = 404;
        throw error;
      }

      if (standId) {
        const stand = await tx.stand.findUnique({ where: { id: standId } });
        if (!stand) {
          const error = new Error('Stand introuvable.');
          error.statusCode = 404;
          throw error;
        }

        if (stand.status === 'bloque') {
          const error = new Error('Ce stand est bloque.');
          error.statusCode = 409;
          throw error;
        }

        const alreadyAssigned = await tx.exposant.findFirst({
          where: {
            standId,
            NOT: { id }
          }
        });

        if (alreadyAssigned) {
          const error = new Error('Ce stand est deja attribue.');
          error.statusCode = 409;
          throw error;
        }
      }

      const exposant = await tx.exposant.update({
        where: { id },
        data: { standId: standId || null },
        include: { pack: true, stand: true }
      });

      if (currentExposant.standId && currentExposant.standId !== standId) {
        const remainingAssignments = await tx.exposant.count({
          where: { standId: currentExposant.standId }
        });
        if (remainingAssignments === 0) {
          await tx.stand.update({
            where: { id: currentExposant.standId },
            data: { status: 'disponible' }
          });
        }
      }

      if (standId) {
        await tx.stand.update({
          where: { id: standId },
          data: { status: 'reserve' }
        });
      }

      return exposant;
    });

    res.json(updated);
  } catch (error) {
    console.error(error);
    res.status(error.statusCode || 500).json({ error: error.message || 'Impossible d\'assigner le stand.' });
  }
});

// ─── UPLOAD DOCUMENT SIGNÉ ────────────────────────────────


app.post(
  '/api/exposants/:id/documents',
  parseDocumentUpload,
  async (req, res) => {
    const { id } = req.params;
    const files = req.files || {};

    const tarificationFile = files.documentTarification?.[0];
    const participationFile = files.documentParticipation?.[0];

    if (!tarificationFile || !participationFile) {
      return res.status(400).json({
        error: 'Les deux documents (tarification et participation) sont requis.'
      });
    }

    const bucket = DOCUMENTS_BUCKET;
    const uploadedPaths = [];

    try {
      const existingExposant = await prisma.exposant.findUnique({
        where: { id }
      });

      if (!existingExposant) {
        return res.status(404).json({ error: 'Exposant introuvable.' });
      }

      const timestamp = Date.now();

      const documentTarificationPath =
        `${id}/documentTarification_${timestamp}.pdf`;

      const documentParticipationPath =
        `${id}/documentParticipation_${timestamp}.pdf`;

      const { error: tarificationError } = await supabase.storage
        .from(bucket)
        .upload(documentTarificationPath, tarificationFile.buffer, {
          contentType: 'application/pdf',
          upsert: false
        });

      if (tarificationError) throw tarificationError;

      uploadedPaths.push(documentTarificationPath);

      const { error: participationError } = await supabase.storage
        .from(bucket)
        .upload(documentParticipationPath, participationFile.buffer, {
          contentType: 'application/pdf',
          upsert: false
        });

      if (participationError) throw participationError;

      uploadedPaths.push(documentParticipationPath);

      const exposant = await prisma.exposant.update({
        where: { id },
        data: {
          hasUploadedDocuments: true,
          documentTarificationSigneUrl: documentTarificationPath,
          documentParticipationSigneUrl: documentParticipationPath,
          statutContrat: 'recu'
        }
      });

      sendAdminNotification(exposant, 'documents');

      res.json({ success: true });
    } catch (error) {
      console.error('Erreur upload Supabase :', error);

      if (uploadedPaths.length > 0) {
        console.error(
          'Les fichiers déjà envoyés sont conservés dans Supabase pour éviter toute perte :',
          uploadedPaths
        );
      }

      res.status(500).json({
        error: 'Impossible d’enregistrer les documents.'
      });
    }
  }
);

// ─── VISITES (tracking anonyme des visiteurs) ─────────────
// Enregistre chaque chargement de page. Envoie une notification admin
// uniquement pour la toute première visite d'un visitorId donné
// (identifié via un uuid stocké côté navigateur dans le localStorage).
 
app.post('/api/visites', async (req, res) => {
  const { visitorId, page } = req.body || {};
 
  if (!visitorId || !page) {
    return res.status(400).json({ error: 'visitorId et page sont requis.' });
  }
 
  try {
    const existingVisit = await prisma.visite.findFirst({
      where: { visitorId },
      select: { id: true },
    });
    const isNewVisitor = !existingVisit;
 
    const visite = await prisma.visite.create({
      data: { visitorId, page, isNewVisitor },
    });
 
    if (isNewVisitor) {
      sendNewVisitorNotification(page, visite.createdAt);
    }
 
    res.status(201).json(visite);
  } catch (error) {
    console.error(error);
    // On ne fait jamais échouer la navigation du visiteur pour un souci de tracking.
    res.status(500).json({ error: 'Impossible d\'enregistrer la visite.' });
  }
});
 
app.get('/api/visites', requireAdmin, async (req, res) => {
  try {
    const visites = await prisma.visite.findMany({
      orderBy: { createdAt: 'desc' },
      take: 1000,
    });
    res.json(visites);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Impossible de récupérer les visites.' });
  }
});
 
app.get('/api/visites/stats', requireAdmin, async (req, res) => {
  try {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
 
    const [totalVisites, totalVisiteursUniques, visitesAujourdhui, visiteursUniquesAujourdhui] = await Promise.all([
      prisma.visite.count(),
      prisma.visite.groupBy({ by: ['visitorId'] }).then((rows) => rows.length),
      prisma.visite.count({ where: { createdAt: { gte: startOfDay } } }),
      prisma.visite
        .groupBy({ by: ['visitorId'], where: { createdAt: { gte: startOfDay } } })
        .then((rows) => rows.length),
    ]);
 
    res.json({
      totalVisites,
      totalVisiteursUniques,
      visitesAujourdhui,
      visiteursUniquesAujourdhui,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Impossible de récupérer les statistiques.' });
  }
});

// ─── SERVER ────────────────────────────────────────────────

app.listen(port, () => {
  console.log(`✅ Backend API running on http://localhost:${port}`);
});
