// =====================================================================
// verify-server.mjs
// PANSUBOK ng TOTOONG server. Hindi ito gumagamit ng service-role key
// at hindi ito direktang gumagalaw sa database. Ang ginagawa lang nito
// ay mga request na magagawa rin ng totoong user.
//
// Paano patakbuhin (sa loob ng server folder, naka-ON ang server):
//     node tools/verify-server.mjs
//
// Ang mga password ay itatanong sa terminal (hindi makikita habang
// tina-type) at HINDI isinusulat kahit saan.
//
// Sa dulo: talahanayan ng PASS / FAIL at isang report file na ipapasa mo
// kay Claude bilang EVIDENCE. (Walang password o token sa report.)
// =====================================================================

import 'dotenv/config';
import fs from 'node:fs';
import readline from 'node:readline';
import { randomBytes } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';


// ---------------------------------------------------------------------
// MGA SETTING
// ---------------------------------------------------------------------

// Address ng server na susubukan. Default ay ang local server.
const SERVER = process.env.VERIFY_SERVER_URL || 'http://localhost:5000/api/v1';

// Address ng Supabase (galing sa server/.env, pangalan lang ng variable ang gamit)
const SUPABASE_URL = process.env.SUPABASE_URL;

// Website na PINAPAYAGAN sa CORS (dapat tugma sa CLIENT_URL ng server)
const ALLOWED_ORIGIN = 'http://localhost:3000';


// ---------------------------------------------------------------------
// TANUNGAN SA TERMINAL
// ---------------------------------------------------------------------

// Tanong na kita ang sagot (email)
function askVisible(question) {
  return new Promise(function (resolve) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

    rl.question(question, function (answer) {
      rl.close();
      resolve(answer.trim());
    });
  });
}


// Tanong na HINDI kita ang sagot (password at key)
function askHidden(question) {
  return new Promise(function (resolve) {
    process.stdout.write(question);

    const stdin = process.stdin;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');

    let typed = '';

    function onData(chunk) {
      // Ang pag-paste ay maaaring dumating nang sabay-sabay, kaya isa-isa nating tinitingnan
      for (const character of chunk) {
        if (character === '\r' || character === '\n' || character === '\u0004') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.removeListener('data', onData);
          process.stdout.write('\n');
          resolve(typed);
          return;
        }

        if (character === '\u0003') {
          // Ctrl+C
          process.stdout.write('\n');
          process.exit(1);
        }

        if (character === '\u007f' || character === '\b') {
          typed = typed.slice(0, -1);
        } else {
          typed = typed + character;
        }
      }
    }

    stdin.on('data', onData);
  });
}


// Kunin ang value: una sa environment variable (pang-automation), kung wala, itanong
async function getValue(envName, question, hidden) {
  if (process.env[envName]) {
    return process.env[envName];
  }

  if (hidden) {
    return askHidden(question);
  }

  return askVisible(question);
}


// ---------------------------------------------------------------------
// TALAAN NG RESULTA
// ---------------------------------------------------------------------

const results = [];

// Para sa mga request na walang nakuhang sagot (status 0)
let networkErrorShown = 0;
let lastNetworkError = '';

// Itala ang isang test. "ok" ay true kung tugma sa inaasahan.
function record(checklist, name, expected, ok, actual) {
  results.push({ checklist: checklist, name: name, expected: expected, ok: ok, actual: actual });

  const label = ok ? 'PASS' : 'FAIL';
  console.log('  [' + label + '] ' + name + '  (inaasahan: ' + expected + ' | nakuha: ' + actual + ')');
}


// Mas simpleng bersyon: tinitingnan lang ang HTTP code
function expectStatus(checklist, name, response, expectedStatus) {
  const ok = response.status === expectedStatus;
  record(checklist, name, String(expectedStatus), ok, String(response.status));
  return ok;
}


