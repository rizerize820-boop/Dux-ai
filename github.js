// GitHub интеграциясы: Device Flow арқылы кіру + ИИ-агент (репозиторийді оқу/өзгерту)
import { GROQ_KEY, MISTRAL_KEY, GITHUB_CLIENT_ID } from './config';

const GH = 'https://api.github.com';

// ---------- Кіру (Device Flow, құпия кілт керек емес) ----------
export async function ghStartLogin() {
  if (!GITHUB_CLIENT_ID) throw new Error('GITHUB_CLIENT_ID config.js ішінде көрсетілмеген');
  const res = await fetch('https://github.com/login/device/code', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: GITHUB_CLIENT_ID, scope: 'repo' }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.device_code) throw new Error(json.error_description || json.error || 'GitHub ' + res.status);
  return json; // {device_code, user_code, verification_uri, expires_in, interval}
}

// token алғанша күтеді. cancelled() true болса тоқтайды.
export async function ghPollToken(login, cancelled) {
  let interval = (login.interval || 5) * 1000;
  const until = Date.now() + (login.expires_in || 900) * 1000;
  while (Date.now() < until) {
    await new Promise((r) => setTimeout(r, interval));
    if (cancelled()) return null;
    const res = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: GITHUB_CLIENT_ID,
        device_code: login.device_code,
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (json.access_token) return json.access_token;
    if (json.error === 'slow_down') interval += 5000;
    else if (json.error && json.error !== 'authorization_pending') throw new Error(json.error_description || json.error);
  }
  throw new Error('Code expired');
}

async function gh(token, path, opts) {
  const res = await fetch(GH + path, {
    ...(opts || {}),
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error('GitHub ' + res.status + ': ' + (json.message || ''));
  return json;
}

export const ghUser = (token) => gh(token, '/user');

// ---------- Base64 (UTF-8) ----------
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function utf8Bytes(str) {
  const out = [];
  for (const ch of str) {
    let c = ch.codePointAt(0);
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}
function toB64(str) {
  const b = utf8Bytes(str);
  let r = '';
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i] << 16) | ((b[i + 1] || 0) << 8) | (b[i + 2] || 0);
    r += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < b.length ? B64[(n >> 6) & 63] : '=') + (i + 2 < b.length ? B64[n & 63] : '=');
  }
  return r;
}
function fromB64(s) {
  const clean = s.replace(/[^A-Za-z0-9+/]/g, '');
  const bytes = [];
  for (let i = 0; i < clean.length; i += 4) {
    const n = [0, 1, 2, 3].map((k) => (i + k < clean.length ? B64.indexOf(clean[i + k]) : 0));
    const v = (n[0] << 18) | (n[1] << 12) | (n[2] << 6) | n[3];
    bytes.push((v >> 16) & 255);
    if (i + 2 < clean.length) bytes.push((v >> 8) & 255);
    if (i + 3 < clean.length) bytes.push(v & 255);
  }
  let out = '';
  for (let i = 0; i < bytes.length; ) {
    const b = bytes[i++];
    if (b < 0x80) out += String.fromCharCode(b);
    else if (b < 0xe0) out += String.fromCharCode(((b & 31) << 6) | (bytes[i++] & 63));
    else if (b < 0xf0) out += String.fromCharCode(((b & 15) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63));
    else {
      const cp = ((b & 7) << 18) | ((bytes[i++] & 63) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63);
      out += String.fromCodePoint(cp);
    }
  }
  return out;
}

// ---------- Құралдар ----------
const TOOLS = [
  { name: 'list_repos', description: 'List the repositories of the signed-in user (most recently updated first).', parameters: { type: 'object', properties: {}, required: [] } },
  { name: 'list_files', description: 'List files and folders in a repository path.', parameters: { type: 'object', properties: { repo: { type: 'string', description: 'owner/name' }, path: { type: 'string', description: 'folder path, empty for root' } }, required: ['repo'] } },
  { name: 'read_file', description: 'Read a text file from a repository.', parameters: { type: 'object', properties: { repo: { type: 'string' }, path: { type: 'string' } }, required: ['repo', 'path'] } },
  { name: 'list_issues', description: 'List open issues of a repository.', parameters: { type: 'object', properties: { repo: { type: 'string' } }, required: ['repo'] } },
  { name: 'create_issue', description: 'Create an issue. Requires user confirmation.', parameters: { type: 'object', properties: { repo: { type: 'string' }, title: { type: 'string' }, body: { type: 'string' } }, required: ['repo', 'title'] } },
  { name: 'write_file', description: 'Create or update a file with a commit. Always provide the COMPLETE new file content. Requires user confirmation.', parameters: { type: 'object', properties: { repo: { type: 'string' }, path: { type: 'string' }, content: { type: 'string' }, message: { type: 'string', description: 'commit message' } }, required: ['repo', 'path', 'content', 'message'] } },
].map((t) => ({ type: 'function', function: t }));

const cut = (s, n) => (s.length > n ? s.slice(0, n) + '\n…[truncated]' : s);

