const burger = document.querySelector('.burger');
burger.addEventListener('click', () => {
  const open = document.querySelector('.nav').classList.toggle('menu-open');
  burger.setAttribute('aria-expanded', open);
});
document.querySelectorAll('[data-zoom]').forEach(b =>
  b.addEventListener('click', () => document.body.style.zoom = b.dataset.zoom));
document.querySelectorAll('button[data-next]').forEach(b =>
  b.addEventListener('click', () => location.href = b.dataset.next));
document.querySelectorAll('input[name=activity]').forEach(r =>
  r.addEventListener('change', () => document.querySelector('button[data-next]').disabled = false));
const confirmBox = document.getElementById('confirm');
if (confirmBox) confirmBox.addEventListener('change', () => {
  document.querySelector('button[data-next]').disabled = !confirmBox.checked;
  document.getElementById('confirm-hint').hidden = confirmBox.checked;
});
document.querySelectorAll('form[data-action]').forEach(f =>
  f.addEventListener('submit', e => { e.preventDefault(); location.href = f.dataset.action; }));
document.querySelectorAll('input[data-list]').forEach(i =>
  i.addEventListener('change', () => document.getElementById(i.dataset.list).textContent =
    [...i.files].map(f => f.name).join(', ') || 'No files attached'));

// Anything without a real page opens the skeleton page
const dead = [
  'nav a:not([href])', 'footer li:not(:has(a))', '.social img', 'div.service',
  '.highlights .wrap > div', '.help-panel .link', '.track-form button', '.login', '.a11y .hi',
  '.hero button', 'main button[type=button]:not([data-next]):not([data-zoom])'
].join(',');
document.querySelectorAll(dead).forEach(el => {
  const name = (el.querySelector('h3, strong')?.textContent || el.textContent ||
    'Social media').replace('→', '').trim() || 'Social media';
  const go = () => location.href = 'coming-soon.html?p=' + encodeURIComponent(name);
  el.dataset.soon = '';
  el.addEventListener('click', go);
  if (el.tagName !== 'BUTTON') {
    el.tabIndex = 0;
    el.setAttribute('role', 'link');
    el.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  }
});
// Legal links are plain text inside one span
const legal = document.querySelector('.legal span:last-child');
if (legal) {
  legal.innerHTML = ['Privacy Policy', 'Terms & Conditions', 'Accessibility']
    .map(n => `<a href="coming-soon.html?p=${encodeURIComponent(n)}">${n}</a>`).join(' &nbsp;|&nbsp; ');
}
const title = document.getElementById('soon-title');
const page = new URLSearchParams(location.search).get('p');
if (title && page) {
  title.textContent = page;
  document.title = page + ' | FoSCoS redesign';
}
