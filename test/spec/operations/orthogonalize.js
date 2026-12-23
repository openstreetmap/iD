import { geoMercator as d3_geoMercator } from 'd3-geo';

describe('iD.operationOrthogonalize', function () {
    let graph;

    const fakeContext = {};
    fakeContext.graph = function() { return graph; };
    fakeContext.entity = function(id) { return graph.entity(id); };
    fakeContext.hasHiddenConnections = function() { return false; };
    const projection = d3_geoMercator();
    projection.clipExtent([[0, 0], [100, 100]]);
    fakeContext.projection = projection;
    fakeContext.map = function() {
        return {
            extent: function() {
                return iD.geoExtent([-180, -90], [180, 90]);
            }
        };
    };
    fakeContext.inIntro = () => false;
    fakeContext.connection = () => {};
    fakeContext.validator = () => ({ validate: () => {} });

    beforeEach(function () {
        graph = new iD.coreGraph([
            new iD.osmNode({ id: 'n1', type: 'node', loc: [0, 0] }),
            new iD.osmNode({ id: 'n2', type: 'node', loc: [2.1, 0] }),
            new iD.osmNode({ id: 'n3', type: 'node', loc: [2, 2] }),
            new iD.osmNode({ id: 'n4', type: 'node', loc: [0, 2] }),
            new iD.osmWay({ id: 'w1', type: 'way', nodes: ['n1', 'n2', 'n3', 'n4', 'n1'] })
        ]);
    });

    it('previews the parent way when squaring a single vertex', function () {
        const operation = iD.operationOrthogonalize(fakeContext, ['n2']);
        const geometry = operation.getAuxiliaryGeometry();
        expect(geometry).toHaveLength(1);
        expect(geometry[0].id).toBe('w1');
    });
});
