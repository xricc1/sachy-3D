# Šachy 3D

Školní projekt z IT: digitální verze deskové hry. Klasické šachy na 3D desce v prohlížeči, se třemi boty různé obtížnosti.

**Hrát:** otevři stránku projektu na GitHub Pages (odkaz je vpravo v sekci *About*), nic se neinstaluje.
**Plán projektu:** `plan.html` – oblasti práce, pořadí, kontroly a který model AI na co.

## Co hra umí
- Všechna šachová pravidla: rošáda, braní mimochodem, proměna pěšce, šach, mat, pat, remízy (50 tahů, opakování, nedostatek materiálu).
- Tři boti: **Lehký** (jeden tah dopředu), **Střední** (3 půltahy a dohrání výměn), **Těžký** (2,5 s výpočtu, postupné prohlubování, paměť pozic). Bot počítá ve vlákně na pozadí, hra nezamrzá.
- Hra dvou hráčů na jednom počítači, vrácení tahu, nápověda, zápis partie, hodnocení pozice.
- Tři vzhledy desky: Klasika (dřevo), Mramor a zlato, Neon.
- Animace tahů, vyhozené figury odlétají vedle desky, záře při šachu, převrhnutí krále po matu, konfety při výhře.
- Zvuky tahů, braní, šachu a konce hry (s vypínačem).

## Ovládání
- Klikni na figuru a pak na pole, kam má táhnout.
- Tažením myši otáčíš desku, kolečkem přibližuješ.

## Technologie
- Jeden soubor `index.html`, [Three.js](https://threejs.org/) 0.170 (3D scéna, stíny, odrazy, bloom).
- Šachový engine napsaný v JavaScriptu (deska 0x88, alfa-beta prohledávání, transpoziční tabulka).
- Vytvořeno s pomocí AI (Claude).

## Zvuky a hudba
Část zvuků je z vlastní knihovny autora (Pixabay), dřevěné ťuknutí figur je vygenerované nástrojem Earshot.
Hudba na pozadí (`music.mp3`, chill lo-fi s houslemi a klavírem) je vygenerovaná v ElevenLabs Music a upravená na plynulou smyčku.
