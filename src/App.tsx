import React, { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  Car,
  ClipboardList,
  CreditCard,
  FileSignature,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  Settings,
  Sparkles,
  TrendingUp,
  Users,
  Wifi,
  WifiOff,
  Wrench,
  X,
} from 'lucide-react';
import { AppProvider, useApp } from './contexts/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginScreen } from './components/LoginScreen';
import { DashboardView } from './components/DashboardView';
import { VehiclesView } from './components/VehiclesView';
import { ClientsView } from './components/ClientsView';
import { ReservationsView } from './components/ReservationsView';
import { PaymentsView } from './components/PaymentsView';
import { DocumentsView } from './components/DocumentsView';
import { MaintenanceView } from './components/MaintenanceView';
import { FinanceView } from './components/FinanceView';
import { PlanningView } from './components/PlanningView';
import { SettingsView } from './components/SettingsView';
import { GuideView } from './components/GuideView';
import { PWAInstallButton } from './components/ui/PWAInstallButton';
import type { AppRoute } from './types';

interface NavItem {
  id: AppRoute;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: 'Pilotage',
    items: [
      { id: 'dashboard', label: 'Tableau de bord', shortLabel: 'Tableau', icon: LayoutDashboard },
      { id: 'planning', label: 'Planning', shortLabel: 'Planning', icon: Calendar },
    ],
  },
  {
    title: 'Exploitation',
    items: [
      { id: 'reservations', label: 'Réservations', shortLabel: 'Résas', icon: ClipboardList },
      { id: 'vehicles', label: 'Flotte', shortLabel: 'Flotte', icon: Car },
      { id: 'clients', label: 'Clients', shortLabel: 'Clients', icon: Users },
      { id: 'maintenance', label: 'Maintenance', shortLabel: 'Atelier', icon: Wrench },
    ],
  },
  {
    title: 'Finance & Documents',
    items: [
      { id: 'payments', label: 'Paiements & Cautions', shortLabel: 'Paiements', icon: CreditCard },
      { id: 'documents', label: 'Contrats & Factures', shortLabel: 'Documents', icon: FileSignature },
      { id: 'finance', label: 'Résultats & Trésorerie', shortLabel: 'Finance', icon: TrendingUp },
    ],
  },
  {
    title: 'Système',
    items: [
      { id: 'settings', label: 'Synchro & Paramètres', shortLabel: 'Réglages', icon: Settings },
      { id: 'guide', label: 'Guide utilisateur', shortLabel: 'Guide', icon: BookOpen },
    ],
  },
];

