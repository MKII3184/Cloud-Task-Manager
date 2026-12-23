(() => {
  'use strict';

  const TOKEN_KEY = 'ctm_token';
  const state = {
    mode: 'login',
    token: localStorage.getItem(TOKEN_KEY) || '',
    user: null,
    statusFilter: 'all',
    search: '',
    tasks: [],
  };

  const el = (id) => document.getElementById(id);

  let toastTimer = null;
  function showToast(message, type = 'success') {
    const node = el('toast');
    node.textContent = message;
    node.className = `toast ${type}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => node.classList.add('hidden'), 3500);
  }

  function showError(id, message) {
    const node = el(id);
    if (!message) {
      node.textContent = '';
      node.classList.add('hidden');
      return;
    }
    node.textContent = message;
    node.classList.remove('hidden');
  }

  async function api(path, options = {}) {
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    if (state.token) headers.Authorization = `Bearer ${state.token}`;
    const res = await fetch(path, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `Lỗi HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  async function checkHealth() {
    const pill = el('health-pill');
    const text = el('health-text');
    try {
      const res = await fetch('/health');
      const data = await res.json();
      if (res.ok && data.status === 'ok') {
        pill.className = 'health-pill ok';
        text.textContent = `OK · DB ${data.dbLatencyMs}ms (${data.version})`;
      } else {
        pill.className = 'health-pill error';
        text.textContent = 'DB mất kết nối';
      }
    } catch {
      pill.className = 'health-pill error';
      text.textContent = 'Không gọi được /health';
    }
  }

  function setAuthMode(mode) {
    state.mode = mode;
    const isLogin = mode === 'login';
    el('tab-login').classList.toggle('active', isLogin);
    el('tab-register').classList.toggle('active', !isLogin);
    el('tab-login').setAttribute('aria-selected', String(isLogin));
    el('tab-register').setAttribute('aria-selected', String(!isLogin));
    el('auth-submit').textContent = isLogin ? 'Đăng nhập' : 'Tạo tài khoản';
    el('auth-password').setAttribute('autocomplete', isLogin ? 'current-password' : 'new-password');
    showError('auth-error', '');
  }

  function renderSession() {
    const signedIn = Boolean(state.user);
    el('auth-view').classList.toggle('hidden', signedIn);
    el('app-view').classList.toggle('hidden', !signedIn);
    el('user-controls').classList.toggle('hidden', !signedIn);
    el('user-email').textContent = signedIn ? state.user.email : '';
  }

  function renderStats(stats) {
    el('stat-total').textContent = String(stats.total);
    el('stat-pending').textContent = String(stats.pending);
    el('stat-done').textContent = String(stats.done);
    el('stat-overdue').textContent = String(stats.overdue);
  }

  function renderTasks(tasks) {
    const list = el('task-list');
    list.innerHTML = '';
    el('empty-state').classList.toggle('hidden', tasks.length > 0);

    for (const task of tasks) {
      const card = document.createElement('article');
      card.className = `task-item${task.done ? ' done' : ''}${task.overdue ? ' overdue' : ''}`;

      const toggle = document.createElement('input');
      toggle.type = 'checkbox';
      toggle.className = 'task-toggle';
      toggle.checked = task.done;
      toggle.setAttribute('aria-label', `Đánh dấu hoàn thành: ${task.title}`);
      toggle.addEventListener('change', () => toggleTask(task));

      const body = document.createElement('div');
      body.className = 'task-body';

      const titleRow = document.createElement('div');
      titleRow.className = 'task-title-row';

      const title = document.createElement('span');
      title.className = 'task-title';
      title.textContent = task.title;
      titleRow.appendChild(title);

      const badge = document.createElement('span');
      if (task.done) {
        badge.className = 'badge badge-done';
        badge.textContent = 'Đã hoàn thành';
      } else if (task.overdue) {
        badge.className = 'badge badge-overdue';
        badge.textContent = 'Quá hạn';
      } else {
        badge.className = 'badge badge-pending';
        badge.textContent = 'Chưa hoàn thành';
      }
      titleRow.appendChild(badge);
      body.appendChild(titleRow);

      if (task.description) {
        const desc = document.createElement('p');
        desc.className = 'task-desc';
        desc.textContent = task.description;
        body.appendChild(desc);
      }

      const meta = document.createElement('div');
      meta.className = 'task-meta';
      meta.textContent = task.due_date ? `Hạn chót: ${task.due_date}` : 'Không có hạn chót';
      body.appendChild(meta);

      const actions = document.createElement('div');
      actions.className = 'task-actions';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn-secondary btn-sm';
      editBtn.textContent = 'Sửa';
      editBtn.addEventListener('click', () => openEditDialog(task));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-danger btn-sm';
      delBtn.textContent = 'Xóa';
      delBtn.addEventListener('click', () => deleteTask(task));

      actions.append(editBtn, delBtn);
      card.append(toggle, body, actions);
      list.appendChild(card);
    }
  }

  async function loadTasks() {
    try {
      const qs = new URLSearchParams({ status: state.statusFilter });
      if (state.search) qs.set('q', state.search);
      const data = await api(`/api/tasks?${qs.toString()}`);
      state.tasks = data.tasks;
      renderStats(data.stats);
      renderTasks(data.tasks);
    } catch (err) {
      if (err.status === 401) {
        logout(false);
        return;
      }
      showToast(err.message, 'error');
    }
  }

  async function toggleTask(task) {
    try {
      await api(`/api/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ done: !task.done }),
      });
      await loadTasks();
      showToast(!task.done ? 'Đã đánh dấu hoàn thành.' : 'Đã chuyển về chưa hoàn thành.');
    } catch (err) {
      showToast(err.message, 'error');
      await loadTasks();
    }
  }

  async function deleteTask(task) {
    if (!window.confirm(`Xóa công việc "${task.title}"?`)) return;
    try {
      await api(`/api/tasks/${task.id}`, { method: 'DELETE' });
      await loadTasks();
      showToast('Đã xóa công việc.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function openEditDialog(task) {
    el('edit-id').value = String(task.id);
    el('edit-title').value = task.title;
    el('edit-description').value = task.description || '';
    el('edit-due-date').value = task.due_date || '';
    el('edit-done').checked = task.done;
    showError('edit-error', '');
    el('edit-dialog').showModal();
  }

  function logout(notify = true) {
    state.token = '';
    state.user = null;
    state.tasks = [];
    localStorage.removeItem(TOKEN_KEY);
    renderSession();
    if (notify) showToast('Đã đăng xuất.');
  }

  el('health-pill').addEventListener('click', checkHealth);
  el('tab-login').addEventListener('click', () => setAuthMode('login'));
  el('tab-register').addEventListener('click', () => setAuthMode('register'));
  el('logout-btn').addEventListener('click', () => logout(true));

  el('auth-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    showError('auth-error', '');
    const email = el('auth-email').value.trim();
    const password = el('auth-password').value;
    if (!email || !password) {
      showError('auth-error', 'Vui lòng nhập đầy đủ email và mật khẩu.');
      return;
    }
    try {
      const endpoint = state.mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const data = await api(endpoint, {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      state.token = data.token;
      state.user = data.user;
      localStorage.setItem(TOKEN_KEY, data.token);
      el('auth-form').reset();
      renderSession();
      await loadTasks();
      showToast(state.mode === 'login' ? 'Đăng nhập thành công.' : 'Tạo tài khoản thành công.');
    } catch (err) {
      showError('auth-error', err.message);
    }
  });

  el('create-task-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    showError('create-error', '');
    const title = el('task-title').value.trim();
    const description = el('task-description').value.trim();
    const due_date = el('task-due-date').value || null;
    if (!title) {
      showError('create-error', 'Tên công việc không được để trống.');
      return;
    }
    try {
      await api('/api/tasks', {
        method: 'POST',
        body: JSON.stringify({ title, description, due_date }),
      });
      el('create-task-form').reset();
      await loadTasks();
      showToast('Đã thêm công việc mới.');
    } catch (err) {
      showError('create-error', err.message);
    }
  });

  el('edit-task-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    showError('edit-error', '');
    const id = el('edit-id').value;
    const title = el('edit-title').value.trim();
    const description = el('edit-description').value.trim();
    const due_date = el('edit-due-date').value || null;
    const done = el('edit-done').checked;
    if (!title) {
      showError('edit-error', 'Tên công việc không được để trống.');
      return;
    }
    try {
      await api(`/api/tasks/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ title, description, due_date, done }),
      });
      el('edit-dialog').close();
      await loadTasks();
      showToast('Đã cập nhật công việc.');
    } catch (err) {
      showError('edit-error', err.message);
    }
  });

  el('edit-cancel-btn').addEventListener('click', () => el('edit-dialog').close());
  el('edit-cancel-x').addEventListener('click', () => el('edit-dialog').close());

  document.querySelectorAll('.chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      state.statusFilter = chip.dataset.status;
      loadTasks();
    });
  });

  let searchTimer = null;
  el('search-input').addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.search = e.target.value.trim();
      loadTasks();
    }, 200);
  });

  async function init() {
    checkHealth();
    if (!state.token) {
      renderSession();
      return;
    }
    try {
      const data = await api('/api/auth/me');
      state.user = data.user;
      renderSession();
      await loadTasks();
    } catch {
      logout(false);
    }
  }

  init();
})();