// ---------------------------------------------------------------------
// TUMAWAG SA SERVER
// ---------------------------------------------------------------------
// token  = login token (kung meron)
// body   = object na gagawing JSON
// rawBody = text na ipapadala nang diretso (halimbawa, sirang JSON)
// headers = dagdag na headers
async function call(method, path, options) {
  const opts = options || {};
  const headers = Object.assign({}, opts.headers || {});

  if (opts.token) {
    headers.authorization = 'Bearer ' + opts.token;
  }

  let bodyToSend;

  if (opts.rawBody !== undefined) {
    headers['content-type'] = 'application/json';
    bodyToSend = opts.rawBody;
  } else if (opts.body !== undefined) {
    headers['content-type'] = 'application/json';
    bodyToSend = JSON.stringify(opts.body);
  }

  try {
    const response = await fetch(SERVER + path, {
      method: method,
      headers: headers,
      body: bodyToSend,
      signal: AbortSignal.timeout(30000),
    });

    const text = await response.text();
    let json = null;

    try {
      json = JSON.parse(text);
    } catch (parseError) {
      json = null;
    }

    return { status: response.status, json: json, text: text, headers: response.headers };
  } catch (err) {
    // Walang nakuhang sagot mula sa server (hindi makonekta, naputol, o na-timeout).
    // Itatala natin ang TOTOONG dahilan para malaman kung bakit.
    let reason = err.message;

    if (err.cause) {
      reason = reason + ' | ' + (err.cause.code || '') + ' ' + (err.cause.message || '');
    }

    if (networkErrorShown < 3) {
      networkErrorShown = networkErrorShown + 1;
      console.log('    [WALANG SAGOT MULA SA SERVER] ' + method + ' ' + path + ' -> ' + reason);
    }

    lastNetworkError = reason;

    return { status: 0, json: null, text: '', headers: new Headers(), error: reason };
  }
}


// Mask ng email para sa report (hindi ipapakita nang buo)
function maskEmail(email) {
  const parts = String(email).split('@');
  const name = parts[0] || '';
  const shown = name.slice(0, 2);
  return shown + '***@' + (parts[1] || '');
}


// ---------------------------------------------------------------------
// LOGIN SA SUPABASE (gamit ang public anon key)
// ---------------------------------------------------------------------
let supabaseClient = null;

async function loginAs(email, password) {
  const { data, error } = await supabaseClient.auth.signInWithPassword({ email: email, password: password });

  if (error || !data || !data.session) {
    return { token: null, message: error ? error.message : 'No session' };
  }

  return { token: data.session.access_token, message: '' };
}


// ---------------------------------------------------------------------
// ANG MGA PAGSUBOK
// ---------------------------------------------------------------------

// ---- A: Pangunahing kalagayan ng server ----
async function testBasics() {
  console.log('\nA. Pangunahing kalagayan');

  const health = await call('GET', '/health');
  expectStatus('#18', 'Health check ng server', health, 200);

  const unknown = await call('GET', '/ito-ay-walang-route');
  const unknownOk = unknown.status === 404 && unknown.json !== null && typeof unknown.json.error === 'string';
  record('#18', 'Walang route = 404 na JSON', '404 + JSON', unknownOk, String(unknown.status));

  const poweredBy = health.headers.get('x-powered-by');
  record('#18', 'Hindi ipinapakita ang "X-Powered-By"', 'wala', poweredBy === null, poweredBy === null ? 'wala' : poweredBy);

  const noSniff = health.headers.get('x-content-type-options');
  record('#18', 'May security header (helmet)', 'nosniff', noSniff === 'nosniff', String(noSniff));
}


// ---- B: Walang login ----
async function testNoLogin() {
  console.log('\nB. Walang login / maling token');

  expectStatus('#15', 'GET /staff na walang token', await call('GET', '/staff'), 401);
  expectStatus('#15', 'GET /staff na may maling token', await call('GET', '/staff', { token: 'maling.token.ito' }), 401);
  expectStatus('#15', 'POST /staff na walang token', await call('POST', '/staff', { body: { email: 'a@b.com' } }), 401);
  expectStatus('#15', 'PATCH role na walang token', await call('PATCH', '/staff/11111111-1111-4111-8111-111111111111/role', { body: { role: 'admin' } }), 401);
  expectStatus('#16', 'AI Polish na walang token', await call('POST', '/ai/polish', { body: { description: 'test' } }), 401);
  expectStatus('#16', 'Fill-from-image na walang token', await call('POST', '/ai/polish/extract-from-image', { body: {} }), 401);

  const guestChat = await call('POST', '/chat', { body: { message: 'hello' } });
  expectStatus('#16', 'SkyBot chat ng guest (AI_REQUIRE_LOGIN=true)', guestChat, 401);

  const guestMatch = await call('POST', '/match', { body: { prompt: 'beach' } });
  expectStatus('#16', 'Find My Trip ng guest (AI_REQUIRE_LOGIN=true)', guestMatch, 401);
}


