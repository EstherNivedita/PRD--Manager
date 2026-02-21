// ════════════════════════════════════════════════════
//  PRD COMMAND CENTER — app.js
// ════════════════════════════════════════════════════

// ── CONFIG ─────────────────────────────────────────
const STAGES = [
    { key: 'prd', label: 'PRD Document', icon: '📝' },
    { key: 'review', label: 'Tech Review', icon: '🔍' },
    { key: 'design', label: 'Design Req', icon: '🎨' },
    { key: 'testing', label: 'Testing Req', icon: '🧪' },
    { key: 'dev', label: 'Dev Checklist', icon: '💻' },
];

const STATUS = {
    not_started: { label: 'Yet to Start', cls: 'not-started', dot: '○' },
    wip: { label: 'WIP', cls: 'wip', dot: '◑' },
    completed: { label: 'Completed', cls: 'completed', dot: '●' },
};

const AVATAR_COLORS = ['#7c3aed', '#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899'];

// ── STATE ───────────────────────────────────────────
let state = {
    view: 'dashboard',
    prdId: null,
    tab: 'prd',
    prds: [],
    team: [],
    settings: { apiKey: '', model: 'gpt-4o' },
};

// ── PERSISTENCE ─────────────────────────────────────
function save() {
    localStorage.setItem('prd_cmd_state', JSON.stringify({ prds: state.prds, team: state.team, settings: state.settings }));
}
function load() {
    try {
        const d = JSON.parse(localStorage.getItem('prd_cmd_state') || '{}');
        state.prds = d.prds || [];
        state.team = d.team || [];
        state.settings = d.settings || { apiKey: '', model: 'gpt-4o' };
    } catch (e) { console.error('Load error', e); }
}

// ── UTILS ───────────────────────────────────────────
function uid() { return 'id_' + Math.random().toString(36).slice(2, 10); }
function fmtDate(iso) {
    return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}
function md(text) {
    if (!text) return '';
    return typeof marked !== 'undefined' ? marked.parse(text) : text.replace(/\n/g, '<br>');
}
function getPrd(id) { return state.prds.find(p => p.id === id); }
function getMember(id) { return state.team.find(m => m.id === id); }
function stageStatus(prd, key) { return prd.stages[key]?.status || 'not_started'; }
function stageHasChecklist(key) { return ['design', 'testing', 'dev'].includes(key); }
function initStages() {
    const s = {};
    STAGES.forEach(st => {
        s[st.key] = { content: '', status: 'not_started', assigneeId: null, checklist: [] };
    });
    return s;
}

// ── NAVIGATION ──────────────────────────────────────
function navigate(view, prdId, tab) {
    state.view = view;
    state.prdId = prdId || null;
    state.tab = tab || 'prd';

    const titles = {
        dashboard: ['Dashboard', 'Overview of all your product requirements'],
        prds: ['All PRDs', 'Manage and track your product requirement documents'],
        detail: ['PRD Detail', 'Review, assign and track each stage'],
        team: ['Team', 'Manage your product team members'],
        settings: ['Settings', 'Configure your workspace and API keys'],
    };
    const [title, sub] = titles[view] || ['PRD Command', ''];
    document.getElementById('page-title').textContent = prdId ? getPrd(prdId)?.title || 'PRD Detail' : title;
    document.getElementById('page-sub').textContent = sub;

    document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
    const navMap = { dashboard: 'nav-dashboard', prds: 'nav-prds', team: 'nav-team', settings: 'nav-settings' };
    const active = navMap[view];
    if (active) document.getElementById(active)?.classList.add('active');

    document.getElementById('prd-count-badge').textContent = state.prds.length;
    render();
}

// ── MASTER RENDER ────────────────────────────────────
function render() {
    const el = document.getElementById('content');
    switch (state.view) {
        case 'dashboard': el.innerHTML = renderDashboard(); break;
        case 'prds': el.innerHTML = renderPrdList(); break;
        case 'detail': el.innerHTML = renderDetail(); break;
        case 'team': el.innerHTML = renderTeam(); break;
        case 'settings': el.innerHTML = renderSettings(); break;
        default: el.innerHTML = renderDashboard();
    }
    bindChecklistEvents();
}

