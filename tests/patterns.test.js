import { test } from 'node:test';
import assert from 'node:assert/strict';
import { globMatch, matchesPattern, parsePattern } from '../lib/patterns.js';

test('globMatch handles wildcards', () => {
  assert.ok(globMatch('a*c', 'abbbc'));
  assert.ok(globMatch('*', ''));
  assert.ok(!globMatch('a*c', 'abbbd'));
});

test('globMatch stays fast on a hostile pattern', () => {
  const start = Date.now();
  assert.ok(!globMatch('*a*a*a*a*a*a*a*a*a*b', 'a'.repeat(20000)));
  assert.ok(Date.now() - start < 1000);
});

test('*.example.com/* covers the domain and its subdomains only', () => {
  const p = '*.example.com/*';
  assert.ok(matchesPattern('https://example.com/', p));
  assert.ok(matchesPattern('http://a.b.example.com/x?y=1#z', p));
  assert.ok(!matchesPattern('https://badexample.com/', p));
  assert.ok(!matchesPattern('https://example.com.evil.test/', p));
  assert.ok(!matchesPattern('https://evil.test/example.com/', p));
});

test('path, scheme and port are respected', () => {
  assert.ok(matchesPattern('https://github.com/a/b/pull/1', 'github.com/*/pull/*'));
  assert.ok(!matchesPattern('https://github.com/a/b/issues/1', 'github.com/*/pull/*'));
  assert.ok(matchesPattern('http://localhost:3000/x', 'localhost'));
  assert.ok(matchesPattern('http://localhost:3000/x', 'localhost:3000'));
  assert.ok(!matchesPattern('http://localhost:5173/x', 'localhost:3000'));
  assert.ok(!matchesPattern('http://example.com/', 'https://example.com/*'));
  assert.ok(matchesPattern('file:///C:/site/index.html', 'file:///*'));
});

test('a plain pattern never matches browser pages', () => {
  assert.ok(!matchesPattern('chrome://extensions/', '*'));
  assert.ok(matchesPattern('https://anything.test/', '*'));
});

test('invalid patterns and URLs are rejected', () => {
  for (const bad of ['', '   ', 'two words', '/path-only', 'ftp://x.com', 'x.com?q=1', 'x.com#top', 'me@x.com']) {
    assert.equal(parsePattern(bad), null, bad);
  }
  assert.ok(!matchesPattern(undefined, '*'));
  assert.ok(!matchesPattern('not a url', '*'));
});