// ---- C: Customer ----
async function testCustomer(token) {
  console.log('\nC. Customer (hindi dapat makapasok sa staff areas)');

  const me = await call('GET', '/auth/me', { token: token });
  const meOk = me.status === 200 && me.json && me.json.user && me.json.user.role === 'customer';
  record('#15', 'Role ng customer ay "customer" (galing sa database)', '200 + customer', meOk, String(me.status) + ' ' + (me.json && me.json.user ? me.json.user.role : '-'));

  expectStatus('#15', 'Customer: GET /staff', await call('GET', '/staff', { token: token }), 403);
  expectStatus('#15', 'Customer: POST /staff', await call('POST', '/staff', { token: token, body: { email: 'x@example.com', full_name: 'X', role: 'admin' } }), 403);
  expectStatus('#15', 'Customer: gawing admin ang sarili (PATCH role)', await call('PATCH', '/staff/' + (me.json && me.json.user ? me.json.user.id : '11111111-1111-4111-8111-111111111111') + '/role', { token: token, body: { role: 'admin' } }), 403);
  expectStatus('#16', 'Customer: AI Polish (staff lang)', await call('POST', '/ai/polish', { token: token, body: { description: 'test' } }), 403);
  expectStatus('#16', 'Customer: Fill-from-image (staff lang)', await call('POST', '/ai/polish/extract-from-image', { token: token, body: { imageBase64: 'AAAA', mimeType: 'image/png' } }), 403);

  return me.json && me.json.user ? me.json.user.id : null;
}


// ---- D: CSR ----
async function testCsr(token) {
  console.log('\nD. CSR (staff, pero hindi admin)');

  const me = await call('GET', '/auth/me', { token: token });
  const meOk = me.status === 200 && me.json && me.json.user && me.json.user.role === 'csr';
  record('#15', 'Role ng CSR ay "csr" (galing sa database)', '200 + csr', meOk, String(me.status) + ' ' + (me.json && me.json.user ? me.json.user.role : '-'));

  expectStatus('#15', 'CSR: GET /staff', await call('GET', '/staff', { token: token }), 403);
  expectStatus('#15', 'CSR: POST /staff', await call('POST', '/staff', { token: token, body: { email: 'x@example.com', full_name: 'X', role: 'admin' } }), 403);
  expectStatus('#15', 'CSR: gawing admin ang sarili', await call('PATCH', '/staff/' + (me.json && me.json.user ? me.json.user.id : '11111111-1111-4111-8111-111111111111') + '/role', { token: token, body: { role: 'admin' } }), 403);

  // Pinapayagan ang CSR sa AI Polish; walang description kaya 400 (hindi 403)
  expectStatus('#16', 'CSR: AI Polish (pinapayagan; walang description kaya 400)', await call('POST', '/ai/polish', { token: token, body: { description: '' } }), 400);
}