// ═══════════════════════════════════════════════════
//  DASHBOARD
// ═══════════════════════════════════════════════════
function renderDashboard() {
    const total = state.prds.length;
    const completed = state.prds.filter(p => STAGES.every(s => p.stages[s.key].status === 'completed')).length;
    const wip = state.prds.filter(p => STAGES.some(s => p.stages[s.key].status === 'wip')).length;
    const pending = total - completed - wip;
    const members = state.team.length;

    if (total === 0) return `
    <div class="stats-grid">
      ${stat('📄', 'Total PRDs', 0, 'purple', 'Start by creating your first PRD')}
      ${stat('✅', 'Completed', 0, 'green', 'All stages done')}
      ${stat('🔄', 'In Progress', 0, 'blue', 'At least 1 stage WIP')}
      ${stat('👥', 'Team Members', members, 'amber', 'People assigned to PRDs')}
    </div>
    <div class="empty-state">
      <div class="icon">🚀</div>
      <h3>No PRDs yet</h3>
      <p>Create your first PRD to get started. AI will help you generate content for each stage.</p>
      <button class="btn btn-primary" onclick="openNewPrdModal()" style="margin-top:8px">✨ Create First PRD</button>
    </div>`;

    return `
    <div class="stats-grid">
      ${stat('📄', 'Total PRDs', total, 'purple', `${completed} fully completed`)}
      ${stat('✅', 'Completed', completed, 'green', `${Math.round(completed / total * 100)}% completion rate`)}
      ${stat('🔄', 'In Progress', wip, 'blue', `${pending} not started`)}
      ${stat('👥', 'Team Members', members, 'amber', 'Across all PRDs')}
    </div>
    ${renderPipelineChart()}
    <div class="section-header">
      <h2>Recent PRDs</h2>
      <button class="btn btn-ghost btn-sm" onclick="navigate('prds')">View All →</button>
    </div>
    ${renderPrdListItems(state.prds.slice(-5).reverse())}`;
}

function stat(icon, label, val, color, sub) {
    return `<div class="stat-card ${color}">
    <div class="stat-label">${icon} ${label}</div>
    <div class="stat-value">${val}</div>
    <div class="stat-sub">${sub}</div>
  </div>`;
}

// ═══════════════════════════════════════════════════
//  PIPELINE CHART
// ═══════════════════════════════════════════════════
function renderPipelineChart() {
    const rows = state.prds.map(prd => {
        const cells = STAGES.map(st => {
            const s = prd.stages[st.key];
            const sc = STATUS[s.status] || STATUS.not_started;
            const who = s.assigneeId ? getMember(s.assigneeId)?.name || '' : '';
            return `<td>
        <div class="stage-chip ${sc.cls}">${sc.dot} ${sc.label}</div>
        ${who ? `<div class="stage-assignee">👤 ${who}</div>` : ''}
      </td>`;
        }).join('');
        return `<tr onclick="navigate('detail','${prd.id}')">
      <td><span class="prd-name-cell">${esc(prd.title)}</span><br>
      <span style="font-size:10px;color:var(--t3)">${fmtDate(prd.createdAt)}</span></td>
      ${cells}
    </tr>`;
    }).join('');

    const headers = STAGES.map(s => `<th>${s.icon} ${s.label}</th>`).join('');

    return `
  <div class="pipeline-chart">
    <div class="pipeline-header">
      <h3>🗺️ Feature Pipeline</h3>
      <div class="pipeline-legend">
        <span class="legend-item"><span class="legend-dot" style="background:var(--border)"></span> Yet to Start</span>
        <span class="legend-item"><span class="legend-dot" style="background:var(--blue)"></span> WIP</span>
        <span class="legend-item"><span class="legend-dot" style="background:var(--green)"></span> Completed</span>
      </div>
    </div>
    <div class="pipeline-wrap">
      <table class="pipeline-table">
        <thead><tr><th>Feature</th>${headers}</tr></thead>
        <tbody>${rows || '<tr><td colspan="6" style="text-align:center;color:var(--t3);padding:30px">No PRDs yet</td></tr>'}</tbody>
      </table>
    </div>
  </div>`;
}

// ═══════════════════════════════════════════════════
//  PRD LIST
// ═══════════════════════════════════════════════════
function renderPrdList() {
    if (state.prds.length === 0) return `
    <div class="empty-state">
      <div class="icon">📄</div>
      <h3>No PRDs yet</h3>
      <p>Hit "New PRD" to create your first product requirement document.</p>
    </div>`;

    return `
    <div class="section-header">
      <h2>All PRDs (${state.prds.length})</h2>
      <button class="btn btn-primary btn-sm" onclick="openNewPrdModal()">✨ New PRD</button>
    </div>
    ${renderPrdListItems([...state.prds].reverse())}`;
}

