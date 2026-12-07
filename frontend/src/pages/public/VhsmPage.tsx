// frontend/src/pages/public/VhsmPage.tsx
// Formulaire d'adhésion ONG VHSM — semenceep.ci/vhsm
import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';
import WhatsAppButton from '../../components/ui/WhatsAppButton';

const PRI='#F65A04', PRID='#C94800', SEC='#1C5B9B', DARK='#0F2E52';
const BG='#F7F9FC', WHITE='#FFFFFF', MUTED='#6B7C9A', BORDER='#DDE6F0';
const MAX_FILE = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg','image/png','image/webp','application/pdf'];

const EMPTY = {
  nomComplet:'', dateNaissance:'', lieuNaissance:'', sexe:'', typeHandicap:'', niveauHandicap:'', besoinSpecifique:'',
  telephone:'', email:'', numeroCni:'', commune:'', quartier:'', pays:"Côte d'Ivoire", region:'', ville:'',
  situationMatrimoniale:'', nombreEnfantsCharge:'', profession:'', niveauScolaire:'', revenuMensuel:'',
  typeAdhesion:'', domaineInteret:'', motivation:'', competences:'',
  urgenceNom:'', urgenceLien:'', urgenceContacts:'',
};
type Form = typeof EMPTY;

export default function VhsmPage() {
  const [form, setForm] = useState<Form>(EMPTY);
  const [montant, setMontant] = useState(5000);
  const [numeroPaie, setNumeroPaie] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<any>(null);
  const [files, setFiles] = useState<{ photo?: File; pieceRecto?: File; pieceVerso?: File }>({});
  const [fileErrors, setFileErrors] = useState<Record<string,string>>({});
  const [whatsapp, setWhatsapp] = useState('+2250708249583');

  useEffect(() => {
    api.get('/vhsm/config')
      .then(r => { setMontant(r.data.data?.montant || 5000); setNumeroPaie(r.data.data?.numeroPaie || ''); })
      .catch(() => {});
    api.get('/site-config/public')
      .then(r => { if (r.data.data?.SITE_WHATSAPP) setWhatsapp(r.data.data.SITE_WHATSAPP); })
      .catch(() => {});
  }, []);

  const set = (k: keyof Form) => (e: any) => setForm(f => ({ ...f, [k]: e.target.value }));
  function onFile(k: keyof typeof files, file?: File) {
    setFileErrors(p => ({ ...p, [k]: '' }));
    if (!file) return setFiles(f => ({ ...f, [k]: undefined }));
    if (!ALLOWED_TYPES.includes(file.type)) return setFileErrors(p => ({ ...p, [k]: 'Format non supporté. Accepté : JPG, PNG, WebP ou PDF.' }));
    if (file.size > MAX_FILE) return setFileErrors(p => ({ ...p, [k]: 'Fichier trop volumineux (5 Mo maximum).' }));
    setFiles(f => ({ ...f, [k]: file }));
  }

  const inputStyle: React.CSSProperties = { width:'100%', border:`1.5px solid ${BORDER}`, borderRadius:8, padding:'10px 12px', fontSize:14, fontFamily:'inherit', boxSizing:'border-box', outline:'none', background:'#fff' };

  function notifierPaiement() {
    if (!result) return;
    const msg = `Bonjour, je viens de payer mon adhésion ONG VHSM.\nRéférence : ${result.reference}\nCompte : ${result.numeroCompte}\nMontant : ${result.montant.toLocaleString('fr-CI')} FCFA\nVoici ma preuve de paiement :`;
    window.open(`https://wa.me/${whatsapp.replace(/\D/g,'')}?text=${encodeURIComponent(msg)}`, '_blank');
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!form.nomComplet.trim()) return setError('Le nom complet est requis.');
    if (!form.telephone.trim() || form.telephone.replace(/\D/g,'').length < 8) return setError('Numéro de téléphone invalide.');
    if (!form.region.trim()) return setError('La région est requise.');
    if (!form.typeHandicap) return setError('Veuillez préciser le type de handicap.');
    if (Object.values(fileErrors).some(Boolean)) return setError('Vérifiez les pièces jointes (format et taille).');
    setLoading(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k,v]) => fd.append(k, String(v ?? '')));
      Object.entries(files).forEach(([k,v]) => { if (v) fd.append(k, v); });
      const { data } = await api.post('/vhsm/adhesion', fd, { timeout: 90000 });
      setResult(data.data);
      window.scrollTo({ top: 0, behavior:'smooth' });
    } catch (err:any) {
      setError(err.response?.data?.error || "Erreur lors de l'envoi. Réessayez.");
    } finally { setLoading(false); }
  }

  const sections: { title:string; fields:{ k:keyof Form; label:string; type?:string; full?:boolean }[] }[] = [
    { title:'1. Identité et contact', fields:[
      { k:'nomComplet', label:'Nom et prénoms *', full:true },
      { k:'dateNaissance', label:'Date de naissance', type:'date' },
      { k:'lieuNaissance', label:'Lieu de naissance' },
      { k:'sexe', label:'Sexe' },
      { k:'telephone', label:'Téléphone *', type:'tel' },
      { k:'email', label:'E-mail', type:'email' },
      { k:'numeroCni', label:'Numéro CNI / pièce d’identité' },
    ]},
    { title:'2. Situation de handicap', fields:[
      { k:'typeHandicap', label:'Type de handicap *' },
      { k:'niveauHandicap', label:'Degré / niveau d’autonomie' },
      { k:'besoinSpecifique', label:'Besoins spécifiques (mobilité, communication, accompagnement…)', full:true },
    ]},
    { title:'3. Localisation', fields:[
      { k:'region', label:'Région *' },
      { k:'ville', label:'Ville' },
      { k:'commune', label:'Commune' },
      { k:'quartier', label:'Quartier / village' },
    ]},
    { title:'4. Situation sociale et professionnelle', fields:[
      { k:'situationMatrimoniale', label:'Situation matrimoniale' },
      { k:'nombreEnfantsCharge', label:"Nombre d'enfants à charge", type:'number' },
      { k:'profession', label:'Profession / activité exercée' },
      { k:'niveauScolaire', label:'Niveau scolaire' },
      { k:'revenuMensuel', label:'Revenu mensuel estimé (FCFA)' },
    ]},
    { title:'5. Adhésion ONG VHSM', fields:[
      { k:'typeAdhesion', label:'Type d’adhésion souhaitée' },
      { k:'domaineInteret', label:'Domaine d’intérêt / activité de l’ONG' },
      { k:'motivation', label:'Motivation et projet personnel', full:true },
      { k:'competences', label:'Compétences et savoir-faire', full:true },
    ]},
    { title:'6. Personne à contacter en cas d’urgence', fields:[
      { k:'urgenceNom', label:'Nom et prénoms' },
      { k:'urgenceLien', label:'Lien / parenté' },
      { k:'urgenceContacts', label:'Téléphone / contact' },
    ]},
  ];

  return (
    <div style={{ fontFamily:"'Segoe UI', system-ui, sans-serif", color:DARK, lineHeight:1.6, background:BG, minHeight:'100vh' }}>
      <nav style={{ background:WHITE, borderBottom:`1px solid ${BORDER}`, padding:'0 6%', height:66, display:'flex', alignItems:'center', justifyContent:'space-between', position:'sticky', top:0, zIndex:100 }}>
        <Link to="/" style={{ display:'flex', alignItems:'center', gap:10, textDecoration:'none' }}>
          <img src="/logo.png" alt="Semence Epargne" style={{ height:40 }}/>
          <div><div style={{ fontWeight:800, fontSize:15, color:DARK }}>Semence Epargne</div><div style={{ fontSize:10, color:MUTED }}>Le Crédit Panafricain</div></div>
        </Link>
        <Link to="/" style={{ color:SEC, textDecoration:'none', fontSize:13, fontWeight:600, padding:'7px 16px', border:`1.5px solid ${SEC}`, borderRadius:8 }}>Retour à l'accueil</Link>
      </nav>

      <div style={{ background:`linear-gradient(135deg, ${DARK}, ${SEC})`, padding:'48px 6% 110px', textAlign:'center' }}>
        <img src="/logo-vhsm.jpeg" alt="ONG VHSM" style={{ height:90, maxWidth:'100%', objectFit:'contain', borderRadius:12, marginBottom:16 }}/>
        <div style={{ display:'inline-block', background:'rgba(246,90,4,0.2)', color:'#FFB380', borderRadius:20, padding:'4px 14px', fontSize:12, fontWeight:700, marginBottom:14 }}>ONG VHSM · Inclusion et autonomie</div>
        <h1 style={{ color:WHITE, fontSize:36, fontWeight:900, margin:'0 0 10px' }}>Adhésion ONG VHSM</h1>
        <p style={{ color:'rgba(255,255,255,0.72)', fontSize:15, maxWidth:600, margin:'0 auto' }}>
          Rejoignez l'ONG VHSM et bénéficiez d'un accompagnement adapté, d'une épargne sécurisée et d'opportunités d'inclusion.
          Le droit d'adhésion est de <strong style={{ color:'#FFB380' }}>{montant.toLocaleString('fr-CI')} FCFA</strong>.
        </p>
      </div>

      <div style={{ maxWidth:780, margin:'-70px auto 60px', padding:'0 6%' }}>
        {result ? (
          <div style={{ background:WHITE, borderRadius:20, border:`1px solid ${BORDER}`, boxShadow:'0 8px 40px rgba(15,46,82,0.12)', padding:'40px 32px', textAlign:'center' }}>
            <div style={{ fontSize:56, marginBottom:12 }}>✅</div>
            <h2 style={{ fontSize:22, fontWeight:800, margin:'0 0 8px' }}>Adhésion enregistrée !</h2>
            <p style={{ color:MUTED, margin:'0 0 20px' }}>Un SMS vous a été envoyé avec vos identifiants et les instructions de paiement.</p>
            <div style={{ background:BG, borderRadius:14, padding:20, textAlign:'left', maxWidth:480, margin:'0 auto' }}>
              {[['Référence',result.reference],['Numéro de compte',result.numeroCompte],['Droit d’adhésion',`${result.montant.toLocaleString('fr-CI')} FCFA`],['Numéro de paie',result.numeroPaie]].map(([l,v]:any)=>(
                <div key={l} style={{ display:'flex', justifyContent:'space-between', gap:12, padding:'6px 0', borderBottom:`1px solid ${BORDER}` }}><span style={{ color:MUTED }}>{l}</span><strong>{v}</strong></div>
              ))}
            </div>
            <div style={{ background:'#fff8e7', color:'#a16207', borderRadius:10, padding:'12px 16px', fontSize:13, margin:'18px auto 0', maxWidth:480 }}>
              Payez le droit d'adhésion au <strong>{result.numeroPaie}</strong>, conservez la preuve, puis envoyez-la via WhatsApp. Votre compte sera activé après validation.
            </div>
            <button type="button" onClick={notifierPaiement} style={{ marginTop:16, background:'#25D366', color:'#fff', border:'none', borderRadius:10, padding:'12px 22px', fontWeight:700, fontSize:14, cursor:'pointer', fontFamily:'inherit' }}>
              J'ai payé — envoyer la preuve
            </button>
            <Link to="/" style={{ display:'block', marginTop:16, color:SEC, fontSize:13, fontWeight:600, textDecoration:'none' }}>Retour à l'accueil</Link>
          </div>
        ) : (
          <form onSubmit={submit} style={{ background:WHITE, borderRadius:20, border:`1px solid ${BORDER}`, boxShadow:'0 8px 40px rgba(15,46,82,0.12)', overflow:'hidden' }}>
            {error && <div style={{ background:'#fdecea', color:'#b3261e', padding:'12px 20px', fontSize:13, fontWeight:600 }}>{error}</div>}
            <div style={{ padding:'26px 28px', borderBottom:`1px solid ${BORDER}`, display:'flex', alignItems:'center', justifyContent:'space-between', gap:12 }}>
              <div><div style={{ fontWeight:800, fontSize:18 }}>Formulaire d'adhésion ONG VHSM</div><div style={{ fontSize:12, color:MUTED }}>Tous les champs marqués * sont obligatoires</div></div>
              <div style={{ background:'#fff8e7', color:'#a16207', borderRadius:8, padding:'6px 14px', fontSize:12, fontWeight:700, whiteSpace:'nowrap' }}>Droit : {montant.toLocaleString('fr-CI')} FCFA</div>
            </div>
            {sections.map(sec => (
              <fieldset key={sec.title} style={{ border:'none', borderBottom:`1px solid ${BORDER}`, padding:'22px 28px', margin:0 }}>
                <legend style={{ fontWeight:700, fontSize:14, color:SEC, marginBottom:14, padding:0 }}>{sec.title}</legend>
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
                  {sec.fields.map(f => (
                    <div key={f.k} style={f.full ? { gridColumn:'1 / -1' } : {}}>
                      <label style={{ display:'block', fontSize:12, fontWeight:600, color:MUTED, marginBottom:5 }}>{f.label}</label>
                      {f.k === 'typeHandicap' || f.k === 'sexe' || f.k === 'situationMatrimoniale' || f.k === 'typeAdhesion' ? (
                        <select value={(form as any)[f.k]} onChange={set(f.k)} style={inputStyle}>
                          <option value="">— Choisir —</option>
                          {f.k === 'sexe' && ['Masculin','Féminin'].map(v=><option key={v}>{v}</option>)}
                          {f.k === 'typeHandicap' && ['Moteur','Visuel','Auditif','Intellectuel','Psychique','Multiple','Autre'].map(v=><option key={v}>{v}</option>)}
                          {f.k === 'situationMatrimoniale' && ['Célibataire','Marié(e)','Divorcé(e)','Veuf/veuve'].map(v=><option key={v}>{v}</option>)}
                          {f.k === 'typeAdhesion' && ['Membre adhérent','Membre actif','Bénévole','Partenaire'].map(v=><option key={v}>{v}</option>)}
                        </select>
                      ) : f.k === 'motivation' || f.k === 'competences' || f.k === 'besoinSpecifique' ? (
                        <textarea rows={3} value={(form as any)[f.k]} onChange={set(f.k)} style={inputStyle} />
                      ) : (
                        <input type={f.type || 'text'} value={(form as any)[f.k]} onChange={set(f.k)} style={inputStyle} />
                      )}
                    </div>
                  ))}
                </div>
              </fieldset>
            ))}

            <fieldset style={{ border:'none', padding:'22px 28px', margin:0 }}>
              <legend style={{ fontWeight:700, fontSize:14, color:SEC, marginBottom:14, padding:0 }}>7. Pièces justificatives</legend>
              <p style={{ fontSize:12, color:MUTED, margin:'0 0 16px', lineHeight:1.7 }}>
                Joignez une photo récente et, si disponible, votre pièce d'identité ou carte d'invalidité.
                Formats acceptés : JPG, PNG, WebP ou PDF — 5 Mo maximum par fichier.
              </p>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
                <FileSlot label="Photo récente" file={files.photo} error={fileErrors.photo} onChange={f=>onFile('photo',f)} />
                <FileSlot label="Pièce d'identité / carte d'invalidité — recto" file={files.pieceRecto} error={fileErrors.pieceRecto} onChange={f=>onFile('pieceRecto',f)} />
                <FileSlot label="Pièce d'identité / carte d'invalidité — verso" file={files.pieceVerso} error={fileErrors.pieceVerso} onChange={f=>onFile('pieceVerso',f)} />
              </div>
            </fieldset>

            <div style={{ padding:'22px 28px' }}>
              <button type="submit" disabled={loading} style={{ width:'100%', background:loading?MUTED:`linear-gradient(135deg,${PRI},${PRID})`, color:WHITE, border:'none', borderRadius:12, padding:'14px', fontSize:16, fontWeight:800, cursor:loading?'not-allowed':'pointer' }}>
                {loading ? 'Envoi en cours...' : 'Envoyer mon adhésion →'}
              </button>
              <p style={{ fontSize:11, color:MUTED, textAlign:'center', marginTop:10 }}>Vos données sont utilisées uniquement pour le traitement de votre adhésion.</p>
            </div>
          </form>
        )}
      </div>
      <WhatsAppButton whatsapp={whatsapp} />
    </div>
  );
}

function Row({ label, value }: { label:string; value:any }) {
  return <div style={{ display:'flex', justifyContent:'space-between', gap:12, padding:'6px 0', borderBottom:`1px solid ${BORDER}` }}><span style={{ color:MUTED }}>{label}</span><strong>{value}</strong></div>;
}
function FileSlot({ label, file, error, onChange }: { label:string; file?:File; error?:string; onChange:(f?:File)=>void }) {
  return (
    <div style={{ border:`1.5px dashed ${error ? '#e63946' : BORDER}`, borderRadius:10, padding:14, background:'#fbfdff' }}>
      <div style={{ fontSize:12, fontWeight:700, color:MUTED, marginBottom:8 }}>{label}</div>
      <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e=>onChange(e.target.files?.[0])} style={{ width:'100%', fontSize:12 }} />
      {file && <div style={{ marginTop:6, fontSize:11, color:'#2d6a4f' }}>✓ {file.name}</div>}
      {error && <div style={{ marginTop:6, fontSize:11, color:'#e63946' }}>{error}</div>}
    </div>
  );
}
