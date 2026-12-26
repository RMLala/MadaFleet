import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  ShieldCheck,
  Smartphone,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { ASSET_IMAGES } from '../types';
import { PWAInstallButton } from './ui/PWAInstallButton';

export const LoginScreen: React.FC = () => {
  const {
    enterLocalMode,
    enterCloudMode,
    isOnline,
    licenseInfo,
    appforgeBusy,
    activateTrial7Days,
    activateLicenseKey,
  } = useApp();

  const [showKeyForm, setShowKeyForm] = useState(false);
  const [licenseInput, setLicenseInput] = useState('');
  const [licenseFeedback, setLicenseFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const handleActivateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await activateLicenseKey(licenseInput);
    setLicenseFeedback(res);
    if (res.ok) setLicenseInput('');
  };

  const handleStartTrial = async () => {
    const res = await activateTrial7Days();
    setLicenseFeedback(res);
  };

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
            <img
              src="/pwa-192x192.png"
              alt="MadaFleet"
              className="w-10 h-10 rounded-xl object-cover shrink-0 shadow-sm ring-1 ring-white/20"
            />
            <span className="text-xl font-bold tracking-tight font-display">MadaFleet</span>
          </div>

          <div className="max-w-xl space-y-5">
            <h1 className="text-4xl font-bold leading-tight tracking-tight">
              Votre agence de location à Madagascar, fiable avec ou sans Internet.
            </h1>
            <p className="text-slate-200 text-base leading-relaxed">
              Pilotez la flotte, les réservations sans doublon, les chauffeurs et primes, les paiements MVola / Orange Money / Airtel Money, les contrats et factures signés à l’écran, avec export PDF et partage WhatsApp/Gmail.
            </p>
            <div className="grid grid-cols-3 gap-6 pt-6 border-t border-white/15 text-sm">
              <div>
                <div className="font-semibold text-white">Offline-first</div>
                <div className="text-slate-300 text-xs mt-1">Stockage local fiable et sauvegarde Cloud automatique</div>
              </div>
              <div>
                <div className="font-semibold text-white">Essai 7 jours</div>
                <div className="text-slate-300 text-xs mt-1">Activation rapide par essai ou clé de licence</div>
              </div>
              <div>
                <div className="font-semibold text-white">Alertes auto</div>
                <div className="text-slate-300 text-xs mt-1">Rappels assurance, visite technique et permis</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right panel */}
      <div className="lg:col-span-5 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div className="lg:hidden flex items-center gap-3">
            <img
              src="/pwa-192x192.png"
              alt="MadaFleet"
              className="w-10 h-10 rounded-xl object-cover shrink-0 shadow-xs"
            />
            <div>
              <div className="text-lg font-bold tracking-tight text-slate-900">MadaFleet</div>
              <div className="text-xs text-slate-500">Gestion de location · Madagascar</div>
            </div>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">Ouvrir MadaFleet</h2>
            <p className="text-sm text-slate-600">
              Application de gestion d’agence. Devise : Ariary (Ar).
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            {licenseInfo.cloudUnlocked ? (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-medium text-[#0D6E5E]">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{licenseInfo.label}</span>
                </div>
                <button
                  type="button"
                  onClick={enterCloudMode}
                  className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-xl bg-[#0D6E5E] text-white font-medium text-sm hover:bg-[#095246] transition-colors cursor-pointer px-4"
                >
                  <span>Entrer dans l’application</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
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
                        : 'Activation de la sauvegarde Cloud'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {licenseInfo.status === 'expired'
                      ? 'Votre licence est expirée. Vos données locales et exports PDF/CSV restent accessibles.'
                      : 'Démarrez l’essai gratuit de 7 jours ou saisissez votre clé de licence pour activer la sauvegarde Cloud.'}
                  </p>
                </div>

                {licenseInfo.status !== 'expired' && (
                  <button
                    type="button"
                    onClick={handleStartTrial}
                    disabled={appforgeBusy || !isOnline}
                    className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-[#0D6E5E] text-white font-medium text-sm hover:bg-[#095246] disabled:opacity-50 transition-colors cursor-pointer px-4"
                  >
                    <Sparkles className="w-4 h-4 shrink-0" />
                    <span>{appforgeBusy ? 'Activation…' : 'Démarrer l’essai gratuit 7 jours'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowKeyForm((v) => !v)}
                  className="w-full min-h-[42px] flex items-center justify-center gap-2 rounded-xl border border-slate-200 text-slate-700 font-medium text-xs hover:bg-slate-50 transition-colors cursor-pointer px-4"
                >
                  <KeyRound className="w-3.5 h-3.5 shrink-0" />
                  <span>{showKeyForm ? 'Masquer la saisie' : 'J’ai déjà une clé de licence'}</span>
                </button>

                {showKeyForm && (
                  <form onSubmit={handleActivateKey} className="space-y-2.5 pt-1">
                    <input
                      type="text"
                      value={licenseInput}
                      onChange={(e) => setLicenseInput(e.target.value)}
                      placeholder="APF-XXXXX-XXXXX-XXXXX-XXXXX"
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-[#0D6E5E]/25 focus:border-[#0D6E5E]"
                    />
                    <button
                      type="submit"
                      disabled={appforgeBusy || !licenseInput.trim() || !isOnline}
                      className="w-full min-h-[42px] rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                    >
                      {appforgeBusy ? 'Vérification…' : 'Activer la licence'}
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
              <span>Continuer en mode hors ligne</span>
              <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>

            {!isOnline && (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                Aucun réseau détecté. Toutes vos données restent sauvegardées localement sur cet appareil.
              </p>
            )}
          </div>

          <div className="space-y-2.5 text-xs text-slate-500">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#0D6E5E] shrink-0" />
              <span>Sauvegarde Cloud sécurisée Cloudflare & fonctionnement hors ligne</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Smartphone className="w-4 h-4 text-[#0D6E5E] shrink-0" />
              <span>Compatible téléphone Android (APK / PWA) et ordinateur</span>
            </div>
          </div>

          <PWAInstallButton />
        </div>
      </div>
    </div>
  );
};