function renderPrdListItems(prds) {
    return `<div class="prd-list">${prds.map(prd => {
        const bars = STAGES.map(st => `<span class="mini-bar ${prd.stages[st.key].status}"></span>`).join('');
        const done = STAGES.filter(s => prd.stages[s.key].status === 'completed').length;
        return `
    <div class="prd-list-item" onclick="navigate('detail','${prd.id}')">
      <div style="flex:1">
        <div class="prd-title">${esc(prd.title)}</div>
        <div style="font-size:11px;color:var(--t3);margin-top:3px">${esc((prd.prompt || '').slice(0, 90))}${prd.prompt?.length > 90 ? '…' : ''}</div>
      </div>
      <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px">
        <div class="pipeline-mini">${bars}</div>
        <div style="font-size:10px;color:var(--t3)">${done}/5 stages done</div>
      </div>
      <div class="prd-date">${fmtDate(prd.createdAt)}</div>
    </div>`;
    }).join('')}</div>`;
}

// ═══════════════════════════════════════════════════
//  PRD DETAIL
// ═══════════════════════════════════════════════════
function renderDetail() {
    const prd = getPrd(state.prdId);
    if (!prd) return `<div class="empty-state"><div class="icon">⚠️</div><h3>PRD not found</h3><button class="btn btn-ghost" onclick="navigate('prds')">← Back</button></div>`;

    const overallDone = STAGES.filter(s => prd.stages[s.key].status === 'completed').length;

    const tabs = STAGES.map(st => {
        const s = prd.stages[st.key];
        const sc = STATUS[s.status] || STATUS.not_started;
        const active = state.tab === st.key ? 'active' : '';
        const badge = s.status === 'completed' ? `<span class="tab-badge">✓</span>` : '';
        return `<div class="tab-item ${active}" onclick="switchTab('${st.key}')">${st.icon} ${st.label}${badge}</div>`;
    }).join('');

    const bars = STAGES.map(s => `<span class="mini-bar ${prd.stages[s.key].status}" style="width:40px;height:8px"></span>`).join('');

    return `
  <div class="detail-header">
    <div>
      <div class="detail-title">${esc(prd.title)}</div>
      <div class="detail-meta">
        <span class="meta-chip">📅 ${fmtDate(prd.createdAt)}</span>
        <span class="meta-chip">📊 ${overallDone}/5 stages</span>
        <div class="pipeline-mini" style="margin-left:4px">${bars}</div>
      </div>
    </div>
    <div style="display:flex;gap:8px;flex-shrink:0">
      <button class="btn btn-ghost btn-sm" onclick="navigate('prds')">← Back</button>
      <button class="btn btn-danger btn-sm" onclick="deletePrd('${prd.id}')">🗑 Delete</button>
    </div>
  </div>

  <div class="overview-box">
    <strong>Original Prompt</strong>${esc(prd.prompt)}
  </div>
  ${prd.context ? `<div class="overview-box"><strong>Context</strong>${esc(prd.context)}</div>` : ''}

  <div class="tabs">${tabs}</div>
  ${renderStageTab(prd, state.tab)}`;
}