const AppShell: React.FC = () => {
  const {
    authReady,
    workspaceMode,
    user,
    profile,
    isAdmin,
    isOnline,
    isSyncing,
    hasFirestorePendingWrites,
    pendingMutations,
    conflicts,
    toasts,
    dismissToast,
    syncNow,
    logout,
    agency,
    licenseInfo,
  } = useApp();

  const [route, setRoute] = useState<AppRoute>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [autoOpenNewRes, setAutoOpenNewRes] = useState(false);
  const [docTargetResId, setDocTargetResId] = useState<string | null>(null);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-slate-600">
          <div className="w-10 h-10 rounded-xl bg-[#0D6E5E] text-white flex items-center justify-center font-bold text-xl">
            M
          </div>
          <div className="text-sm font-medium">Chargement de MadaFleet…</div>
        </div>
      </div>
    );
  }

  // Gate: require either signed-in active staff OR explicit local offline mode
  const isAuthorized = workspaceMode === 'local' || Boolean(user && (isAdmin || profile?.active));
  if (!isAuthorized) {
    return <LoginScreen />;
  }

  const navigate = (next: AppRoute) => {
    setRoute(next);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const syncBadgeCount = pendingMutations.length + conflicts.length;
  const bottomTabs: AppRoute[] = ['dashboard', 'reservations', 'planning', 'finance'];

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#0D6E5E] text-white flex items-center justify-center font-bold text-base shrink-0">
            M
          </div>
          <div className="min-w-0">
            <div className="font-display font-bold text-base text-slate-900 truncate">MadaFleet</div>
            <div className="text-[11px] text-slate-500 truncate">{agency.name}</div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
          {NAV_GROUPS.map((group) => (
            <div key={group.title} className="space-y-1">
              <div className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {group.title}
              </div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = route === item.id;
                const showAlert = item.id === 'settings' && syncBadgeCount > 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#0D6E5E]/10 text-[#0D6E5E]'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="flex-1 text-left truncate">{item.label}</span>
                    {showAlert && (
                      <span className="font-mono text-[11px] font-semibold text-red-700">
                        {syncBadgeCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-slate-100 space-y-2.5">
          {/* Connectivity / Sync status */}
          <button
            type="button"
            onClick={() => (workspaceMode === 'firebase' && isOnline && licenseInfo.cloudUnlocked ? syncNow() : navigate('settings'))}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            {isSyncing ? (
              <RefreshCw className="w-3.5 h-3.5 text-[#0D6E5E] animate-spin shrink-0" />
            ) : isOnline ? (
              <Wifi className="w-3.5 h-3.5 text-[#0D6E5E] shrink-0" />
            ) : (
              <WifiOff className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            )}
            <span className="truncate font-medium">
              {!isOnline
                ? 'Hors ligne (cache actif)'
                : workspaceMode === 'local'
                ? 'Mode local hors ligne'
                : !licenseInfo.cloudUnlocked
                ? 'Synchro en pause (licence)'
                : hasFirestorePendingWrites || pendingMutations.length > 0
                ? `${pendingMutations.length || 1} en attente synchro`
                : 'Cloud synchronisé'}
            </span>
          </button>

          <PWAInstallButton compact />

          <div className="flex items-center justify-between gap-2 px-2 pt-1">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 truncate">
                {workspaceMode === 'local' ? 'Équipe locale' : profile?.displayName || user?.email}
              </div>
              <div className="text-[11px] text-slate-500">
                {isAdmin ? 'Gérant' : 'Agent'}
              </div>
            </div>
            <button
              type="button"
              onClick={logout}
              className="p-2 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 cursor-pointer shrink-0"
              title="Déconnexion"
              aria-label="Déconnexion"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Compact Mobile Top Bar (52px) */}
        <header className="lg:hidden sticky top-0 z-30 h-13 px-4 bg-white/95 backdrop-blur border-b border-slate-200 flex items-center justify-between gap-3 pt-safe">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-md bg-[#0D6E5E] text-white flex items-center justify-center font-bold text-sm shrink-0">
              M
            </div>
            <span className="font-display font-bold text-sm text-slate-900 truncate">MadaFleet</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigate('guide')}
              className="w-9 h-9 rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 cursor-pointer"
              aria-label="Guide utilisateur"
            >
              <BookOpen className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => navigate('settings')}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer shrink-0"
            >
              {isOnline ? (
                <Wifi className="w-3.5 h-3.5 text-[#0D6E5E]" />
              ) : (
                <WifiOff className="w-3.5 h-3.5 text-amber-600" />
              )}
              <span>{isOnline ? (syncBadgeCount > 0 ? `${syncBadgeCount}` : 'Synchro') : 'Hors ligne'}</span>
            </button>
          </div>
        </header>

        {/* Subtle V3 License banner when trial or expired */}
        {(licenseInfo.status === 'trial' || licenseInfo.status === 'expired') && (
          <div
            className={`px-4 sm:px-6 lg:px-8 py-2 text-xs flex flex-wrap items-center justify-between gap-2 border-b ${
              licenseInfo.status === 'expired'
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-[#F2F8F6] border-[#CFE5DF] text-[#0B5A4D]'
            }`}
          >
            <div className="flex items-center gap-2">
              {licenseInfo.status === 'expired' ? (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>
                {licenseInfo.status === 'expired'
                  ? `${licenseInfo.label} — Consultation locale et export PDF/CSV ouverts ; Cloud Sync suspendu.`
                  : `${licenseInfo.label} — Toutes les fonctions Cloud et hors ligne sont actives.`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => navigate('settings')}
              className="font-semibold underline whitespace-nowrap cursor-pointer"
            >
              Gérer la licence
            </button>
          </div>
        )}

        {/* Viewport */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-5 sm:py-7 pb-24 lg:pb-10 max-w-7xl w-full mx-auto">
          {route === 'dashboard' && (
            <DashboardView
              onNavigate={navigate}
              onQuickNewReservation={() => {
                setAutoOpenNewRes(true);
                navigate('reservations');
              }}
            />
          )}
          {route === 'vehicles' && <VehiclesView />}
          {route === 'clients' && <ClientsView />}
          {route === 'reservations' && (
            <ReservationsView
              autoOpenNew={autoOpenNewRes}
              onAutoOpenHandled={() => setAutoOpenNewRes(false)}
              onOpenDocuments={(resId) => {
                setDocTargetResId(resId);
                navigate('documents');
              }}
            />
          )}
          {route === 'payments' && <PaymentsView />}
          {route === 'documents' && <DocumentsView initialReservationId={docTargetResId} />}
          {route === 'maintenance' && <MaintenanceView />}
          {route === 'finance' && <FinanceView onNavigate={navigate} />}
          {route === 'planning' && <PlanningView onNavigate={navigate} />}
          {route === 'settings' && <SettingsView />}
          {route === 'guide' && <GuideView onNavigate={navigate} />}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (60px) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur border-t border-slate-200 pb-safe">
        <div className="grid grid-cols-5 h-15">
          {([
            { id: 'dashboard', label: 'Tableau', icon: LayoutDashboard },
            { id: 'reservations', label: 'Résas', icon: ClipboardList },
            { id: 'planning', label: 'Planning', icon: Calendar },
            { id: 'finance', label: 'Finance', icon: TrendingUp },
          ] as const).map((tab) => {
            const Icon = tab.icon;
            const active = route === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => navigate(tab.id)}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] cursor-pointer ${
                  active ? 'text-[#0D6E5E]' : 'text-slate-500'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium whitespace-nowrap">{tab.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] cursor-pointer ${
              mobileMenuOpen || !bottomTabs.includes(route)
                ? 'text-[#0D6E5E]'
                : 'text-slate-500'
            }`}
          >
            <Menu className="w-5 h-5" />
            <span className="text-[10px] font-medium whitespace-nowrap">Plus</span>
          </button>
        </div>
      </nav>

      {/* Mobile Categorized More Menu Drawer */}
      {mobileMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-end"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-full bg-white rounded-t-2xl p-5 space-y-5 max-h-[85vh] overflow-y-auto pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Navigation MadaFleet</h2>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
                aria-label="Fermer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {NAV_GROUPS.map((group) => (
              <div key={group.title} className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {group.title}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = route === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navigate(item.id)}
                        className={`flex items-center gap-2.5 p-3 rounded-xl border text-left text-sm font-medium min-h-[48px] cursor-pointer ${
                          active
                            ? 'border-[#0D6E5E] bg-[#0D6E5E]/8 text-[#0D6E5E]'
                            : 'border-slate-200 text-slate-700'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{item.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            <PWAInstallButton />
            <button
              type="button"
              onClick={logout}
              className="w-full flex items-center justify-center gap-2 min-h-[44px] rounded-xl border border-slate-200 text-sm font-medium text-slate-700 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Se déconnecter</span>
            </button>
          </div>
        </div>
      )}

      {/* Toasts */}
      {toasts.length > 0 && (
        <div className="fixed top-4 right-4 left-4 sm:left-auto z-50 flex flex-col gap-2 max-w-sm ml-auto pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              onClick={() => dismissToast(t.id)}
              className={`pointer-events-auto cursor-pointer rounded-xl px-4 py-3 text-sm font-medium shadow-lg border transition-all ${
                t.type === 'error'
                  ? 'bg-red-700 text-white border-red-800'
                  : t.type === 'warning'
                  ? 'bg-amber-600 text-white border-amber-700'
                  : t.type === 'info'
                  ? 'bg-slate-900 text-white border-slate-800'
                  : 'bg-[#0D6E5E] text-white border-[#095246]'
              }`}
            >
              {t.message}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </ErrorBoundary>
  );
}