// ---- E: Admin ----
async function testAdmin(token, customerId) {
  console.log('\nE. Admin');

  const me = await call('GET', '/auth/me', { token: token });
  const meOk = me.status === 200 && me.json && me.json.user && me.json.user.role === 'admin';
  record('#15', 'Role ng admin ay "admin" (galing sa database)', '200 + admin', meOk, String(me.status) + ' ' + (me.json && me.json.user ? me.json.user.role : '-'));

  const adminId = me.json && me.json.user ? me.json.user.id : null;

  const list = await call('GET', '/staff', { token: token });
  let onlyStaff = false;

  if (list.status === 200 && list.json && Array.isArray(list.json.staff)) {
    onlyStaff = list.json.staff.every(function (person) {
      return person.role === 'csr' || person.role === 'admin';
    });
  }

  record('#15', 'Admin: GET /staff (staff lang, walang customer)', '200 + csr/admin lang', list.status === 200 && onlyStaff, String(list.status));

  expectStatus('#15', 'Admin: palitan ang sariling role', await call('PATCH', '/staff/' + adminId + '/role', { token: token, body: { role: 'csr' } }), 400);
  expectStatus('#15', 'Admin: i-deactivate ang sarili', await call('PATCH', '/staff/' + adminId + '/active', { token: token, body: { is_active: false } }), 400);
  expectStatus('#15', 'Admin: maling ID (hindi UUID)', await call('PATCH', '/staff/hindi-uuid/role', { token: token, body: { role: 'csr' } }), 400);

  if (customerId) {
    expectStatus('#15', 'Admin: bawal galawin ang role ng customer', await call('PATCH', '/staff/' + customerId + '/role', { token: token, body: { role: 'admin' } }), 404);
  }

  const baseBody = { email: 'verify-invalid@example.com', full_name: 'Verify', role: 'csr' };

  expectStatus('#3', 'Admin: role "customer" ay bawal sa staff', await call('POST', '/staff', { token: token, body: Object.assign({}, baseBody, { role: 'customer' }) }), 400);
  expectStatus('#3', 'Admin: lumang role "senior_csr" ay bawal', await call('POST', '/staff', { token: token, body: Object.assign({}, baseBody, { role: 'senior_csr' }) }), 400);
  expectStatus('#3', 'Admin: mahinang password', await call('POST', '/staff', { token: token, body: Object.assign({}, baseBody, { password: 'abc' }) }), 400);
  expectStatus('#3', 'Admin: maling email', await call('POST', '/staff', { token: token, body: Object.assign({}, baseBody, { email: 'hindi-email' }) }), 400);
  expectStatus('#3', 'Admin: pangalan na hindi text', await call('POST', '/staff', { token: token, body: Object.assign({}, baseBody, { full_name: { x: 1 } }) }), 400);
}


