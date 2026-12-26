import React from 'react';
import {
  ArrowRight,
  BellRing,
  Car,
  ClipboardList,
  CreditCard,
  FileSignature,
  HardDriveDownload,
  KeyRound,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  Users,
  Wrench,
} from 'lucide-react';
import type { AppRoute } from '../types';

interface Props {
  onNavigate: (route: AppRoute) => void;
}

const STEPS: Array<{
  title: string;
  desc: string;
  route: AppRoute;
  cta: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    title: '1. Configurer l’agence & la TVA optionnelle',
    desc: 'Dans Réglages → Agence, TVA & Contrat, renseignez NIF, STAT, RCS et conditions générales. La TVA est désactivée par défaut (régime HT) : activez-la (20 % modifiable) uniquement si votre agence y est soumise.',
    route: 'settings',
    cta: 'Ouvrir Réglages',
    icon: ShieldCheck,
  },
  {
    title: '2. Enregistrer la flotte',
    desc: 'Ajoutez vos véhicules avec tarifs/jour, caution, kilométrage, date d’assurance, visite technique et prochaine vidange pour déclencher automatiquement les alertes push.',
    route: 'vehicles',
    cta: 'Ouvrir Flotte',
    icon: Car,
  },
  {
    title: '3. Gérer clients & chauffeurs',
    desc: 'Créez les fiches clients (CIN/Passeport, permis) et vos chauffeurs avec leur taux de prime/jour, l’échéance de leur permis et le suivi des primes versées.',
    route: 'drivers',
    cta: 'Ouvrir Chauffeurs',
    icon: UserCheck,
  },
  {
    title: '4. Créer une réservation & suivre le planning',
    desc: 'Saisissez la période avec ou sans chauffeur (sélection depuis votre liste de chauffeurs) sans risque de double réservation. Consultez le Planning (Agenda sur téléphone, Gantt sur ordinateur).',
    route: 'reservations',
    cta: 'Ouvrir Réservations',
    icon: ClipboardList,
  },
  {
    title: '5. Encaisser les paiements & cautions',
    desc: 'Enregistrez espèces, MVola, Orange Money, Airtel Money ou virement. Générez un reçu PDF imprimable et partageable par WhatsApp ou Gmail.',
    route: 'payments',
    cta: 'Ouvrir Paiements',
    icon: CreditCard,
  },
  {
    title: '6. Signer contrats & factures PDF',
    desc: 'Signez directement au doigt ou au stylet sur l’écran (contrat ET facture), prévisualisez, imprimez et transférez par WhatsApp ou Gmail avec l’historique complet du client.',
    route: 'documents',
    cta: 'Ouvrir Documents',
    icon: FileSignature,
  },
  {
    title: '7. Suivre l’atelier & les dépenses',
    desc: 'Personnalisez vos catégories de maintenance, bloquez un véhicule en réparation et saisissez toutes vos dépenses d’exploitation depuis Finance → Dépenses & Charges.',
    route: 'maintenance',
    cta: 'Ouvrir Atelier',
    icon: Wrench,
  },
  {
    title: '8. Piloter CA, résultat & cash-flow',
    desc: 'Comparez Chiffre d’affaires HT/TTC, charges détaillées (dépenses + atelier), marge, résultat net et trésorerie réelle (encaissements, décaissements, créances, dettes/cautions). Touchez l’icône (i) sur chaque KPI pour afficher sa formule.',
    route: 'finance',
    cta: 'Ouvrir Finance',
    icon: TrendingUp,
  },
  {
    title: '9. Sauvegarder localement & sécuriser le Cloud',
    desc: 'Avant chaque suppression, restauration Cloud ou import JSON, un point de restauration interne est créé automatiquement (jusqu’à 8 points). Connectez votre dossier Download/backup (ou utilisez l’APK Android) pour les sauvegardes quotidiennes automatiques, et comparez toujours Local vs Cloud avant d’envoyer.',
    route: 'settings',
    cta: 'Ouvrir Synchro & Sauvegardes',
    icon: HardDriveDownload,
  },
];

export const GuideView: React.FC<Props> = ({ onNavigate }) => {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Guide utilisateur</h1>
        <p className="text-sm text-slate-500 mt-1">
          Parcours complet pour exploiter MadaFleet au quotidien, hors ligne et en toute sécurité.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {STEPS.map((s) => {
          const Icon = s.icon;
          return (
            <div
              key={s.title}
              className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-center gap-2.5 text-slate-900 font-semibold text-sm">
                  <div className="w-8 h-8 rounded-lg bg-[#0D6E5E]/10 text-[#0D6E5E] flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <span>{s.title}</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{s.desc}</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate(s.route)}
                className="inline-flex items-center gap-1.5 self-start text-xs font-semibold text-[#0D6E5E] hover:underline cursor-pointer"
              >
                <span>{s.cta}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2">
          <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
            <KeyRound className="w-4 h-4 text-[#0D6E5E]" />
            <span>Licence & mode hors ligne</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Activez l’essai gratuit 7 jours ou votre clé de licence pour activer la sauvegarde Cloud. Si la licence expire, vos données locales et les exports PDF/CSV restent ouverts.
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2">
          <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
            <BellRing className="w-4 h-4 text-[#0D6E5E]" />
            <span>Alertes Push automatiques</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Dans <em>Réglages → Alertes Push</em>, choisissez votre délai d’avance (7 à 60 jours) et autorisez les notifications pour être averti avant l’échéance des assurances, visites techniques, vidanges et permis chauffeurs.
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2">
          <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
            <Users className="w-4 h-4 text-[#0D6E5E]" />
            <span>Protection anti-erreur & réinitialisation</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            La synchro Cloud automatique est désactivée par défaut et se met en pause dès qu’une ligne est supprimée. Un bandeau d’alerte permet d’<strong>Annuler</strong> aussitôt ou de <strong>Comparer Local / Cloud</strong>. Depuis <em>Réglages</em>, vous pouvez aussi exporter/importer un fichier <code>.json</code> ou effacer les données d’exemple.
          </p>
        </div>
      </div>
    </div>
  );
};
