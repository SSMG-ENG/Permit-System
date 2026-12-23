/* ── Permit form renderer ──────────────────────────────── */

let currentGeneratedPermitNumber = null;

async function loadPermitForm(templateId) {
  const version = viewVersion;
  currentTemplateId = templateId;
  const form = document.getElementById('permit-form');
  form.hidden = true;
  document.getElementById('form-title').textContent = 'Loading permit…';
  document.getElementById('form-description').textContent = '';
  document.getElementById('form-icon').innerHTML = permitIcon(templateId);
  try {
    const [template] = await Promise.all([API.getTemplate(templateId), contractorsLoadPromise]);
    if (version !== viewVersion) return;
    currentTemplate = template;
  } catch (e) {
    if (version !== viewVersion) return;
    showToast('Failed to load template', 'error');
    navigateTo('home');
    return;
  }

  document.getElementById('form-title').textContent = currentTemplate.name;
  document.getElementById('form-description').textContent = currentTemplate.description || '';

  // Generate permit number preview (not saved until printed)
  currentGeneratedPermitNumber = getNextPermitNumberPreview(templateId);

  const container = document.getElementById('form-sections');
  container.innerHTML = '';
  const links = document.getElementById('section-links');
  const picker = document.getElementById('section-picker');
  links.replaceChildren();
  picker.replaceChildren(new Option('Jump to section…', ''));
  picker.onchange = () => {
    if (picker.value) {
      const section = document.getElementById(picker.value);
      section.focus({ preventScroll: true });
      section.scrollIntoView({ block: 'start' });
    }
    picker.value = '';
  };

  currentTemplate.sections.forEach((section, sIdx) => {
    const div = document.createElement('div');
    div.className = 'form-section';
    div.id = 'section-' + sIdx;
    div.tabIndex = -1;
    const title = `<span class="section-number">${sIdx + 1}</span>${escapeHtml(section.title)}`;
    div.innerHTML = `<h2>${title}</h2>`;
    const link = document.createElement('button');
    link.type = 'button';
    link.innerHTML = title;
    link.onclick = () => {
      div.focus({ preventScroll: true });
      div.scrollIntoView({ block: 'start' });
    };
    links.appendChild(link);
    picker.add(new Option(section.title, div.id));

    section.fields.forEach(field => {
      div.appendChild(renderFormField(field, sIdx));
    });

    container.appendChild(div);
  });
  form.hidden = false;
  updateProgress();
  updateSectionIndex();
}

function updateSectionIndex() {
  if (currentView !== 'form') return;
  const sections = document.querySelectorAll('.form-section');
  let current = 0;
  sections.forEach((section, i) => {
    if (section.getBoundingClientRect().top <= 100) current = i;
  });
  if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) {
    current = sections.length - 1;
  }
  document.querySelectorAll('#section-links button').forEach((button, i) => {
    if (i === current) button.setAttribute('aria-current', 'location');
    else button.removeAttribute('aria-current');
  });
}
window.addEventListener('scroll', updateSectionIndex, { passive: true });

function updateProgress() {
  const fields = Array.from(document.querySelectorAll('#permit-form [required]'));
  const done = fields.filter(field => field.value.trim()).length;
  const bar = document.getElementById('required-progress');
  document.getElementById('progress-block').hidden = fields.length === 0;
  bar.max = fields.length || 1;
  bar.value = done;
  document.getElementById('progress-label').textContent = `${done} of ${fields.length} required fields filled`;
}

document.getElementById('permit-form').addEventListener('input', event => {
  if (event.target.value.trim()) event.target.removeAttribute('aria-invalid');
  updateProgress();
});

