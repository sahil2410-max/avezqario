import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { apiUrl, getApiBaseUrl } from './apiBase';

describe('apiBase', () => {
  it('returns empty string and same-origin path in local development', () => {
    assert.equal(getApiBaseUrl(''), '');
    assert.equal(apiUrl('/api/health', ''), '/api/health');

    assert.equal(getApiBaseUrl('   '), '');
    assert.equal(apiUrl('/api/payments/config', '   '), '/api/payments/config');
  });

  it('normalizes trailing slashes on VITE_API_BASE_URL', () => {
    const base = 'https://avezqario-api.onrender.com///';
    assert.equal(getApiBaseUrl(base), 'https://avezqario-api.onrender.com');
    assert.equal(apiUrl('/api/health', base), 'https://avezqario-api.onrender.com/api/health');
  });

  it('prepends leading slash when path omits it', () => {
    const base = 'https://avezqario-api.onrender.com';
    assert.equal(apiUrl('api/health', base), 'https://avezqario-api.onrender.com/api/health');
  });

  it('prevents duplicated /api prefix when base URL ends with /api', () => {
    const base = 'https://avezqario-api.onrender.com/api/';
    assert.equal(
      apiUrl('/api/payments/config', base),
      'https://avezqario-api.onrender.com/api/payments/config',
    );
    assert.equal(apiUrl('/api', base), 'https://avezqario-api.onrender.com/api');
  });

  it('passes absolute URLs through unchanged', () => {
    const base = 'https://avezqario-api.onrender.com';
    assert.equal(apiUrl('https://external.example.com/data', base), 'https://external.example.com/data');
  });
});
