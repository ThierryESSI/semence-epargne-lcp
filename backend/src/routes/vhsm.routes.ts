// backend/src/routes/vhsm.routes.ts
import { Router, Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { authenticate, authorize } from '../middleware/auth.middleware';
import { upload } from '../utils/upload';
import { adhererVhsm, configVhsm, listerAdherentsVhsm, getAdherentVhsm, activerAdherentVhsm, rejeterAdherentVhsm, statsAdherentsVhsm } from '../controllers/vhsm.controller';

const router = Router();
const adhesionLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, standardHeaders: true, message: { error: 'Trop de tentatives. Réessayez dans 15 minutes.' } });
const champsPieces = upload.fields([{ name: 'photo', maxCount: 1 }, { name: 'pieceRecto', maxCount: 1 }, { name: 'pieceVerso', maxCount: 1 }]);
function multerAvecMessage(req: Request, res: Response, next: NextFunction) {
  champsPieces(req as any, res, (err: any) => {
    if (err) {
      const message = err.code === 'LIMIT_FILE_SIZE' ? 'Fichier trop volumineux (5 Mo maximum par pièce)' : 'Pièces jointes invalides. Formats acceptés : JPG, PNG, WebP, PDF.';
      return res.status(400).json({ error: message });
    }
    next();
  });
}

router.get('/config', configVhsm);
router.post('/adhesion', adhesionLimiter, multerAvecMessage, adhererVhsm);

router.use('/agence', authenticate);
router.get('/agence/adherents', authorize('MASTER','SUPER_ADMIN','DISTRIBUTEUR_AGREE','DISTRIBUTEUR_INTERNE','CONSEILLER'), listerAdherentsVhsm);
router.get('/agence/adherents/:id', authorize('MASTER','SUPER_ADMIN','DISTRIBUTEUR_AGREE','DISTRIBUTEUR_INTERNE','CONSEILLER'), getAdherentVhsm);
router.get('/agence/stats', authorize('MASTER','SUPER_ADMIN','DISTRIBUTEUR_AGREE','DISTRIBUTEUR_INTERNE','CONSEILLER'), statsAdherentsVhsm);
router.post('/agence/activer/:id', authorize('MASTER','SUPER_ADMIN','DISTRIBUTEUR_AGREE','DISTRIBUTEUR_INTERNE','CONSEILLER'), activerAdherentVhsm);
router.post('/agence/rejeter/:id', authorize('MASTER','SUPER_ADMIN','DISTRIBUTEUR_AGREE','DISTRIBUTEUR_INTERNE','CONSEILLER'), rejeterAdherentVhsm);

export default router;
