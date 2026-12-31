import './testEnv.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  hashPassword, verifyPassword, signSessionToken, verifySessionToken, parseCookies,
} from '../src/auth/authUtils.js';

test('contraseñas: acepta la correcta y rechaza el resto', () => {
  const hash = hashPassword('Secreta1!');
  assert.notEqual(hash, hashPassword('Secreta1!'), 'cada hash lleva su propia sal');
  assert.equal(verifyPassword('Secreta1!', hash), true);
  assert.equal(verifyPassword('secreta1!', hash), false);
});

test('contraseñas: un hash ausente o dañado no lanza excepción', () => {
  for (const bad of [null, undefined, '', 'sin-separador', ':', 'sal:', ':abcd', 'sal:zz']) {
    assert.equal(verifyPassword('x', bad), false, String(bad));
  }
});

test('sesión: token válido devuelve sus datos', () => {
  assert.equal(verifySessionToken(signSessionToken({ sub: 'u1' }, 's'), 's').sub, 'u1');
});

test('sesión: rechaza token caducado, manipulado o de otro secreto', () => {
  const token = signSessionToken({ sub: 'u1' }, 's');
  const [header, , signature] = token.split('.');
  const forged = Buffer.from(JSON.stringify({ sub: 'admin', exp: 9999999999 })).toString('base64url');
  assert.equal(verifySessionToken(signSessionToken({ sub: 'u1' }, 's', -1), 's'), null);
  assert.equal(verifySessionToken(token, 'otro'), null);
  assert.equal(verifySessionToken(`${header}.${forged}.${signature}`, 's'), null);
});

test('sesión: entradas absurdas devuelven null', () => {
  const badBody = Buffer.from('no es json').toString('base64url');
  const sig = crypto.createHmac('sha256', 's').update(`h.${badBody}`).digest('base64url');
  for (const bad of [null, undefined, '', 42, {}, 'a.b', 'a.b.c.d', '..', `h.${badBody}.${sig}`]) {
    assert.equal(verifySessionToken(bad, 's'), null);
  }
});

test('cookies: tolera cabeceras vacías o mal codificadas', () => {
  assert.deepEqual(parseCookies(undefined), {});
  assert.deepEqual(parseCookies('suelta; a=1; b=x%20y; c=%E0%A4%A; d=k=v'), {
    a: '1', b: 'x y', c: '%E0%A4%A', d: 'k=v',
  });
});
