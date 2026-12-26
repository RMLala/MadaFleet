# Guide de Build Android Release — MadaFleet (`mg.rmlala.madafleet`)

Ce guide explique comment générer l’APK Android **release signé** (compatible **Android 10 / API 29** jusqu’à **Android 16 / API 36**) via **GitHub Actions** avec les secrets de l’organisation **RMLala**.

> **Important (transparence environnement)** : l’aperçu web AI Studio ne dispose pas du SDK Android ni d’accès à vos dépôts privés (`RMLala/GPSFamily`, `RMLala/appforg`) ni aux secrets privés de l’organisation `RMLala`. Le workflow `.github/workflows/android-release.yml` fourni ici s’exécute directement dans votre dépôt GitHub pour produire le véritable APK signé.

---

## 1. Identifiants de l’application

| Paramètre | Valeur |
| :--- | :--- |
| **Application ID (Android / Capacitor)** | `mg.rmlala.madafleet` |
| **Nom affiché** | `MadaFleet` |
| **minSdkVersion** | `29` (Android 10) |
| **compileSdkVersion / targetSdkVersion** | `36` (Android 16) |
| **Projet Firebase** | `savvy-depth-0k6n5` |
| **Base Firestore** | `ai-studio-cff109af-b1c6-414f-ac5e-903a6a328bb9` |
| **Firebase Web App ID** | `1:680266785829:web:c1469dce11b60742e30bcc` |

---

## 2. Secrets requis dans l’organisation GitHub `RMLala`

Dans **GitHub → Organization `RMLala` → Settings → Secrets and variables → Actions** (ou au niveau du dépôt), vérifiez la présence des secrets suivants :

| Nom du secret | Obligatoire | Description |
| :--- | :--- | :--- |
| `ANDROID_KEYSTORE_BASE64` | Oui (pour APK signé) | Contenu du fichier `.jks` / `.keystore` encodé en Base64 (sur une seule ligne) |
| `ANDROID_KEYSTORE_PASSWORD` | Oui | Mot de passe du keystore |
| `ANDROID_KEY_ALIAS` | Oui | Alias de la clé de signature |
| `ANDROID_KEY_PASSWORD` | Recommandé | Mot de passe de la clé (si vide, utilise `ANDROID_KEYSTORE_PASSWORD`) |
| `GOOGLE_SERVICES_JSON_BASE64` | Optionnel | Fichier `google-services.json` encodé en Base64 (utile uniquement si vous ajoutez des plugins Firebase natifs plus tard) |

Pour encoder votre keystore en Base64 sous Linux/macOS :
```bash
base64 -w 0 mon-release.jks
```
Sous Windows (PowerShell) :
```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("mon-release.jks")) | Set-Clipboard
```

---

## 3. Lancer le build release

1. Poussez ce projet dans un dépôt de l’organisation **RMLala**.
2. Vérifiez que le workflow `.github/workflows/android-release.yml` apparaît dans l’onglet **Actions**.
3. Cliquez sur **Android Release APK (MadaFleet) → Run workflow** (ou créez un tag `git tag v1.0.0 && git push origin v1.0.0`).
4. Une fois terminé, téléchargez l’artifact **`madafleet-android-release-api29`** contenant `app-release.apk` (et `app-release.aab` si `build_aab = true`).

---

## 4. Protections intégrées contre les erreurs classiques (type GPSFamily / Capacitor)

Le workflow applique automatiquement les correctifs des erreurs les plus fréquentes lors du passage en `minSdk 29 / targetSdk 36` :

1. **Incompatibilité JDK / Gradle** : utilisation explicite de **Java 21 (Temurin)** et alignement `sourceCompatibility` / `targetCompatibility = VERSION_21`.
2. **Mémoire insuffisante (Gradle OOM)** : configuration `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8 -XX:+UseG1GC`.
3. **Conflits de dépendances npm** : `npm ci || npm install --legacy-peer-deps` + installation isolée de Capacitor (`--no-save`).
4. **Icône lanceur manquante ou rognée sur Android 10–16** : génération automatique des 5 densités `mipmap-*` (`ic_launcher.png`, `ic_launcher_round.png`, `ic_launcher_foreground.png` avec marge de sécurité 72 %) et des XML adaptatifs `mipmap-anydpi-v26`.
5. **Erreurs d’expiration / signature V1+V2+V3** : activation explicite de `enableV1Signing`, `enableV2Signing`, `enableV3Signing` pour garantir l’installation sur tous les téléphones Android 10 à 16.
6. **Nettoyage du secret** : suppression systématique de `android/app/release.jks` en fin de job (`if: always()`).
7. **Firebase Auth dans WebView** : `server.androidScheme = 'https'` dans `capacitor.config.ts`. Pensez à vérifier que `https://localhost` ou le domaine configuré est autorisé dans **Firebase Console → Authentication → Settings → Authorized domains** si vous utilisez le flux popup/redirect Google depuis la WebView.
