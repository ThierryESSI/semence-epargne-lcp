// backend/src/controllers/vhsm.controller.ts
import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import prisma from '../utils/prisma';
import { generateRef, generateCodeActeur, generateTempPassword } from '../utils/crypto';
import { sendSms, tpl } from '../utils/sms';
import { ensureVhsmInfra, vhsmConfig, VHSM_CONST } from '../utils/vhsm';
import { uploadToCloudinary, deleteFromCloudinary } from '../utils/upload';
import { parsePage, parseLimit } from '../utils/format';

function candidatsTel(tel: string): string[] {
  const d = String(tel || '').replace(/\D/g, '');
  const out = [String(tel || ''), d];
  if (d.startsWith('225') && d.length === 11) out.push('0' + d.slice(3));
  if (d.length === 10 && d.startsWith('0')) out.push('225' + d.slice(1));
  if (d.length === 8) { out.push('0' + d, '225' + d); }
  return out.filter(Boolean);
}
function normaliserNom(s: string): string {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, ' ').trim().replace(/\s+/g, ' ');
}
class DoublonAdhesion extends Error {}

async function verifierDoublon(tx: any, body: any): Promise<string | null> {
  const telephone = String(body.telephone || '');
  const numeroCni = String(body.numeroCni || '').trim().toUpperCase();
  const nomN = normaliserNom(body.nomComplet);
  if (telephone) {
    const doublonTel = await tx.user.findFirst({ where: { telephone: { in: candidatsTel(telephone) } } });
    if (doublonTel && doublonTel.role === 'CLIENT') return 'Un compte client existe déjà avec ce numéro de téléphone';
  }
  if (numeroCni) {
    const d = await tx.adherentVhsm.findFirst({ where: { numeroCni } });
    if (d) return 'Ce numéro de CNI est déjà utilisé pour une autre adhésion';
  }
  const memeNom = await tx.adherentVhsm.findMany({ where: { statut: { in: ['INSCRIT','ACTIF'] } }, select: { nomComplet: true } });
  if (nomN && memeNom.some((a: any) => normaliserNom(a.nomComplet) === nomN)) return 'Une adhésion est déjà en cours pour ce nom';
  return null;
}

