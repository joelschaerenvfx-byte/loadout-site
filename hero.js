// The opening: a seven-second film that plays by itself, once, and settles on a sharp still with
// the headline. Nothing in it is tied to the scroll, so the page moves as freely as any other.
(() => {
  'use strict';
  const hero = document.getElementById('hero'), film = document.getElementById('opening'), again = hero.querySelector('[data-again]');
  const TITLE_AT = 5.0; // seconds: the plates have locked and the camera is settling
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const tall = matchMedia('(max-aspect-ratio: 1/1)');
  const settle = () => { hero.classList.remove('playing'); hero.classList.add('titled'); };
  // Reduce Motion or Save Data: the still and the headline are all there is.
  if (calm.matches || navigator.connection?.saveData) return;

  let cut = '';
  function pick() { const name = tall.matches ? 'tall' : 'wide'; if (name !== cut) { cut = name; film.src = `video/opening-${name}.mp4`; } }
  function play() {
    pick(); hero.classList.add('film', 'playing'); hero.classList.remove('titled');
    film.currentTime = 0;
    // Low Power Mode and some browsers refuse to play by themselves: then the still stands.
    return film.play().catch(settle);
  }
  // A frame-accurate cue where the browser has one; timeupdate alone comes four times a second.
  film.addEventListener('timeupdate', () => { if (film.currentTime >= TITLE_AT) hero.classList.add('titled'); });
  film.addEventListener('ended', settle);
  film.addEventListener('error', settle);
  // Whoever scrolls on straight away still gets the headline, and the film stops once it is gone.
  addEventListener('scroll', () => { if (scrollY > 24) hero.classList.add('titled'); }, { passive: true });
  new IntersectionObserver(([e]) => {
    if (!hero.classList.contains('playing')) return;
    e.isIntersecting ? film.play().catch(settle) : film.pause();
  }).observe(hero);
  // A film that is slow to arrive must not hold the page back.
  setTimeout(() => { if (film.readyState < 3) hero.classList.add('titled'); }, 3500);
  again.addEventListener('click', play);
  calm.addEventListener?.('change', () => { if (calm.matches) { film.pause(); settle(); hero.classList.remove('film'); } });
  play();
})();
