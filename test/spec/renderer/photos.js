import { rendererPhotos } from '../../../modules/renderer/photos';
import { services } from '../../../modules/services';

function deferred() {
    let resolve;
    const promise = new Promise(res => { resolve = res; });
    return { promise, resolve };
}

describe('iD.rendererPhotos photo window selection', function() {
    let originalKartaview;
    let photos;
    let imageCache;
    let loadEvents;
    let selectedImage;
    let service;
    let context;

    beforeEach(function() {
        originalKartaview = services.kartaview;
        imageCache = {};
        loadEvents = [];
        selectedImage = null;
        service = {
            cachedImage: vi.fn(id => imageCache[id]),
            on: vi.fn((event, listener) => {
                if (listener) loadEvents.push({ event, listener });
                else loadEvents = loadEvents.filter(d => d.event !== event);
            }),
            ensureViewerLoaded: vi.fn(() => Promise.resolve()),
            selectImage: vi.fn((ctx, id) => { selectedImage = id; }),
            showViewer: vi.fn()
        };
        services.kartaview = service;
        context = {
            layers: () => ({ layer: () => null }),
            map: () => ({ centerEase: vi.fn() })
        };
        photos = rendererPhotos(context);
    });

    afterEach(function() {
        services.kartaview = originalKartaview;
    });

    it('selects photos sequentially', async function() {
        imageCache.first = { key: 'first' };
        imageCache.second = { key: 'second' };

        await expect(photos.selectPhoto('kartaview', 'first')).resolves.toBe(true);
        await expect(photos.selectPhoto('kartaview', 'second')).resolves.toBe(true);

        expect(selectedImage).toBe('second');
        expect(service.selectImage).toHaveBeenNthCalledWith(1, context, 'first');
        expect(service.selectImage).toHaveBeenNthCalledWith(2, context, 'second');
    });

    it('keeps the latest photo when image loads finish out of order', async function() {
        const firstRequest = photos.selectPhoto('kartaview', 'first', [1, 1]);
        const secondRequest = photos.selectPhoto('kartaview', 'second', [2, 2]);
        expect(loadEvents).toHaveLength(2);

        imageCache.second = { key: 'second' };
        loadEvents[1].listener();
        await expect(secondRequest).resolves.toBe(true);
        expect(selectedImage).toBe('second');

        imageCache.first = { key: 'first' };
        loadEvents[0].listener();
        await expect(firstRequest).resolves.toBe(false);

        expect(selectedImage).toBe('second');
        expect(service.selectImage).toHaveBeenCalledTimes(1);
        expect(service.selectImage).toHaveBeenCalledWith(context, 'second');
    });

    it('does not cancel a pending valid selection when a later selection is invalid', async function() {
        const firstRequest = photos.selectPhoto('kartaview', 'first', [1, 1]);
        await expect(photos.selectPhoto('kartaview', 'invalid/id', [2, 2])).resolves.toBe(false);

        imageCache.first = { key: 'first' };
        loadEvents[0].listener();
        await expect(firstRequest).resolves.toBe(true);

        expect(selectedImage).toBe('first');
        expect(service.selectImage).toHaveBeenCalledTimes(1);
        expect(service.selectImage).toHaveBeenCalledWith(context, 'first');
    });

    it('does not cancel a pending valid selection when an uncached selection has no location', async function() {
        const firstRequest = photos.selectPhoto('kartaview', 'first', [1, 1]);
        await expect(photos.selectPhoto('kartaview', 'unavailable')).resolves.toBe(false);
        expect(loadEvents).toHaveLength(1);

        imageCache.first = { key: 'first' };
        loadEvents[0].listener();
        await expect(firstRequest).resolves.toBe(true);

        expect(selectedImage).toBe('first');
        expect(service.selectImage).toHaveBeenCalledTimes(1);
        expect(service.selectImage).toHaveBeenCalledWith(context, 'first');
    });

    it('ignores an older selection when viewer initialization finishes out of order', async function() {
        imageCache.first = { key: 'first' };
        imageCache.second = { key: 'second' };

        const firstViewer = deferred();
        const secondViewer = deferred();

        service.ensureViewerLoaded
            .mockReturnValueOnce(firstViewer.promise)
            .mockReturnValueOnce(secondViewer.promise);

        const firstRequest = photos.selectPhoto('kartaview', 'first');
        const secondRequest = photos.selectPhoto('kartaview', 'second');

        expect(service.ensureViewerLoaded).toHaveBeenCalledTimes(2);

        // The newer selection finishes initialization first.
        secondViewer.resolve();
        await secondRequest;

        expect(service.selectImage).toHaveBeenCalledTimes(1);
        expect(service.selectImage).toHaveBeenCalledWith(context, 'second');
        expect(service.showViewer).toHaveBeenCalledTimes(1);

        // The older selection finishes afterward and must be ignored.
        firstViewer.resolve();
        const firstResult = await firstRequest;

        expect(firstResult).toBe(false);
        expect(service.selectImage).toHaveBeenCalledTimes(1);
        expect(service.selectImage).not.toHaveBeenCalledWith(context, 'first');
        expect(service.showViewer).toHaveBeenCalledTimes(1);
    });
});
