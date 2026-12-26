import React, { useState } from 'react';
import {
  Cloud,
  ShieldCheck,
  Smartphone,
  WifiOff,
  ArrowRight,
  LogOut,
  Clock,
  KeyRound,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { ASSET_IMAGES } from '../types';
import { PWAInstallButton } from './ui/PWAInstallButton';

export const LoginScreen: React.FC = () => {
  const {
    signInWithGoogle,
    enterLocalMode,
    authError,
    user,
    profile,
    logout,
    isOnline,
    licenseInfo,
    activateTrial7Days,
    activateLicenseKey,
  } = useApp();

  const [showKeyForm, setShowKeyForm] = useState(false);
  const [licenseInput, setLicenseInput] = useState('');
  const [licenseFeedback, setLicenseFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [activating, setActivating] = useState(false);

  const handleActivateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setActivating(true);
    const res = await activateLicenseKey(licenseInput);
    setLicenseFeedback(res);
    if (res.ok) setLicenseInput('');
    setActivating(false);
  };

  const handleStartTrial = async () => {
    setActivating(true);
    await activateTrial7Days();
    setLicenseFeedback({
      ok: true,
      message: 'Essai gratuit 7 jours activé. La connexion Google Cloud Sync est maintenant disponible.',
    });
    setActivating(false);
  };

  // Signed in but waiting for Gérant approval
  if (user && profile && !profile.active) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-7 space-y-5">
          <div className="flex items-center gap-3 text-amber-700">
            <Clock className="w-6 h-6 shrink-0" />
            <h1 className="text-xl font-semibold text-slate-900">Compte en attente de validation</h1>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            Votre compte <strong className="text-slate-900">{user.email}</strong> est bien authentifié, mais l’accès aux données de l’agence doit être activé par le gérant dans <em>Paramètres → Équipe & rôles</em>.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="button"
              onClick={enterLocalMode}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Ouvrir en mode local
            </button>
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-lg bg-slate-900 text-sm font-medium text-white hover:bg-slate-800 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Se déconnecter</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#F7F8FA]">
      {/* Left visual panel */}
      <div className="relative hidden lg:flex lg:col-span-7 overflow-hidden bg-slate-900">
        <img
          src={ASSET_IMAGES.hero}
          alt="Agence de location de voitures à Antananarivo, Madagascar"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-slate-950/20" />
        <div className="relative z-10 flex flex-col justify-between p-12 text-white w-full">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#0D6E5E] flex items-center justify-center font-bold text-lg tracking-tight">
              M
            </div>
            <span className="text-xl font-bold tracking-tight font-display">MadaFleet</span>
          </div>

          <div className="max-w-xl space-y-5">
            <h1 className="text-4xl font-bold leading-tight tracking-tight">
              Votre agence de location à Madagascar, fiable avec ou sans Internet.
            </h1>
            <p className="text-slate-200 text-base leading-relaxed">
              Pilotez la flotte, les réservations sans doublon, les départs et retours, les paiements MVola / Orange Money / Airtel Money, les contrats et factures signés à l’écran, avec export PDF et partage WhatsApp/Gmail.
            </p>
            <div className="grid grid-cols-3 gap-6 pt-6 border-t border-white/15 text-sm">
              <div>
                <div className="font-semibold text-white">Offline-first</div>
                <div className="text-slate-300 text-xs mt-1">Cache local persistant et synchro automatique</div>
              </div>
              <div>
                <div className="font-semibold text-white">Licence V3</div>
                <div className="text-slate-300 text-xs mt-1">Essai 7 jours ou clé RMLala pour le Cloud</div>
              </div>
              <div>
                <div className="font-semibold text-white">Rôles stricts</div>
                <div className="text-slate-300 text-xs mt-1">Accès Gérant et Agent sécurisés par Firebase</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right auth panel */}
      <div className="lg:col-span-5 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div className="lg:hidden flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#0D6E5E] text-white flex items-center justify-center font-bold text-lg">
              M
            </div>
            <div>
              <div className="text-lg font-bold tracking-tight text-slate-900">MadaFleet</div>
              <div className="text-xs text-slate-500">Gestion de location · Madagascar</div>
            </div>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">Espace équipe</h2>
            <p className="text-sm text-slate-600">
              Application réservée au gérant et aux agents. Devise : Ariary (Ar).
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            {/* License status / gate for Google Cloud Sync */}
            {licenseInfo.cloudUnlocked ? (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-medium text-[#0D6E5E]">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{licenseInfo.label}</span>
                </div>
                <button
                  type="button"
                  onClick={signInWithGoogle}
                  disabled={!isOnline}
                  className="w-full min-h-[48px] flex items-center justify-center gap-3 rounded-xl bg-[#0D6E5E] text-white font-medium text-sm hover:bg-[#095246] disabled:opacity-50 transition-colors cursor-pointer px-4"
                >
                  <Cloud className="w-4 h-4 shrink-0" />
                  <span>Continuer avec Google (Cloud Sync)</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                    {licenseInfo.status === 'expired' ? (
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    ) : (
                      <KeyRound className="w-4 h-4 text-[#0D6E5E] shrink-0" />
                    )}
                    <span>
                      {licenseInfo.status === 'expired'
                        ? licenseInfo.label
                        : 'Synchronisation Cloud Google verrouillée (Règles V3)'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {licenseInfo.status === 'expired'
                      ? 'Votre licence est expirée : la consultation locale et l’export PDF/CSV restent accessibles, mais la synchro Firebase et les nouvelles écritures sont suspendues jusqu’au renouvellement.'
                      : 'Activez l’essai gratuit de 7 jours ou saisissez votre code de licence RMLala pour débloquer la synchronisation Google Firebase.'}
                  </p>
                </div>

                {licenseInfo.status !== 'expired' && (
                  <button
                    type="button"
                    onClick={handleStartTrial}
                    disabled={activating}
                    className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-[#0D6E5E] text-white font-medium text-sm hover:bg-[#095246] disabled:opacity-50 transition-colors cursor-pointer px-4"
                  >
                    <Sparkles className="w-4 h-4 shrink-0" />
                    <span>Démarrer l’essai gratuit 7 jours</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowKeyForm((v) => !v)}
                  className="w-full min-h-[42px] flex items-center justify-center gap-2 rounded-xl border border-slate-200 text-slate-700 font-medium text-xs hover:bg-slate-50 transition-colors cursor-pointer px-4"
                >
                  <KeyRound className="w-3.5 h-3.5 shrink-0" />
                  <span>{showKeyForm ? 'Masquer la saisie de clé' : 'Déjà licencié · Saisir un code RMLala'}</span>
                </button>

                {showKeyForm && (
                  <form onSubmit={handleActivateKey} className="space-y-2.5 pt-1">
                    <input
                      type="text"
                      value={licenseInput}
                      onChange={(e) => setLicenseInput(e.target.value)}
                      placeholder="Ex: RML-MF3-M2026-8841"
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-[#0D6E5E]/25 focus:border-[#0D6E5E]"
                    />
                    <button
                      type="submit"
                      disabled={activating || !licenseInput.trim()}
                      className="w-full min-h-[42px] rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                    >
                      Valider le code de licence
                    </button>
                  </form>
                )}
              </div>
            )}

            {licenseFeedback && (
              <p
                className={`text-xs rounded-lg px-3 py-2 border ${
                  licenseFeedback.ok
                    ? 'text-emerald-800 bg-emerald-50 border-emerald-200'
                    : 'text-red-700 bg-red-50 border-red-200'
                }`}
              >
                {licenseFeedback.message}
              </p>
            )}

            <div className="relative py-1">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-100" />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="bg-white px-3 text-slate-400">ou</span>
              </div>
            </div>

            <button
              type="button"
              onClick={enterLocalMode}
              className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-slate-800 font-medium text-sm hover:bg-slate-50 transition-colors cursor-pointer px-4"
            >
              <WifiOff className="w-4 h-4 text-slate-500 shrink-0" />
              <span>Utiliser en mode local hors ligne</span>
              <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>

            {authError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {authError}
              </p>
            )}

            {!isOnline && (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                Aucun réseau détecté. Utilisez le mode local hors ligne pour travailler immédiatement ; vos données resteront sauvegardées sur cet appareil.
              </p>
            )}
          </div>

          <div className="space-y-2.5 text-xs text-slate-500">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#0D6E5E] shrink-0" />
              <span>Chiffrement & règles d’accès strictes par rôle sur Cloud Firestore</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Smartphone className="w-4 h-4 text-[#0D6E5E] shrink-0" />
              <span>Installable sur Android & iOS comme application autonome (PWA)</span>
            </div>
          </div>

          <PWAInstallButton />
        </div>
      </div>
    </div>
  );
};