export async function adhererVhsm(req: Request, res: Response) {
  try {
    const cfg = await vhsmConfig();
    if (cfg.VHSM_ACTIF !== 'true') return res.status(403).json({ error:"Les adhésions ONG VHSM sont momentanément fermées" });

    const body = req.body;
    const files = (req as any).files || {};
    const photo = files.photo?.[0] as Express.Multer.File | undefined;
    const recto = files.pieceRecto?.[0] as Express.Multer.File | undefined;
    const verso = files.pieceVerso?.[0] as Express.Multer.File | undefined;

    const { nomComplet, telephone } = body;
    if (!nomComplet || !telephone) return res.status(400).json({ error:'Nom complet et téléphone requis' });
    if (!body.region) return res.status(400).json({ error:'La région est requise' });
    const telDigits = String(telephone).replace(/\D/g, '');
    if (telDigits.length < 8) return res.status(400).json({ error:'Numéro de téléphone invalide' });

    const preDoublon = await verifierDoublon(prisma, body);
    if (preDoublon) return res.status(409).json({ error: preDoublon });

    const { distributeurId, conseillerId } = await ensureVhsmInfra();

    const pieces = { photo: null as any, recto: null as any, verso: null as any };
    try {
      const idSuffix = generateRef('VHSM').replace(/-/g, '');
      if (photo) pieces.photo = await uploadToCloudinary(photo.buffer, { folder: 'vhsm', publicId: `${idSuffix}-photo` });
      if (recto) pieces.recto = await uploadToCloudinary(recto.buffer, { folder: 'vhsm', publicId: `${idSuffix}-recto` });
      if (verso) pieces.verso = await uploadToCloudinary(verso.buffer, { folder: 'vhsm', publicId: `${idSuffix}-verso` });
    } catch (err: any) {
      for (const p of Object.values(pieces)) if (p?.publicId) await deleteFromCloudinary(p.publicId).catch(() => {});
      return res.status(500).json({ error:"Erreur lors de l'upload des pièces. Vérifiez les formats (JPEG, PNG, PDF, max 5 Mo)." });
    }

    const parts = String(nomComplet).trim().split(/\s+/);
    const prenom = parts[0];
    const nom    = parts.slice(1).join(' ').toUpperCase() || parts[0].toUpperCase();
    const telRaw = String(telephone).trim();
    const emailFinal = body.email ? String(body.email).trim().toLowerCase() : `${telDigits}@semence-noemail.ci`;
    const pwd   = generateTempPassword();
    const appUrl = process.env.FRONTEND_URL || 'https://app.semenceep.ci';
    const codeClient = generateCodeActeur('CLI');
    const numeroCompte = `SE-${generateRef('VHSM').replace('-','').slice(-8)}`;
    let numeroCompteFinal = numeroCompte;
    let codeClientFinal = codeClient;
    const montant = parseInt(cfg.VHSM_ADHESION_MONTANT || VHSM_CONST.MONTANT_DEFAUT) || 5000;
    const numeroPaie = cfg.VHSM_PAIE_NUMERO || VHSM_CONST.PAIE_NUMERO_DEFAUT;
    const adhesionRef = generateRef('VHSM');

    let adhesion: any;
    let existant: any = null;
    try {
      adhesion = await prisma.$transaction(async (tx) => {
        const doublon = await verifierDoublon(tx, body);
        if (doublon) throw new DoublonAdhesion(doublon);
        const telCandidats = candidatsTel(telRaw);
        const emailCandidat = body.email ? String(body.email).trim().toLowerCase() : null;
        existant = await tx.user.findFirst({
          where: { OR: [ ...(telCandidats.length ? [{ telephone:{ in: telCandidats } }] : []), ...(emailCandidat ? [{ email: emailCandidat }] : []) ] },
        });
        let userId: string;
        if (existant) {
          if (existant.role === 'CLIENT') throw new DoublonAdhesion('Un compte client existe déjà avec ces informations (téléphone ou email)');
          userId = existant.id;
          const compteExistant = await tx.compte.findFirst({ where:{ userId } });
          if (compteExistant) numeroCompteFinal = compteExistant.numeroCompte;
        } else {
          const user = await tx.user.create({
            data: { email: emailFinal, telephone: telRaw, passwordHash: await bcrypt.hash(pwd, 12), nom, prenom, role:'CLIENT', actif:false },
          });
          userId = user.id;
        }
        const dejaClient = await tx.client.findFirst({ where:{ userId } });
        if (!dejaClient) {
          await tx.client.create({ data:{ code:codeClient, region:String(body.region).trim(), ville:String(body.ville || '').trim(), commune:body.commune || '', conseillerId, userId } });
        } else { codeClientFinal = dejaClient.code; }
        const compteExiste = await tx.compte.findFirst({ where:{ userId } });
        if (!compteExiste) {
          await tx.compte.create({ data:{ numeroCompte:numeroCompteFinal, rib:`RI-${numeroCompteFinal}`, type:'ORDINAIRE', userId } });
        }
        return tx.adherentVhsm.create({
          data: {
            reference: adhesionRef, userId, distributeurId, conseillerId, montantAdhesion: montant, numeroPaie,
            nomComplet: String(nomComplet).trim(),
            dateNaissance: body.dateNaissance || null, lieuNaissance: body.lieuNaissance || null,
            sexe: body.sexe || null, typeHandicap: body.typeHandicap || null,
            niveauHandicap: body.niveauHandicap || null, besoinSpecifique: body.besoinSpecifique || null,
            telephone: telRaw, email: body.email || null,
            numeroCni: String(body.numeroCni || '').trim().toUpperCase() || null,
            pays: body.pays || 'CI', region: String(body.region).trim(), ville: String(body.ville || '').trim(),
            commune: body.commune || null, quartier: body.quartier || null,
            situationMatrimoniale: body.situationMatrimoniale || null,
            nombreEnfantsCharge: parseInt(body.nombreEnfantsCharge || '0') || 0,
            profession: body.profession || null, niveauScolaire: body.niveauScolaire || null, revenuMensuel: body.revenuMensuel || null,
            typeAdhesion: body.typeAdhesion || null, domaineInteret: body.domaineInteret || null,
            motivation: body.motivation || null, competences: body.competences || null,
            urgenceNom: body.urgenceNom || null, urgenceLien: body.urgenceLien || null, urgenceContacts: body.urgenceContacts || null,
            photoUrl: pieces.photo?.url || null, photoPublicId: pieces.photo?.publicId || null,
            pieceRectoUrl: pieces.recto?.url || null, pieceRectoPublicId: pieces.recto?.publicId || null,
            pieceVersoUrl: pieces.verso?.url || null, pieceVersoPublicId: pieces.verso?.publicId || null,
          },
        });
      });
    } catch (err: any) {
      for (const p of Object.values(pieces)) if (p?.publicId) await deleteFromCloudinary(p.publicId).catch(() => {});
      if (err instanceof DoublonAdhesion) return res.status(409).json({ error: err.message });
      throw err;
    }

    const smsResult = await sendSms({
      to: telRaw,
      message: tpl.vhsmAdhesion(`${prenom} ${nom}`, numeroCompteFinal, telRaw, pwd, montant, numeroPaie, appUrl),
      userId: adhesion.userId,
    }).catch(() => null);
    await prisma.adherentVhsm.update({ where:{ id:adhesion.id }, data:{ smsEnvoye:!!smsResult?.success } }).catch(() => {});

    await prisma.auditLog.create({
      data: { action:'ADHESION_VHSM', entite:'AdherentVhsm', entiteId:adhesion.id, actorId:adhesion.userId, details:{ reference:adhesionRef, codeClient:codeClientFinal, numeroCompte:numeroCompteFinal, montant, compteReutilise:!!existant } },
    }).catch(() => {});

    return res.status(201).json({
      success:true,
      message:"Adhésion ONG VHSM enregistrée ! Validez votre paiement pour activer votre compte.",
      data: { reference: adhesionRef, numeroCompte: numeroCompteFinal, codeClient: codeClientFinal, montant, numeroPaie, compteReutilise:!!existant, smsEnvoye:!!smsResult?.success }
    });
  } catch (err: any) {
    console.error('[adhererVhsm]', err);
    if (err.code === 'P2002') return res.status(409).json({ error:'Un enregistrement avec ces informations existe déjà' });
    return res.status(500).json({ error:`Erreur serveur : ${err.message}` });
  }
}

