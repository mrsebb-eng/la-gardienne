# La Gardienne de vos Compagnons · PWA

Application installable (Android, Chrome) pour la gardienne : agenda, réservations, fiches animaux et maîtres, journal de séjour, décomptes PDF, comptabilité, vidéos Instagram, rappels, sauvegarde chiffrée.

- Toutes les données restent sur l'appareil, chiffrées (PBKDF2-SHA-256 600 000 itérations + AES-GCM 256) dans IndexedDB.
- Hors connexion : service worker (Workbox) qui met en cache toute l'application.
- Sauvegarde : fichier `.gardienne` chiffré par un mot de passe choisi à l'export.
- Synchronisation (facultative) entre téléphone et tablette via le Google Drive de l'utilisatrice (espace caché `appDataFolder`, scope `drive.appdata`), sans serveur. Les données sont chiffrées avant l'envoi par une clé de synchro protégée par le mot de passe de synchronisation. Fusion enregistrement par enregistrement : le plus récent gagne, les suppressions sont tracées (`src/lib/merge.ts`, `src/lib/sync.ts`, `src/lib/google.ts`).

## Synchronisation Google Drive : ID client
Créer dans Google Cloud un ID client OAuth « Application Web » avec l'origine JavaScript `https://mrsebb-eng.github.io` et l'API Google Drive activée. L'ID se règle au choix :
- dans `src/lib/google.ts` (`ID_CLIENT_DEFAUT`) ou par la variable `VITE_GOOGLE_CLIENT_ID` au moment du build ;
- ou directement dans l'application : Plus › Synchronisation › Réglage technique.

## Développement
```
npm install
npm run dev      # serveur local
npm test         # calculs des décomptes (130 €, 360 €, 110 €) et jours fériés
npm run build    # site statique dans dist/
```
Le contenu de `dist/` se publie sur n'importe quel hébergement statique en HTTPS (GitHub Pages, Cloudflare Pages, Netlify).

## Service Instagram (facultatif)
Dossier `worker/` : un Cloudflare Worker qui garde le jeton Instagram (aucune donnée d'animal ou de maître).
1. Créer une application sur developers.facebook.com, produit « Instagram API avec connexion Instagram », autorisation `instagram_business_basic`. URL de redirection : `https://<worker>/auth/callback`.
2. `wrangler kv namespace create SESSIONS`, reporter l'id dans `wrangler.toml`, ainsi que `APP_ORIGIN` (adresse de l'application) et `IG_APP_ID`.
3. `wrangler secret put IG_APP_SECRET` et `wrangler secret put ENC_KEY` (32 octets aléatoires en base64 : `openssl rand -base64 32`).
4. `wrangler deploy`, construire l'application avec `VITE_IG_SERVICE=https://<worker>` (sinon la politique de sécurité bloque le service), puis coller l'adresse du worker dans l'application : Vidéos › Connexion à Instagram › Réglage technique.
