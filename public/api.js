/* ============================================================
   api.js - the ONLY file that talks to the backend.
   It replaces the old data.js (localStorage "database").
   Every page calls api('GET' | 'POST' | 'PUT', '/path', body).
   ============================================================ */
var API_BASE = '/api';
var TOKEN_KEY = 'edutracker_token_v1';

function getToken() { try { return localStorage.getItem(TOKEN_KEY); } catch (e) { return null; } }
function setToken(t) { try { localStorage.setItem(TOKEN_KEY, t); } catch (e) { } }
function clearToken() { try { localStorage.removeItem(TOKEN_KEY); } catch (e) { } }

// { a: 1, b: '' } -> "?a=1"   (empty values are skipped)
function qs(params) {
  var parts = [];
  Object.keys(params || {}).forEach(function (k) {
    var v = params[k];
    if (v !== undefined && v !== null && v !== '') parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(v));
  });
  return parts.length ? '?' + parts.join('&') : '';
}

function apiFetch(method, path, body) {
  var headers = {};
  var token = getToken();
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  return fetch(API_BASE + path, { method: method, headers: headers, body: body !== undefined ? JSON.stringify(body) : undefined })
    .catch(function () { throw new Error('Cannot reach the server. Make sure the backend is running.'); });
}

// Returns the JSON answer. On any error it throws an Error whose message comes from the backend.
function api(method, path, body) {
  return apiFetch(method, path, body).then(function (res) {
    return res.json().catch(function () { return {}; }).then(function (data) {
      if (!res.ok) {
        // Session expired or invalid token -> go back to the login page
        if (res.status === 401 && !/^\/auth\/(login|register)/.test(path)) { clearToken(); location.replace('login.html'); }
        var err = new Error(data.error || 'Request failed (' + res.status + ')');
        err.status = res.status;
        throw err;
      }
      return data;
    });
  });
}

// Downloads a file from the backend (used for the Excel/CSV report)
function download(path, filename) {
  return apiFetch('GET', path).then(function (res) {
    if (!res.ok) return res.json().catch(function () { return {}; }).then(function (d) { throw new Error(d.error || 'Download failed'); });
    return res.blob();
  }).then(function (blob) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  });
}
