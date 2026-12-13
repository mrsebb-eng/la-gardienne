// Races proposées dans la fiche animal, selon l'espèce.
// Le champ enregistré reste a.race (texte) : « Beagle », « Croisé (Beagle × Labrador) » ou un texte libre.
// Rien de nouveau n'est stocké : la synchro et les anciennes fiches fonctionnent sans changement.

const tri = (l: string[]) => [...new Set(l)].sort((a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base' }));

export const RACES: Record<string, string[]> = {
  chien: tri([
    'Affenpinscher', 'Airedale Terrier', 'Akita Inu', 'Akita américain', 'Alaskan Malamute', 'American Bully', 'American Staffordshire Terrier',
    'Ariégeois', 'Basenji', 'Basset Artésien Normand', 'Basset Fauve de Bretagne', 'Basset Hound', 'Beagle', 'Bearded Collie', 'Beauceron',
    'Bedlington Terrier', 'Berger allemand', 'Berger australien', 'Berger blanc suisse', 'Berger de Brie (Briard)', 'Berger des Pyrénées',
    'Berger hollandais', 'Berger belge Malinois', 'Berger belge Groenendael', 'Berger belge Tervueren', 'Berger belge Laekenois',
    'Berger picard', 'Berger shetland (Sheltie)', 'Bichon bolonais', 'Bichon frisé', 'Bichon havanais', 'Bichon maltais', 'Bobtail',
    'Border Collie', 'Border Terrier', 'Barbet', 'Bouledogue américain', 'Bouledogue anglais', 'Bouledogue français', 'Bouvier australien',
    'Bouvier bernois', 'Bouvier des Ardennes', 'Bouvier des Flandres', 'Boxer', 'Braque allemand', 'Braque de Weimar', 'Braque français',
    'Braque hongrois (Vizsla)', 'Briquet griffon vendéen', 'Bull Terrier', 'Bullmastiff', 'Cairn Terrier', 'Cane Corso', 'Caniche nain',
    'Caniche moyen', 'Caniche royal', 'Caniche toy', 'Carlin', 'Cavalier King Charles', 'Chesapeake Bay Retriever', 'Chien chinois à crête',
    'Chien d\'eau espagnol', 'Chien d\'eau portugais', 'Chien de montagne des Pyrénées (Patou)', 'Chien-loup tchécoslovaque',
    'Chien-loup de Saarloos', 'Chihuahua', 'Chow-Chow', 'Cocker américain', 'Cocker anglais', 'Coton de Tuléar', 'Dalmatien', 'Dobermann',
    'Dogue allemand', 'Dogue argentin', 'Dogue de Bordeaux', 'Drahthaar', 'Épagneul breton', 'Épagneul français', 'Épagneul japonais',
    'Épagneul nain continental (Papillon)', 'Épagneul tibétain', 'Eurasier', 'Fox Terrier', 'Golden Retriever', 'Grand Bouvier suisse',
    'Greyhound', 'Griffon belge', 'Griffon bruxellois', 'Griffon korthals', 'Hovawart', 'Husky sibérien', 'Jack Russell Terrier',
    'Kerry Blue Terrier', 'Kooikerhondje', 'Labrador Retriever', 'Labradoodle', 'Lagotto Romagnolo', 'Leonberg', 'Lévrier afghan',
    'Lévrier espagnol (Galgo)', 'Lhassa Apso', 'Malamute', 'Mastiff', 'Mâtin de Naples', 'Mudi', 'Norfolk Terrier', 'Parson Russell Terrier',
    'Petit Brabançon', 'Petit chien lion', 'Pékinois', 'Pinscher allemand', 'Pinscher nain', 'Pointer anglais', 'Podenco', 'Poméranien (Spitz nain)',
    'Retriever à poil plat (Flat-Coated)', 'Rhodesian Ridgeback', 'Rottweiler', 'Saint-Bernard', 'Saint-Hubert', 'Saluki', 'Samoyède',
    'Schipperke', 'Schnauzer géant', 'Schnauzer moyen', 'Schnauzer nain', 'Setter anglais', 'Setter irlandais', 'Setter Gordon', 'Shar-Pei',
    'Shiba Inu', 'Shih Tzu', 'Spitz allemand', 'Spitz japonais', 'Springer anglais', 'Staffordshire Bull Terrier', 'Teckel (poil court)',
    'Teckel (poil long)', 'Teckel (poil dur)', 'Terre-Neuve', 'Terrier tibétain', 'Welsh Corgi Cardigan', 'Welsh Corgi Pembroke', 'Welsh Terrier',
    'West Highland White Terrier', 'Whippet', 'Yorkshire Terrier', 'Cavapoo', 'Goldendoodle', 'Maltipoo', 'Pomsky', 'Poochon',
    'Berger blanc américain', 'Berger d\'Anatolie (Kangal)', 'Berger du Caucase', 'Pit Bull', 'Scottish Terrier', 'Sloughi', 'Barzoï',
    'Chien de Saint-Hubert', 'Bulldog continental', 'Pinscher autrichien',
  ]),
  chat: tri([
    'Européen (chat de gouttière)', 'Abyssin', 'American Curl', 'American Shorthair', 'Angora turc', 'Balinais', 'Bengal', 'Birman (Sacré de Birmanie)',
    'Bleu russe', 'Bombay', 'British Longhair', 'British Shorthair', 'Burmese', 'Burmilla', 'Chartreux', 'Cornish Rex', 'Devon Rex', 'Exotic Shorthair',
    'Havana Brown', 'Highland Fold', 'Himalayen', 'LaPerm', 'Maine Coon', 'Manx', 'Mau égyptien', 'Munchkin', 'Norvégien (Chat des forêts norvégiennes)',
    'Ocicat', 'Oriental', 'Persan', 'Ragamuffin', 'Ragdoll', 'Savannah', 'Scottish Fold', 'Scottish Straight', 'Selkirk Rex', 'Siamois', 'Sibérien',
    'Singapura', 'Snowshoe', 'Somali', 'Sphynx', 'Thaï', 'Tonkinois', 'Turc de Van', 'Toyger', 'Korat', 'Nebelung', 'Lykoi',
  ]),
  lapin: tri([
    'Bélier nain', 'Bélier français', 'Bélier anglais', 'Nain de couleur', 'Tête de lion', 'Teddy nain (Teddy Widder)', 'Hollandais', 'Rex', 'Rex nain',
    'Angora', 'Hermine (Polonais)', 'Papillon', 'Géant des Flandres', 'Fauve de Bourgogne', 'Californien', 'Néo-Zélandais', 'Japonais', 'Satin', 'Lapin de garenne',
  ]),
  oiseau: tri([
    'Perruche ondulée', 'Calopsitte (Perruche callopsitte)', 'Inséparable', 'Perruche à collier', 'Gris du Gabon', 'Ara', 'Cacatoès', 'Amazone',
    'Conure', 'Canari', 'Diamant mandarin', 'Moineau du Japon', 'Mainate', 'Pigeon', 'Poule', 'Caille', 'Canard', 'Youyou du Sénégal', 'Eclectus',
  ]),
  rongeur: tri([
    'Cochon d\'Inde (cobaye)', 'Hamster doré (syrien)', 'Hamster russe', 'Hamster roborovski', 'Hamster de Chine', 'Gerbille', 'Rat', 'Souris',
    'Chinchilla', 'Octodon (dégu)', 'Furet', 'Écureuil de Corée', 'Cochon d\'Inde Abyssin', 'Cochon d\'Inde Péruvien', 'Cochon d\'Inde Teddy',
  ]),
  cheval: tri([
    'Poney Shetland', 'Poney Welsh', 'Poney Connemara', 'Poney français de selle', 'Haflinger', 'Fjord', 'Frison', 'Trait belge (Brabançon)',
    'Trait ardennais', 'Cheval de sang belge (BWP)', 'Zangersheide', 'Selle français', 'KWPN', 'Hanovrien', 'Pur-sang anglais', 'Pur-sang arabe',
    'Trotteur français', 'Quarter Horse', 'Appaloosa', 'Paint Horse', 'Lusitanien', 'Pure race espagnole (PRE)', 'Islandais', 'Mérens',
    'Camargue', 'Âne', 'Mule / Bardot', 'Mini-poney (Falabella)', 'Tinker (Irish Cob)',
  ]),
  reptile: tri([
    'Gecko léopard', 'Gecko à crête', 'Pogona (Dragon barbu)', 'Python royal', 'Serpent des blés', 'Serpent roi', 'Boa constrictor', 'Iguane vert',
    'Caméléon panthère', 'Caméléon casqué', 'Varan', 'Scinque', 'Anolis', 'Agame', 'Uromastyx', 'Axolotl', 'Grenouille',
  ]),
  tortue: tri([
    'Tortue d\'Hermann', 'Tortue grecque', 'Tortue des steppes (Horsfield)', 'Tortue sillonnée', 'Tortue léopard', 'Tortue boîte', 'Tortue de Floride',
    'Tortue musquée', 'Tortue à oreilles jaunes', 'Tortue de Russie',
  ]),
  autre: [],
};

export const CROISE = 'Croisé';
export const AUTRE = '__autre__';
export const INCONNUE = 'Race inconnue';

export type RaceEtat =
  | { mode: 'vide' }
  | { mode: 'liste'; race: string }
  | { mode: 'autre'; texte: string }
  | { mode: 'croise'; r1: string; r2: string };

export const racesDe = (espece: string) => RACES[espece] || [];

const RX = /^crois[ée]e?s?\s*\((.*)\s×\s(.*)\)\s*$/i;

/** Lit le texte enregistré (ancien ou nouveau) pour remplir les menus. */
export function lireRace(race: string | undefined | null, espece: string): RaceEtat {
  const t = (race || '').trim();
  if (!t) return { mode: 'vide' };
  const m = t.match(RX);
  if (m) return { mode: 'croise', r1: m[1].trim(), r2: m[2].trim() };
  if (/^crois[ée]e?s?$/i.test(t)) return { mode: 'croise', r1: '', r2: '' };
  const l = racesDe(espece).find(r => r.toLowerCase() === t.toLowerCase());
  if (l) return { mode: 'liste', race: l };
  return { mode: 'autre', texte: t };
}

/** Texte enregistré dans a.race et affiché partout (liste, fiche, PDF, rapports). */
export function ecrireRace(e: RaceEtat): string {
  if (e.mode === 'liste') return e.race;
  if (e.mode === 'autre') return e.texte;
  if (e.mode === 'croise') {
    const a = e.r1.trim(), b = e.r2.trim();
    if (!a && !b) return CROISE;
    return `${CROISE} (${a || INCONNUE} × ${b || INCONNUE})`;
  }
  return '';
}