async function runTool(name, a, token, confirm, login) {
  if (a && typeof a.repo === 'string' && a.repo && a.repo.indexOf('/') < 0 && login) a = { ...a, repo: login + '/' + a.repo };
  switch (name) {
    case 'list_repos': {
      const r = await gh(token, '/user/repos?sort=updated&per_page=30');
      return r.map((x) => x.full_name + (x.private ? ' (private)' : '') + (x.description ? ' — ' + x.description : '')).join('\n') || 'No repositories';
    }
    case 'list_files': {
      const r = await gh(token, '/repos/' + a.repo + '/contents/' + encodeURI(a.path || ''));
      if (!Array.isArray(r)) return 'Not a folder';
      return r.map((x) => (x.type === 'dir' ? '[dir] ' : '') + x.path + (x.type === 'file' ? ' (' + x.size + ' B)' : '')).join('\n');
    }
    case 'read_file': {
      const r = await gh(token, '/repos/' + a.repo + '/contents/' + encodeURI(a.path));
      if (Array.isArray(r) || !r.content) return 'Not a readable file';
      return cut(fromB64(r.content), 14000);
    }
    case 'list_issues': {
      const r = await gh(token, '/repos/' + a.repo + '/issues?state=open&per_page=20');
      return r.map((x) => '#' + x.number + ' ' + x.title).join('\n') || 'No open issues';
    }
    case 'create_issue': {
      const ok = await confirm('Issue → ' + a.repo + '\n\n' + a.title + (a.body ? '\n\n' + cut(a.body, 400) : ''));
      if (!ok) return 'The user declined.';
      const r = await gh(token, '/repos/' + a.repo + '/issues', { method: 'POST', body: JSON.stringify({ title: a.title, body: a.body || '' }) });
      return 'Created issue #' + r.number + ': ' + r.html_url;
    }
    case 'write_file': {
      const ok = await confirm('Commit → ' + a.repo + '\n' + a.path + '\n\n' + a.message + '\n\n' + cut(a.content, 500));
      if (!ok) return 'The user declined.';
      let sha;
      try {
        const cur = await gh(token, '/repos/' + a.repo + '/contents/' + encodeURI(a.path));
        sha = cur.sha;
      } catch (e) {}
      const r = await gh(token, '/repos/' + a.repo + '/contents/' + encodeURI(a.path), {
        method: 'PUT',
        body: JSON.stringify({ message: a.message, content: toB64(a.content), ...(sha ? { sha } : {}) }),
      });
      return 'Committed ' + (r.commit && r.commit.html_url ? r.commit.html_url : '');
    }
    default:
      return 'Unknown tool';
  }
}

const SYS =
  'You are Dux AI, a coding assistant connected to the user\'s GitHub account. Use the tools to look at real repositories, files and issues instead of guessing. ' +
  'Reply in the language the user writes in (Kazakh, Russian, English, ...). Before changing a file, read it first and then write the COMPLETE updated content with write_file (the user confirms each change). ' +
  'Keep answers short and concrete; use ``` code blocks with a language tag.';

const MODELS = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'meta-llama/llama-4-scout-17b-16e-instruct', 'llama-3.3-70b-versatile'];

async function chat(messages) {
  const targets = [];
  if (MISTRAL_KEY) targets.push({ name: 'Mistral', url: 'https://api.mistral.ai/v1/chat/completions', key: MISTRAL_KEY, models: ['mistral-large-latest', 'mistral-small-latest'] });
  if (GROQ_KEY) targets.push({ name: 'Groq', url: 'https://api.groq.com/openai/v1/chat/completions', key: GROQ_KEY, models: MODELS });
  let lastErr = '';
  for (const t of targets) {
    for (const model of t.models) {
      const res = await fetch(t.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t.key },
        body: JSON.stringify({ model, messages, tools: TOOLS, tool_choice: 'auto', max_tokens: 4096 }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.choices && json.choices[0]) return json.choices[0].message;
      if (!lastErr) lastErr = t.name + ' ' + res.status + ': ' + ((json.error && json.error.message) || json.message || '');
      if (res.status === 401 || res.status === 403) break;
    }
  }
  throw new Error(lastErr || 'AI error');
}

// hist — OpenAI форматындағы хабарламалар (жүйелік хабарламасыз). Соңғы жауап мәтінін қайтарады.
export async function ghAgent(hist, token, confirm, onStatus, login) {
  if (!GROQ_KEY && !MISTRAL_KEY) throw new Error('AI кілті жоқ');
  for (let step = 0; step < 8; step++) {
    const msg = await chat([{ role: 'system', content: SYS + (login ? ' The user\'s GitHub login is ' + login + '. If a repository is given without an owner, the owner is ' + login + '. If the user does not name a repository, call list_repos and pick the most likely one yourself instead of asking.' : '') }].concat(hist.slice(-30)));
    const calls = msg.tool_calls || [];
    hist.push({ role: 'assistant', content: msg.content || '', ...(calls.length ? { tool_calls: calls } : {}) });
    if (!calls.length) return msg.content || '';
    for (const c of calls) {
      let args = {};
      try { args = JSON.parse(c.function.arguments || '{}'); } catch (e) {}
      if (onStatus) onStatus(c.function.name + (args.repo ? ' · ' + args.repo : '') + (args.path ? '/' + args.path : ''));
      let out;
      try { out = await runTool(c.function.name, args, token, confirm, login); } catch (e) { out = 'Error: ' + e.message; }
      hist.push({ role: 'tool', tool_call_id: c.id, content: cut(String(out), 14000) });
    }
  }
  return '…';
}
