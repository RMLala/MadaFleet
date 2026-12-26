import React from 'react';
import {
  ArrowRight,
  Building2,
  Car,
  Users,
  CalendarPlus,
  FileSignature,
  Wrench,
  CreditCard,
  BarChart3,
  ShieldCheck,
  WifiOff,
  Smartphone,
  KeyRound,
  Copy,
  Check,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { APP_IDENTIFIERS, type AppRoute } from '../types';

interface GuideViewProps {
  onNavigate: (route: AppRoute) => void;
}

const STEPS: Array<{
  num: string;
  title: string;
  desc: string;
  tips: string;
  route: AppRoute;
  cta: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    num: '01',
    title: 'Configurer l’agence, NIF/STAT, TVA et licence V3',
    desc: 'Renseignez le nom commercial, l’adresse, les identifiants fiscaux malgaches (NIF, STAT, RCS), le taux de TVA modifiable (20 % par défaut), les pénalités de retard et les conditions du contrat.',
    tips: 'La désactivation de la TVA recalcule automatiquement les nouvelles réservations en HT.',
    route: 'settings',
    cta: 'Ouvrir Paramètres',
    icon: Building2,
  },
  {
    num: '02',
    title: 'Enregistrer la flotte et ses échéances',
    desc: 'Ajoutez chaque véhicule avec ses tarifs journaliers (avec/sans chauffeur), sa caution, son kilométrage et les dates d’expiration d’assurance et de visite technique.',
    tips: 'Les photos sont compressées localement pour rester disponibles même sans Internet.',
    route: 'vehicles',
    cta: 'Gérer les véhicules',
    icon: Car,
  },
  {
    num: '03',
    title: 'Créer les fiches clients',
    desc: 'Saisissez le CIN ou passeport, le numéro de permis, le téléphone (format Madagascar pour WhatsApp) et l’e-mail (pour Gmail).',
    tips: 'Le total général des locations et du chiffre d’affaires par client s’affiche en bas du tableau.',
    route: 'clients',
    cta: 'Voir les clients',
    icon: Users,
  },
  {
    num: '04',
    title: 'Réserver, prolonger et contrôler les départs / retours',
    desc: 'Créez une réservation avec ou sans chauffeur. L’application bloque toute double réservation sur le même véhicule. À la remise des clés et au retour, saisissez kilométrage, niveau de carburant et frais éventuels.',
    tips: 'Le planning bascule automatiquement en vue Agenda lisible sur téléphone.',
    route: 'reservations',
    cta: 'Ouvrir Réservations',
    icon: CalendarPlus,
  },
  {
    num: '05',
    title: 'Signer contrats et factures, puis envoyer',
    desc: 'Faites signer le client et l’agent directement à l’écran sur le contrat ET sur la facture. Visualisez l’aperçu PDF, imprimez ou transférez via WhatsApp/Gmail avec un message pré-rempli contenant l’historique du client.',
    tips: 'Hors ligne, une facture reçoit un numéro provisoire PROV-… puis est convertie en FAC-YYYY-NNNN au retour du réseau.',
    route: 'documents',
    cta: 'Accéder aux Documents',
    icon: FileSignature,
  },
  {
    num: '06',
    title: 'Encaisser paiements et cautions',
    desc: 'Enregistrez les acomptes, soldes, cautions et restitutions en espèces, MVola, Orange Money, Airtel Money ou virement. Chaque ligne permet d’ouvrir un reçu PDF imprimable.',
    tips: 'Utilisez le filtre et le tri pour vérifier rapidement les encaissements par canal.',
    route: 'payments',
    cta: 'Gérer les paiements',
    icon: CreditCard,
  },
  {
    num: '07',
    title: 'Suivre la maintenance et ses catégories personnalisées',
    desc: 'Planifiez vidanges, pneus, freins, réparations ou visites techniques. Cochez « Bloquer le véhicule » pour empêcher une location pendant l’immobilisation, et « Payée » pour impacter le cash-flow.',
    tips: 'Ajoutez, renommez ou supprimez vos propres catégories dans « Gérer les catégories ».',
    route: 'maintenance',
    cta: 'Ouvrir Maintenance',
    icon: Wrench,
  },
  {
    num: '08',
    title: 'Analyser résultat d’exploitation et cash-flow',
    desc: 'Consultez deux blocs distincts : le compte de résultat (CA HT/TTC, produits, charges, marge, résultat net) et la trésorerie réelle (encaissements, décaissements, cash-flow, créances clients, dettes).',
    tips: 'Tous les indicateurs KPI et lignes de tableau pointent vers leurs détails.',
    route: 'finance',
    cta: 'Voir Résultats & Finance',
    icon: BarChart3,
  },
];

