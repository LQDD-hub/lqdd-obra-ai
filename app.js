const navItems = document.querySelectorAll('[data-view]');
const crumb = document.getElementById('crumb');
const pageTitle = document.getElementById('pageTitle');
const sidebar = document.getElementById('sidebar');
const titles = {
  inicio: ['Inicio', 'Tu obra, bajo control.'],
  planos: ['Planos', 'Planos y documentos'],
  mediciones: ['Mediciones', 'Mediciones de obra'],
  materiales: ['Materiales', 'Cálculo de materiales'],
  presupuestos: ['Presupuestos', 'Presupuestos de obra']
};
navItems.forEach(item => item.addEventListener('click', () => {
  const view = item.dataset.view;
  if (!titles[view]) return;
  document.querySelectorAll('.nav-item').forEach(button => button.classList.toggle('active', button.dataset.view === view));
  crumb.textContent = titles[view][0];
  pageTitle.textContent = titles[view][1];
  if (view !== 'inicio') {
    const messages = {
      planos: 'Aquí prepararemos la carga y organización de planos PDF e imágenes.',
      mediciones: 'Aquí construiremos las mediciones por partidas, unidades y dimensiones.',
      materiales: 'Aquí calcularemos cantidades de materiales a partir de mediciones revisadas.',
      presupuestos: 'Aquí prepararemos partidas, precios y resúmenes de presupuesto.'
    };
    document.querySelector('.subheading').textContent = messages[view];
  } else {
    document.querySelector('.subheading').textContent = 'Organiza planos, mediciones y materiales desde un solo lugar.';
  }
  sidebar.classList.remove('open');
}));
document.getElementById('menuButton').addEventListener('click', () => sidebar.classList.toggle('open'));
const dialog = document.getElementById('projectDialog');
const form = document.getElementById('projectForm');
document.getElementById('newProject').addEventListener('click', () => dialog.showModal());
document.getElementById('cancelProject').addEventListener('click', () => dialog.close());
let projects = [];
try { projects = JSON.parse(localStorage.getItem('lqdd-projects') || '[]'); } catch { projects = []; }
function renderProjects() {
  document.getElementById('projectCount').textContent = projects.length;
}
form.addEventListener('submit', event => {
  event.preventDefault();
  const name = document.getElementById('projectName').value.trim();
  const location = document.getElementById('projectLocation').value.trim();
  if (!name) return;
  projects.push({name, location, createdAt: new Date().toISOString()});
  try { localStorage.setItem('lqdd-projects', JSON.stringify(projects)); } catch {}
  renderProjects();
  form.reset();
  dialog.close();
  document.querySelector('.subheading').textContent = 'Proyecto creado en este dispositivo. La sincronización en la nube se añadirá más adelante.';
});
renderProjects();