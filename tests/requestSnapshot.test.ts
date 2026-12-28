import './setup';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import Requests from '../src/modules/requests';

for (const mode of ['GET', 'POST', 'uncached POST']) {
  test(`${mode} snapshots once per response while listeners and the cache own separate copies`, async () => {
    const client = new Requests();
    const original = Zotero.HTTP.request;
    const controller = new AbortController();
    let reads = 0, requests = 0;
    Zotero.HTTP.request = async () => {
      requests++;
      return { status: 200, response: {
        get rows() { reads++; return [{ id: 1, _item: { title: 'Local' }, _itemID: 2 }]; },
      } };
    };
    const url = 'https://snapshot.test/records';
    const collect = (signal?: AbortSignal) => mode === 'GET'
      ? client.get(url, 'json', {}, signal)
      : client.post(url, { page: 1 }, 'json', {}, signal, { cache: mode === 'POST' });
    try {
      const first = collect(controller.signal);
      const waiting = Array.from({ length: 32 }, () => collect());
      controller.abort();
      assert.equal(await first, undefined);
      const answers = await Promise.all(waiting);
      assert.equal(requests, 1);
      assert.equal(client.metrics.deduplicated, 32);
      assert.equal(reads, 1);
      answers[0].rows[0].id = 2;
      for (const answer of answers.slice(1)) assert.deepEqual(answer, { rows: [{ id: 1 }] });
      assert.deepEqual(await collect(), { rows: [{ id: 1 }] });
      assert.equal(requests, mode === 'uncached POST' ? 2 : 1);
      assert.equal(client.cacheUsage.entries, mode === 'uncached POST' ? 0 : 1);
    } finally { client.dispose(); Zotero.HTTP.request = original; }
  });
}

test('a queued POST sends the exact body used for cache identity', async () => {
  const client = new Requests({ maxConcurrent: 1 });
  const original = Zotero.HTTP.request;
  const sent: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  Zotero.HTTP.request = async (method: string, _url: string, options: any) => {
    if (method === 'GET') await gate;
    else sent.push(options.body);
    return { status: 200, response: method === 'GET' ? {} : JSON.parse(options.body) };
  };
  const url = 'https://snapshot.test/page';
  try {
    const busy = client.get(url);
    const body = { filters: { title: 'alpha' } };
    const queued = client.post(url, body);
    body.filters.title = 'beta';
    release();
    await busy;
    assert.deepEqual(await queued, { filters: { title: 'alpha' } });
    assert.deepEqual(await client.post(url, { filters: { title: 'alpha' } }), { filters: { title: 'alpha' } });
    assert.deepEqual(await client.post(url, body), { filters: { title: 'beta' } });
    assert.deepEqual(sent, ['{"filters":{"title":"alpha"}}', '{"filters":{"title":"beta"}}']);
  } finally { release(); client.dispose(); Zotero.HTTP.request = original; }
});

test('an unserializable transport payload is neither cached nor shared by reference', async () => {
  const client = new Requests();
  const original = Zotero.HTTP.request;
  const cyclic: { self?: unknown } = {};
  cyclic.self = cyclic;
  Zotero.HTTP.request = async () => ({ status: 200, response: cyclic });
  try {
    const load = () => client.get('https://snapshot.test/cycle');
    assert.deepEqual(await Promise.all([load(), load()]), [undefined, undefined]);
    assert.equal(client.cacheUsage.entries, 0);
  } finally { client.dispose(); Zotero.HTTP.request = original; }
});