function renderStageTab(prd, key) {
    const stage = prd.stages[key];
    const stCfg = STAGES.find(s => s.key === key);
    const sc = STATUS[stage.status] || STATUS.not_started;
    const memberOpts = state.team.map(m =>
        `<option value="${m.id}" ${stage.assigneeId === m.id ? 'selected' : ''}>${esc(m.name)}</option>`
    ).join('');

    // meta bar
    const metaBar = `
  <div class="stage-meta-bar">
    <div>
      <label>Status</label>
      <select class="form-select" onchange="updateStageStatus('${prd.id}','${key}',this.value)">
        <option value="not_started" ${stage.status === 'not_started' ? 'selected' : ''}>○ Yet to Start</option>
        <option value="wip"         ${stage.status === 'wip' ? 'selected' : ''}>◑ WIP</option>
        <option value="completed"   ${stage.status === 'completed' ? 'selected' : ''}>● Completed</option>
      </select>
    </div>
    <div>
      <label>Assignee</label>
      <select class="form-select" onchange="assignStage('${prd.id}','${key}',this.value)">
        <option value="">— Unassigned —</option>
        ${memberOpts}
      </select>
    </div>
    <button class="btn btn-ghost btn-sm" onclick="sendEmail('${prd.id}','${key}')" title="Notify assignee">
      📧 Notify
    </button>
    <button class="btn btn-primary btn-sm" id="gen-btn-${key}" onclick="generateStage('${prd.id}','${key}')">
      ✨ AI Generate
    </button>
  </div>`;

    // AI panel
    const aiHints = {
        prd: 'Generates a full PRD with problem statement, user stories, requirements, and success metrics.',
        review: 'CTO-level review with technical pros, cons, risks, and architecture considerations.',
        design: 'Extracts design requirements, UX checklist, and accessibility notes.',
        testing: 'Derives test strategy, test cases, QA checklist, and acceptance criteria.',
        dev: 'Creates a developer checklist covering setup, implementation, quality, and docs.',
    };

    const aiPanel = `
  <div class="ai-panel">
    <div class="ai-panel-header">
      <span class="ai-badge">🤖 AI Powered</span>
      <span class="ai-hint">${aiHints[key]}</span>
    </div>
    ${!state.settings.apiKey ? `<div style="font-size:12px;color:var(--amber);margin-top:6px">⚠️ Set your OpenAI API key in <a href="#" onclick="navigate('settings')" style="color:var(--blue)">Settings</a> to use AI generation.</div>` : ''}
  </div>`;

    // content
    const hasContent = !!stage.content;
    const contentHtml = hasContent
        ? `<div class="content-display">${md(stage.content)}</div>`
        : `<div class="content-display empty">No content yet — click ✨ AI Generate or add notes below.</div>`;

    // notes / freetext edit
    const editArea = `
  <div>
    <div class="section-header"><h2>📝 Notes / Manual Edit</h2></div>
    <textarea class="form-textarea" style="min-height:120px" placeholder="Add notes or manually edit content…"
      id="notes-${key}" onchange="saveNotes('${prd.id}','${key}',this.value)">${esc(stage.content)}</textarea>
  </div>`;

    // checklist (for design, testing, dev)
    let checklistSection = '';
    if (stageHasChecklist(key) && stage.checklist?.length > 0) {
        const done = stage.checklist.filter(i => i.checked).length;
        const total = stage.checklist.length;
        const pct = Math.round(done / total * 100);
        const items = stage.checklist.map((item, idx) => `
      <div class="checklist-item ${item.checked ? 'checked' : ''}" id="cli-${key}-${idx}">
        <input type="checkbox" id="chk-${key}-${idx}" ${item.checked ? 'checked' : ''}
          data-prdid="${prd.id}" data-stage="${key}" data-idx="${idx}" />
        <label for="chk-${key}-${idx}">${esc(item.text)}</label>
      </div>`).join('');

        checklistSection = `
    <div>
      <div class="section-header">
        <h2>✅ Checklist</h2>
        <span style="font-size:12px;color:var(--t3)">${done}/${total} done</span>
      </div>
      <div class="checklist-progress">
        <div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div>
        <span class="progress-text">${pct}%</span>
      </div>
      <div class="checklist">${items}</div>
    </div>`;
    }

    return `<div class="stage-section">
    ${metaBar}
    ${aiPanel}
    <div>
      <div class="section-header"><h2>${stCfg.icon} ${stCfg.label} Content</h2></div>
      ${contentHtml}
    </div>
    ${checklistSection}
    ${editArea}
  </div>`;
}

// ═══════════════════════════════════════════════════
//  TEAM
// ═══════════════════════════════════════════════════
function renderTeam() {
    const cards = state.team.map((m, i) => {
        const color = AVATAR_COLORS[i % AVATAR_COLORS.length];
        const initials = m.name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
        return `
    <div class="member-card">
      <div class="member-top">
        <div class="member-avatar" style="background:${color}20;color:${color}">${initials}</div>
        <div>
          <div class="member-name">${esc(m.name)}</div>
          <div class="member-email">${esc(m.email)}</div>
          <span class="member-role">${esc(m.role || 'Member')}</span>
        </div>
      </div>
      <div class="member-actions">
        <button class="btn btn-ghost btn-sm" onclick="openEditMemberModal('${m.id}')">✏️ Edit</button>
        <button class="btn btn-danger btn-sm" onclick="removeMember('${m.id}')">🗑</button>
      </div>
    </div>`;
    }).join('');

    return `
  <div class="section-header">
    <h2>Team Members (${state.team.length})</h2>
    <button class="btn btn-primary btn-sm" onclick="openAddMemberModal()">+ Add Member</button>
  </div>
  ${state.team.length === 0
            ? `<div class="empty-state"><div class="icon">👥</div><h3>No team members</h3><p>Add team members to assign them to PRD stages.</p></div>`
            : `<div class="team-grid">${cards}</div>`}`;
}