export async function configVhsm(_req: Request, res: Response) {
  const cfg = await vhsmConfig();
  return res.json({ data: { actif: cfg.VHSM_ACTIF === 'true', montant: parseInt(cfg.VHSM_ADHESION_MONTANT || VHSM_CONST.MONTANT_DEFAUT) || 5000, numeroPaie: cfg.VHSM_PAIE_NUMERO || VHSM_CONST.PAIE_NUMERO_DEFAUT } });
}

async function agenceAutorisee(role: string, actorUserId: string): Promise<string | null> {
  if (role === 'MASTER' || role === 'SUPER_ADMIN') return '*';
  if (role === 'DISTRIBUTEUR_AGREE' || role === 'DISTRIBUTEUR_INTERNE') {
    const d = await prisma.distributeur.findFirst({ where: { userId: actorUserId } });
    const cfg = await vhsmConfig();
    if (!d || (cfg.VHSM_DIST_ID && d.id !== cfg.VHSM_DIST_ID)) return null;
    return d.id;
  }
  if (role === 'CONSEILLER') {
    const c = await prisma.conseiller.findFirst({ where: { userId: actorUserId } });
    if (!c) return null;
    const cfg = await vhsmConfig();
    if (!cfg.VHSM_DIST_ID || c.distributeurId !== cfg.VHSM_DIST_ID) return null;
    return c.distributeurId;
  }
  return null;
}

export async function listerAdherentsVhsm(req: Request, res: Response) {
  try {
    const distId = await agenceAutorisee(req.user!.role, req.user!.userId);
    if (distId === null) return res.status(403).json({ error:"Accès réservé à l'agence ONG VHSM" });
    const { statut, search } = req.query;
    const page = parsePage(req.query.page as string);
    const limit = parseLimit(req.query.limit as string, 200);
    const where: any = {};
    if (distId !== '*') where.distributeurId = distId;
    if (statut) where.statut = statut;
    if (search) {
      where.OR = [
        { nomComplet: { contains: String(search), mode:'insensitive' } },
        { reference: { contains: String(search), mode:'insensitive' } },
        { telephone: { contains: String(search) } },
      ];
    }
    const [total, adherents] = await Promise.all([
      prisma.adherentVhsm.count({ where }),
      prisma.adherentVhsm.findMany({ where, orderBy:{ createdAt:'desc' }, skip:(page-1)*limit, take: limit, include: { user: { select:{ telephone:true, email:true, actif:true, compte:{ select:{ numeroCompte:true, statut:true } } } } } }),
    ]);
    return res.json({ data: adherents.map(a => ({ ...a, montantAdhesion:Number(a.montantAdhesion) })), pagination:{ total } });
  } catch (err:any) { return res.status(500).json({ error:err.message }); }
}

