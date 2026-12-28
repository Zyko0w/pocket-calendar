<p align="center">
  <img src="docs/images/logo.png" width="120" alt="Logo Pocket Calendar">
</p>

<h1 align="center">Pocket Calendar</h1>

<p align="center">
  L'agenda léger avec de vraies alarmes, pour Windows et Android.<br>
  Rapide, privé, sans publicité ni télémétrie.
</p>

<p align="center">
  <a href="https://github.com/Zyko0w/pocket-calendar/releases"><img src="docs/images/bouton-windows.png" width="190" alt="Télécharger pour Windows"></a>
  &nbsp;
  <a href="https://github.com/Zyko0w/pocket-calendar/releases"><img src="docs/images/bouton-android.png" width="190" alt="Télécharger pour Android"></a>
</p>

<p align="center">
  <a href="https://github.com/Zyko0w/pocket-calendar/releases">Toutes les versions</a> · <a href="#installer">Installer</a> · <a href="#sécurité">Sécurité</a> · <a href="INSTALLATION.md">Héberger son serveur</a>
</p>

<p align="center">
  <img src="docs/images/banniere.jpg" alt="Pocket Calendar sur Windows et Android">
</p>

### Une phrase suffit

Écris « réunion vendredi 14h-15h bureau rappel 1 h » : la date, l'heure, le lieu et l'alarme sont compris. « chaque lundi », « toute la journée » et « du 12/03 au 15/03 » aussi.

### Des alarmes qui sonnent vraiment

Jusqu'à quatre rappels par événement, même hors ligne. Sur Android, l'alarme s'affiche en plein écran, app fermée ou téléphone redémarré. Sur Windows, l'app veille depuis la zone de notification.

### Le même agenda partout

PC et téléphone restent synchronisés. Sans réseau, tu continues à ajouter et modifier : tout part à la reconnexion. L'app marche aussi sans compte, sur un seul appareil.

### Rien ne t'échappe

Vues jour, semaine, mois et liste, recherche partout, jours fériés français, échéances à cocher et créneaux déjà pris signalés. Une série se modifie pour une séance, les suivantes ou toutes. Trois widgets Android gardent la journée sous les yeux.

### Il s'entend avec les autres

Importe et exporte en `.ics` : Google Agenda, Outlook, Apple Calendrier, Notion Calendar. Un lien Teams, Zoom ou Meet donne un bouton **Rejoindre**. Un emploi du temps Hyperplanning peut aussi se mettre à jour tout seul.

## Installer

1. Ouvre la page des [versions](https://github.com/Zyko0w/pocket-calendar/releases) et prends la plus récente. La première version publique arrive bientôt.
2. **Windows 10 ou 11** : lance le fichier `.exe`. Si SmartScreen s'affiche, choisis *Informations complémentaires*, puis *Exécuter quand même*.
3. **Android** : ouvre le fichier `.apk` et autorise l'installation.

## Sécurité

- Double authentification et codes de secours. Le mot de passe est redemandé pour l'activer ou supprimer le compte.
- Mots de passe et codes de secours hachés, tentatives de connexion limitées, sessions révocables.
- Compte et données supprimables depuis les réglages.
- Les fichiers `.ics` et les liens piégés sont bloqués ou plafonnés, et [les attaques sont rejouées à chaque test](api/test/attaques.test.js).

Les événements synchronisés sont stockés sur le serveur sans chiffrement de bout en bout. Pour les garder chez toi, tu peux [héberger le tien](INSTALLATION.md).

## La suite Pocket

[Pocket Mail](https://github.com/Zyko0w/pocketmail) · [Pocket Torrent](https://github.com/Zyko0w/pocket-torrent) · [Pocket Launcher](https://github.com/Zyko0w/pocket-suite)

<details>
<summary><b>Développer</b></summary>
<br>

| Dossier | Contenu |
|---|---|
| `shared/core.js` | Dates, séries, ajout rapide, alarmes et synchro, copié dans les deux apps par `scripts/sync-core.mjs` |
| `desktop/` | App Windows : Tauri 2, HTML, CSS et JavaScript |
| `mobile/` | App Android : Expo, React Native, widgets |
| `api/` | Serveur : Node 22, Express 5, MongoDB |

```bash
cd api && npm install && npm test        # serveur : tests
cd desktop && npm install && npm run dev # app Windows
cd mobile && npm install && npm run android
```

Base de données, serveur et compilation sont décrits dans [INSTALLATION.md](INSTALLATION.md).

</details>
