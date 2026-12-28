import fetchMock from 'fetch-mock';
import { createServer } from 'node:http';
import { select } from 'd3-selection';
import { ApiError } from '../../../modules/util/error';
import osm from '../../../modules/services/osm';
import { uiStatus } from '../../../modules/ui/status';
import { localizer } from '../../../modules/core/localizer';

describe('PR 12470 actual HTTP error investigation', () => {
  let server, root, code = 200, requests = [], interval, fallback;
  const payload = { api: { waynodes: { maximum: 2000 }, changesets: { maximum_elements: 10000 }, status: { api: 'online' } }, policy: { imagery: { blacklist: [] } } };
  beforeAll(async () => {
    await localizer.ensureLoaded();
    fallback = fetchMock.config.fallbackToNetwork;
    fetchMock.config.fallbackToNetwork = true;
    server = createServer((req, res) => {
      requests.push(req.url);
      if (code === 'disconnect') { req.socket.destroy(); return; }
      res.writeHead(code, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
      res.end(JSON.stringify(payload));
    });
    await new Promise(resolve => { server.listen(0, '127.0.0.1', resolve); });
    root = `http://127.0.0.1:${server.address().port}`;
    osm.init();
    osm.switch({ url: root });
  });
  afterAll(async () => {
    fetchMock.config.fallbackToNetwork = fallback;
    if (interval) window.clearInterval(interval);
    osm.on('apiStatusChange.uiStatus', null);
    await new Promise(resolve => { server.close(resolve); });
  });
  it.each([400, 401, 403, 404, 502, 503, 504, 418, 'disconnect'])('observes real HTTP %s through service and UI', async (status) => {
      code = status;
      osm.reset();
      const result = await new Promise(resolve => { osm.status((err, state) => resolve({ err, state })); });
      expect(result.err).to.be.instanceOf(Error);
      expect(result.err.status).to.equal(status === 'disconnect' ? undefined : status);
      expect(result.err instanceof ApiError).to.equal(status !== 'disconnect');
      expect(result.state).to.equal(null);
      const div = select(document.createElement('div'));
      const originalInterval = window.setInterval;
      window.setInterval = (...args) => { interval = originalInterval(...args); return interval; };
      try {
        uiStatus({ connection: () => osm, history: () => ({ on() {} }), loadTiles() {} })(div);
        await new Promise((resolve, reject) => {
          const started = Date.now();
          const poll = () => {
            if (div.classed('error')) return resolve();
            if (Date.now() - started > 3000) return reject(new Error('UI timeout'));
            setTimeout(poll, 20);
          };
          poll();
        });
        const key = [400, 401, 403, 404, 502, 503, 504].includes(status)
          ? 'osm_api_status.message.error_' + status
          : 'osm_api_status.message.error';
        expect(div.text()).to.equal(localizer.t(key) + ' Retry');
        console.info(JSON.stringify({ status, errorType: typeof result.err, error: result.err, hasStatus: result.err.status !== undefined, ui: div.text() }));
      } finally {
        window.setInterval = originalInterval;
        window.clearInterval(interval);
        osm.on('apiStatusChange.uiStatus', null);
      }
    });
  it('accepts a real successful capabilities response', async () => {
    code = 200;
    const result = await new Promise(resolve => { osm.status((err, state) => resolve({ err, state })); });
    expect(result.err).to.equal(undefined);
    expect(result.state).to.equal('online');
    expect(requests).to.include('/api/capabilities.json');
  });
});