// ═══════════════════════════════════════════════════
//  SETTINGS
// ═══════════════════════════════════════════════════
function renderSettings() {
    return `
  <div style="max-width:580px">
    <div class="setting-section">
      <h3>🤖 AI Configuration</h3>
      <div class="form-group">
        <label class="form-label">OpenAI API Key</label>
        <input class="form-input" type="password" placeholder="sk-…" id="api-key-input" value="${esc(state.settings.apiKey)}" />
        <div style="font-size:11px;color:var(--t3);margin-top:6px">Your key is stored only in your browser's localStorage. Never shared.</div>
      </div>
      <div class="form-group">
        <label class="form-label">Model</label>
        <select class="form-select" id="model-select">
          <option value="gpt-4o"          ${state.settings.model === 'gpt-4o' ? 'selected' : ''}>GPT-4o (recommended)</option>
          <option value="gpt-4o-mini"     ${state.settings.model === 'gpt-4o-mini' ? 'selected' : ''}>GPT-4o Mini (faster)</option>
          <option value="gpt-4-turbo"     ${state.settings.model === 'gpt-4-turbo' ? 'selected' : ''}>GPT-4 Turbo</option>
          <option value="gpt-3.5-turbo"   ${state.settings.model === 'gpt-3.5-turbo' ? 'selected' : ''}>GPT-3.5 Turbo (cheapest)</option>
        </select>
      </div>
      <button class="btn btn-primary btn-sm" onclick="saveSettings()">💾 Save Settings</button>
    </div>

    <div class="setting-section">
      <h3>🗃️ Data Management</h3>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <button class="btn btn-ghost btn-sm" onclick="exportData()">📤 Export JSON</button>
        <button class="btn btn-ghost btn-sm" onclick="document.getElementById('import-file').click()">📥 Import JSON</button>
        <input type="file" id="import-file" accept=".json" style="display:none" onchange="importData(event)" />
        <button class="btn btn-danger btn-sm" onclick="clearAllData()">🗑 Clear All Data</button>
      </div>
    </div>

    <div class="setting-section">
      <h3>ℹ️ About</h3>
      <p style="font-size:13px;color:var(--t2);line-height:1.6">
        <strong>PRD Command Center</strong> — AI-powered product management tool.<br>
        Create PRDs, get CTO-level technical reviews, generate design/testing/dev checklists,
        assign team members, and track progress across all features in one pipeline view.
      </p>
    </div>
  </div>`;
}

// ═══════════════════════════════════════════════════
//  MODALS
// ═══════════════════════════════════════════════════
function openModal(html) {
    const c = document.getElementById('modal-container');
    c.innerHTML = `<div class="modal-overlay" id="modal-overlay" onclick="closeModalOnOverlay(event)">${html}</div>`;
}
function closeModal() {
    document.getElementById('modal-container').innerHTML = '';
}
function closeModalOnOverlay(e) {
    if (e.target.id === 'modal-overlay') closeModal();
}

// New PRD
function openNewPrdModal() {
    openModal(`
  <div class="modal">
    <div class="modal-header">
      <h3>✨ Create New PRD</h3>
      <button class="close-btn" onclick="closeModal()">×</button>
    </div>
    <div class="modal-body">
      <div class="form-group">
        <label class="form-label">Feature / PRD Title *</label>
        <input class="form-input" id="new-prd-title" placeholder="e.g., AI-Powered Search, Dark Mode, Real-time Notifications" />
      </div>
      <div class="form-group">
        <label class="form-label">One-Line Prompt *</label>
        <textarea class="form-textarea" id="new-prd-prompt" style="min-height:80px"
          placeholder="Describe what you want to build in 1-3 sentences. The AI will expand this into a full PRD."></textarea>
      </div>
      <div class="form-group">
        <label class="form-label">Context (optional)</label>
        <textarea class="form-textarea" id="new-prd-context"
          placeholder="Add any relevant context: target user persona, constraints, tech stack, business goals, competitive landscape…"></textarea>
      </div>
    </div>
    <div class="modal-footer">
      <button class="btn btn-ghost" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="createPrd()">Create PRD →</button>
    </div>
  </div>`);
}

