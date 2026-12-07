-- Migration V7 → V8 : module d'adhésion ONG VHSM
-- À exécuter sur une base déjà déployée ( Railway / PostgreSQL ).
CREATE TABLE IF NOT EXISTS "adherents_vhsm" (
  "id" TEXT NOT NULL,
  "reference" TEXT NOT NULL,
  "statut" "StatutAdhesion" NOT NULL DEFAULT 'INSCRIT',
  "montantAdhesion" DECIMAL(15,2) NOT NULL DEFAULT 5000,
  "numeroPaie" TEXT,
  "smsEnvoye" BOOLEAN NOT NULL DEFAULT false,
  "activateAt" TIMESTAMP(3),
  "rejeteAt" TIMESTAMP(3),
  "nomComplet" TEXT NOT NULL,
  "dateNaissance" TEXT,
  "lieuNaissance" TEXT,
  "sexe" TEXT,
  "typeHandicap" TEXT,
  "niveauHandicap" TEXT,
  "besoinSpecifique" TEXT,
  "telephone" TEXT NOT NULL,
  "email" TEXT,
  "numeroCni" TEXT,
  "pays" TEXT NOT NULL DEFAULT 'CI',
  "region" TEXT NOT NULL,
  "ville" TEXT NOT NULL,
  "commune" TEXT,
  "quartier" TEXT,
  "situationMatrimoniale" TEXT,
  "nombreEnfantsCharge" INTEGER NOT NULL DEFAULT 0,
  "profession" TEXT,
  "niveauScolaire" TEXT,
  "revenuMensuel" TEXT,
  "typeAdhesion" TEXT,
  "domaineInteret" TEXT,
  "motivation" TEXT,
  "competences" TEXT,
  "urgenceNom" TEXT,
  "urgenceLien" TEXT,
  "urgenceContacts" TEXT,
  "photoUrl" TEXT,
  "photoPublicId" TEXT,
  "pieceRectoUrl" TEXT,
  "pieceRectoPublicId" TEXT,
  "pieceVersoUrl" TEXT,
  "pieceVersoPublicId" TEXT,
  "piecesStatut" TEXT NOT NULL DEFAULT 'EN_ATTENTE',
  "piecesMotif" TEXT,
  "piecesVerifieesAt" TIMESTAMP(3),
  "relanceCount" INTEGER NOT NULL DEFAULT 0,
  "relanceAt" TIMESTAMP(3),
  "userId" TEXT NOT NULL,
  "distributeurId" TEXT NOT NULL,
  "conseillerId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "adherents_vhsm_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "adherents_vhsm_reference_key" ON "adherents_vhsm"("reference");
CREATE INDEX IF NOT EXISTS "adherents_vhsm_userId_idx" ON "adherents_vhsm"("userId");
CREATE INDEX IF NOT EXISTS "adherents_vhsm_distributeurId_idx" ON "adherents_vhsm"("distributeurId");
CREATE INDEX IF NOT EXISTS "adherents_vhsm_conseillerId_idx" ON "adherents_vhsm"("conseillerId");

DO $$ BEGIN
  ALTER TABLE "adherents_vhsm" ADD CONSTRAINT "adherents_vhsm_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "adherents_vhsm" ADD CONSTRAINT "adherents_vhsm_distributeurId_fkey" FOREIGN KEY ("distributeurId") REFERENCES "distributeurs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "adherents_vhsm" ADD CONSTRAINT "adherents_vhsm_conseillerId_fkey" FOREIGN KEY ("conseillerId") REFERENCES "conseillers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

INSERT INTO "site_config" ("id","cle","valeur","type","label","updatedAt")
SELECT gen_random_uuid(), 'VHSM_ACTIF', 'true', 'BOOLEAN', 'Activer le module ONG VHSM', CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "site_config" WHERE "cle" = 'VHSM_ACTIF');
INSERT INTO "site_config" ("id","cle","valeur","type","label","updatedAt")
SELECT gen_random_uuid(), 'VHSM_ADHESION_MONTANT', '5000', 'TEXT', 'Montant adhésion ONG VHSM (FCFA)', CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "site_config" WHERE "cle" = 'VHSM_ADHESION_MONTANT');
INSERT INTO "site_config" ("id","cle","valeur","type","label","updatedAt")
SELECT gen_random_uuid(), 'VHSM_PAIE_NUMERO', '+2250708249583', 'TEXT', 'Numéro de paie LCP ONG VHSM', CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "site_config" WHERE "cle" = 'VHSM_PAIE_NUMERO');