// ---- F: Buong buhay ng bagong staff account ----
async function testStaffLifecycle(adminToken) {
  console.log('\nF. Bagong staff: temporary password -> palitan -> role -> deactivate');

  const tempEmail = 'verify-temp-' + Date.now() + '@example.com';

  const created = await call('POST', '/staff', { token: adminToken, body: { email: tempEmail, full_name: 'Verify Temp Staff', role: 'csr' } });
  const createdOk = created.status === 201 && created.json && typeof created.json.temporary_password === 'string' && created.json.temporary_password.length === 12;
  record('#15', 'Gumawa ng bagong staff (server ang gumawa ng temp password)', '201 + 12-char password', createdOk, String(created.status));

  if (!createdOk) {
    console.log('  (Hindi na maipagpapatuloy ang bahaging ito.)');
    return null;
  }

  const tempUserId = created.json.user_id;
  const tempPassword = created.json.temporary_password;

  // Mag-login bilang bagong staff gamit ang temp password
  const login = await loginAs(tempEmail, tempPassword);
  record('#15', 'Nakaka-login ang bagong staff gamit ang temp password', 'login OK', login.token !== null, login.token ? 'OK' : login.message);

  if (!login.token) {
    return { email: tempEmail, id: tempUserId };
  }

  const tempToken = login.token;

  // Dapat naka-"must change password"
  const meBefore = await call('GET', '/auth/me', { token: tempToken });
  const flagOn = meBefore.status === 200 && meBefore.json && meBefore.json.user && meBefore.json.user.must_change_password === true && meBefore.json.user.role === 'csr';
  record('#15', 'Bagong staff: role=csr at must_change_password=true', '200 + true', flagOn, String(meBefore.status));

  // Hinaharang ang ibang route hangga't hindi napapalitan
  const blocked = await call('POST', '/ai/polish', { token: tempToken, body: { description: '' } });
  const blockedOk = blocked.status === 403 && blocked.json && blocked.json.code === 'PASSWORD_CHANGE_REQUIRED';
  record('#15', 'Hinarang ang ibang route hanggang may palit na password', '403 PASSWORD_CHANGE_REQUIRED', blockedOk, String(blocked.status) + ' ' + (blocked.json ? blocked.json.code : '-'));

  // Mahinang bagong password = tanggihan
  expectStatus('#15', 'Palit-password: mahina ang bagong password', await call('POST', '/auth/change-password', { token: tempToken, body: { new_password: 'short' } }), 400);

  // Tamang bagong password (random, hindi ipi-print)
  const newPassword = 'Vf' + randomBytes(6).toString('hex') + '9a';
  const changed = await call('POST', '/auth/change-password', { token: tempToken, body: { new_password: newPassword } });
  expectStatus('#15', 'Palit-password: tamang bagong password', changed, 200);

  // Kapag napalitan ang password, pinapawalang-bisa ng Supabase ang dating login (token).
  // Ito ay mabuting seguridad: ang naka-save na dating token ay hindi na gagana.
  const oldTokenAfter = await call('GET', '/auth/me', { token: tempToken });
  const oldDenied = oldTokenAfter.status === 401 || oldTokenAfter.status === 403;
  record('#15', 'Pagkatapos magpalit: ang DATING token ay hindi na tinatanggap', '401 o 403', oldDenied, String(oldTokenAfter.status));

  // Mag-login muli gamit ang BAGONG password para makakuha ng bagong token
  const relogin = await loginAs(tempEmail, newPassword);
  record('#15', 'Nakaka-login gamit ang BAGONG password', 'login OK', relogin.token !== null, relogin.token ? 'OK' : relogin.message);

  if (!relogin.token) {
    return { email: tempEmail, id: tempUserId };
  }

  const freshToken = relogin.token;

  // Gamit ang BAGONG token: malaya na siya
  const meAfter = await call('GET', '/auth/me', { token: freshToken });
  const flagOff = meAfter.status === 200 && meAfter.json && meAfter.json.user && meAfter.json.user.must_change_password === false;
  record('#15', 'Bagong token: must_change_password=false', '200 + false', flagOff, String(meAfter.status));

  const polishAfter = await call('POST', '/ai/polish', { token: freshToken, body: { description: '' } });
  record('#15', 'Bagong token: gumagana na ang route (400 sa walang description)', '400', polishAfter.status === 400, String(polishAfter.status));

  // Hindi pa rin siya admin
  expectStatus('#15', 'Bagong CSR: hindi pa rin pwede sa /staff', await call('GET', '/staff', { token: freshToken }), 403);

  // Admin ang magpapalit ng role (pataas, tapos pababa ulit)
  expectStatus('#15', 'Admin: gawing admin ang bagong staff', await call('PATCH', '/staff/' + tempUserId + '/role', { token: adminToken, body: { role: 'admin' } }), 200);
  expectStatus('#15', 'Admin: ibalik sa csr', await call('PATCH', '/staff/' + tempUserId + '/role', { token: adminToken, body: { role: 'csr' } }), 200);

  // Deactivate (Checklist #17, bahagi ng server)
  expectStatus('#17', 'Admin: i-deactivate ang bagong staff', await call('PATCH', '/staff/' + tempUserId + '/active', { token: adminToken, body: { is_active: false } }), 200);

  // Gamit ang token na dating tinatanggap: dapat ay hindi na ngayon.
  // Maaaring 403 (ang server ang tumanggi dahil deactivated) o 401 (ang Supabase mismo
  // ang tumanggi dahil naka-ban). Alinman ay pagtanggi; itatala natin kung alin.
  const afterDeactivate = await call('GET', '/auth/me', { token: freshToken });
  const deniedOk = afterDeactivate.status === 403 || afterDeactivate.status === 401;
  record('#17', 'Deactivated: hindi na tinatanggap ang token na dating gumagana', '401 o 403', deniedOk, String(afterDeactivate.status));

  const afterDeactivateRoute = await call('POST', '/ai/polish', { token: freshToken, body: { description: '' } });
  const deniedRouteOk = afterDeactivateRoute.status === 403 || afterDeactivateRoute.status === 401;
  record('#17', 'Deactivated: hindi na makakagamit ng staff route', '401 o 403', deniedRouteOk, String(afterDeactivateRoute.status));

  const reloginAfter = await loginAs(tempEmail, newPassword);
  record('#17', 'Deactivated: hindi na makaka-login muli', 'login failed', reloginAfter.token === null, reloginAfter.token ? 'NAKA-LOGIN (mali)' : 'tinanggihan');

  return { email: tempEmail, id: tempUserId };
}


