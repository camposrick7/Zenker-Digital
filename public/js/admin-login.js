import { $, api } from './common.js';

api('/api/admin/me').then((r) => r.authenticated && location.replace('/admin'));

$('#login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('#login-btn');
  btn.disabled = true;
  $('#login-error').hidden = true;
  try {
    await api('/api/admin/login', { method: 'POST', body: { user: $('#user').value.trim(), password: $('#password').value } });
    location.replace('/admin');
  } catch (err) {
    $('#login-error').textContent = err.message;
    $('#login-error').hidden = false;
    $('#password').select();
  } finally {
    btn.disabled = false;
  }
});
