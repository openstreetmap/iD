import { dispatch } from 'd3-dispatch';
import { select } from 'd3-selection';

describe('iD.uiAttribution', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it('updates the base imagery year without showing metadata from an old tile or layer', () => {
        vi.useFakeTimers();
        const container = select(document.createElement('div'));
        const attribution = container.append('div');
        const image = container.append('div').attr('class', 'layer-background')
            .append('img').attr('class', 'tile-center');
        const backgrounds = dispatch('change');
        const map = dispatch('move', 'drawn');
        map.zoom = () => 18;
        map.extent = () => null;
        map.center = () => [0, 0];

        const source = id => ({
            id,
            terms_text: id,
            terms_url: 'https://example.org/',
            copyrightNotices: () => '',
            getMetadata: vi.fn()
        });
        const first = source('first');
        const second = source('second');
        let active = first;
        backgrounds.baseLayerSource = () => active;
        backgrounds.overlayLayerSources = () => [];

        function setTile(url) {
            image.datum({ source: active, url });
            map.call('drawn');
        }

        const vintage = () => attribution.select('.attribution-vintage');
        attribution.call(iD.uiAttribution({
            container: () => container,
            background: () => backgrounds,
            map: () => map
        }));
        setTile('first-a');
        vi.advanceTimersByTime(400);
        setTile('first-b');
        first.getMetadata.mock.calls[0][2](null, { vintage: { years: '2010' } });
        expect(vintage().empty()).toBe(true);

        vi.advanceTimersByTime(400);
        first.getMetadata.mock.calls[1][2](null, { vintage: { years: '2020–2022' } });
        expect(vintage().text()).toBe('Imagery (2020–2022)');
        expect(vintage().node().closest('a')).toBeNull();
        map.call('drawn');
        vi.advanceTimersByTime(400);
        expect(first.getMetadata).toHaveBeenCalledTimes(2);

        active = second;
        backgrounds.call('change');
        expect(vintage().empty()).toBe(true);
        setTile('second');
        vi.advanceTimersByTime(400);
        second.getMetadata.mock.calls[0][2](null, {});
        expect(vintage().empty()).toBe(true);
    });
});
