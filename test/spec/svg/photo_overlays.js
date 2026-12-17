import { dispatch as d3_dispatch } from 'd3-dispatch';
import { select as d3_select } from 'd3-selection';
import { geoProjection as d3_geoProjection } from 'd3-geo';
import { setTimeout } from 'node:timers/promises';

describe('iD.svg photo date filtering', function() {
    let context;
    let container;
    let dispatch;
    let projection;
    let origMapillary;
    let origPanoramax;
    let origKartaview;

    beforeEach(function() {
        context = iD.coreContext().assetPath('../dist/').init();
        context.map().zoom(17);
        container = d3_select(document.createElement('div'));
        container.append('div').attr('class', 'photoviewer');
        dispatch = d3_dispatch('change', 'photoDatesChanged');
        projection = d3_geoProjection(function(x, y) { return [x, -y]; })
            .translate([0, 0])
            .scale(iD.geoZoomToScale(17))
            .clipExtent([[0, 0], [Infinity, Infinity]]);

        origMapillary = iD.services.mapillary;
        origPanoramax = iD.services.panoramax;
        origKartaview = iD.services.kartaview;
    });

    afterEach(function() {
        iD.services.mapillary = origMapillary;
        iD.services.panoramax = origPanoramax;
        iD.services.kartaview = origKartaview;
    });

    it('computes start-of-day and end-of-day UTC timestamps via photoDateTimestamp', function() {
        expect(iD.photoDateTimestamp('2024-06-15')).toBe(Date.UTC(2024, 5, 15, 0, 0, 0, 0));
        expect(iD.photoDateTimestamp('2024-06-15', true)).toBe(Date.UTC(2024, 5, 15, 23, 59, 59, 999));
    });

    it('includes Mapillary images and sequences captured later on the selected toDate', function() {
        const images = [
            { id: 'before', loc: [0, 0], captured_at: '2024-06-14T23:59:59.999Z', is_pano: false, ca: 0 },
            { id: 'morning', loc: [0.001, 0], captured_at: '2024-06-15T00:00:00.000Z', is_pano: false, ca: 0 },
            { id: 'afternoon', loc: [0.002, 0], captured_at: '2024-06-15T14:30:00.000Z', is_pano: false, ca: 0 },
            { id: 'endofday', loc: [0.003, 0], captured_at: '2024-06-15T23:59:59.999Z', is_pano: false, ca: 0 },
            { id: 'nextday', loc: [0.004, 0], captured_at: '2024-06-16T00:00:00.000Z', is_pano: false, ca: 0 }
        ];
        const sequences = [
            {
                type: 'Feature',
                properties: { id: 'seq-on-day', captured_at: '2024-06-15T18:00:00.000Z', is_pano: false },
                geometry: { type: 'LineString', coordinates: [[0, 0], [0.002, 0]] }
            },
            {
                type: 'Feature',
                properties: { id: 'seq-next-day', captured_at: '2024-06-16T00:00:00.000Z', is_pano: false },
                geometry: { type: 'LineString', coordinates: [[0, 0], [0.004, 0]] }
            }
        ];

        iD.services.mapillary = {
            event: d3_dispatch('loadedImages'),
            images: () => images,
            sequences: () => sequences,
            loadImages: () => {},
            filterViewer: () => {},
            setStyles: () => {},
            getActiveImage: () => null
        };

        context.photos().setDateFilter('fromDate', '2024-06-15', false);
        context.photos().setDateFilter('toDate', '2024-06-15', false);

        const layer = iD.svgMapillaryImages(projection, context, dispatch);
        layer.enabled(true);
        container.call(layer);

        const renderedImages = container.selectAll('.viewfield-group').data().map(d => d.id);
        const renderedSequences = container.selectAll('.sequence').data().map(d => d.properties.id);
        expect(renderedImages).toEqual(['morning', 'afternoon', 'endofday']);
        expect(renderedSequences).toEqual(['seq-on-day']);

        layer.enabled(false);
    });

    it('includes Panoramax images and sequences captured later on the selected toDate', async function() {
        const images = [
            { id: 'afternoon', loc: [0.001, 0], capture_time: '2024-06-15T15:45:00.000Z', isPano: false, heading: 0 },
            { id: 'nextday', loc: [0.002, 0], capture_time: '2024-06-16T00:00:00.000Z', isPano: false, heading: 0 }
        ];
        const sequences = [
            {
                type: 'Feature',
                properties: { id: 'seq-on-day', date: '2024-06-15T20:00:00.000Z', type: 'flat' },
                geometry: { type: 'LineString', coordinates: [[0, 0], [0.001, 0]] }
            },
            {
                type: 'Feature',
                properties: { id: 'seq-next-day', date: '2024-06-16T01:00:00.000Z', type: 'flat' },
                geometry: { type: 'LineString', coordinates: [[0, 0], [0.002, 0]] }
            }
        ];

        iD.services.panoramax = {
            event: d3_dispatch('viewerChanged', 'loadedImages', 'loadedLines'),
            images: () => images,
            sequences: () => sequences,
            loadImages: () => {},
            setStyles: () => {},
            getActiveImage: () => null
        };

        context.photos().setDateFilter('fromDate', '2024-06-15', false);
        context.photos().setDateFilter('toDate', '2024-06-15', false);

        const layer = iD.svgPanoramaxImages(projection, context, dispatch);
        layer.enabled(true);
        container.call(layer);
        await setTimeout(0);

        const renderedImages = container.selectAll('.viewfield-group').data().map(d => d.id);
        const renderedSequences = container.selectAll('.sequence').data().map(d => d.properties.id);
        expect(renderedImages).toEqual(['afternoon']);
        expect(renderedSequences).toEqual(['seq-on-day']);

        layer.enabled(false);
    });

    it('includes KartaView images and sequences captured later on the selected toDate', function() {
        const images = [
            { key: 'afternoon', loc: [0.001, 0], captured_at: '2024-06-15T19:12:00.000Z', ca: 0 },
            { key: 'nextday', loc: [0.002, 0], captured_at: '2024-06-16T00:00:00.000Z', ca: 0 }
        ];
        const sequences = [
            {
                type: 'Feature',
                properties: { key: 'seq-on-day', captured_at: '2024-06-15T22:00:00.000Z' },
                geometry: { type: 'LineString', coordinates: [[0, 0], [0.001, 0]] }
            },
            {
                type: 'Feature',
                properties: { key: 'seq-next-day', captured_at: '2024-06-16T00:00:01.000Z' },
                geometry: { type: 'LineString', coordinates: [[0, 0], [0.002, 0]] }
            }
        ];

        iD.services.kartaview = {
            event: d3_dispatch('loadedImages'),
            images: () => images,
            sequences: () => sequences,
            loadImages: () => {},
            setStyles: () => {}
        };

        context.photos().setDateFilter('fromDate', '2024-06-15', false);
        context.photos().setDateFilter('toDate', '2024-06-15', false);

        const layer = iD.svgKartaviewImages(projection, context, dispatch);
        layer.enabled(true);
        container.call(layer);

        const renderedImages = container.selectAll('.viewfield-group').data().map(d => d.key);
        const renderedSequences = container.selectAll('.sequence').data().map(d => d.properties.key);
        expect(renderedImages).toEqual(['afternoon']);
        expect(renderedSequences).toEqual(['seq-on-day']);

        layer.enabled(false);
    });
});
