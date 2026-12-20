import { dispatch as d3_dispatch } from 'd3-dispatch';
import { geoProjection as d3_geoProjection } from 'd3-geo';
import { select as d3_select } from 'd3-selection';
import { svgOsmose } from '../../../modules/svg/osmose';

describe('iD.svgOsmose', function() {
    let context, surface;
    const projection = d3_geoProjection((x, y) => [x, -y])
        .translate([0, 0])
        .scale(iD.geoZoomToScale(17))
        .clipExtent([[0, 0], [100, 100]]);

    beforeEach(function() {
        context = iD.coreContext().assetPath('../dist/').init();
        d3_select(document.createElement('div'))
            .attr('class', 'main-map')
            .call(context.map().centerZoom([0, 0], 17));
        surface = context.surface();
    });

    afterEach(function() {
        delete iD.services.osmose;
    });

    it('updates marker fill color on redraw once colors finish loading (#7610)', function() {
        let color = '#FFFFFF';
        const item = new iD.QAItem([10, -10], { title: 'osmose', getIcon: () => '' }, '2080-1', 'issue-1', { item: 2080 });

        iD.services.osmose = {
            on: () => {},
            loadIssues: () => {},
            loadStrings: () => Promise.resolve({}),
            getItems: () => [item],
            getColor: () => color
        };

        const dispatch = d3_dispatch('change');
        const drawOsmose = svgOsmose(projection, context, dispatch);
        drawOsmose.enabled(true);

        // Initial render before colors have resolved -> marker renders white
        surface.call(drawOsmose);
        expect(surface.select('polygon.qaItem-fill').attr('fill')).toBe('#FFFFFF');

        // Colors finish loading -> subsequent redraw should update existing marker fill
        color = '#E53935';
        surface.call(drawOsmose);
        expect(surface.select('polygon.qaItem-fill').attr('fill')).toBe('#E53935');

        drawOsmose.enabled(false);
    });
});