// Add Member
function openAddMemberModal(member) {
    const m = member || {};
    openModal(`
  <div class="modal">
    <div class="modal-header">
      <h3>${m.id ? '✏️ Edit Member' : '+ Add Team Member'}</h3>
      <button class="close-btn" onclick="closeModal()">×</button>
    </div>
    <div class="modal-body">
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">Full Name *</label>
          <input class="form-input" id="m-name"  value="${esc(m.name || '')}"  placeholder="Priya Sharma" />
        </div>
        <div class="form-group">
          <label class="form-label">Role</label>
          <input class="form-input" id="m-role"  value="${esc(m.role || '')}"  placeholder="Product Manager" />
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">Email *</label>
        <input class="form-input" type="email" id="m-email" value="${esc(m.email || '')}" placeholder="priya@yourcompany.com" />
      </div>
    </div>
    <div class="modal-footer">
      <button class="btn btn-ghost" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="${m.id ? `saveMember('${m.id}')` : 'addMember()'}">
        ${m.id ? 'Save Changes' : 'Add Member'}
      </button>
    </div>
  </div>`);
}

function openEditMemberModal(id) {
    openAddMemberModal(getMember(id));
}

// ═══════════════════════════════════════════════════
//  ACTIONS – PRDs
// ═══════════════════════════════════════════════════
function createPrd() {
    const title = document.getElementById('new-prd-title')?.value?.trim();
    const prompt = document.getElementById('new-prd-prompt')?.value?.trim();
    const context = document.getElementById('new-prd-context')?.value?.trim();
    if (!title) { toast('Please enter a PRD title.', 'error'); return; }
    if (!prompt) { toast('Please enter a prompt.', 'error'); return; }

    const prd = { id: uid(), title, prompt, context, createdAt: new Date().toISOString(), stages: initStages() };
    state.prds.push(prd);
    save();
    closeModal();
    toast('✅ PRD created!', 'success');
    navigate('detail', prd.id, 'prd');
}

function deletePrd(id) {
    if (!confirm('Delete this PRD? This cannot be undone.')) return;
    state.prds = state.prds.filter(p => p.id !== id);
    save();
    toast('PRD deleted.', 'info');
    navigate('prds');
}

function updateStageStatus(prdId, key, value) {
    const prd = getPrd(prdId);
    if (!prd) return;
    prd.stages[key].status = value;
    save();
    toast(`Status updated: ${STATUS[value]?.label}`, 'success');
    render();
}

function assignStage(prdId, key, memberId) {
    const prd = getPrd(prdId);
    if (!prd) return;
    prd.stages[key].assigneeId = memberId || null;
    save();
    const member = getMember(memberId);
    toast(member ? `Assigned to ${member.name}` : 'Assignee removed', 'success');
}

function saveNotes(prdId, key, value) {
    const prd = getPrd(prdId);
    if (!prd) return;
    prd.stages[key].content = value;
    save();
}

function sendEmail(prdId, key) {
    const prd = getPrd(prdId);
    if (!prd) return;
    const stage = prd.stages[key];
    const member = getMember(stage.assigneeId);
    if (!member) { toast('Please assign a team member first.', 'error'); return; }
    const stCfg = STAGES.find(s => s.key === key);
    const subject = encodeURIComponent(`[PRD Action] ${prd.title} — ${stCfg.label} assigned to you`);
    const body = encodeURIComponent(
        `Hi ${member.name},\n\nYou have been assigned to the "${stCfg.label}" stage for the PRD:\n\n` +
        `📄 Feature: ${prd.title}\n📋 Stage: ${stCfg.label}\n📅 Created: ${fmtDate(prd.createdAt)}\n\n` +
        `Current Status: ${STATUS[stage.status]?.label}\n\n` +
        `Please update the progress in the PRD Command Center.\n\nThanks!`
    );
    window.open(`mailto:${member.email}?subject=${subject}&body=${body}`);
    toast(`Email draft opened for ${member.name}`, 'info');
}

// ═══════════════════════════════════════════════════
//  ACTIONS – TEAM
// ═══════════════════════════════════════════════════
function addMember() {
    const name = document.getElementById('m-name')?.value?.trim();
    const email = document.getElementById('m-email')?.value?.trim();
    const role = document.getElementById('m-role')?.value?.trim();
    if (!name || !email) { toast('Name and email are required.', 'error'); return; }
    state.team.push({ id: uid(), name, email, role });
    save();
    closeModal();
    toast(`${name} added to team!`, 'success');
    render();
}

function saveMember(id) {
    const name = document.getElementById('m-name')?.value?.trim();
    const email = document.getElementById('m-email')?.value?.trim();
    const role = document.getElementById('m-role')?.value?.trim();
    if (!name || !email) { toast('Name and email are required.', 'error'); return; }
    const m = getMember(id);
    if (m) { m.name = name; m.email = email; m.role = role; }
    save();
    closeModal();
    toast('Member updated!', 'success');
    render();
}

