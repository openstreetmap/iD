import { patchHash } from '../../../modules/behavior/hash';
import { services } from '../../../modules/services';
import { isValidPhotoSelection, uiPhotoWindow } from '../../../modules/ui/photo_window';

function deferred() {
    let resolve;
    const promise = new Promise(res => { resolve = res; });
    return { promise, resolve };
}

describe('iD.uiPhotoWindow', function() {
    let originalURL;
    let originalOpener;
    let popup;
    let open;
    let photos;
    let controller;
    let originalMapillary;

    function message(data, origin, source) {
        const event = new MessageEvent('message', { data, origin });
        Object.defineProperty(event, 'source', { value: source });
        window.dispatchEvent(event);
    }

    function cleanup() {
        window.dispatchEvent(new Event('pagehide'));
        window.history.replaceState(null, '', originalURL);
        open?.mockRestore();
        services.mapillary = originalMapillary;
    }

    beforeEach(function() {
        originalURL = window.location.href;
        originalOpener = window.opener;
        originalMapillary = services.mapillary;
        window.history.replaceState(null, '', '/');
        popup = { closed: false, focus: vi.fn(), postMessage: vi.fn() };
        open = vi.spyOn(window, 'open').mockReturnValue(popup);
        photos = { selectPhoto: vi.fn(() => Promise.resolve(true)) };
        controller = uiPhotoWindow({ photos: () => photos });
    });

    afterEach(cleanup);

    afterEach(function() {
        Object.defineProperty(window, 'opener', { configurable: true, value: originalOpener });
    });

    it('accepts only registered photo services and simple IDs', function() {
        expect(isValidPhotoSelection('mapillary', '123abc')).toBe(true);
        expect(isValidPhotoSelection('local-photos', '123abc')).toBe(false);
        expect(isValidPhotoSelection('mapillary', '../other')).toBe(false);
        expect(isValidPhotoSelection('mapillary', '')).toBe(false);
    });

    it('opens a named same-origin popup without loading the photo before the opener handoff', function() {
        window.history.replaceState(null, '', '/#map=18/52.5/13.2&photo=mapillary/initial');
        expect(controller.open({ service: 'kartaview', id: 'photo_42' })).toBe(true);
        expect(open).toHaveBeenCalledTimes(1);
        expect(open.mock.calls[0][1]).toBe('iDPhotoViewer');
        const popupURL = new URL(open.mock.calls[0][0]);
        expect(popupURL.origin).toBe(window.location.origin);
        expect(popupURL.searchParams.get('photoWindow')).toBe('1');
        const hash = new URLSearchParams(popupURL.hash.slice(1));
        expect(hash.get('map')).toBe('18/52.5/13.2');
        expect(hash.has('photo')).toBe(false);
    });

    it('loads the initial photo from the opener in popup mode', async function() {
        const parent = { closed: false, postMessage: vi.fn() };
        Object.defineProperty(window, 'opener', { configurable: true, value: parent });
        window.history.replaceState(null, '', '/?photoWindow=1#map=18/52.5/13.2');
        controller = uiPhotoWindow({
            container: () => ({ classed: vi.fn() }),
            photos: () => photos
        });
        photos.selectPhoto.mockImplementation((service, id) => {
            patchHash({ photo: service + '/' + id });
            return Promise.resolve(true);
        });

        expect(parent.postMessage).toHaveBeenCalledWith(
            { type: 'id-photo-ready' },
            window.location.origin
        );
        message(
            { type: 'id-photo-selection', service: 'mapillary', id: 'initial', loc: [13.2, 52.5] },
            window.location.origin,
            parent
        );
        await Promise.resolve();

        expect(photos.selectPhoto).toHaveBeenCalledWith('mapillary', 'initial', [13.2, 52.5]);
        expect(parent.postMessage).not.toHaveBeenCalledWith(
            expect.objectContaining({ type: 'id-photo-selection' }),
            window.location.origin
        );
    });

    it('expires successful inbound selection suppression if the provider does not update the hash', async function() {
        vi.useFakeTimers();
        try {
            controller.open({ service: 'mapillary', id: 'initial' });
            photos.selectPhoto.mockResolvedValue(true);

            message({ type: 'id-photo-selection', service: 'mapillary', id: 'later' }, window.location.origin, popup);
            await Promise.resolve();
            await vi.advanceTimersByTimeAsync(30000);

            popup.postMessage.mockClear();
            patchHash({ photo: 'mapillary/later' });

            expect(popup.postMessage).toHaveBeenCalledTimes(1);
            expect(popup.postMessage).toHaveBeenCalledWith(
                expect.objectContaining({ type: 'id-photo-selection', service: 'mapillary', id: 'later' }),
                window.location.origin
            );
        } finally {
            vi.useRealTimers();
        }
    });

    it('coalesces duplicate incoming selections while the first request is pending', async function() {
        controller.open({ service: 'mapillary', id: 'initial' });
        const request = deferred();
        photos.selectPhoto.mockReturnValue(request.promise);

        const selection = { type: 'id-photo-selection', service: 'mapillary', id: 'later' };
        message(selection, window.location.origin, popup);
        message(selection, window.location.origin, popup);

        expect(photos.selectPhoto).toHaveBeenCalledTimes(1);

        request.resolve(false);
        await Promise.resolve();
        message(selection, window.location.origin, popup);

        expect(photos.selectPhoto).toHaveBeenCalledTimes(2);
    });

    it('clears older inbound suppression after a newer inbound selection updates the hash', async function() {
        controller.open({ service: 'mapillary', id: 'initial' });
        const firstRequest = deferred();
        const secondRequest = deferred();
        photos.selectPhoto
            .mockReturnValueOnce(firstRequest.promise)
            .mockReturnValueOnce(secondRequest.promise);

        message({ type: 'id-photo-selection', service: 'mapillary', id: 'first' }, window.location.origin, popup);
        message({ type: 'id-photo-selection', service: 'mapillary', id: 'second' }, window.location.origin, popup);
        expect(photos.selectPhoto).toHaveBeenCalledTimes(2);

        secondRequest.resolve(true);
        await Promise.resolve();
        patchHash({ photo: 'mapillary/second' });
        await Promise.resolve();
        firstRequest.resolve(false);
        await Promise.resolve();

        popup.postMessage.mockClear();
        patchHash({ photo: 'mapillary/first' });

        expect(popup.postMessage).toHaveBeenCalledTimes(1);
        expect(popup.postMessage).toHaveBeenCalledWith(
            expect.objectContaining({ type: 'id-photo-selection', service: 'mapillary', id: 'first' }),
            window.location.origin
        );
    });

    it('omits out-of-range provider coordinates from outgoing selection messages', function() {
        window.history.replaceState(null, '', '/#photo=mapillary/initial');
        services.mapillary = { getActiveImage: () => ({ loc: [181, 91] }) };
        controller.open({ service: 'mapillary', id: 'initial' });
        popup.postMessage.mockClear();

        message({ type: 'id-photo-ready' }, window.location.origin, popup);

        expect(popup.postMessage).toHaveBeenCalledTimes(1);
        expect(popup.postMessage).toHaveBeenCalledWith(
            { type: 'id-photo-selection', service: 'mapillary', id: 'initial', loc: undefined },
            window.location.origin
        );
    });

    it('does not throw or replace the viewer when popup creation is blocked', function() {
        open.mockReturnValue(null);
        expect(controller.open({ service: 'mapillary', id: 'abc123' })).toBe(false);
    });

    it('focuses and updates an existing popup instead of opening another', function() {
        controller.open({ service: 'mapillary', id: 'first' });
        expect(controller.open({ service: 'mapillary', id: 'second' })).toBe(true);
        expect(open).toHaveBeenCalledTimes(1);
        expect(popup.focus).toHaveBeenCalledTimes(1);
        expect(popup.postMessage).toHaveBeenCalledTimes(1);
        expect(popup.postMessage).toHaveBeenCalledWith(
            expect.objectContaining({ type: 'id-photo-selection', service: 'mapillary', id: 'second' }),
            window.location.origin
        );

        popup.postMessage.mockClear();
        expect(controller.open({ service: 'kartaview', id: 'photo_42' })).toBe(true);
        expect(popup.focus).toHaveBeenCalledTimes(2);
        expect(popup.postMessage).toHaveBeenCalledTimes(1);
        expect(popup.postMessage).toHaveBeenCalledWith(
            expect.objectContaining({ type: 'id-photo-selection', service: 'kartaview', id: 'photo_42' }),
            window.location.origin
        );

        popup.postMessage.mockClear();
        message({ type: 'id-photo-selection', service: 'mapillary', id: 'from-popup' }, window.location.origin, popup);
        expect(photos.selectPhoto).toHaveBeenCalledTimes(1);
    });

    it('sends one selection message for a popup-ready event and a local photo update', function() {
        window.history.replaceState(null, '', '/#photo=mapillary/initial');
        controller.open({ service: 'mapillary', id: 'initial' });
        popup.postMessage.mockClear();

        message({ type: 'id-photo-ready' }, window.location.origin, popup);
        expect(popup.postMessage).toHaveBeenCalledTimes(1);
        expect(popup.postMessage).toHaveBeenCalledWith(
            expect.objectContaining({ type: 'id-photo-selection', service: 'mapillary', id: 'initial' }),
            window.location.origin
        );

        popup.postMessage.mockClear();
        patchHash({ photo: 'kartaview/next' });
        expect(popup.postMessage).toHaveBeenCalledTimes(1);
        expect(popup.postMessage).toHaveBeenCalledWith(
            expect.objectContaining({ type: 'id-photo-selection', service: 'kartaview', id: 'next' }),
            window.location.origin
        );
    });

    it('opens a replacement when the saved popup reference is already closed', function() {
        controller.open({ service: 'mapillary', id: 'first' });
        popup.closed = true;
        const replacement = { closed: false, focus: vi.fn(), postMessage: vi.fn() };
        open.mockReturnValue(replacement);

        expect(controller.open({ service: 'mapillary', id: 'second' })).toBe(true);
        expect(open).toHaveBeenCalledTimes(2);
    });

    it('treats an unreadable popup reference as stale', function() {
        controller.open({ service: 'mapillary', id: 'first' });
        Object.defineProperty(popup, 'closed', { configurable: true, get() { throw new Error('closed access denied'); } });
        const replacement = { closed: false, focus: vi.fn(), postMessage: vi.fn() };
        open.mockReturnValue(replacement);

        expect(controller.open({ service: 'mapillary', id: 'second' })).toBe(true);
        expect(open).toHaveBeenCalledTimes(2);
    });

    it('detaches the popup message listener on close and attaches it again on reopen', function() {
        controller.open({ service: 'mapillary', id: 'first' });
        message({ type: 'id-photo-closed' }, window.location.origin, popup);
        message({ type: 'id-photo-selection', service: 'mapillary', id: 'ignored' }, window.location.origin, popup);
        expect(photos.selectPhoto).not.toHaveBeenCalled();

        controller.open({ service: 'mapillary', id: 'second' });
        message({ type: 'id-photo-selection', service: 'mapillary', id: 'accepted' }, window.location.origin, popup);
        expect(photos.selectPhoto).toHaveBeenCalledWith('mapillary', 'accepted', undefined);
    });

    it('drops a closed popup reference so a later open can create a new window', function() {
        controller.open({ service: 'mapillary', id: 'first' });
        message({ type: 'id-photo-closed' }, window.location.origin, popup);
        controller.open({ service: 'mapillary', id: 'second' });
        expect(open).toHaveBeenCalledTimes(2);
    });

    it('ignores messages from other origins, other windows, and invalid payloads', function() {
        controller.open({ service: 'mapillary', id: 'initial' });
        message({ type: 'id-photo-selection', service: 'mapillary', id: 'bad' }, 'https://evil.example', popup);
        message({ type: 'id-photo-selection', service: 'mapillary', id: 'bad' }, window.location.origin, {});
        message({ type: 'id-photo-selection', service: 'unknown', id: 'bad' }, window.location.origin, popup);
        message({ type: 'id-photo-selection', service: 'mapillary', id: '../bad' }, window.location.origin, popup);
        expect(photos.selectPhoto).not.toHaveBeenCalled();
    });

    it('applies valid incoming selection without echoing it back', async function() {
        controller.open({ service: 'mapillary', id: 'initial' });
        photos.selectPhoto.mockImplementation((service, id) => {
            patchHash({ photo: service + '/' + id });
            return Promise.resolve(true);
        });

        message({ type: 'id-photo-selection', service: 'mapillary', id: 'next' }, window.location.origin, popup);
        await Promise.resolve();

        expect(photos.selectPhoto).toHaveBeenCalledWith('mapillary', 'next', undefined);
        expect(popup.postMessage).not.toHaveBeenCalled();
    });

    it('suppresses overlapping incoming photo updates without echoing either one', async function() {
        controller.open({ service: 'mapillary', id: 'initial' });
        const firstRequest = deferred();
        const secondRequest = deferred();
        photos.selectPhoto
            .mockReturnValueOnce(firstRequest.promise)
            .mockReturnValueOnce(secondRequest.promise);

        message({ type: 'id-photo-selection', service: 'mapillary', id: 'first' }, window.location.origin, popup);
        message({ type: 'id-photo-selection', service: 'mapillary', id: 'second' }, window.location.origin, popup);
        firstRequest.resolve(false);
        secondRequest.resolve(true);
        await Promise.all([firstRequest.promise, secondRequest.promise]);
        patchHash({ photo: 'mapillary/second' });

        expect(photos.selectPhoto).toHaveBeenCalledTimes(2);
        expect(popup.postMessage).not.toHaveBeenCalled();
    });

    it('sends local photo hash changes to the popup and removes its listener on pagehide', function() {
        controller.open({ service: 'mapillary', id: 'initial' });
        patchHash({ photo: 'mapillary/next' });
        expect(popup.postMessage).toHaveBeenCalledTimes(1);
        expect(popup.postMessage).toHaveBeenCalledWith(
            { type: 'id-photo-selection', service: 'mapillary', id: 'next', loc: undefined },
            window.location.origin
        );

        popup.postMessage.mockClear();
        window.dispatchEvent(new Event('pagehide'));
        popup.postMessage.mockClear();
        patchHash({ photo: 'mapillary/third' });
        expect(popup.postMessage).not.toHaveBeenCalled();
    });
});
