# Instructions Standard — Build Android APK & Cloudflare AppForge V3.1

Ce document regroupe les règles techniques obligatoires à appliquer sur **MadaFleet** et sur **toutes les applications actuelles et futures** (Web PWA + Android APK).

---

## 1. Architecture Licence & Cloud — Cloudflare AppForge V3.1 (Zéro Firebase)

- **Aucun Firebase** : ne jamais installer `firebase`, ne jamais créer `firebase-applet-config.json`, `firebase-blueprint.json`, `firestore.rules` ni mentionner Firestore/Firebase dans l’interface.
- **Worker Cloudflare unique** :
  - URL de base : `https://appforge-license-api.lalainaadclick.workers.dev`
  - `productId` fixe par application, en majuscules (ex. `MADAFLEET`, `GPSFAM_AI`), **jamais modifiable ni exposé comme champ développeur dans l’interface client**.
- **Écran d’activation au lancement (Zéro contournement libre)** :
  - Par défaut (`workspaceMode = null`), afficher l’écran de licence au lancement. **Aucun bouton "mode hors ligne" ou contournement gratuit ne doit être présent.**
  - L’accès est strictement bloqué / géré par la vérification Cloudflare AppForge V3.1 :
    1. **Démarrer l’essai gratuit 7 jours (168 h)** (`POST /v1/trial`)
    2. **Activer une clé de licence** (`POST /v1/activate`)
  - Vérification périodique du statut en ligne (`POST /v1/status`) et renouvellement du jeton Cloud (`POST /v1/cloud/token`).
  - **Licence expirée** : l’accès en lecture aux données locales et les exports PDF/CSV restent ouverts, mais la sauvegarde Cloud est suspendue.
- **Sauvegarde Cloud sécurisée & Protection anti-effacement** :
  - Endpoints : `PUT /v1/cloud/snapshot?resource=...` et `GET /v1/cloud/snapshot?resource=...` (et `GET /v1/cloud/quota`).
  - Limite stricte par snapshot : **440 Ko maximum** (`APPFORGE_MAX_SNAPSHOT_BYTES = 440_000`).
  - Gestion des conflits de révision (`expectedRevision` / HTTP `409`).
  - **Protection anti-suppression** :
    - Sauvegarde Cloud automatique désactivée par défaut (`false`) ou mise en pause automatiquement avec bandeau d’alerte si des données sont supprimées localement.
    - Fenêtre de **comparaison Local vs Cloud** obligatoire avant d’envoyer (écraser le Cloud) ou de restaurer (écraser le local).

---

## 2. Sauvegarde Locale & Dossier `Download/backup`

- Conserver des points de restauration automatiques internes (jusqu’à 8 snapshots horodatés dans `localStorage`).
- Proposer l’export et l’import JSON manuel avec prévisualisation avant restauration.
- Sur Android APK, utiliser **`@capacitor/filesystem`** pour enregistrer automatiquement et manuellement les sauvegardes dans `Download/backup`.
- Prévoir les permissions Android dans `AndroidManifest.xml` :
  - `android.permission.WRITE_EXTERNAL_STORAGE` avec `android:maxSdkVersion="29"`
  - `android.permission.READ_EXTERNAL_STORAGE` avec `android:maxSdkVersion="32"`
  - `android:requestLegacyExternalStorage="true"` sur `<application>`

---

## 3. Configuration Vite, Package & Capacitor (Zéro Erreur de Build)

- **`vite.config.ts`** :
  - Utiliser `import.meta.dirname` (jamais `__dirname`) pour compatibilité ESM sous Node 22.
  - Configurer `vite-plugin-pwa` avec des icônes plein cadre (sans carte/drapeau/texte parasite), un `pwa-maskable-512x512.png` homogène et un `manifest.webmanifest`.
- **`package.json`** :
  - Si `recharts` est utilisé, **toujours inclure `"react-is"` dans `dependencies`** (sinon `npm install --legacy-peer-deps` omet `react-is` et fait échouer Rolldown/Vite au build).
  - Définir un `name` propre en minuscules et une `version` explicite (ex. `1.0.0`).
- **Capacitor (`capacitor.config.json`)** :
  - Toujours utiliser **`capacitor.config.json`** (jamais `capacitor.config.ts`, afin d’éviter les erreurs ESM/TypeScript lors de `npx cap add/sync` en CI).
  - Définir `appId` (ex. `mg.rmlala.madafleet`), `appName`, `webDir: "dist"`, `server.androidScheme: "https"`.

---

## 4. Workflow GitHub Actions Android Release (`.github/workflows/android-release.yml`)

Paramètres validés sur Ubuntu 24.04 (`ubuntu-latest`) pour générer un APK release signé API 29 → 36 :

