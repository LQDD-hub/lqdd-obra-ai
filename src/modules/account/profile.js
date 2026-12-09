/* LQDD OBRA AI · Perfil y sesión de usuario */
(() => {
  'use strict';
  const BUCKET = 'user-avatars';
  let client = null, user = null, photoFile = null, removePhoto = false, dialog = null;

  const $ = (s, root=document) => root.querySelector(s);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const profileData = () => {
    const meta = user?.user_metadata || {};
    return {
      name: meta.full_name || '',
      username: meta.username || '',
      company: meta.company || '',
      phone: meta.phone || '',
      avatar: meta.avatar_url || ''
    };
  };
  const neutralAvatar = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M4.5 20c.7-4 3.2-6 7.5-6s6.8 2 7.5 6"/></svg>';

  function paintAvatar(element, data) {
    element.classList.toggle('has-photo', !!(user && data.avatar));
    element.innerHTML = '';
    if (user && data.avatar) {
      const img = document.createElement('img');
      img.src = data.avatar; img.alt = 'Foto de perfil';
      img.onerror = () => { element.innerHTML = ''; element.textContent = (data.name || data.username || user.email || '?').trim()[0].toUpperCase(); element.classList.remove('has-photo'); };
      element.append(img);
    } else if (user) {
      element.textContent = (data.name || data.username || user.email || '?').trim()[0].toUpperCase();
    } else {
      element.innerHTML = neutralAvatar;
    }
  }

  function refreshIdentity() {
    const data = profileData();
    const name = data.name || data.username || user?.email?.split('@')[0] || 'Mi perfil';
    document.querySelectorAll('[data-profile-avatar]').forEach(el => paintAvatar(el, data));
    document.querySelectorAll('[data-profile-name]').forEach(el => el.textContent = user ? name : 'Iniciar sesión');
    document.querySelectorAll('[data-profile-subtitle]').forEach(el => el.textContent = user?.email || 'Accede a tu cuenta');
    const access = $('#cloudAccessButton');
    if (access) {
      access.textContent = user ? 'Mi cuenta' : 'Iniciar sesión';
      access.setAttribute('aria-label', user ? 'Abrir mi cuenta' : 'Iniciar sesión o crear cuenta');
    }
    const top = $('#profileTopButton');
    if (top) top.setAttribute('aria-label', user ? 'Abrir perfil de ' + name : 'Iniciar sesión o crear cuenta');
    const side = $('#profileSidebarButton');
    if (side) side.setAttribute('aria-label', user ? 'Abrir perfil de ' + name : 'Iniciar sesión o crear cuenta');
  }

  function ensureDialog() {
    if (dialog) return dialog;
    dialog = document.createElement('dialog');
    dialog.id = 'accountProfileDialog';
    dialog.className = 'dialog account-profile-dialog';
    dialog.innerHTML = '<form id="accountProfileForm"><button type="button" class="dialog-close" id="accountClose" aria-label="Cerrar">×</button><p class="eyebrow">LQDD OBRA AI · CUENTA PERSONAL</p><h2 id="accountTitle">Iniciar sesión</h2><p class="account-intro" id="accountIntro">Accede a tus proyectos y datos de obra desde tu cuenta.</p><div id="accountLoginFields"><label>Correo electrónico<input id="accountEmail" type="email" autocomplete="email" required></label><label>Contraseña<input id="accountPassword" type="password" minlength="8" autocomplete="current-password" required></label></div><div id="accountProfileFields" hidden><div class="account-photo-row"><div class="account-photo-preview" id="accountPhotoPreview"></div><div class="account-photo-actions"><label class="account-upload-button" for="accountPhotoFile">Cambiar fotografía</label><input id="accountPhotoFile" type="file" accept="image/jpeg,image/png,image/webp" hidden><button type="button" class="account-remove-photo" id="accountRemovePhoto">Quitar foto</button></div></div><label>Nombre y apellidos<input id="accountFullName" maxlength="100" autocomplete="name" placeholder="Tu nombre completo"></label><label>Nombre de usuario<input id="accountUsername" maxlength="40" autocomplete="nickname" placeholder="Ej. juan_obra"></label><label>Empresa o equipo<input id="accountCompany" maxlength="100" autocomplete="organization" placeholder="Opcional"></label><label>Teléfono<input id="accountPhone" type="tel" maxlength="30" autocomplete="tel" placeholder="Opcional"></label><label>Correo electrónico<input id="accountProfileEmail" type="email" readonly></label></div><p class="account-message" id="accountMessage" role="status" aria-live="polite"></p><div class="dialog-actions" id="accountActions"><button type="button" class="secondary-button" id="accountMode">Crear cuenta</button><button type="submit" class="primary-button" id="accountSubmit">Entrar</button></div><div class="account-logout-row" id="accountLogoutRow" hidden><button type="button" class="secondary-button" id="accountLogout">Cerrar sesión</button></div></form>';
    document.body.append(dialog);
    $('#accountClose').addEventListener('click', () => dialog.close());
    $('#accountMode').addEventListener('click', () => {
      const signup = $('#accountSubmit').dataset.mode !== 'signup';
      $('#accountSubmit').dataset.mode = signup ? 'signup' : 'login';
      $('#accountSubmit').textContent = signup ? 'Crear cuenta' : 'Entrar';
      $('#accountMode').textContent = signup ? 'Ya tengo cuenta' : 'Crear cuenta';
      $('#accountTitle').textContent = signup ? 'Crear cuenta' : 'Iniciar sesión';
      $('#accountIntro').textContent = signup ? 'Crea tu cuenta personal para guardar tus obras.' : 'Accede a tus proyectos y datos de obra desde tu cuenta.';
      $('#accountPassword').autocomplete = signup ? 'new-password' : 'current-password';
      $('#accountMessage').textContent = '';
    });
    $('#accountPhotoFile').addEventListener('change', () => {
      const file = $('#accountPhotoFile').files?.[0];
      if (!file) return;
      if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
        $('#accountMessage').textContent = 'Elige una imagen JPG, PNG o WebP de hasta 5 MB.';
        $('#accountPhotoFile').value = ''; photoFile = null; return;
      }
      photoFile = file; removePhoto = false;
      const preview = $('#accountPhotoPreview');
      preview.innerHTML = '';
      const img = document.createElement('img');
      img.src = URL.createObjectURL(file); img.alt = 'Vista previa de la fotografía';
      preview.append(img);
      $('#accountMessage').textContent = 'Fotografía seleccionada. Guarda el perfil para subirla.';
    });
    $('#accountRemovePhoto').addEventListener('click', () => {
      photoFile = null; removePhoto = true; $('#accountPhotoFile').value = '';
      $('#accountPhotoPreview').innerHTML = neutralAvatar;
      $('#accountMessage').textContent = 'Se quitará la fotografía al guardar.';
    });
    $('#accountLogout').addEventListener('click', async () => {
      const button = $('#accountLogout'); button.disabled = true;
      const { error } = await client.auth.signOut();
      button.disabled = false;
      if (error) { $('#accountMessage').textContent = 'No se pudo cerrar la sesión: ' + error.message; return; }
      user = null; refreshIdentity(); dialog.close();
    });
    $('#accountProfileForm').addEventListener('submit', submitForm);
    return dialog;
  }

  function openAccount() {
    client = window.LQDDAccountBridge?.client || null;
    user = window.LQDDAccountBridge?.user || null;
    if (!client) return;
    const d = ensureDialog();
    const login = !user;
    $('#accountLoginFields').hidden = !login;
    $('#accountProfileFields').hidden = login;
    ['accountEmail','accountPassword'].forEach(id => { const field = $('#' + id); field.disabled = !login; field.required = login; });
    $('#accountMode').hidden = !login;
    $('#accountLogoutRow').hidden = login;
    $('#accountSubmit').hidden = !login;
    $('#accountTitle').textContent = login ? 'Iniciar sesión' : 'Mi perfil';
    $('#accountIntro').textContent = login ? 'Accede a tus proyectos y datos de obra desde tu cuenta.' : 'Tu identidad personal dentro de LQDD OBRA AI.';
    $('#accountMessage').textContent = '';
    $('#accountSubmit').dataset.mode = 'login';
    $('#accountSubmit').textContent = 'Entrar';
    if (login) {
      $('#accountEmail').value = ''; $('#accountPassword').value = '';
    } else {
      const p = profileData();
      $('#accountFullName').value = p.name;
      $('#accountUsername').value = p.username;
      $('#accountCompany').value = p.company;
      $('#accountPhone').value = p.phone;
      $('#accountProfileEmail').value = user.email || '';
      photoFile = null; removePhoto = false; $('#accountPhotoFile').value = '';
      const preview = $('#accountPhotoPreview'); preview.innerHTML = '';
      if (p.avatar) { const img = document.createElement('img'); img.src = p.avatar; img.alt = 'Fotografía de perfil'; preview.append(img); }
      else preview.innerHTML = neutralAvatar;
    }
    d.showModal();
  }

  async function submitForm(event) {
    event.preventDefault();
    const submit = $('#accountSubmit'); submit.disabled = true;
    try {
      if (!user) {
        const email = $('#accountEmail').value.trim(), password = $('#accountPassword').value;
        const signup = submit.dataset.mode === 'signup';
        $('#accountMessage').textContent = signup ? 'Creando cuenta…' : 'Iniciando sesión…';
        const result = signup
          ? await client.auth.signUp({ email, password, options: { emailRedirectTo: 'https://lqdd-hub.github.io/lqdd-obra-ai/' } })
          : await client.auth.signInWithPassword({ email, password });
        if (result.error) throw result.error;
        if (signup && !result.data.session) {
          $('#accountMessage').textContent = 'Cuenta creada. Revisa tu correo y confirma la dirección antes de iniciar sesión.';
          return;
        }
        user = result.data.user; refreshIdentity(); dialog.close();
        return;
      }
      const profile = {
        full_name: $('#accountFullName').value.trim(),
        username: $('#accountUsername').value.trim(),
        company: $('#accountCompany').value.trim(),
        phone: $('#accountPhone').value.trim()
      };
      if (profile.username && !/^[a-zA-Z0-9._-]{3,40}$/.test(profile.username)) {
        $('#accountMessage').textContent = 'El nombre de usuario debe tener entre 3 y 40 caracteres (letras, números, punto, guion o guion bajo).';
        return;
      }
      $('#accountMessage').textContent = 'Guardando perfil…';
      let avatar = profileData().avatar;
      if (photoFile) {
        const ext = photoFile.type === 'image/png' ? 'png' : photoFile.type === 'image/webp' ? 'webp' : 'jpg';
        const path = user.id + '/avatar.' + ext;
        const { error: uploadError } = await client.storage.from(BUCKET).upload(path, photoFile, { upsert: true, contentType: photoFile.type, cacheControl: '3600' });
        if (uploadError) throw uploadError;
        avatar = client.storage.from(BUCKET).getPublicUrl(path).data.publicUrl + '?v=' + Date.now();
      } else if (removePhoto) {
        const { data: files } = await client.storage.from(BUCKET).list(user.id);
        if (files?.length) await client.storage.from(BUCKET).remove(files.map(file => user.id + '/' + file.name));
        avatar = '';
      }
      const { data, error } = await client.auth.updateUser({ data: { ...profile, avatar_url: avatar } });
      if (error) throw error;
      user = data.user || user;
      refreshIdentity();
      $('#accountMessage').textContent = 'Perfil guardado correctamente.';
      setTimeout(() => { if (dialog?.open) dialog.close(); }, 650);
    } catch (error) {
      const message = String(error?.message || 'Error desconocido');
      $('#accountMessage').textContent = /invalid login credentials/i.test(message) ? 'El correo o la contraseña no son correctos.' : 'No se pudo completar la operación: ' + message;
    } finally {
      submit.disabled = false;
    }
  }

  document.addEventListener('click', event => {
    const trigger = event.target.closest('#profileTopButton, #profileSidebarButton, #cloudAccessButton');
    if (!trigger || !window.LQDDAccountBridge?.client) return;
    event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation();
    openAccount();
  }, true);

  function init() {
    const bridge = window.LQDDAccountBridge;
    if (!bridge?.client) return;
    client = bridge.client;
    user = bridge.user || null;
    refreshIdentity();
    window.addEventListener('lqdd:account-changed', event => {
      user = event.detail?.user || null;
      refreshIdentity();
      if (dialog?.open && !user) dialog.close();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();