export async function getAdherentVhsm(req: Request, res: Response) {
  try {
    const distId = await agenceAutorisee(req.user!.role, req.user!.userId);
    if (distId === null) return res.status(403).json({ error:"Accès réservé à l'agence ONG VHSM" });
    const adhesion = await prisma.adherentVhsm.findUnique({ where:{ id:req.params.id }, include:{ user:{ select:{ id:true, telephone:true, email:true, actif:true, compte:{ select:{ numeroCompte:true, rib:true, statut:true } }, clients:{ select:{ code:true } } } } } });
    if (!adhesion) return res.status(404).json({ error:'Adhésion introuvable' });
    if (distId !== '*' && adhesion.distributeurId !== distId) return res.status(403).json({ error:"Cette adhésion ne dépend pas de votre agence" });
    return res.json({ data: { ...adhesion, montantAdhesion:Number(adhesion.montantAdhesion) } });
  } catch (err:any) { return res.status(500).json({ error:err.message }); }
}

export async function activerAdherentVhsm(req: Request, res: Response) {
  try {
    const { id } = req.params;
    const adhesion = await prisma.adherentVhsm.findUnique({ where:{ id } });
    if (!adhesion) return res.status(404).json({ error:'Adhésion introuvable' });
    const distId = await agenceAutorisee(req.user!.role, req.user!.userId);
    if (distId === null || (distId !== '*' && adhesion.distributeurId !== distId)) return res.status(403).json({ error:'Accès refusé' });
    if (adhesion.statut === 'ACTIF') return res.status(400).json({ error:'Cette adhésion est déjà activée' });
    if (adhesion.statut === 'REJETE') return res.status(400).json({ error:'Cette adhésion a été rejetée' });
    await prisma.$transaction([
      prisma.user.update({ where:{ id:adhesion.userId }, data:{ actif:true } }),
      prisma.compte.update({ where:{ userId:adhesion.userId }, data:{ statut:'ACTIF' } }),
      prisma.adherentVhsm.update({ where:{ id }, data:{ statut:'ACTIF', activateAt:new Date() } }),
    ]);
    await prisma.auditLog.create({ data:{ action:'ACTIVATION_ADHESION_VHSM', entite:'AdherentVhsm', entiteId:adhesion.id, actorId:req.user!.userId, details:{ reference:adhesion.reference } } }).catch(()=>{});
    return res.json({ success:true, message:"Adhésion activée — compte client actif" });
  } catch (err:any) { return res.status(500).json({ error:err.message }); }
}

export async function rejeterAdherentVhsm(req: Request, res: Response) {
  try {
    const { id } = req.params;
    const adhesion = await prisma.adherentVhsm.findUnique({ where:{ id } });
    if (!adhesion) return res.status(404).json({ error:'Adhésion introuvable' });
    const distId = await agenceAutorisee(req.user!.role, req.user!.userId);
    if (distId === null || (distId !== '*' && adhesion.distributeurId !== distId)) return res.status(403).json({ error:'Accès refusé' });
    if (adhesion.statut === 'ACTIF') return res.status(400).json({ error:'Impossible de rejeter une adhésion déjà activée' });
    await prisma.adherentVhsm.update({ where:{ id }, data:{ statut:'REJETE', rejeteAt:new Date() } });
    await prisma.auditLog.create({ data:{ action:'REJET_ADHESION_VHSM', entite:'AdherentVhsm', entiteId:id, actorId:req.user!.userId, details:{ reference:adhesion.reference } } }).catch(()=>{});
    return res.json({ success:true, message:'Adhésion rejetée' });
  } catch (err:any) { return res.status(500).json({ error:err.message }); }
}

export async function statsAdherentsVhsm(req: Request, res: Response) {
  try {
    const distId = await agenceAutorisee(req.user!.role, req.user!.userId);
    if (distId === null) return res.status(403).json({ error:"Accès réservé à l'agence ONG VHSM" });
    const where: any = distId !== '*' ? { distributeurId: distId } : {};
    const [total, actifs, inscrits, rejetes] = await Promise.all([
      prisma.adherentVhsm.count({ where }),
      prisma.adherentVhsm.count({ where:{ ...where, statut:'ACTIF' } }),
      prisma.adherentVhsm.count({ where:{ ...where, statut:'INSCRIT' } }),
      prisma.adherentVhsm.count({ where:{ ...where, statut:'REJETE' } }),
    ]);
    return res.json({ data:{ total, actifs, inscrits, rejetes } });
  } catch (err:any) { return res.status(500).json({ error:err.message }); }
}
