# Publier une version

Une nouvelle version sort **toute seule** quand le numéro change sur `main`.

1. Changez la version, partout la même, dans `desktop/src-tauri/Cargo.toml`, `desktop/src-tauri/tauri.conf.json`, `desktop/package.json`, `mobile/package.json` et `mobile/app.json`.
2. Ajoutez une section du même numéro dans `NOUVEAUTES.md`.
3. Envoyez sur `main`. GitHub teste, construit, signe et publie l'installateur Windows et l'APK.

Le `versionCode` d'Android est calculé à partir du numéro de version.

## Une seule fois : les clés

Elles prouvent qu'une mise à jour vient de vous. **Perdues, elles empêchent toute mise à jour** : gardez une copie du dossier `.tauri` de votre compte Windows. Ne les mettez jamais dans le dépôt.

1. Android : `scripts/cles-android.ps1`, dans le dépôt de Pocket Launcher.
2. Windows : `scripts/cle.ps1`, ici. Il lance aussi la publication.

| Onglet GitHub | Nom | Valeur |
| --- | --- | --- |
| Secrets | `TAURI_SIGNING_PRIVATE_KEY` | clé privée Windows |
| Secrets | `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | son mot de passe |
| Secrets | `ANDROID_KEYSTORE_BASE64` | clé Android, en base64 |
| Secrets | `ANDROID_KEYSTORE_PASSWORD` | son mot de passe |
| Variables | `POCKETCALENDAR_UPDATE_PUBKEY` | clé publique Windows (`.pub`) |
| Variables | `ANDROID_CERT` | empreinte du certificat Android |

Un APK construit par EAS porte une autre clé : Android refuse de le mettre à jour avec celui publié ici. Il faut le désinstaller d'abord.
