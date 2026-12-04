import { afterEach, describe, expect, it, vi } from 'vitest';
import { searchProwlarr } from './prowlarr';

function reply(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
}

describe('searchProwlarr', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('keeps the results of the indexers that answered when another one fails', async () => {
    vi.stubEnv('PROWLARR_URL', 'http://prowlarr.test');
    vi.stubEnv('PROWLARR_API_KEY', 'key');
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL) => {
        const url = new URL(String(input));
        if (url.pathname === '/api/v1/indexer') {
          return reply([
            { id: 1, name: 'Quick', enable: true, protocol: 'torrent' },
            { id: 2, name: 'Slow', enable: true, protocol: 'torrent' },
            { id: 3, name: 'Off', enable: false, protocol: 'torrent' },
            { id: 4, name: 'Usenet', enable: true, protocol: 'usenet' },
          ]);
        }
        if (url.searchParams.get('indexerIds') === '2') throw new Error('timed out');
        return reply([
          { title: 'A show', protocol: 'torrent', seeders: 5, magnetUrl: 'magnet:?xt=urn:btih:abc' },
          { title: 'No link', protocol: 'torrent' },
        ]);
      })
    );

    const { results, indexers } = await searchProwlarr('a show');
    expect(results.map(result => result.title)).toEqual(['A show']);
    expect(results[0].indexer).toBe('Quick');
    expect(indexers).toEqual([
      { name: 'Quick', answered: true, count: 1 },
      { name: 'Slow', answered: false, count: 0 },
    ]);
  });
});
