import { select as d3_select } from 'd3-selection';
import { geoMercator as d3_geoMercator } from 'd3-geo';
import { geoRawMercator } from '../../../modules/geo/raw_mercator';

describe('iD.rendererTileLayer', function() {
    var context, d, c;

    beforeEach(function() {
        context = iD.coreContext().assetPath('../dist/').init();
        d = d3_select(document.createElement('div'));
        c = iD.rendererTileLayer(context).projection(d3_geoMercator());
    });

    afterEach(function() {
        d.remove();
    });

    it('is instantiated', function() {
        expect(c).toBeTruthy();
    });

    it('#dimensions', function() {
        expect(c.dimensions([100, 100])).toEqual(c);
        expect(c.dimensions()).toEqual([100,100]);
    });

    it('rotates around the center of the map viewport', function() {
        const projection = geoRawMercator().translate([100000, -50000]).rotation(15);
        c.projection(projection).dimensions([400, 300]);

        d.call(c);

        expect(d.style('transform-origin')).toBe('50% 50%');
    });
});
