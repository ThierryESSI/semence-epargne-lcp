// frontend/src/pages/admin/VhsmAgency.tsx — suivi des adhésions ONG VHSM
import { useState, useEffect } from 'react';
import { api } from '../../lib/api';
import { C } from '../../lib/design';
import { PageHeader, Btn, Alert, Spinner, Badge, StatCard, TableWrapper, THead, TR, TD, SearchBar, Empty, Modal } from '../../components/ui/DS';

export default function VhsmAgency() {
  const [rows, setRows] = useState<any[]>([]);
  const [stats, setStats] = useState<any>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statut, setStatut] = useState('');
  const [fiche, setFiche] = useState<any>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState('');

  const charger = () => {
    setLoading(true);
    Promise.all([
      api.get('/vhsm/agence/adherents', { params: { search, statut } }),
      api.get('/vhsm/agence/stats'),
    ]).then(([r,s]) => { setRows(r.data.data || []); setStats(s.data.data || {}); })
      .catch((e:any) => setError(e.response?.data?.error || 'Erreur de chargement'))
      .finally(() => setLoading(false));
  };
  useEffect(() => { charger(); }, [search, statut]);

  async function action(id: string, type: 'activer'|'rejeter') {
    setActionLoading(true);
    try {
      await api.post(`/vhsm/agence/${type}/${id}`);
      setFiche(null); charger();
    } catch (e:any) { setError(e.response?.data?.error || 'Erreur'); }
    finally { setActionLoading(false); }
  }

  return (
    <div>
      <PageHeader title="Adhésions ONG VHSM" subtitle="Suivi, validation des paiements et activation des comptes" />
      {error && <div style={{ marginBottom:14 }}><Alert type="error">{error}</Alert></div>}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:14, marginBottom:20 }}>
        <StatCard label="Total adhésions" value={stats.total ?? '—'} icon="clients" iconColor={C.primary} />
        <StatCard label="En attente" value={stats.inscrits ?? '—'} icon="zap" iconColor={C.gold} />
        <StatCard label="Activées" value={stats.actifs ?? '—'} icon="check" iconColor={C.green} />
        <StatCard label="Rejetées" value={stats.rejetes ?? '—'} icon="close" iconColor={C.red} />
      </div>
      <div style={{ display:'flex', gap:12, marginBottom:16 }}>
        <SearchBar value={search} onChange={setSearch} placeholder="Rechercher un adhérent, une référence, un téléphone..." />
        <select value={statut} onChange={e=>setStatut(e.target.value)} style={{ border:`1.5px solid ${C.border}`, borderRadius:10, padding:'0 12px', fontFamily:'inherit', color:C.text }}>
          <option value="">Tous les statuts</option><option value="INSCRIT">En attente</option><option value="ACTIF">Actif</option><option value="REJETE">Rejeté</option>
        </select>
      </div>
      {loading ? <Spinner /> : rows.length === 0 ? <Empty msg="Aucune adhésion ONG VHSM pour le moment" /> : (
        <TableWrapper>
          <THead cols={['Référence','Adhérent','Contact','Localisation','Montant','Statut','Date','']} />
          <tbody>{rows.map(r => (
            <TR key={r.id} onClick={() => api.get(`/vhsm/agence/adherents/${r.id}`).then(x=>setFiche(x.data.data))}>
              <TD mono>{r.reference}</TD><TD bold>{r.nomComplet}</TD>
              <TD>{r.user?.telephone || '—'}<br/><span style={{ fontSize:11, color:C.textMuted }}>{r.user?.email || ''}</span></TD>
              <TD>{r.ville || '—'}<br/><span style={{ fontSize:11, color:C.textMuted }}>{r.region || ''}</span></TD>
              <TD>{Number(r.montantAdhesion).toLocaleString('fr-CI')} F</TD>
              <TD><Badge v={r.statut === 'ACTIF' ? 'succes' : r.statut === 'REJETE' ? 'echec' : 'en_attente'} /></TD>
              <TD>{new Date(r.createdAt).toLocaleDateString('fr-CI')}</TD>
              <TD><Btn size="sm" variant="secondary">Voir</Btn></TD>
            </TR>
          ))}</tbody>
        </TableWrapper>
      )}

      {fiche && (
        <Modal title={`Fiche adhésion — ${fiche.reference}`} onClose={()=>setFiche(null)} wide>
          <div style={{ display:'flex', gap:10, flexWrap:'wrap', marginBottom:14 }}>
            <Badge v={fiche.statut === 'ACTIF' ? 'succes' : fiche.statut === 'REJETE' ? 'echec' : 'en_attente'} />
            <span style={{ fontSize:13, color:C.textMuted }}>{fiche.nomComplet} · {fiche.telephone || fiche.user?.telephone}</span>
          </div>
          {Object.entries({
            'Type de handicap': fiche.typeHandicap, 'Niveau': fiche.niveauHandicap, 'Besoins spécifiques': fiche.besoinSpecifique,
            'Région / ville': `${fiche.region || ''} / ${fiche.ville || ''}`, 'Profession': fiche.profession,
            'Type d’adhésion': fiche.typeAdhesion, 'Motivation': fiche.motivation, 'Compétences': fiche.competences,
            'Urgence': `${fiche.urgenceNom || ''} ${fiche.urgenceLien || ''} ${fiche.urgenceContacts || ''}`,
            'Compte': fiche.user?.compte?.numeroCompte || '—',
          }).map(([k,v]) => (
            <div key={k} style={{ display:'flex', gap:12, padding:'7px 0', borderBottom:`1px solid ${C.borderLight}`, fontSize:13 }}>
              <span style={{ width:170, color:C.textMuted, flexShrink:0 }}>{k}</span><span style={{ fontWeight:600, whiteSpace:'pre-line' }}>{v || '—'}</span>
            </div>
          ))}
          {fiche.piecesStatut && <div style={{ marginTop:10, fontSize:12, color:C.textMuted }}>Pièces : {fiche.piecesStatut}</div>}
          <div style={{ display:'flex', gap:10, marginTop:20 }}>
            {fiche.statut !== 'ACTIF' && <Btn loading={actionLoading} onClick={()=>action(fiche.id,'activer')} style={{ background:C.green, color:'#fff', border:'none' }}>✓ Valider le paiement et activer</Btn>}
            {fiche.statut !== 'REJETE' && <Btn variant="danger" loading={actionLoading} onClick={()=>action(fiche.id,'rejeter')}>Rejeter</Btn>}
          </div>
        </Modal>
      )}
    </div>
  );
}
