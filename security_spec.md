# Spécification de Sécurité Firestore — MadaFleet

## 1. Invariants de données et RBAC
- Aucune donnée métier n'est accessible publiquement ni aux clients externes : seuls les membres actifs de l'agence (`users/{uid}.active == true`) avec `email_verified == true` peuvent lire/écrire.
- Le compte gérant initial (`lalainaadclick@gmail.com` avec `email_verified == true`) possède les privilèges `isAdmin()` (gérant).
- Un agent ne peut jamais s'auto-promouvoir au rôle `gerant` lors de la création ou de la mise à jour de son profil `/users/{uid}`.
- Les paramètres légaux (`agencies/main` : NIF, STAT, RCS, conditions générales, règles de licence V3) et les suppressions définitives de données métier sont réservés au gérant (`isAdmin()`).
- Les compteurs de facturation (`/counters/invoice_YYYY`) ne peuvent qu'être incrémentés de `+1` de manière monotone pour empêcher toute réutilisation ou doublon de numéro fiscal.
- Les journaux d'audit (`/auditLogs/{logId}`) sont en ajout uniquement (immuables, aucune modification ni suppression côté client).
- Les données personnelles clients (CIN, passeport, permis, téléphone, adresse) sont isolées dans `/clients/{clientId}` et strictement inaccessibles hors personnel actif vérifié.
- Toutes les clés autorisées sont strictement bornées (`hasOnly`) et chaque chaîne/tableau possède une limite explicite (`.size() <= MAX`).

## 2. Les 12 charges utiles malveillantes (« Dirty Dozen »)
1. **Lecture anonyme de clients (PII)** : `GET /clients/cli-1` sans jeton Auth → `PERMISSION_DENIED`.
2. **Auto-promotion RBAC à la création** : `CREATE /users/{uid}` avec `{ role: "gerant", active: true }` par un email non-admin → `PERMISSION_DENIED`.
3. **Modification de rôle par un agent** : `UPDATE /users/{uid}` changeant `role` de `"agent"` vers `"gerant"` → `PERMISSION_DENIED`.
4. **Spoofing email non vérifié** : `CREATE /agencies/main` avec `email == "lalainaadclick@gmail.com"` mais `email_verified == false` → `PERMISSION_DENIED`.
5. **Champ fantôme (« Shadow Field »)** : `CREATE /vehicles/veh-1` incluant `isVerified: true` → `PERMISSION_DENIED`.
6. **Injection d'ID empoisonné** : `CREATE /vehicles/veh$bad!!` avec caractères hors `[a-zA-Z0-9_-]` → `PERMISSION_DENIED`.
7. **Chaîne surdimensionnée (Denial of Wallet)** : `UPDATE /reservations/res-1` avec `checkoutNotes` > 1200 chars → `PERMISSION_DENIED`.
8. **Décrémentation du compteur de facture** : `UPDATE /counters/invoice_2026` passant `seq` de `12` à `5` → `PERMISSION_DENIED`.
9. **Modification du journal d'audit** : `UPDATE /auditLogs/log-1` altérant `message` → `PERMISSION_DENIED`.
10. **Suppression d'un véhicule par un agent** : `DELETE /vehicles/veh-1` avec rôle `agent` → `PERMISSION_DENIED`.
11. **Montant de paiement négatif ou nul** : `CREATE /payments/pay-1` avec `amount: -50000` → `PERMISSION_DENIED`.
12. **Altération de `createdBy` / `createdAt`** : `UPDATE /clients/cli-1` modifiant `createdBy` → `PERMISSION_DENIED`.

## 3. Stratégie de vérification hors ligne et conflits
- **Double réservation hors ligne** : blocage immédiat côté client par vérification de chevauchement de dates et statut maintenance + détection post-synchro sur `vehicleId` + `startDate/endDate` avec marquage `conflictStatus: "detecte"` pour arbitrage par le gérant.
- **Numéros de facture hors ligne** : préfixe provisoire unique par appareil (`PROV-{DEV4}-{YYYY}-{SEQ}`), converti en numéro fiscal officiel `FAC-{YYYY}-{0001}` via transaction atomique Firestore sur `/counters/invoice_{YYYY}` dès le retour du réseau.
- **Idempotence** : identifiant `clientMutationId` conservé sur chaque réservation et paiement afin d'éviter tout doublon après re-synchronisation.
