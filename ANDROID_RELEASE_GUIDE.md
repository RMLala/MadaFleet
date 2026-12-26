# Guide de Build Android Release — MadaFleet (`mg.rmlala.madafleet`)

Ce guide explique comment générer l’APK Android **release signé** (compatible **Android 10 / API 29** jusqu’à **Android 16 / API 36**) via **GitHub Actions** avec les secrets de l’organisation **RMLala**.

---

## 1. Pourquoi les runs `51979345280` et `51984445265` ont échoué à l’étape 3

En comparant en direct `RMLala/MadaFleet` et `RMLala/GPSFam_AI` sur GitHub :
- Le run `51984445265` s’est encore exécuté sur l’ancien commit **`11113738`** (avant l’envoi du nouveau workflow sur GitHub).
- Cet ancien workflow utilisait **`NODE_VERSION: '20'`** et **`cache: 'npm'`** dans `actions/setup-node@v4`.
- **`GPSFam_AI`** réussit avec `cache: 'npm'` parce qu’il contient un fichier `package-lock.json`, alors que **`MadaFleet`** utilise **`bun.lock`** (sans `package-lock.json`).

**Ce qu’il faut faire maintenant :**
1. **Synchroniser / pousser** cette nouvelle version vers la branche `main` de `RMLala/MadaFleet`.
2. Vérifier que le nouveau `.github/workflows/android-release.yml` affiche **Node.js 22** (sans `cache: 'npm'`).
3. Relancer **Actions → Android Release APK (MadaFleet) → Run workflow**.

---

## 2. Identifiants & architecture

| Paramètre | Valeur |
| :--- | :--- |
| **Application ID** | `mg.rmlala.madafleet` |
| **Nom affiché** | `MadaFleet` |
| **minSdkVersion** | `29` (Android 10) |
| **compileSdkVersion / targetSdkVersion** | `36` (Android 16) |
| **Backend Licence & Cloud Sync** | Cloudflare Workers / D1 (AppForge V3.1) — **sans Firebase** |
| **Sauvegarde locale APK** | `Download/backup` via `@capacitor/filesystem` |

---

## 3. Secrets requis dans l’organisation GitHub `RMLala`

Dans **GitHub → Organization `RMLala` → Settings → Secrets and variables → Actions** :
- `KEYSTORE_BASE64`
- `KEY_ALIAS`
- `KEYSTORE_PASSWORD`
- `KEY_PASSWORD`

---

## 4. Alignement & corrections définitives du workflow (`51986167361`)

1. **Node.js 22** (sans `cache: 'npm'`, compatible `bun.lock`) — validé au run `51986167361`.
2. **Java 21 (Temurin)** **sans `cache: 'gradle'`** — c’était la cause exacte de l’échec à l’étape 4 (`51986167361`) car le dossier `android/` est généré dynamiquement à l’étape 10.
3. **Android SDK (`setup-android` + `platform-tools`, puis `(yes || true) | sdkmanager --licenses` + API 36 & Build Tools 36)**.
4. **`android.suppressUnsupportedCompileSdk=36`** dans `gradle.properties` pour éviter tout blocage AGP 8.7.
5. **`capacitor.config.json`** (au lieu de `.ts`) pour éliminer tout risque d’erreur ESM/TypeScript lors de `npx cap add android`.
6. **Génération d’icônes compatible Ubuntu 24.04 (PEP 668)** (`--break-system-packages` / `python3-pil`).
7. **Patch XML propre d’`AndroidManifest.xml`** (via Python `ElementTree`) pour `POST_NOTIFICATIONS`, `WRITE_EXTERNAL_STORAGE` (`maxSdkVersion="29"`), `READ_EXTERNAL_STORAGE` (`maxSdkVersion="32"`) et `requestLegacyExternalStorage="true"`.
8. **Signature V1 + V2 + V3**, vérification `apksigner verify` et suppression systématique de `release-key.jks` (`if: always()`).
