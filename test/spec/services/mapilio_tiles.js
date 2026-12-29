import fetchMock from 'fetch-mock';

describe('iD.serviceMapilio tiles', function() {
    let context, mapilio;

    beforeEach(function() {
        vi.useFakeTimers({ toFake: ['setTimeout'] });
        vi.spyOn(console, 'error').mockImplementation(() => {});
        fetchMock.reset();

        context = iD.coreContext().assetPath('../dist/').init();
        context.projection
            .scale(iD.geoZoomToScale(14))
            .translate([-116508, 0])  // 10,0
            .clipExtent([[0, 0], [64, 64]]);

        mapilio = iD.serviceMapilio;
        mapilio.init();
        mapilio.reset();
    });

    afterEach(function() {
        mapilio.reset();
        fetchMock.reset();
        vi.restoreAllMocks();
        vi.useRealTimers();
    });

    async function redraw() {
        mapilio.loadImages(context.projection);
        await fetchMock.flush(true);
        await vi.advanceTimersByTimeAsync(0);
        return fetchMock.calls().length;
    }

    it('waits before requesting a failed tile again', async () => {
        fetchMock.mock(/geo\.mapilio\.com/, 500);
        const tiles = await redraw();
        expect(tiles).toBeGreaterThan(0);

        await vi.advanceTimersByTimeAsync(29000);
        expect(await redraw()).toBe(tiles);

        await vi.advanceTimersByTimeAsync(1000);
        expect(await redraw()).toBe(2 * tiles);
        expect(await redraw()).toBe(2 * tiles);
    });

    it('does not request a loaded tile again', async () => {
        fetchMock.mock(/geo\.mapilio\.com/, 200);
        const tiles = await redraw();

        await vi.advanceTimersByTimeAsync(60000);
        expect(await redraw()).toBe(tiles);
    });
});