1. **Node.js `22`** (`actions/setup-node@v4`) **sans `cache: 'npm'`** si le dépôt utilise `bun.lock` sans `package-lock.json`.
2. **Java `21` Temurin** (`actions/setup-java@v4`) **sans `cache: 'gradle'`** car le dossier `android/` est généré pendant le workflow.
3. **Android SDK API 36** :
   - `(yes || true) | sdkmanager --licenses >/dev/null 2>&1 || true`
   - `sdkmanager "platforms;android-36" "build-tools;36.0.0"`
4. **Build Web** : `npm install --legacy-peer-deps` puis `npm run build` avec `CI: 'false'`.
5. **Installation Capacitor en UNE SEULE commande** (ne jamais scinder en deux `npm install`, sinon le second supprime les paquets installés sans `--save`) :
   ```bash
   npm install @capacitor/core@^7.0.0 @capacitor/cli@^7.0.0 @capacitor/android@^7.0.0 @capacitor/filesystem@^7.0.0 --legacy-peer-deps
   ```
6. **Génération Android** : `rm -rf android && npx cap add android && npx cap sync android`.
7. **Versions Gradle & SDK (`android/variables.gradle` & `android/gradle.properties`)** :
   - `minSdkVersion = 29`, `compileSdkVersion = 36`, `targetSdkVersion = 36`
   - Versions AndroidX compatibles Capacitor 7 (`androidxActivityVersion = '1.9.2'`, `androidxAppCompatVersion = '1.7.0'`, `androidxCoreVersion = '1.15.0'`, `androidxWebkitVersion = '1.12.1'`)
   - `android.suppressUnsupportedCompileSdk=36` et `org.gradle.jvmargs=-Xmx2048m`
   - Patch `compileOptions` Java 21 injecté dans `android/app/build.gradle`.
8. **Icônes Android (Pillow sous PEP 668)** :
   - Installer Pillow avec `python3 -m pip install --break-system-packages --quiet pillow || (sudo apt-get update -qq && sudo apt-get install -y -qq python3-pil)`.
   - Générer `ic_launcher.png`, `ic_launcher_round.png` et `ic_launcher_foreground.png` en plein cadre, ainsi que `ic_launcher_background.xml` assorti à la couleur de fond de l’icône.
9. **Patch `AndroidManifest.xml`** via Python `xml.etree.ElementTree` (sans `sed`) pour `INTERNET`, `ACCESS_NETWORK_STATE`, `POST_NOTIFICATIONS`, `WRITE_EXTERNAL_STORAGE` (maxSdk 29), `READ_EXTERNAL_STORAGE` (maxSdk 32) et `requestLegacyExternalStorage="true"`.
10. **Signature Release** via les 4 secrets d’organisation GitHub (`KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`), vérification `apksigner verify --verbose --print-certs`, puis publication de l’artifact `.apk` (et `.aab` optionnel).

---

## 5. Prompt court pour démarrer une nouvelle application

Remplacez simplement **`NOM_APP_MAJUSCULE`**, **`NomApp`** et **`mg.rmlala.nomapp`** avant de coller :

> « Crée l’application **NomApp** en React + TypeScript + Vite + PWA (100 % français, offline-first, zéro Firebase). Applique exactement les règles de `INSTRUCTIONS_APPFORGE.md` avec **`productId = "NOM_APP_MAJUSCULE"`** (fixé dans le code, non modifiable dans l’interface client) et **`appId = "mg.rmlala.nomapp"`** dans `capacitor.config.json` :
> 1. Intégration licence & Cloud Cloudflare AppForge V3.1 (`https://appforge-license-api.lalainaadclick.workers.dev`, écran d’activation obligatoire au lancement sans mode hors ligne libre, essai 7 jours, clé de licence, comparaison Local vs Cloud anti-suppression, sauvegarde locale `Download/backup` via `@capacitor/filesystem`).
> 2. Configuration technique Vite & Capacitor (`import.meta.dirname` dans `vite.config.ts`, `react-is` dans `package.json` si Recharts est utilisé, `capacitor.config.json`).
> 3. Workflow GitHub Actions Android Release signé API 29 → 36 complet : Node 22 (sans cache npm), Java 21 Temurin (sans cache gradle), `android.suppressUnsupportedCompileSdk=36`, installation unique de `@capacitor/core@^7 @capacitor/cli@^7 @capacitor/android@^7 @capacitor/filesystem@^7`, icônes adaptatives en plein cadre via Pillow (`--break-system-packages`), et signature APK release via les 4 secrets d’organisation GitHub (`KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`) avec vérification `apksigner`. »
