// Décor posé sur le logo rond pour chaque thème. Coordonnées mesurées sur le logo 520 x 520 (logo-rond.jpg) ;
// LOGO_TRANSFORM les ramène dans le repère du logo vectoriel (viewBox 3 20 1540 1540).
import { img } from './themes';
export const LOGO_TRANSFORM = 'translate(-4.8 -9.5) scale(3.095)';
const LG: any = {
 im: (k: string, x: number, y: number, s: number, r = 0) =>`<image href="${img(k)}" x="${x-s/2}" y="${y-s/2}" width="${s}" height="${s}" transform="rotate(${r} ${x} ${y})"/>`,
 g: (x: number, y: number, r: number, s: number, inner: string) =>`<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})">${inner}</g>`,
 santa:'<path d="M-22,0 C-16,-26 2,-44 22,-40 C10,-34 6,-18 22,0 Z" fill="#D7263D" transform="scale(-1,1)"/><circle cx="-24" cy="-40" r="7" fill="#fff"/><rect x="-26" y="-7" width="52" height="13" rx="6.5" fill="#fff"/>',
 party: (c1: string, c2: string) =>`<path d="M-15,0 L15,0 L0,-42 Z" fill="${c1}"/><path d="M-10,-14 L10,-14 L8,-20 L-8,-20Z M-4,-30 L4,-30 L3,-34 L-3,-34Z" fill="${c2}"/><circle cy="-43" r="5.5" fill="${c2}"/><rect x="-17" y="-4" width="34" height="6" rx="3" fill="${c2}"/>`,
 witch:'<ellipse cy="0" rx="30" ry="6.5" fill="#3B1F5C"/><path d="M-15,-2 L15,-2 C8,-20 4,-34 -14,-46 C-6,-30 -12,-16 -15,-2Z" fill="#3B1F5C"/><rect x="-15" y="-9" width="30" height="6" fill="#F28C28"/>',
 beanie:'<path d="M-22,0 C-22,-30 22,-30 22,0Z" fill="#2E6FB7"/><rect x="-24" y="-7" width="48" height="11" rx="5" fill="#E8F1FB"/><path d="M-12,-14 L-10,-22 M0,-14 L0,-23 M12,-14 L10,-22" stroke="#7FB1E6" stroke-width="3"/><circle cy="-29" r="7" fill="#E8F1FB"/>',
 bunny:'<g fill="#fff" stroke="#E9C6D4" stroke-width="2"><ellipse cx="-9" cy="-26" rx="7" ry="22" transform="rotate(-14 -9 -26)"/><ellipse cx="10" cy="-27" rx="7" ry="22" transform="rotate(12 10 -27)"/></g><g fill="#F6A6C1"><ellipse cx="-9" cy="-26" rx="3.5" ry="15" transform="rotate(-14 -9 -26)"/><ellipse cx="10" cy="-27" rx="3.5" ry="15" transform="rotate(12 10 -27)"/></g><rect x="-20" y="-6" width="40" height="7" rx="3.5" fill="#F6A6C1"/>',
 mask:'<path d="M-24,-2 C-20,-14 -6,-12 0,-6 C6,-12 20,-14 24,-2 C18,10 6,8 0,2 C-6,8 -18,10 -24,-2Z" fill="#7B2D8E" stroke="#F2C230" stroke-width="2.5"/><ellipse cx="-11" cy="-2" rx="5" ry="3.5" fill="#1B2A22"/><ellipse cx="11" cy="-2" rx="5" ry="3.5" fill="#1B2A22"/><path d="M22,-6 C30,-24 36,-30 44,-34 C38,-22 34,-12 24,-2Z" fill="#E94B8A"/>',
 nose: (x: number, y: number, r: number) =>`<circle cx="${x}" cy="${y}" r="${r}" fill="#E0202E" stroke="#fff" stroke-width="1.2"/><circle cx="${x-r/3}" cy="${y-r/3}" r="${r/3}" fill="#fff" opacity=".7"/>`
};
// Repères mesurés sur le logo : dessus du crâne (291,160) pente -10°, museau (325,163), oeil (303,171),
// dessus de la tête du chat (276,248), oreille du chat (258,237), nez du chat (291,257), collier (256,205)->(304,211).
// Zones libres : ciel (192,150), gauche (143,250), droite (372,200), sol gauche (150,y=370-s/2), sol droit (345,y=372-s/2).
const DOGHAT = (inner: string, s = .8) =>LG.g(291,163,-10,s,inner);
const CATHAT = (inner: string, s = .55) =>LG.g(276,250,4,s,inner);
const SKY = (k: string, s = 32) =>LG.im(k,192,150,s);
const LEFT = (k: string, s = 30) =>LG.im(k,143,250,s);
const RIGHT = (k: string, s = 26) =>LG.im(k,380,215,s);
const GL = (k: string, s = 50) =>LG.im(k,150,370-s/2,s);
const GR = (k: string, s = 44) =>LG.im(k,342,373-s/2,s);
const SCARF='<path d="M254,203 Q280,212 305,209" stroke="#C62828" stroke-width="10" fill="none" stroke-linecap="round"/><path d="M262,206 l0,0 M272,209 l0,0 M282,210 l0,0 M292,210 l0,0" stroke="#fff" stroke-width="10" stroke-dasharray="3 7" fill="none"/><path d="M256,206 L249,232 L259,233 L263,208Z" fill="#C62828"/><path d="M249,232 l2,5 M253,232 l1,5 M257,232 l1,5" stroke="#C62828" stroke-width="2"/>';
export const LOGODECO: Record<string, () => string> = {
 nouvelan:()=>DOGHAT(LG.party('#3C319F','#F2C230'),.7)+CATHAT(LG.party('#C22D6D','#F2C230'),.5)+SKY('fireworks',34)+RIGHT('sparkles',26)+GL('party_popper',46)+GR('bottle_with_popping_cork',44),
 hiver:()=>SCARF+CATHAT(LG.beanie,.5)+SKY('cloud_with_snow',34)+LEFT('snowflake',26)+GL('snowman',52)+GR('ice',34),
 carnaval:()=>CATHAT(LG.party('#F2C230','#E94B8A'),.5)+SKY('balloon',34)+RIGHT('ticket',26)+GL('confetti_ball',46)+GR('circus_tent',44),
 printemps:()=>LG.im('blossom',271,167,14)+LG.im('cherry_blossom',283,159,15)+LG.im('tulip',296,156,15)+LG.im('blossom',309,158,13)+LG.im('butterfly',256,232,20,-15)+SKY('rainbow',36)+GL('tulip',48)+GR('seedling',40),
 paques:()=>DOGHAT(LG.bunny,.72)+CATHAT(LG.bunny,.5)+SKY('egg',26)+GL('basket',50)+GR('chocolate_bar',34)+LG.im('egg',372,360,22,-10),
 ete:()=>SKY('sun_with_face',38)+RIGHT('lemon',24)+GL('watermelon',46)+GR('soft_ice_cream',40),
 vacances:()=>LG.im('womans_hat',292,150,40,-10)+LG.im('hibiscus',257,236,17)+SKY('airplane',34)+RIGHT('sailboat',28)+GL('luggage',48)+GR('palm_tree',50),
 automne:()=>LG.im('maple_leaf',292,154,20,15)+LG.im('leaf_fluttering_in_wind',257,236,18,-20)+SKY('fallen_leaf',30)+LEFT('red_apple',24)+GL('hedgehog',50)+GR('mushroom',38),
 halloween:()=>CATHAT(LG.witch,.62)+SKY('bat',36)+RIGHT('spider_web',30)+GL('jack-o-lantern',48)+GR('jack-o-lantern',40)+LG.im('candy',375,362,20),
 noel:()=>DOGHAT(LG.santa,.72)+CATHAT(LG.santa,.5)+LG.nose(323,163,5.5)+LG.nose(291,257,4)+SKY('star',30)+RIGHT('bell',26)+GL('wrapped_gift',48)+GR('christmas_tree',50)
};