// ---- G: Mga input at upload ----
async function testInputs(customerToken, csrToken) {
  console.log('\nG. Input, upload at safe errors');

  expectStatus('#3', 'Chat: message na hindi text', await call('POST', '/chat', { token: customerToken, body: { message: { a: 1 } } }), 400);
  expectStatus('#3', 'Chat: message na masyadong mahaba', await call('POST', '/chat', { token: customerToken, body: { message: 'x'.repeat(1001) } }), 400);
  expectStatus('#3', 'Match: walang prompt', await call('POST', '/match', { token: customerToken, body: { prompt: '' } }), 400);

  const badJson = await call('POST', '/chat', { token: customerToken, rawBody: '{sirang json' });
  const badJsonSafe = badJson.status === 400 && badJson.json !== null && !/node_modules|\bat\s+\S+\s+\(|stack/i.test(badJson.text);
  record('#18', 'Sirang JSON = 400 na ligtas (walang stack trace)', '400, walang stack', badJsonSafe, String(badJson.status));

  const bigBody = await call('POST', '/chat', { token: customerToken, body: { message: 'y'.repeat(200 * 1024) } });
  expectStatus('#4', 'Normal na route: body na higit 100KB', bigBody, 413);

  const wrongType = await call('POST', '/ai/polish/extract-from-image', { token: csrToken, body: { imageBase64: 'AAAA', mimeType: 'application/pdf' } });
  expectStatus('#4', 'Fill-from-image: PDF ay bawal', wrongType, 400);

  const badBase64 = await call('POST', '/ai/polish/extract-from-image', { token: csrToken, body: { imageBase64: '<script>alert(1)</script>', mimeType: 'image/png' } });
  expectStatus('#4', 'Fill-from-image: hindi base64', badBase64, 400);

  const hugeImage = await call('POST', '/ai/polish/extract-from-image', { token: csrToken, body: { imageBase64: 'A'.repeat(7 * 1024 * 1024), mimeType: 'image/png' } });
  expectStatus('#4', 'Fill-from-image: higit 5MB', hugeImage, 413);

  const noDescription = await call('POST', '/ai/polish', { token: csrToken, body: { description: 12345 } });
  expectStatus('#3', 'AI Polish: description na hindi text', noDescription, 400);

  // Hindi dapat lumabas ang detalye ng database o secret sa anumang error
  const sample = [badJson.text, wrongType.text, badBase64.text, hugeImage.text].join(' ');
  const leaks = /service_role|SUPABASE|eyJ[A-Za-z0-9_-]{20,}|postgres|pg_/i.test(sample);

  // Kung walang nasuring sagot (walang nakuha ang server), HINDI ito pwedeng ituring na PASS.
  if (sample.trim() === '') {
    record('#18', 'Walang secret o detalye ng database sa mga error', 'may nasuring sagot', false, 'walang nasuring sagot');
  } else {
    record('#18', 'Walang secret o detalye ng database sa mga error', 'walang lumabas', !leaks, leaks ? 'MAY LUMABAS' : 'wala');
  }
}


// ---- H: CORS ----
async function testCors() {
  console.log('\nH. CORS');

  const evil = await call('GET', '/health', { headers: { origin: 'http://masamang-website.example' } });
  expectStatus('#18', 'Hindi kilalang website ay tinanggihan', evil, 403);

  const good = await call('GET', '/health', { headers: { origin: ALLOWED_ORIGIN } });
  const goodOk = good.status === 200 && good.headers.get('access-control-allow-origin') === ALLOWED_ORIGIN;
  record('#18', 'Ang ' + ALLOWED_ORIGIN + ' ay pinapayagan', '200 + allow-origin', goodOk, String(good.status));
}


// ---- I: Rate limit (huling takbuhin; mauubos ang limit ng customer ng ~10 minuto) ----
async function testRateLimit(customerToken) {
  console.log('\nI. Rate limit sa AI (ang customer ay mala-lock ng hanggang 10 minuto sa AI pagkatapos nito)');

  let gotLimit = false;
  let attempts = 0;
  let retryAfter = '';

  for (let i = 0; i < 40; i++) {
    attempts = attempts + 1;
    const response = await call('POST', '/chat', { token: customerToken, body: { message: '' } });

    if (response.status === 429) {
      gotLimit = true;
      retryAfter = String(response.headers.get('retry-after') || response.headers.get('ratelimit-reset') || '');
      break;
    }
  }

  record('#16', 'Maraming AI request = 429', '429 sa loob ng 40 request', gotLimit, gotLimit ? '429 pagkatapos ng ' + attempts + ' request' : 'walang 429');
}


// ---------------------------------------------------------------------
// ANG PANGUNAHING TAKBO
// ---------------------------------------------------------------------
async function main() {
  console.log('=== SkySurfers server verification ===');
  console.log('Server na susubukan: ' + SERVER);

  if (!SUPABASE_URL) {
    console.log('Walang SUPABASE_URL. Patakbuhin ito sa loob ng server folder para mabasa ang .env.');
    process.exit(1);
  }

  // Gising ba ang server?
  const health = await call('GET', '/health');

  if (health.status === 0) {
    console.log('HINDI MAKONEKTA sa server (' + (health.error || '') + '). Patakbuhin muna ang "npm run dev" sa ibang terminal.');
    process.exit(1);
  }

  // Mga kailangan: public anon key at 3 account
  console.log('\nKailangan: ang PUBLIC anon key (ito ang nasa client mo, hindi ang service-role key)');
  const anonKey = await getValue('VERIFY_ANON_KEY', 'Anon key (hidden): ', true);

  supabaseClient = createClient(SUPABASE_URL, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });

  const accounts = {};
  const roles = [
    { key: 'customer', label: 'CUSTOMER', envPrefix: 'VERIFY_CUSTOMER' },
    { key: 'csr', label: 'CSR', envPrefix: 'VERIFY_CSR' },
    { key: 'admin', label: 'ADMIN', envPrefix: 'VERIFY_ADMIN' },
  ];

  for (const role of roles) {
    console.log('\nTest account: ' + role.label);
    const email = await getValue(role.envPrefix + '_EMAIL', '  Email: ', false);
    const password = await getValue(role.envPrefix + '_PASSWORD', '  Password (hidden): ', true);
    const login = await loginAs(email, password);

    if (!login.token) {
      console.log('  HINDI naka-login ang ' + role.label + ' (' + login.message + '). Itigil ang pagsubok; ayusin muna ang account.');
      process.exit(1);
    }

    accounts[role.key] = { email: email, token: login.token };
    console.log('  Naka-login na.');
  }

  // Pagsubok
  await testBasics();
  await testNoLogin();
  const customerId = await testCustomer(accounts.customer.token);
  await testCsr(accounts.csr.token);
  await testAdmin(accounts.admin.token, customerId);
  const leftover = await testStaffLifecycle(accounts.admin.token);
  await testInputs(accounts.customer.token, accounts.csr.token);
  await testCors();
  await testRateLimit(accounts.customer.token);

  // ---- Buod ----
  const passed = results.filter(function (r) { return r.ok; }).length;
  const failed = results.length - passed;

  console.log('\n=====================================================');
  console.log('BUOD: ' + passed + ' PASS, ' + failed + ' FAIL, mula sa ' + results.length + ' na pagsubok');

  if (failed > 0) {
    console.log('\nMGA FAIL:');

    for (const r of results) {
      if (!r.ok) {
        console.log('  - ' + r.checklist + ' ' + r.name + ' (inaasahan ' + r.expected + ', nakuha ' + r.actual + ')');
      }
    }
  }

  // ---- Report file (walang password o token) ----
  const lines = [];
  lines.push('SkySurfers server verification report');
  lines.push('Petsa/oras: ' + new Date().toISOString());
  lines.push('Server: ' + SERVER);
  lines.push('Mga account: customer=' + maskEmail(accounts.customer.email) + ', csr=' + maskEmail(accounts.csr.email) + ', admin=' + maskEmail(accounts.admin.email));
  lines.push('Resulta: ' + passed + ' PASS, ' + failed + ' FAIL / ' + results.length);

  if (lastNetworkError !== '') {
    lines.push('Huling error sa koneksyon (walang sagot ang server): ' + lastNetworkError);
  }
  lines.push('');

  for (const r of results) {
    lines.push((r.ok ? 'PASS' : 'FAIL') + ' | ' + r.checklist + ' | ' + r.name + ' | inaasahan ' + r.expected + ' | nakuha ' + r.actual);
  }

  if (leftover) {
    lines.push('');
    lines.push('Naiwang test staff account (ibubura sa susunod na hakbang): ' + leftover.email + ' / ' + leftover.id);
  }

  const reportName = 'verify-report-' + new Date().toISOString().replace(/[:.]/g, '-') + '.txt';
  fs.writeFileSync(reportName, lines.join('\n') + '\n');

  console.log('\nNaisulat ang report: ' + reportName);

  if (leftover) {
    console.log('Naiwang test staff account: ' + leftover.email + ' (ibubura natin ito pagkatapos, may permiso mo).');
  }

  process.exit(failed > 0 ? 1 : 0);
}

main();