export const GuideView: React.FC<GuideViewProps> = ({ onNavigate }) => {
  const { pushToast } = useApp();
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  const copyText = async (label: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedId(label);
      pushToast(`${label} copié.`, 'success');
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      pushToast('Copie impossible sur cet appareil.', 'warning');
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6">
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
          Guide utilisateur & parcours complet
        </h1>
        <p className="text-sm text-slate-600 mt-1.5 max-w-3xl leading-relaxed">
          Suivez ces 8 étapes pour exploiter MadaFleet de bout en bout, hors ligne comme en synchronisation Cloud Firebase.
        </p>
      </div>

      {/* Step-by-step workflow */}
      <div className="grid gap-3 md:grid-cols-2">
        {STEPS.map((step) => {
          const Icon = step.icon;
          return (
            <div
              key={step.num}
              className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-[#E8F4F1] text-[#0D6E5E] flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <span className="text-xs font-mono font-semibold text-slate-400">ÉTAPE {step.num}</span>
                  </div>
                </div>
                <h2 className="text-base font-semibold text-slate-900">{step.title}</h2>
                <p className="text-sm text-slate-600 leading-relaxed">{step.desc}</p>
                <p className="text-xs text-[#0D6E5E] bg-[#F2F8F6] rounded-lg px-3 py-2">{step.tips}</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate(step.route)}
                className="inline-flex items-center justify-between min-h-[42px] px-3.5 rounded-xl border border-slate-200 text-sm font-medium text-slate-800 hover:bg-slate-50 cursor-pointer transition-colors"
              >
                <span>{step.cta}</span>
                <ArrowRight className="w-4 h-4 text-slate-400" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Operational FAQ / Resale & Offline Rules */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
            <KeyRound className="w-4 h-4 text-[#0D6E5E]" />
            <span>Licence V3 & expiration</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Au démarrage, la connexion Google Firebase est masquée jusqu’à l’activation de l’<strong>essai 7 jours</strong> ou la saisie d’une <strong>clé RMLala</strong> (ex. <code className="font-mono text-slate-800">RML-MF3-M2026-8841</code>).
          </p>
          <p className="text-xs text-slate-600 leading-relaxed">
            En cas d’expiration : les données locales ne sont <strong>jamais perdues</strong>. La lecture, la recherche et les exports PDF/CSV restent ouverts ; seules la synchro Cloud et les nouvelles écritures se mettent en pause jusqu’au renouvellement.
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
            <ShieldCheck className="w-4 h-4 text-[#0D6E5E]" />
            <span>Vente à plusieurs agences (Gérant)</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Votre compte Google (<code className="font-mono text-slate-800">lalainaadclick@gmail.com</code>) est configuré comme administrateur initial dans les règles de sécurité Firestore.
          </p>
          <p className="text-xs text-slate-600 leading-relaxed">
            Pour vendre l’application à une autre agence : option A (recommandée) — dupliquer un projet Firebase dédié par client et changer l’e-mail bootstrap ; option B — faire évoluer le schéma vers un <code className="font-mono text-slate-800">agencyId</code> isolant chaque acheteur dans le même projet.
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
            <WifiOff className="w-4 h-4 text-[#0D6E5E]" />
            <span>Conflits hors ligne</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            <strong>Double réservation :</strong> si deux agents réservent le même véhicule hors ligne, la synchronisation conserve les deux fiches et lève une alerte de conflit pour que le gérant tranche (conserver / annuler).
          </p>
          <p className="text-xs text-slate-600 leading-relaxed">
            <strong>Numéros de facture :</strong> hors ligne, attribution d’un numéro unique <code className="font-mono text-slate-800">PROV-DEV-YYYY-SEQ</code>, converti au retour du réseau en <code className="font-mono text-slate-800">FAC-YYYY-NNNN</code> via transaction atomique.
          </p>
        </div>
      </div>

      {/* App Identifiers */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2 text-slate-900 font-semibold">
          <Smartphone className="w-4 h-4 text-[#0D6E5E]" />
          <span>Identifiants techniques de l’application</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { label: 'ID Android Release (APK)', value: APP_IDENTIFIERS.androidPackageId },
            { label: 'Firebase Project ID', value: APP_IDENTIFIERS.firebaseProjectId },
            { label: 'Firebase Web App ID', value: APP_IDENTIFIERS.firebaseWebAppId },
            { label: 'Firestore Database ID', value: APP_IDENTIFIERS.firestoreDatabaseId },
            { label: 'Applet ID', value: APP_IDENTIFIERS.appletId },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-500">{item.label}</div>
                <div className="text-xs font-mono text-slate-900 truncate mt-0.5">{item.value}</div>
              </div>
              <button
                type="button"
                onClick={() => copyText(item.label, item.value)}
                className="w-9 h-9 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-100 shrink-0 cursor-pointer"
                aria-label={`Copier ${item.label}`}
              >
                {copiedId === item.label ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
