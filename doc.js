// The reading pages: the nav gets its hairline once the page scrolls under it, and a link to a
// question (support.html#refunds) opens it.
(() => {
  const nav = document.getElementById('localnav');
  const stick = () => nav.classList.toggle('stuck', scrollY > 4);
  addEventListener('scroll', stick, { passive: true }); stick();
  const openHash = () => {
    const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (target && target.tagName === 'DETAILS') target.open = true;
  };
  addEventListener('hashchange', openHash); openHash();
})();
