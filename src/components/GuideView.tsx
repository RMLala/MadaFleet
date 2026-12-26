import React from 'react';
import {
  ArrowRight,
  BellRing,
  Car,
  ClipboardList,
  CreditCard,
  FileSignature,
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
    desc: 'Renseignez NIF, STAT, RCS, conditions de contrat et activez la TVA (20 % par défaut) uniquement si votre agence y est soumise. Vous pouvez aussi effacer les données d’exemple pour repartir d’une base vierge.',
    route: 'settings',
    cta: 'Ouvrir Réglages',
    icon: ShieldCheck,
  },
  {
    title: '2. Enregistrer la flotte',
    desc: 'Ajoutez vos véhicules avec tarifs/jour, caution, kilométrage, date d’assurance et de visite technique pour déclencher automatiquement les alertes push.',
    route: 'vehicles',
    cta: 'Ouvrir Flotte',
    icon: Car,
  },
  {
    title: '3. Gérer clients & chauffeurs',
    desc: 'Créez les fiches clients (CIN/Passeport, permis) et vos chauffeurs avec leur taux de prime/jour et l’échéance de leur permis.',
    route: 'drivers',
    cta: 'Ouvrir Chauffeurs',
    icon: UserCheck,
  },
  {
    title: '4. Créer une réservation & suivre le planning',
    desc: 'Saisissez la période avec ou sans chauffeur sans risque de double réservation. Consultez le Planning (mode Agenda sur téléphone, Gantt sur ordinateur).',
    route: 'reservations',
    cta: 'Ouvrir Réservations',
    icon: ClipboardList,
  },
  {
    title: '5. Encaisser les paiements & cautions',
    desc: 'Enregistrez espèces, MVola, Orange Money, Airtel Money ou virement. Générez un reçu PDF partageable par WhatsApp ou Gmail.',
    route: 'payments',
    cta: 'Ouvrir Paiements',
    icon: CreditCard,
  },
  {
    title: '6. Signer contrats & factures PDF',
    desc: 'Signez directement au doigt ou au stylet sur l’écran (contrat ET facture), prévisualisez, imprimez et envoyez avec l’historique du client.',
    route: 'documents',
    cta: 'Ouvrir Documents',
    icon: FileSignature,
  },
  {
    title: '7. Suivre l’atelier & les dépenses',
    desc: 'Personnalisez vos catégories de maintenance, bloquez un véhicule en réparation et saisissez toutes vos dépenses d’exploitation.',
    route: 'maintenance',
    cta: 'Ouvrir Atelier',
    icon: Wrench,
  },
  {
    title: '8. Piloter CA, résultat & cash-flow',
    desc: 'Comparez Chiffre d’affaires HT/TTC, charges détaillées, marge, résultat net et trésorerie réelle (encaissements, décaissements, créances, cautions/dettes). Survolez ou touchez l’icône (i) sur chaque KPI pour voir sa formule.',
    route: 'finance',
    cta: 'Ouvrir Finance',
    icon: TrendingUp,
  },
];

export const GuideView: React.FC<Props> = ({ onNavigate }) => {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Guide utilisateur</h1>
        <p className="text-sm text-slate-500 mt-1">
          Parcours recommandé pour exploiter MadaFleet au quotidien, avec ou sans Internet.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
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
            <span>Licence & expiration</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Activez l’essai gratuit 7 jours ou saisissez votre clé de licence pour activer la sauvegarde Cloud. Si la licence expire, toutes vos données locales et les exports PDF/CSV restent accessibles.
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2">
          <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
            <BellRing className="w-4 h-4 text-[#0D6E5E]" />
            <span>Notifications automatiques</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Dans <em>Réglages → Alertes & Notifications</em>, autorisez les notifications pour être averti automatiquement avant l’échéance des assurances, visites techniques, vidanges et permis chauffeurs.
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2">
          <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
            <Users className="w-4 h-4 text-[#0D6E5E]" />
            <span>Données locales & réinitialisation</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Tout fonctionne même sans réseau. Depuis <em>Réglages</em>, vous pouvez sauvegarder/restaurer sur le Cloud ou effacer les données d’exemple pour démarrer avec votre vraie flotte.
          </p>
        </div>
      </div>
    </div>
  );
};
