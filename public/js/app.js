/* ── Main application controller ────────────────────────── */

let currentView = 'home';
let viewVersion = 0;
let currentTemplateId = null;
let currentTemplate = null;
let adminUnlocked = false;
let approvedContractors = [];  // Loaded from Excel on startup
let contractorsLoadPromise = null;

// ── Permit number generation ────────────────────────────
function getTemplateCode(templateId) {
  return TEMPLATE_CODES[templateId] || 'XX';
}

function getNextPermitNumberPreview(templateId) {
  // Returns what the next permit number WOULD be without saving it
  const code = getTemplateCode(templateId);
  const used = JSON.parse(localStorage.getItem('permit_numbers') || '{}');
  const templateUsed = used[templateId] || 0;
  const nextNum = String(templateUsed + 1).padStart(5, '0');
  return `${code}${nextNum}`;
}

function commitPermitNumber(templateId, permitNumber) {
  // Only call this when permit is actually being printed
  const code = getTemplateCode(templateId);
  const used = JSON.parse(localStorage.getItem('permit_numbers') || '{}');
  const templateUsed = used[templateId] || 0;
  used[templateId] = templateUsed + 1;
  localStorage.setItem('permit_numbers', JSON.stringify(used));
}

function loadApprovedContractors(force = false) {
  if (!force && contractorsLoadPromise) {
    return contractorsLoadPromise;
  }

  contractorsLoadPromise = API.getContractors()
    .then(contractors => {
      approvedContractors = Array.isArray(contractors) ? contractors : [];
      return approvedContractors;
    })
    .catch(() => {
      approvedContractors = [];
      return approvedContractors;
    })
    .finally(() => {
      contractorsLoadPromise = null;
    });

  return contractorsLoadPromise;
}

// ── Navigation ──────────────────────────────────────────
function navigateTo(view, data) {
  const adminView = ['admin', 'log', 'editor'].includes(view);
  if (adminView && !adminUnlocked) {
    document.getElementById('admin-login').showModal();
    return;
  }
  document.querySelectorAll('.site-header nav button').forEach(btn => btn.removeAttribute('aria-current'));
  document.getElementById(adminView ? 'nav-admin' : 'nav-permits').setAttribute('aria-current', 'page');

  viewVersion++;
  document.querySelector('.toast.validation')?.remove();
  if (view !== 'preview') {
    pendingPrintPermitNumber = null;
    pendingPrintTemplateId = null;
    window.lastPermitPrintLog = null;
  }

  // Hide all views
  document.querySelectorAll('.view').forEach(v => v.style.display = 'none');

  // Reset print preview mode when navigating away
  printPreviewMode = false;
  document.querySelectorAll('.preview-toolbar .btn-default').forEach(btn => {
    btn.setAttribute('aria-pressed', 'false');
    btn.innerHTML = icon('paper') + 'Print layout';
  });
  const previewEl = document.getElementById('permit-preview');
  if (previewEl) previewEl.classList.remove('print-preview-mode');
  const blankEl = document.getElementById('blank-preview');
  if (blankEl) blankEl.classList.remove('print-preview-mode');

  currentView = view;

  switch (view) {
    case 'home':
      document.getElementById('view-home').style.display = '';
      loadHome();
      break;
    case 'form':
      document.getElementById('view-form').style.display = '';
      if (data && data.templateId) {
        loadPermitForm(data.templateId);
      }
      break;
    case 'preview':
      document.getElementById('view-preview').style.display = '';
      break;
    case 'blank':
      document.getElementById('view-blank').style.display = '';
      if (data && data.templateId) {
        loadBlankPreview(data.templateId, viewVersion);
      }
      break;
    case 'admin':
      document.getElementById('view-admin').style.display = '';
      loadAdmin();
      break;
    case 'log':
      document.getElementById('view-log').style.display = '';
      loadPermitLog();
      break;
    case 'editor':
      document.getElementById('view-editor').style.display = '';
      if (data && data.templateId) {
        loadTemplateEditor(data.templateId);
      } else if (data && data.isNew) {
        loadNewTemplateEditor();
      }
      break;
  }

  window.scrollTo(0, 0);
  if (view === 'form' && !data) updateSectionIndex();
  const active = document.getElementById('view-' + view);
  active.tabIndex = -1;
  active.focus({ preventScroll: true });
}

// ── Global print state ──────────────────────────────────
let pendingPrintPermitNumber = null;
let pendingPrintTemplateId = null;

