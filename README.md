# MadaFleet — Gestion d’agence de location de voitures (Madagascar)

Application **offline-first** (PWA + APK Android release `minSdk 29 / targetSdk 36`) conçue pour les agences de location de véhicules à Madagascar (**100 % en français**, monnaie **Ariary `Ar`**, **sans Firebase**).

## Fonctionnalités principales
- **Flotte & Maintenance** : véhicules (tarifs, kilométrage, assurance, visite technique, vidange), catégories de maintenance personnalisables, blocage automatique du véhicule.
- **Clients & Chauffeurs** : fiches clients (CIN/passeport, permis, historique), suivi des chauffeurs, affectation aux réservations, échéances de permis et versement de primes.
- **Réservations & Planning** : avec/sans chauffeur, prolongation, blocage des doubles réservations, mode Agenda mobile / Gantt desktop.
- **Paiements & Cautions** : espèces, MVola, Orange Money, Airtel Money, virement bancaire et reçus PDF.
- **Contrats & Factures PDF** : signature tactile (contrat et facture), aperçu/impression PDF, transfert WhatsApp/Gmail avec historique client, **TVA optionnelle** (désactivée par défaut, 20 % modifiable).
- **Finance & KPI** : CA HT/TTC, charges détaillées (dépenses + atelier), marge, résultat net, cash-flow réel, créances, dettes/cautions et infobulles de formules sur chaque KPI.
- **Alertes Push automatiques** : notifications avant échéance de visite technique, assurance, vidange et permis chauffeur.
- **Sauvegarde locale (`Download/backup`) & Cloud Cloudflare V3** :
  - Mode manuel recommandé par défaut (protection contre les suppressions accidentelles).
  - Mise en pause automatique de la synchro + bandeau d’annulation dès qu’une suppression survient.
  - Comparatif **Local vs Cloud** avant envoi ou restauration.
  - 8 points de restauration internes automatiques, export/import `.json` et écriture dans `Download/backup` (APK Android / navigateurs compatibles).

## Build Android Release
Voir [`ANDROID_RELEASE_GUIDE.md`](./ANDROID_RELEASE_GUIDE.md) et `.github/workflows/android-release.yml` (aligné sur `GPSFam_AI` : Node 22 sans `cache: 'npm'`, Java 21 + cache Gradle, API 36, Capacitor Filesystem, secrets `RMLala`).
