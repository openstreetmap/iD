import { select as d3_select } from 'd3-selection';
import { fn } from '@vitest/spy';
import fetchMock from 'fetch-mock';
import { setTimeout } from 'node:timers/promises';

describe('iD.serviceStreetside', function() {
    var dimensions = [64, 64];
    var context, streetside;

    beforeEach(() => {
        iD.services.streetside = iD.serviceStreetside;
    });

    afterEach(() => {
        delete iD.services.streetside;
    });

    beforeEach(function() {
        context = iD.coreContext().assetPath('../dist/').init();
        context.projection
            .scale(iD.geoZoomToScale(14))
            .translate([-116508, 0])  // 10,0
            .clipExtent([[0,0], dimensions]);

        streetside = iD.services.streetside;
        streetside.reset();
    });

    afterEach(function() {
        window.JSONP_FIX = undefined;
    });


    describe('#init', function() {
        it('Initializes cache one time', function() {
            var cache = streetside.cache();
            expect(cache).to.have.property('bubbles');
            expect(cache).to.have.property('sequences');

            streetside.init();
            var cache2 = streetside.cache();
            expect(cache).toEqual(cache2);
        });
    });

    describe('#reset', function() {
        it('resets cache', function() {
            streetside.cache().foo = 'bar';
            streetside.reset();
            expect(streetside.cache()).not.toHaveProperty('foo');
        });
    });

    describe('#loadBubbles', function() {
        it('fires loadedImages when bubbles are loaded', async () => {
            // adjust projection so that only one tile is fetched
            // (JSONP hack will return the same data for every fetch)
            context.projection
                .scale(iD.geoZoomToScale(18))
                .translate([-1863988.9381333336, 762.8270222954452])  // 10.002,0.002
                .clipExtent([[0,0], dimensions]);

            const spy = fn();
            streetside.on('loadedImages', spy);

            var mockData = {
                resourceSets: [{
                    resources: []
                }]
            };

            fetchMock.mock(/MetaData\/Streetside/, {
                body: JSON.stringify(mockData),
                status: 200
            });

            streetside.loadBubbles(context.projection, 0);  // 0 = don't fetch margin tiles

            await setTimeout(200);
            expect(spy).toHaveBeenCalledOnce();
        });

        it('does not load bubbles around null island', async () => {
            context.projection
                .scale(iD.geoZoomToScale(18))
                .translate([0, 0])
                .clipExtent([[0,0], dimensions]);

            const spy = fn();
            streetside.on('loadedImages', spy);

            var mockData = {
                resourceSets: [{
                    resources: [{}]
                }]
            };

            fetchMock.mock(/MetaData\/Streetside/, {
                body: JSON.stringify(mockData),
                status: 200
            });

            streetside.loadBubbles(context.projection, 0);  // 0 = don't fetch margin tiles

            await setTimeout(200);
            expect(spy).not.toHaveBeenCalled();
        });
    });


    describe('#bubbles', function() {
        it('returns bubbles in the visible map area', function() {
            var features = [
                { minX: 10, minY: 0, maxX: 10, maxY: 0, data: { key: 1, loc: [10, 0], ca: 90, pr: undefined, ne: 2, pano: true, sequenceKey: 1 } },
                { minX: 10, minY: 0, maxX: 10, maxY: 0, data: { key: 2, loc: [10, 0], ca: 90, pr: 1, ne: 3, pano: true, sequenceKey: 1 } },
                { minX: 10, minY: 1, maxX: 10, maxY: 1, data: { key: 3, loc: [10, 1], ca: 90, pr: 2, ne: undefined, pano: true, sequenceKey: 1 } }
            ];

            streetside.cache().bubbles.rtree.load(features);
            var res = streetside.bubbles(context.projection);

            expect(res).toEqual([
                { key: 1, loc: [10, 0], ca: 90, pr: undefined, ne: 2, pano: true, sequenceKey: 1 },
                { key: 2, loc: [10, 0], ca: 90, pr: 1, ne: 3, pano: true, sequenceKey: 1 }
            ]);
        });

        it('limits results no more than 5 stacked bubbles in one spot', function() {
            var features = [
                { minX: 10, minY: 0, maxX: 10, maxY: 0, data: { key: 1, loc: [10, 0], ca: 90, pr: undefined, ne: 2, pano: true, sequence_id: 1 } },
                { minX: 10, minY: 0, maxX: 10, maxY: 0, data: { key: 2, loc: [10, 0], ca: 90, pr: 1, ne: 3, pano: true, sequence_id: 1 } },
                { minX: 10, minY: 0, maxX: 10, maxY: 0, data: { key: 3, loc: [10, 0], ca: 90, pr: 2, ne: 4, pano: true, sequence_id: 1 } },
                { minX: 10, minY: 0, maxX: 10, maxY: 0, data: { key: 4, loc: [10, 0], ca: 90, pr: 3, ne: 5, pano: true, sequence_id: 1 } },
                { minX: 10, minY: 0, maxX: 10, maxY: 0, data: { key: 5, loc: [10, 0], ca: 90, pr: 4, ne: 6, pano: true, sequence_id: 1 } },
                { minX: 10, minY: 0, maxX: 10, maxY: 0, data: { key: 6, loc: [10, 0], ca: 90, pr: 5, ne: undefined, pano: true, sequence_id: 1 } }
            ];

            streetside.cache().bubbles.rtree.load(features);
            var res = streetside.bubbles(context.projection);
            expect(res.length).toBeLessThanOrEqual(5);
        });
    });


    describe('#sequences', function() {
        it('returns sequence linestrings in the visible map area', function() {
            var features = [
                { minX: 10, minY: 0, maxX: 10, maxY: 0, data: { key: 1, loc: [10, 0], ca: 90, pr: undefined, ne: 2, pano: true, sequenceKey: 1 } },
                { minX: 10, minY: 0, maxX: 10, maxY: 0, data: { key: 2, loc: [10, 0], ca: 90, pr: 1, ne: 3, pano: true, sequenceKey: 1 } },
                { minX: 10, minY: 1, maxX: 10, maxY: 1, data: { key: 3, loc: [10, 1], ca: 90, pr: 2, ne: undefined, pano: true, sequenceKey: 1 } }
            ];

            streetside.cache().bubbles.rtree.load(features);

            var seq = {
                key: 1,
                bubbles: features.map(function(f) { return f.data; }),
                geojson: {
                    type: 'LineString',
                    properties: { key: 1 },
                    coordinates: features.map(function(f) { return f.data.loc; }),
                }
            };

            streetside.cache().sequences[1] = seq;

            var res = streetside.sequences(context.projection);
            expect(res).toEqual([seq.geojson]);
        });
    });

    describe('#selectImage', function() {
        it('does not persist zoomed-in hfov/pitch to subsequent bubbles after toggling high resolution (#10973)', async () => {
            const container = d3_select('body').append('div').attr('class', 'id-container');
            const wrapper = container.append('div').attr('class', 'photoviewer').append('div').attr('class', 'ms-wrapper');
            wrapper.append('div').attr('class', 'photo-attribution');
            const canvasWrap = wrapper.append('div').attr('id', 'ideditor-stitcher-canvases');
            ['01', '02', '03', '10', '11', '12'].forEach(face => {
                canvasWrap.append('canvas').attr('id', 'ideditor-canvas' + face);
            });
            context.container(container);

            const addedScenes = [];
            const mockViewer = {
                getYaw: () => 120,
                getPitch: () => 20,
                getHfov: () => 15,
                addScene: (id, opts) => {
                    addedScenes.push({ id, opts: { ...opts } });
                    return mockViewer;
                },
                loadScene: () => mockViewer,
                removeScene: () => mockViewer,
                resize: () => {}
            };

            const origPannellum = window.pannellum;
            const origImage = window.Image;
            const origToDataURL = HTMLCanvasElement.prototype.toDataURL;
            HTMLCanvasElement.prototype.toDataURL = () => 'data:image/jpeg;base64,';
            window.pannellum = {
                viewer: (_el, opts) => {
                    const firstId = opts.default.firstScene;
                    addedScenes.push({ id: firstId, opts: { ...opts.scenes[firstId] } });
                    return mockViewer;
                }
            };
            window.Image = class MockImage {
                setAttribute() {}
                get src() { return ''; }
                set src(_val) {
                    queueMicrotask(() => this.onerror?.());
                }
            };

            try {
                const bubble1 = { key: 'b1', loc: [10, 0], ca: 90, imageUrl: 'https://example.com/{faceId}/{tileId}.jpg', pano: true, sequenceKey: 's1' };
                const bubble2 = { key: 'b2', loc: [10.001, 0], ca: 90, imageUrl: 'https://example.com/{faceId}/{tileId}.jpg', pano: true, sequenceKey: 's1' };
                streetside.cache().bubbles.points.b1 = bubble1;
                streetside.cache().bubbles.points.b2 = bubble2;

                // 1. Open first bubble
                streetside.selectImage(context, 'b1');
                await setTimeout(20);
                expect(addedScenes.length).toBeGreaterThanOrEqual(1);

                // 2. Toggle high resolution while zoomed in (hfov=15, pitch=20, yaw=120)
                const hiresCheckbox = container.select('.streetside-hires input[type="checkbox"]');
                expect(hiresCheckbox.size()).toBe(1);
                iD.utilTriggerEvent(hiresCheckbox, 'click');
                await setTimeout(20);

                const hiresScene = addedScenes[addedScenes.length - 1];
                expect(hiresScene.opts.hfov).toBe(15);
                expect(hiresScene.opts.pitch).toBe(20);

                // 3. Navigate to next bubble -> hfov/pitch should NOT stay stuck at 15 / 20
                streetside.selectImage(context, 'b2');
                await setTimeout(20);

                const nextScene = addedScenes[addedScenes.length - 1];
                expect(nextScene.opts.hfov).toBe(45);
                expect(nextScene.opts.pitch).toBeUndefined();
            } finally {
                window.pannellum = origPannellum;
                window.Image = origImage;
                HTMLCanvasElement.prototype.toDataURL = origToDataURL;
                container.remove();
            }
        });
    });

});