// Commit permit number before printing
window.addEventListener('beforeprint', () => {
  if (pendingPrintPermitNumber && pendingPrintTemplateId) {
    commitPermitNumber(pendingPrintTemplateId, pendingPrintPermitNumber);
    pendingPrintPermitNumber = null;
    pendingPrintTemplateId = null;
  }
});

// Log permit print to server
window.addEventListener('beforeprint', async () => {
  if (window.lastPermitPrintLog) {
    const entry = window.lastPermitPrintLog;
    window.lastPermitPrintLog = null;
    try {
      await fetch('/api/permit-log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entry)
      });
    } catch {}
  }
});

// Helper to set up log for next print
function setPermitPrintLog({ permit_number, template_id, template_name, type, form_data }) {
  window.lastPermitPrintLog = {
    permit_number,
    template_id,
    template_name,
    type,
    form_data: form_data || null
  };
}

// ── Print Preview Mode Toggle ──────────────────────────
let printPreviewMode = false;

function togglePrintPreview(view = 'preview') {
  printPreviewMode = !printPreviewMode;
  const previewId = view === 'blank' ? 'blank-preview' : 'permit-preview';
  const btnId = view === 'blank' ? 'toggle-print-preview-btn-blank' : 'toggle-print-preview-btn';
  const previewElement = document.getElementById(previewId);
  const btn = document.getElementById(btnId);

  previewElement.classList.toggle('print-preview-mode', printPreviewMode);
  btn.setAttribute('aria-pressed', String(printPreviewMode));
  btn.innerHTML = icon('paper') + (printPreviewMode ? 'Normal layout' : 'Print layout');
}

// ── Permit Log View ─────────────────────────────────────
async function loadPermitLog() {
  const area = document.getElementById('permit-log-table-area');
  area.innerHTML = '<p>Loading log...</p>';
  try {
    const res = await fetch('/api/permit-log', {
      headers: { 'Authorization': `Bearer ${API.getAdminToken()}` }
    });
    if (!res.ok) throw new Error('Failed to fetch log');
    const log = await res.json();
    if (!Array.isArray(log) || log.length === 0) {
      area.innerHTML = '<p>No permits have been printed yet.</p>';
      return;
    }
    let html = `<table class="permit-log-table"><thead><tr><th>Date/Time</th><th>Permit Number</th><th>Type</th><th>Template</th><th>Details</th></tr></thead><tbody>`;
    log.slice().reverse().forEach(entry => {
      html += `<tr>`;
      // Format timestamp to YYYY-MM-DD HH:MM (no seconds)
      let dt = '';
      if (entry.timestamp) {
        const d = new Date(entry.timestamp);
        if (!isNaN(d)) {
          const y = d.getFullYear();
          const m = String(d.getMonth()+1).padStart(2,'0');
          const day = String(d.getDate()).padStart(2,'0');
          const h = String(d.getHours()).padStart(2,'0');
          const min = String(d.getMinutes()).padStart(2,'0');
          dt = `${y}-${m}-${day} ${h}:${min}`;
        } else {
          dt = entry.timestamp;
        }
      }
      html += `<td>${escapeHtml(dt)}</td>`;
      html += `<td>${escapeHtml(entry.permit_number || '')}</td>`;
      html += `<td>${escapeHtml(entry.type || '')}</td>`;
      html += `<td>${escapeHtml(entry.template_name || entry.template_id || '')}</td>`;
      html += `<td>`;
      if (entry.type === 'filled' && entry.form_data) {
        const formattedHtml = formatJsonForDisplay(entry.form_data);
        html += `<button class="btn btn-sm btn-outline" onclick="showPermitLogDetails(this)">View Details</button>`;
        html += `<div class="permit-log-details" style="display:none;">${formattedHtml}</div>`;
      } else {
        html += '-';
      }
      html += `</td></tr>`;
    });
    html += '</tbody></table>';
    area.innerHTML = html;
  } catch (e) {
    area.innerHTML = `<p style="color:var(--danger)">Error loading log: ${escapeHtml(e.message)}</p>`;
  }
}

function showPermitLogDetails(btn) {
  const details = btn.parentNode.querySelector('.permit-log-details');
  if (details) {
    const expand = details.style.display === 'none';
    details.style.display = expand ? '' : 'none';
    btn.textContent = expand ? 'Hide details' : 'View details';
    btn.setAttribute('aria-expanded', String(expand));
  }
}

