// backend/src/utils/vhsm.ts
import bcrypt from 'bcryptjs';
import prisma from './prisma';
import { Role, TypeDistributeur, TypeConseiller, TypeCompte, StatutCompte, Permission } from '@prisma/client';
import { generateCodeActeur, generateTempPassword } from './crypto';

export const VHSM_CONST = {
  NOM_ENTREPRISE: 'ONG VHSM',
  EMAIL: 'vhsm@semenceep.ci',
  TEL: '0700000002',
  VILLE: 'ABIDJAN',
  MONTANT_DEFAUT: '5000',
  PAIE_NUMERO_DEFAUT: '+2250708249583',
};

export const PERMISSIONS_VHSM: Permission[] = [
  'CLIENTS_VOIR',
  'CLIENTS_MODIFIER',
  'CARTES_VOIR',
  'TRANSACTIONS_VOIR',
];

async function findFreeTelephone(base: string): Promise<string> {
  let tel = base;
  let i = 1;
  while (await prisma.user.findUnique({ where: { telephone: tel } })) {
    tel = `${base.slice(0, Math.max(1, 10 - String(i).length))}${i}`;
    i++;
  }
  return tel;
}

export async function vhsmConfig() {
  const rows = await prisma.siteConfig.findMany({
    where: { cle: { in: ['VHSM_ACTIF','VHSM_ADHESION_MONTANT','VHSM_PAIE_NUMERO','VHSM_DIST_LOGIN','VHSM_DIST_PWD','VHSM_DIST_ID','VHSM_CONS_ID'] } },
  });
  const cfg: Record<string, string> = {};
  for (const r of rows) cfg[r.cle] = r.valeur;
  return cfg;
}

export async function ensureVhsmInfra() {
  const defaults = [
    { cle:'VHSM_ACTIF',            valeur:'true',                     label:'Activer le module ONG VHSM' },
    { cle:'VHSM_ADHESION_MONTANT', valeur:VHSM_CONST.MONTANT_DEFAUT,  label:"Montant adhésion ONG VHSM (FCFA)" },
    { cle:'VHSM_PAIE_NUMERO',      valeur:VHSM_CONST.PAIE_NUMERO_DEFAUT, label:'Numéro de paie LCP ONG VHSM' },
  ];
  for (const c of defaults)
    await prisma.siteConfig.upsert({ where:{ cle:c.cle }, update:{}, create:{ cle:c.cle, valeur:c.valeur, label:c.label } }).catch(() => {});

  const cfg = await vhsmConfig();
  if (cfg.VHSM_DIST_ID && cfg.VHSM_CONS_ID)
    return { distributeurId: cfg.VHSM_DIST_ID, conseillerId: cfg.VHSM_CONS_ID, login: cfg.VHSM_DIST_LOGIN };

  let dist = await prisma.distributeur.findFirst({ where:{ nomEntreprise: VHSM_CONST.NOM_ENTREPRISE } });
  if (!dist) {
    let user = await prisma.user.findUnique({ where:{ email: VHSM_CONST.EMAIL } });
    if (!user) {
      const pwd = generateTempPassword();
      user = await prisma.user.create({
        data: {
          email: VHSM_CONST.EMAIL,
          telephone: await findFreeTelephone(VHSM_CONST.TEL),
          passwordHash: await bcrypt.hash(pwd, 12),
          nom: 'VHSM', prenom: 'ONG',
          role: Role.DISTRIBUTEUR_AGREE, actif: true,
          permissions: PERMISSIONS_VHSM,
        },
      });
      await prisma.siteConfig.upsert({ where:{ cle:'VHSM_DIST_PWD' }, update:{ valeur:pwd }, create:{ cle:'VHSM_DIST_PWD', valeur:pwd, label:'Mot de passe agence ONG VHSM' } });
    }
    await prisma.compte.upsert({
      where:{ userId:user.id }, update:{},
      create:{ numeroCompte:'VHSM-0001', rib:'RI-VHSM-0001', type:TypeCompte.ORDINAIRE, statut:StatutCompte.ACTIF, userId:user.id },
    });
    dist = await prisma.distributeur.create({
      data: { code: generateCodeActeur('DA'), type: TypeDistributeur.AGREE, nomEntreprise: VHSM_CONST.NOM_ENTREPRISE, ville: VHSM_CONST.VILLE, pays:'CI', userId:user.id },
    });
    await prisma.siteConfig.upsert({ where:{ cle:'VHSM_DIST_ID' }, update:{ valeur:dist.id }, create:{ cle:'VHSM_DIST_ID', valeur:dist.id, label:'Id distributeur ONG VHSM' } });
    await prisma.siteConfig.upsert({ where:{ cle:'VHSM_DIST_LOGIN' }, update:{ valeur:user.email }, create:{ cle:'VHSM_DIST_LOGIN', valeur:user.email, label:'Login agence ONG VHSM' } });
  } else {
    await prisma.siteConfig.upsert({ where:{ cle:'VHSM_DIST_ID' }, update:{ valeur:dist.id }, create:{ cle:'VHSM_DIST_ID', valeur:dist.id, label:'Id distributeur ONG VHSM' } });
  }

  let cons = await prisma.conseiller.findFirst({ where:{ distributeurId: dist.id } });
  if (!cons) {
    cons = await prisma.conseiller.create({
      data: { code:'VHSM-CONS', type:TypeConseiller.STAND, region:VHSM_CONST.VILLE, distributeurId:dist.id, userId:dist.userId },
    });
    await prisma.siteConfig.upsert({ where:{ cle:'VHSM_CONS_ID' }, update:{ valeur:cons.id }, create:{ cle:'VHSM_CONS_ID', valeur:cons.id, label:'Id conseiller ONG VHSM' } });
  }

  const cfg2 = await vhsmConfig();
  return { distributeurId: dist.id, conseillerId: cons.id, login: cfg2.VHSM_DIST_LOGIN };
}
