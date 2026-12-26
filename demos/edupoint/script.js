// Lets CSS know JavaScript is running (enables the collapsible menu)
document.documentElement.classList.add('js');

const menuToggle = document.querySelector('.menu-toggle');
const nav = document.querySelector('.nav');

// ---------- Mobile navigation ----------
function setMenu(open) {
  nav.classList.toggle('is-open', open);
  menuToggle.setAttribute('aria-expanded', String(open));
  menuToggle.textContent = open ? 'Close' : 'Menu';
}

menuToggle.addEventListener('click', () => setMenu(!nav.classList.contains('is-open')));

// Close the menu after choosing a link, or with the Escape key
nav.addEventListener('click', (event) => {
  if (event.target.closest('a')) setMenu(false);
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && nav.classList.contains('is-open')) {
    setMenu(false);
    menuToggle.focus();
  }
});

// ---------- FAQ accordion ----------
document.querySelectorAll('.faq button').forEach((button) => {
  const answer = document.getElementById(button.getAttribute('aria-controls'));
  answer.hidden = true; // answers stay visible if JavaScript is off

  button.addEventListener('click', () => {
    const open = button.getAttribute('aria-expanded') !== 'true';
    button.setAttribute('aria-expanded', String(open));
    answer.hidden = !open;
  });
});

// ---------- Course filter ----------
const chips = document.querySelectorAll('.chip');
const courses = document.querySelectorAll('[data-category]');

chips.forEach((chip) => {
  chip.addEventListener('click', () => {
    const { filter } = chip.dataset;
    chips.forEach((item) => item.setAttribute('aria-pressed', String(item === chip)));
    courses.forEach((card) => {
      card.hidden = filter !== 'all' && card.dataset.category !== filter;
    });
  });
});

// ---------- "Ask about" buttons pre-fill the contact form ----------
// Smooth scrolling itself is handled by CSS (scroll-behavior)
document.querySelectorAll('[data-course]').forEach((button) => {
  button.addEventListener('click', () => {
    document.getElementById('course').value = button.dataset.course;
    document.getElementById('contact').scrollIntoView();
    document.getElementById('name').focus({ preventScroll: true });
  });
});

// ---------- Demo contact form (no backend) ----------
const form = document.getElementById('contact-form');
// Disabled in HTML so that, without JavaScript, details never end up in the page URL
form.querySelector('[type=submit]').disabled = false;

form.addEventListener('submit', (event) => {
  event.preventDefault(); // the browser has already checked required fields
  form.querySelector('.form__status').textContent =
    'Demo only: your details look complete, but nothing was sent.';
  form.reset();
});

document.getElementById('year').textContent = new Date().getFullYear();
