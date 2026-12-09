# La Gardienne de vos Compagnons · PWA

Application installable (Android, Chrome) pour la gardienne : agenda, réservations, fiches animaux et maîtres, journal de séjour, décomptes PDF, comptabilité, vidéos Instagram, rappels, sauvegarde chiffrée.

- Toutes les données restent sur l'appareil, chiffrées (PBKDF2-SHA-256 600 000 itérations + AES-GCM 256) dans IndexedDB.
- Hors connexion : service worker (Workbox) qui met en cache toute l'application.
- Sauvegarde : fichier `.gardienne` chiffré par un mot de passe choisi à l'export.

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
4. `wrangler deploy`, puis coller l'adresse du worker dans l'application : Vidéos › Connexion à Instagram › Réglage technique.
