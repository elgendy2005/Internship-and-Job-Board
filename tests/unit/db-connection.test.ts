import { describe, expect, it } from 'vitest';
import { resolveSrvWithCustomDns } from '../../api/src/database/connection';

describe('resolveSrvWithCustomDns', () => {
  it('leaves the URI untouched when no custom DNS servers are configured', async () => {
    const uri = 'mongodb+srv://u:p@cluster0.example.mongodb.net/?retryWrites=true';
    await expect(resolveSrvWithCustomDns(uri, '')).resolves.toBe(uri);
    await expect(resolveSrvWithCustomDns(uri, undefined)).resolves.toBe(uri);
  });

  it('leaves standard mongodb:// URIs untouched even when servers are configured', async () => {
    const uri = 'mongodb://127.0.0.1:27018/?directConnection=true';
    await expect(resolveSrvWithCustomDns(uri, '8.8.8.8')).resolves.toBe(uri);
  });
});
