import { select as d3_select } from 'd3-selection';

describe('iD.uiPhotoviewer', function() {
    const panoramax = iD.servicePanoramax;
    const mapillary = iD.serviceMapillary;
    let context, viewer;

    beforeEach(function() {
        iD.services.panoramax = panoramax;
        iD.services.mapillary = mapillary;
        const container = d3_select(document.createElement('div'));
        context = iD.coreContext().assetPath('../dist/').init().container(container);
        context.history().merge([new iD.osmNode({ id: 'n1', loc: [10, 0] })]);
        selectFeature(false);

        viewer = container.append('div')
            .attr('class', 'photoviewer hide')
            .call(context.ui().photoviewer);
        viewer.append('div').attr('class', 'photo-wrapper panoramax-wrapper hide');
        context.layers().layer('panoramax').enabled(true);

        // Keep the map stationary and the photo frame independent of the network.
        vi.spyOn(panoramax, 'getImageData').mockReturnValue(new Promise(() => {}));
        panoramax.cache().images.forImageId = {
            abc: { id: 'abc', sequence_id: 'seq', loc: [10, 0] },
            def: { id: 'def', sequence_id: 'seq', loc: [10, 0] }
        };
    });

    afterEach(function() {
        closeViewer();
        context.reset();
        for (const service of ['panoramax', 'mapillary']) {
            context.layers().layer(service).enabled(false);
            iD.services[service].event.on('.setPhotoFromViewer', null);
            delete iD.services[service];
        }
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    function selectFeature(selected = true) {
        context.enter({
            id: selected ? 'select' : 'browse',
            enter() {},
            exit() {},
            selectedIDs: () => selected ? ['n1'] : []
        });
    }

    function openViewer() {
        panoramax.selectImage(context, 'abc').showViewer(context);
    }

    function closeViewer() {
        viewer.select('.thumb-hide').node().click();
    }

    function tagButton() {
        return viewer.select('.set-photo-from-viewer').node();
    }

    it('can tag the same Panoramax photo after closing and reopening with a feature selected', function() {
        selectFeature();
        openViewer();
        context.features().resetStats();  // initial map redraw
        expect(tagButton().disabled).toBe(false);

        closeViewer();
        context.features().resetStats();
        expect(tagButton()).toBeNull();

        openViewer();
        expect(viewer.classed('hide')).toBe(false);
        expect(tagButton().disabled).toBe(false);
        tagButton().click();
        expect(context.entity('n1').tags.panoramax).toBe('abc');
        expect(tagButton().disabled).toBe(true);
    });

    it('can tag the same Panoramax photo when the feature was selected while closed', function() {
        openViewer();
        expect(tagButton()).toBeNull();
        closeViewer();
        selectFeature();
        expect(tagButton()).toBeNull();

        openViewer();
        expect(viewer.classed('hide')).toBe(false);
        expect(tagButton().disabled).toBe(false);
        tagButton().click();
        expect(context.entity('n1').tags.panoramax).toBe('abc');
    });

    it('updates the button when navigating a sequence without moving the map', function() {
        selectFeature();
        openViewer();
        tagButton().click();
        expect(tagButton().disabled).toBe(true);

        panoramax.selectImage(context, 'def');
        expect(tagButton().disabled).toBe(false);
        tagButton().click();
        expect(context.entity('n1').tags.panoramax).toBe('def');
    });

    it('removes the button when deselecting, disabling the layer or closing the viewer', function() {
        openViewer();
        selectFeature();
        expect(tagButton()).not.toBeNull();
        selectFeature(false);
        expect(tagButton()).toBeNull();
        selectFeature();
        expect(tagButton()).not.toBeNull();
        context.layers().layer('panoramax').enabled(false);
        expect(tagButton()).toBeNull();
        context.layers().layer('panoramax').enabled(true);
        expect(tagButton()).not.toBeNull();
        closeViewer();
        expect(viewer.classed('hide')).toBe(true);
        expect(tagButton()).toBeNull();
    });

    describe('Mapillary', function() {
        beforeEach(function() {
            vi.stubGlobal('mapillary', {
                isSupported: () => true,
                Viewer: class {
                    on() {}
                    resize() {}
                    setFilter() {}
                    getComponent() { return { stop() {} }; }
                    moveTo(id) { return Promise.resolve({ id, originalLngLat: { lng: 10, lat: 0 } }); }
                }
            });
            viewer.append('div').attr('class', 'photo-wrapper mly-wrapper hide');
            mapillary.initViewer(context);
            context.layers().layer('mapillary').enabled(true);
            selectFeature();
        });

        it('can tag a reopened photo even if moveTo resolves without an image event', async function() {
            mapillary.selectImage({ id: '123' }).showViewer(context);
            await Promise.resolve();
            expect(tagButton().disabled).toBe(false);
            closeViewer();
            expect(tagButton()).toBeNull();

            mapillary.selectImage({ id: '123' }).showViewer(context);
            expect(tagButton()).toBeNull();
            await Promise.resolve();
            expect(tagButton().disabled).toBe(false);
            tagButton().click();
            expect(context.entity('n1').tags.mapillary).toBe('123');
        });

        it('ignores a photo that finishes loading after the viewer closes', async function() {
            mapillary.selectImage({ id: '123' }).showViewer(context);
            closeViewer();
            await Promise.resolve();
            expect(mapillary.getActiveImage()).toBeNull();
            expect(tagButton()).toBeNull();
        });
    });
});