function renderFormField(field, sectionIndex) {
  const group = document.createElement('div');
  const fieldId = `field_${field.id}`;

  if (field.type === 'checkbox') {
    group.className = 'form-check';
    group.innerHTML = `
      <input type="checkbox" id="${escapeAttr(fieldId)}" data-field-id="${escapeAttr(field.id)}">
      <label for="${escapeAttr(fieldId)}">${escapeHtml(field.label)}</label>
    `;
  } else {
    group.className = 'form-group';
    if (field.type === 'textarea' || field.id === 'location') group.classList.add('wide');
    const requiredClass = field.required ? 'required' : '';
    const requiredAttr = field.required ? 'required' : '';

    let input = '';

    // Special handling: contractor_company → dropdown + auto-fill ID field
    if (field.id === 'contractor_company' && approvedContractors.length > 0) {
      const fragment = document.createDocumentFragment();

      const selectGroup = document.createElement('div');
      selectGroup.className = 'form-group';
      const options = approvedContractors.map(c =>
        `<option value="${escapeAttr(c.name)}" data-cid="${escapeAttr(c.id)}">${escapeHtml(c.name)}</option>`
      ).join('');
      selectGroup.innerHTML = `
        <label for="${escapeAttr(fieldId)}" class="${requiredClass}">${escapeHtml(field.label)}</label>
        <select id="${escapeAttr(fieldId)}" data-field-id="${escapeAttr(field.id)}" ${requiredAttr}
          onchange="fillContractorId(this)">
          <option value="">-- Select Contractor --</option>${options}
        </select>`;
      fragment.appendChild(selectGroup);

      const idGroup = document.createElement('div');
      idGroup.className = 'form-group';
      idGroup.innerHTML = `
        <label for="field_contractor_id">Contractor ID</label>
        <input type="text" id="field_contractor_id" data-field-id="contractor_id"
          readonly
          placeholder="Auto-filled when contractor selected">`;
      fragment.appendChild(idGroup);

      return fragment;
    }

    // Special handling for permit_number field
    if (field.id === 'permit_number') {
      input = `<input type="text" id="${escapeAttr(fieldId)}" data-field-id="${escapeAttr(field.id)}" value="${escapeAttr(currentGeneratedPermitNumber || '')}" readonly>`;
    } else {
      switch (field.type) {
        case 'textarea':
          input = `<textarea id="${escapeAttr(fieldId)}" data-field-id="${escapeAttr(field.id)}" ${requiredAttr} placeholder="${escapeAttr(field.placeholder || '')}"></textarea>`;
          break;
        case 'select':
          const options = (field.options || []).map(o => `<option value="${escapeAttr(o)}">${escapeHtml(o)}</option>`).join('');
          input = `<select id="${escapeAttr(fieldId)}" data-field-id="${escapeAttr(field.id)}" ${requiredAttr}><option value="">-- Select --</option>${options}</select>`;
          break;
        case 'date':
          // Default to today if label is 'Date Issued'
          let defaultDate = '';
          if (/date issued/i.test(field.label)) {
            const d = new Date();
            defaultDate = d.toISOString().slice(0, 10);
          }
          input = `<input type="date" id="${escapeAttr(fieldId)}" data-field-id="${escapeAttr(field.id)}" ${requiredAttr} value="${defaultDate}">`;
          break;
        case 'time':
          input = `<input type="time" id="${escapeAttr(fieldId)}" data-field-id="${escapeAttr(field.id)}" ${requiredAttr}>`;
          break;
        default:
          input = `<input type="text" id="${escapeAttr(fieldId)}" data-field-id="${escapeAttr(field.id)}" ${requiredAttr} placeholder="${escapeAttr(field.placeholder || '')}">`;
      }
    }

    group.innerHTML = `
      <label for="${escapeAttr(fieldId)}" class="${requiredClass}">${escapeHtml(field.label)}</label>
      ${input}
    `;
  }

  return group;
}

// ── Contractor ID auto-fill ─────────────────────────────
function fillContractorId(selectEl) {
  const selected = selectEl.options[selectEl.selectedIndex];
  const idField = document.getElementById('field_contractor_id');
  if (idField) {
    idField.value = (selected && selected.dataset.cid) ? selected.dataset.cid : '';
  }
}

// ── Collect all form values ─────────────────────────────
function collectFormData() {
  const data = {};
  document.querySelectorAll('#permit-form [data-field-id]').forEach(el => {
    const id = el.dataset.fieldId;
    if (el.type === 'checkbox') {
      data[id] = el.checked;
    } else {
      data[id] = el.value;
    }
  });
  return data;
}

// ── Trigger preview ─────────────────────────────────────
function previewPermit() {
  // Basic validation
  const form = document.getElementById('permit-form');
  const requiredFields = form.querySelectorAll('[required]');
  const missing = Array.from(requiredFields).filter(field => !field.value.trim());
  if (missing.length) {
    missing.forEach(field => field.setAttribute('aria-invalid', 'true'));
    missing[0].focus({ preventScroll: true });
    missing[0].scrollIntoView({ block: 'center' });
    showToast(`Complete ${missing.length} required field${missing.length === 1 ? '' : 's'} to preview.`, 'error').classList.add('validation');
    return;
  }

  // Store permit number for commit on actual print
  pendingPrintPermitNumber = currentGeneratedPermitNumber;
  pendingPrintTemplateId = currentTemplateId;

  // Set up log entry for filled permit
  setPermitPrintLog({
    permit_number: currentGeneratedPermitNumber,
    template_id: currentTemplateId,
    template_name: currentTemplate ? currentTemplate.name : '',
    type: 'filled',
    form_data: collectFormData()
  });

  const data = collectFormData();
  renderPermitPreview(currentTemplate, data);
  navigateTo('preview');
}