function removeMember(id) {
    const m = getMember(id);
    if (!confirm(`Remove ${m?.name}?`)) return;
    state.team = state.team.filter(m => m.id !== id);
    // unassign from stages
    state.prds.forEach(p => STAGES.forEach(s => { if (p.stages[s.key].assigneeId === id) p.stages[s.key].assigneeId = null; }));
    save();
    toast('Member removed.', 'info');
    render();
}

// ═══════════════════════════════════════════════════
//  ACTIONS – SETTINGS
// ═══════════════════════════════════════════════════
function saveSettings() {
    state.settings.apiKey = document.getElementById('api-key-input')?.value?.trim() || '';
    state.settings.model = document.getElementById('model-select')?.value || 'gpt-4o';
    save();
    toast('Settings saved!', 'success');
}

function exportData() {
    const blob = new Blob([JSON.stringify({ prds: state.prds, team: state.team }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `prd-command-export-${Date.now()}.json`; a.click();
    URL.revokeObjectURL(url);
    toast('Data exported!', 'success');
}

function importData(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
        try {
            const d = JSON.parse(ev.target.result);
            if (d.prds) state.prds = d.prds;
            if (d.team) state.team = d.team;
            save();
            toast('Data imported!', 'success');
            render();
        } catch { toast('Invalid JSON file.', 'error'); }
    };
    reader.readAsText(file);
}

function clearAllData() {
    if (!confirm('This will delete ALL PRDs and team data. Are you sure?')) return;
    state.prds = []; state.team = [];
    save();
    toast('All data cleared.', 'info');
    navigate('dashboard');
}

// ═══════════════════════════════════════════════════
//  TABS
// ═══════════════════════════════════════════════════
function switchTab(tab) {
    state.tab = tab;
    render();
}

// ═══════════════════════════════════════════════════
//  CHECKLIST EVENTS
// ═══════════════════════════════════════════════════
function bindChecklistEvents() {
    document.querySelectorAll('[data-prdid]').forEach(cb => {
        cb.addEventListener('change', function () {
            const { prdid, stage, idx } = this.dataset;
            const prd = getPrd(prdid);
            if (!prd) return;
            const item = prd.stages[stage].checklist[parseInt(idx)];
            if (item) item.checked = this.checked;
            save();
            // update row style without full re-render
            const row = document.getElementById(`cli-${stage}-${idx}`);
            if (row) { row.classList.toggle('checked', this.checked); }
            // update progress bar
            const cl = prd.stages[stage].checklist;
            const done = cl.filter(i => i.checked).length;
            const pct = Math.round(done / cl.length * 100);
            const fill = document.querySelector('.progress-fill');
            const txt = document.querySelector('.progress-text');
            if (fill) fill.style.width = pct + '%';
            if (txt) txt.textContent = pct + '%';
        });
    });
}

// ═══════════════════════════════════════════════════
//  AI GENERATION
// ═══════════════════════════════════════════════════
async function callOpenAI(system, user) {
    const key = state.settings.apiKey;
    const model = state.settings.model || 'gpt-4o';
    if (!key) { toast('Set your OpenAI API key in Settings first.', 'error'); return null; }

    const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${key}` },
        body: JSON.stringify({
            model,
            messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
            temperature: 0.7,
            max_tokens: 2500,
        }),
    });

    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast('OpenAI error: ' + (err.error?.message || res.statusText), 'error');
        return null;
    }
    const data = await res.json();
    return data.choices?.[0]?.message?.content || null;
}

// Prompts
const AI_PROMPTS = {
    prd: {
        system: `You are a senior product manager. Write clear, structured, and comprehensive PRDs. Use Markdown formatting with ## headings.`,
        user: (prd) => `Create a comprehensive PRD for the following feature:\n\n**Feature:** ${prd.title}\n**Prompt:** ${prd.prompt}\n**Context:** ${prd.context || 'None provided'}\n\nInclude these sections:\n## Overview\n## Problem Statement\n## Target Users & Personas\n## User Stories\n## Functional Requirements\n## Non-Functional Requirements\n## Success Metrics\n## Out of Scope\n## Open Questions\n## Timeline Estimate`,
    },
    review: {
        system: `You are a CTO and principal engineer reviewing PRDs. Be thorough, honest, and pragmatic. Use Markdown with ## headings.`,
        user: (prd) => `Review this PRD from a technical and product perspective:\n\n**Feature:** ${prd.title}\n**PRD Content:**\n${prd.stages.prd.content || prd.prompt}\n\nProvide:\n## Executive Summary\n## ✅ Technical Pros\n## ⚠️ Technical Risks & Cons\n## 👤 User Impact (Positive)\n## 🚨 User Impact (Negative / Friction Points)\n## 🏗️ Architecture Considerations\n## 📊 Implementation Complexity\n(Rate: Low / Medium / High, explain why)\n## 🔑 Recommendation\n(Proceed / Revisit / Reject + key conditions)`,
    },
    design: {
        system: `You are a senior UX designer and design systems expert. Use Markdown with ## headings and provide actionable checklists.`,
        user: (prd) => `Extract design requirements from this PRD:\n\n**Feature:** ${prd.title}\n**PRD:**\n${prd.stages.prd.content || prd.prompt}\n\nProvide:\n## Design Requirements\n## UX Principles for This Feature\n## User Flows to Design\n## Design Checklist\n(Use - [ ] for each item)\n## Accessibility Requirements\n## Design System Considerations\n## Edge Cases to Design For`,
    },
    testing: {
        system: `You are a QA lead and test architect. Use Markdown with ## headings and detailed checklists.`,
        user: (prd) => `Derive testing requirements from this PRD:\n\n**Feature:** ${prd.title}\n**PRD:**\n${prd.stages.prd.content || prd.prompt}\n\nProvide:\n## Test Strategy\n## Test Scope\n## Functional Test Cases\n## Edge Case Tests\n## QA Checklist\n(Use - [ ] for each item)\n## Performance Testing\n## Security Testing\n## Acceptance Criteria`,
    },
    dev: {
        system: `You are a senior software engineer. Create practical, thorough developer checklists. Use Markdown with ## headings.`,
        user: (prd) => `Create a developer checklist from this PRD:\n\n**Feature:** ${prd.title}\n**PRD:**\n${prd.stages.prd.content || prd.prompt}\n\nProvide:\n## Pre-Development\n- [ ] ...\n## Backend Implementation\n- [ ] ...\n## Frontend Implementation\n- [ ] ...\n## Data / Database\n- [ ] ...\n## API & Integrations\n- [ ] ...\n## Code Quality\n- [ ] ...\n## Documentation\n- [ ] ...\n## Deployment & DevOps\n- [ ] ...\n## Definition of Done`,
    },
};

function parseChecklist(content) {
    const lines = content.split('\n');
    return lines
        .filter(l => /^\s*-\s*\[[ xX]\]/.test(l))
        .map(l => ({ text: l.replace(/^\s*-\s*\[[ xX]\]\s*/, '').trim(), checked: false }));
}

async function generateStage(prdId, key) {
    const prd = getPrd(prdId);
    if (!prd) return;

    const btn = document.getElementById(`gen-btn-${key}`);
    if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Generating…'; }

    try {
        const prompt = AI_PROMPTS[key];
        if (!prompt) return;

        const content = await callOpenAI(prompt.system, prompt.user(prd));
        if (!content) return;

        prd.stages[key].content = content;

        // parse checklist items if applicable
        if (stageHasChecklist(key)) {
            const cl = parseChecklist(content);
            if (cl.length > 0) prd.stages[key].checklist = cl;
        }

        // auto-set status to WIP if not started
        if (prd.stages[key].status === 'not_started') prd.stages[key].status = 'wip';

        save();
        toast(`✅ ${STAGES.find(s => s.key === key)?.label} generated!`, 'success');
        render();
    } catch (err) {
        console.error(err);
        toast('Generation failed: ' + err.message, 'error');
    } finally {
        if (btn && btn.isConnected) { btn.disabled = false; btn.innerHTML = '✨ AI Generate'; }
    }
}

// ═══════════════════════════════════════════════════
//  TOAST
// ═══════════════════════════════════════════════════
function toast(msg, type = 'info') {
    const icons = { success: '✅', error: '❌', info: 'ℹ️' };
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerHTML = `<span>${icons[type] || '🔔'}</span><span>${msg}</span>`;
    document.getElementById('toast-container').appendChild(el);
    setTimeout(() => { el.classList.add('fadeout'); setTimeout(() => el.remove(), 350); }, 3500);
}

// ═══════════════════════════════════════════════════
//  ESCAPE
// ═══════════════════════════════════════════════════
function esc(s) {
    if (!s) return '';
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ═══════════════════════════════════════════════════
//  INIT
// ═══════════════════════════════════════════════════
document.addEventListener('DOMContentLoaded', () => {
    if (typeof marked !== 'undefined') marked.setOptions({ breaks: true, gfm: true });
    load();
    document.getElementById('prd-count-badge').textContent = state.prds.length;
    render();
});