// ── Home page ───────────────────────────────────────────
async function loadHome() {
  const grid = document.getElementById('permit-grid');
  const search = document.getElementById('permit-search');
  grid.innerHTML = '<p>Loading permits…</p>';
  search.hidden = true;

  try {
    const templates = await API.getTemplates();
    if (!templates.length) {
      grid.innerHTML = '<p>No permits available.</p><button class="btn btn-outline">Manage templates</button>';
      grid.querySelector('button').onclick = () => navigateTo('admin');
      return;
    }

    // Keep smaller catalogues immediately scannable.
    search.hidden = templates.length <= 6;
    if (search.hidden) search.value = '';
    function renderCards() {
      const query = search.value.trim().toLowerCase();
      grid.innerHTML = templates.filter(t =>
        [t.name, t.description, getTemplateCode(t.id)].join(' ').toLowerCase().includes(query)
      ).map(t => `
        <article class="permit-card" data-id="${escapeAttr(t.id)}">
          ${permitIcon(t.id)}
          <div class="permit-card-body">
            <h2>${escapeHtml(t.name)}</h2>
            <p>${escapeHtml(t.description || '')}</p>
          </div>
          <div class="permit-card-actions">
            <button class="btn btn-outline" data-view="blank" aria-label="Print blank – ${escapeAttr(t.name)}">${icon('print')}Print blank</button>
            <button class="btn btn-primary" data-view="form" aria-label="Fill in permit – ${escapeAttr(t.name)}">Fill in permit${icon('arrow')}</button>
          </div>
        </article>
      `).join('') || '<p>No matching permits. Try another search.</p>';
    }
    search.oninput = renderCards;
    grid.onclick = event => {
      const button = event.target.closest('button[data-view]');
      if (button) navigateTo(button.dataset.view, { templateId: button.closest('article').dataset.id });
    };
    renderCards();
  } catch (e) {
    grid.innerHTML = '<p role="alert">Could not load permits.</p><button class="btn btn-outline">Try again</button>';
    grid.querySelector('button').onclick = loadHome;
  }
}

// ── Toast notifications ─────────────────────────────────
function showToast(message, type = 'info') {
  let container = document.querySelector('.toast-container');
  if (!container) {
    container = document.createElement('div');
    container.className = 'toast-container';
    document.body.appendChild(container);
  }
  container.replaceChildren();
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3500);
  return toast;
}

// ── Clickable field type picker ─────────────────────────
function chooseFieldTypeDialog() {
  return new Promise(resolve => {
    const dialog = document.createElement('dialog');
    dialog.setAttribute('aria-label', 'Select field type');
    dialog.innerHTML = `
      <h3>Select Field Type</h3>
      <p>Choose what to add to this section:</p>
      <div class="field-type-modal-actions">
        <button type="button" class="btn btn-primary" data-choice="checkbox">Tickbox</button>
        <button type="button" class="btn btn-secondary" data-choice="line">Empty Line</button>
      </div>
      <button type="button" class="btn btn-outline btn-sm field-type-cancel">Cancel</button>
    `;

    dialog.querySelectorAll('[data-choice]').forEach(btn => {
      btn.addEventListener('click', () => dialog.close(btn.dataset.choice));
    });
    dialog.querySelector('.field-type-cancel').onclick = () => dialog.close();
    dialog.onclose = () => {
      dialog.remove();
      resolve(dialog.returnValue || null);
    };
    document.body.appendChild(dialog);
    dialog.showModal();
  });
}

// ── Admin password protection ───────────────────────────
function resetPermitNumbers() {
  if (!confirm('Reset all permit numbers in this browser? The next number for each permit type will start at 1.')) return;
  localStorage.removeItem('permit_numbers');
  currentGeneratedPermitNumber = null;
  showToast('Permit numbers reset; next permit starts at 1', 'success');
}

function lockAdmin() {
  API.logout();
  adminUnlocked = false;
  navigateTo('home');
}

const loginDialog = document.getElementById('admin-login');
loginDialog.onclose = () => {
  loginDialog.querySelector('form').reset();
  document.getElementById('login-error').textContent = '';
};

async function attemptAdminUnlock(event) {
  event.preventDefault();
  const password = document.getElementById('admin-password');
  const button = loginDialog.querySelector('.btn-primary');
  button.disabled = true;
  try {
    await API.login(password.value);
    if (!loginDialog.open) {
      API.logout();
      return;
    }
    adminUnlocked = true;
    loginDialog.close();
    navigateTo('admin');
  } catch (e) {
    document.getElementById('login-error').textContent = e.message || 'Unable to sign in.';
    password.select();
  } finally {
    button.disabled = false;
  }
}

// ── Initialise ──────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  navigateTo('home');
  loadApprovedContractors();
});
