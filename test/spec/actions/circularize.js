import { polygonCentroid as d3_polygonCentroid, polygonArea as d3_polygonArea } from 'd3-polygon';
import { geoMercator as d3_geoMercator } from 'd3-geo';
import { MAX_VERTICES, MIN_VERTICES } from '../../../modules/actions/circularize';

describe('iD.actionCircularize', function () {
    const projection = d3_geoMercator().scale(150);

    function isCircular(id, graph, _projection) {
        if (!_projection) _projection = projection;
        const points = graph.childNodes(graph.entity(id))
            .map(function (n) { return _projection(n.loc); });
        const centroid = d3_polygonCentroid(points);
        const radius = iD.geoVecLength(centroid, points[0]);
        const n = points.length - 1;
        const estArea = Math.pow(radius, 2) * n / 2 * Math.sin(2 * Math.PI / n); // regular n-gon area
        const trueArea = Math.abs(d3_polygonArea(points));
        const pctDiff = Math.abs(estArea - trueArea) / estArea;

        return pctDiff < 1E-3; // area within 0.1% of expected area of regular polygon with n vertices
    }

    function intersection(a, b) {
        var seen = a.reduce(function (h, k) {
            h[k] = true;
            return h;
        }, {});

        return b.filter(function (k) {
            var exists = seen[k];
            delete seen[k];
            return exists;
        });
    }

    function area(id, graph) {
        var points = graph.childNodes(graph.entity(id)).map(function (n) { return n.loc; });
        return d3_polygonArea(points);
    }


    it('creates nodes if necessary', function () {
        //    d ---- c
        //    |      |
        //    a ---- b
        var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [0, 0]}),
                new iD.osmNode({id: 'b', loc: [2, 0]}),
                new iD.osmNode({id: 'c', loc: [2, 2]}),
                new iD.osmNode({id: 'd', loc: [0, 2]}),
                new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd', 'a']})
            ]);

        graph = iD.actionCircularize('-', projection)(graph);

        expect(isCircular('-', graph)).toBeTruthy();
        expect(graph.entity('-').nodes).toHaveLength(MAX_VERTICES + 1);
    });

    it('creates fewer nodes for small features', function () {
        //    d - c
        //    |   |
        //    a - b
        var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [   0,    0]}),
                new iD.osmNode({id: 'b', loc: [2e-5,    0]}),
                new iD.osmNode({id: 'c', loc: [2e-5, 2e-5]}),
                new iD.osmNode({id: 'd', loc: [   0, 2e-5]}),
                new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd', 'a']})
            ]);

        const projection = d3_geoMercator().scale(150 * 1e5);
        graph = iD.actionCircularize('-', projection)(graph);

        expect(isCircular('-', graph, projection)).toBeTruthy();
        expect(graph.entity('-').nodes).toHaveLength(MIN_VERTICES + 1);
    });

    it('reuses existing nodes', function () {
        //    d,e -- c
        //    |      |
        //    a ---- b
        var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [0, 0]}),
                new iD.osmNode({id: 'b', loc: [2, 0]}),
                new iD.osmNode({id: 'c', loc: [2, 2]}),
                new iD.osmNode({id: 'd', loc: [0, 2]}),
                new iD.osmNode({id: 'e', loc: [0, 2]}),
                new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd', 'e', 'a']})
            ]),
            nodes;

        graph = iD.actionCircularize('-', projection)(graph);

        expect(isCircular('-', graph)).toBeTruthy();

        nodes = graph.entity('-').nodes;
        expect(nodes).toContain('a');
        expect(nodes).toContain('b');
        expect(nodes).toContain('c');
        expect(nodes).toContain('d');
        expect(nodes).toContain('e');
    });

    it('limits movement of nodes that are members of other ways', function () {
        //    b ---- a
        //    |      |
        //    c ---- d
        var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [2, 2]}),
                new iD.osmNode({id: 'b', loc: [-2, 2]}),
                new iD.osmNode({id: 'c', loc: [-2, -2]}),
                new iD.osmNode({id: 'd', loc: [2, -2]}),
                new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd', 'a']}),
                new iD.osmWay({id: '=', nodes: ['d']})
            ]);

        graph = iD.actionCircularize('-', projection)(graph);

        expect(isCircular('-', graph)).toBeTruthy();
        expect(iD.geoVecLength(graph.entity('d').loc, [2, -2])).toBeLessThan(0.5);
    });

    it('leaves clockwise ways clockwise', function () {
        //    d ---- c
        //    |      |
        //    a ---- b
        var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [0, 0]}),
                new iD.osmNode({id: 'b', loc: [2, 0]}),
                new iD.osmNode({id: 'c', loc: [2, 2]}),
                new iD.osmNode({id: 'd', loc: [0, 2]}),
                new iD.osmWay({id: '+', nodes: ['a', 'd', 'c', 'b', 'a']})
            ]);

        expect(area('+', graph)).toBeGreaterThan(0);

        graph = iD.actionCircularize('+', projection)(graph);

        expect(isCircular('+', graph)).toBeTruthy();
        expect(area('+', graph)).toBeGreaterThan(0);
    });

    it('leaves counter-clockwise ways counter-clockwise', function () {
        //    d ---- c
        //    |      |
        //    a ---- b
        var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [0, 0]}),
                new iD.osmNode({id: 'b', loc: [2, 0]}),
                new iD.osmNode({id: 'c', loc: [2, 2]}),
                new iD.osmNode({id: 'd', loc: [0, 2]}),
                new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd', 'a']})
            ]);

        expect(area('-', graph)).toBeLessThan(0);

        graph = iD.actionCircularize('-', projection)(graph);

        expect(isCircular('-', graph)).toBeTruthy();
        expect(area('-', graph)).toBeLessThan(0);
    });

    it('adds new nodes on shared way wound in opposite direction', function () {
        //    c ---- b ---- f
        //    |     /       |
        //    |    a        |
        //    |     \       |
        //    d ---- e ---- g
        //
        //  a-b-c-d-e-a is counterclockwise
        //  a-b-f-g-e-a is clockwise
        //
        var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [ 0,  0]}),
                new iD.osmNode({id: 'b', loc: [ 1,  2]}),
                new iD.osmNode({id: 'c', loc: [-2,  2]}),
                new iD.osmNode({id: 'd', loc: [-2, -2]}),
                new iD.osmNode({id: 'e', loc: [ 1, -2]}),
                new iD.osmNode({id: 'f', loc: [ 3,  2]}),
                new iD.osmNode({id: 'g', loc: [ 3, -2]}),
                new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd', 'e', 'a']}),
                new iD.osmWay({id: '=', nodes: ['a', 'b', 'f', 'g', 'e', 'a']})
            ]);

        expect(intersection(graph.entity('-').nodes, graph.entity('=').nodes).length).toEqual(3);
        expect(graph.entity('-').isConvex(graph)).toBe(false);
        expect(graph.entity('=').isConvex(graph)).toBe(true);

        graph = iD.actionCircularize('-', projection)(graph);

        expect(isCircular('-', graph)).toBeTruthy();
        expect(intersection(graph.entity('-').nodes, graph.entity('=').nodes).length).toBeGreaterThan(3);
        expect(graph.entity('-').isConvex(graph)).toBe(true);
        expect(graph.entity('=').isConvex(graph)).toBe(false);
    });

    it('adds new nodes on shared way wound in similar direction', function () {
        //    c ---- b ---- f
        //    |     /       |
        //    |    a        |
        //    |     \       |
        //    d ---- e ---- g
        //
        //  a-b-c-d-e-a is counterclockwise
        //  a-e-g-f-b-a is counterclockwise
        //
        var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [ 0,  0]}),
                new iD.osmNode({id: 'b', loc: [ 1,  2]}),
                new iD.osmNode({id: 'c', loc: [-2,  2]}),
                new iD.osmNode({id: 'd', loc: [-2, -2]}),
                new iD.osmNode({id: 'e', loc: [ 1, -2]}),
                new iD.osmNode({id: 'f', loc: [ 3,  2]}),
                new iD.osmNode({id: 'g', loc: [ 3, -2]}),
                new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd', 'e', 'a']}),
                new iD.osmWay({id: '=', nodes: ['a', 'e', 'g', 'f', 'b', 'a']})
            ]);

        expect(intersection(graph.entity('-').nodes, graph.entity('=').nodes).length).toEqual(3);
        expect(graph.entity('-').isConvex(graph)).toBe(false);
        expect(graph.entity('=').isConvex(graph)).toBe(true);

        graph = iD.actionCircularize('-', projection)(graph);

        expect(isCircular('-', graph)).toBeTruthy();
        expect(intersection(graph.entity('-').nodes, graph.entity('=').nodes).length).toBeGreaterThan(3);
        expect(graph.entity('-').isConvex(graph)).toBe(true);
        expect(graph.entity('=').isConvex(graph)).toBe(false);
    });

    it.each([
        ['opposite and opposite', ['a', 'e', 'g', 'f', 'b', 'a'], ['a', 'e', 'i', 'h', 'b', 'a']],
        ['opposite and same', ['a', 'e', 'g', 'f', 'b', 'a'], ['a', 'b', 'h', 'i', 'e', 'a']],
        ['same and opposite', ['a', 'b', 'f', 'g', 'e', 'a'], ['a', 'e', 'i', 'h', 'b', 'a']]
    ])('adds new nodes in the correct order on two shared ways with %s node order', function (_, nodes1, nodes2) {
        //    c ---- b ---- f ---- h
        //    |     /       |      |
        //    |    a        |      |
        //    |     \       |      |
        //    d ---- e ---- g ---- i
        //
        let graph = new iD.coreGraph([
            new iD.osmNode({id: 'a', loc: [ 0,  0]}),
            new iD.osmNode({id: 'b', loc: [ 1,  2]}),
            new iD.osmNode({id: 'c', loc: [-2,  2]}),
            new iD.osmNode({id: 'd', loc: [-2, -2]}),
            new iD.osmNode({id: 'e', loc: [ 1, -2]}),
            new iD.osmNode({id: 'f', loc: [ 3,  2]}),
            new iD.osmNode({id: 'g', loc: [ 3, -2]}),
            new iD.osmNode({id: 'h', loc: [ 5,  2]}),
            new iD.osmNode({id: 'i', loc: [ 5, -2]}),
            new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd', 'e', 'a']}),
            new iD.osmWay({id: '=', nodes: nodes1}),
            new iD.osmWay({id: '#', nodes: nodes2})
        ]);

        graph = iD.actionCircularize('-', projection)(graph);

        const circle = graph.entity('-');
        for (const id of ['=', '#']) {
            const way = graph.entity(id);
            const shared = way.nodes.slice(1).filter(n => circle.contains(n));
            expect(shared.length).toBeGreaterThan(4);
            // the shared section must follow exactly the same segments in both ways
            const mismatches = way.nodes
                .slice(1)
                .map((n, i) => [way.nodes[i], n])
                .filter(([n1, n2]) => circle.contains(n1) && circle.contains(n2))
                .filter(([n1, n2]) => !circle.areAdjacent(n1, n2));
            expect(mismatches).toEqual([]);
        }
    });

    it('circularizes extremely concave ways with a key node on the wrong side of the centroid', function () {
        //    c ------------ b -- f
        //    |       ___---      |
        //    |  a ===            |
        //    |       ---___      |
        //    d ------------ e -- g
        //
        //  a-b-c-d-e-a is extremely concave and 'a' is to the left of centoid..
        //
        var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [ 0,  0]}),
                new iD.osmNode({id: 'b', loc: [10,  2]}),
                new iD.osmNode({id: 'c', loc: [-2,  2]}),
                new iD.osmNode({id: 'd', loc: [-2, -2]}),
                new iD.osmNode({id: 'e', loc: [10, -2]}),
                new iD.osmNode({id: 'f', loc: [15,  2]}),
                new iD.osmNode({id: 'g', loc: [15, -2]}),
                new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd', 'e', 'a']}),
                new iD.osmWay({id: '=', nodes: ['a', 'b', 'f', 'g', 'e', 'a']})
            ]);

        expect(graph.entity('-').isConvex(graph)).toBe(false);

        graph = iD.actionCircularize('-', projection)(graph);

        expect(isCircular('-', graph)).toBeTruthy();
        expect(graph.entity('-').isConvex(graph)).toBe(true);
        expect(graph.entity('-').nodes).toHaveLength(MAX_VERTICES + 1);
    });

    it('circularizes a closed single line way', function () {
        var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [0, 0]}),
                new iD.osmNode({id: 'b', loc: [0, 2]}),
                new iD.osmNode({id: 'c', loc: [2, 0]}),
                new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'a']})
            ]);

        expect(area('-', graph)).toEqual(2);

        graph = iD.actionCircularize('-', projection)(graph);

        expect(isCircular('-', graph)).toBeTruthy();
    });

    it('not disable circularize when its not circular', function(){
        var graph = new iD.coreGraph([
            new iD.osmNode({id: 'a', loc: [0, 0]}),
            new iD.osmNode({id: 'b', loc: [2, 0]}),
            new iD.osmNode({id: 'c', loc: [2, 2]}),
            new iD.osmNode({id: 'd', loc: [0, 2]}),
            new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd', 'a']})
        ]);
        var result = iD.actionCircularize('-', projection).disabled(graph);
        expect(result).toBe(false);

    });

    it('disable circularize twice', function(){
        var graph = new iD.coreGraph([
            new iD.osmNode({id: 'a', loc: [0, 0]}),
            new iD.osmNode({id: 'b', loc: [2, 0]}),
            new iD.osmNode({id: 'c', loc: [2, 2]}),
            new iD.osmNode({id: 'd', loc: [0, 2]}),
            new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd', 'a']})
        ]);
        graph = iD.actionCircularize('-', projection)(graph);
        var result = iD.actionCircularize('-', projection).disabled(graph);
        expect(result).toEqual('already_circular');

    });

    it.each([
        { shape: 0.04, expected: false },
        { shape: 0.005, expected: 'already_circular' }
    ])('enable/disable circularize for a slightly oval shape', function ({ shape, expected }) {
        // 36-point ellipse, x% wider and x% shorter than a circle
        var nodes = [];
        var ids = [];
        for (var i = 0; i < 36; i++) {
            var angle = 2 * Math.PI * i / 36;
            nodes.push(new iD.osmNode({
                id: 'n' + i,
                loc: [
                    (1 + shape) * Math.cos(angle),
                    (1 - shape) * Math.sin(angle)
                ]
            }));
            ids.push('n' + i);
        }
        ids.push('n0');
        var graph = new iD.coreGraph(nodes.concat([new iD.osmWay({ id: '-', nodes: ids })]));
        var result = iD.actionCircularize('-', projection).disabled(graph);
        expect(result).toBe(expected);
    });


    describe('transitions', function () {
        it('is transitionable', function() {
            expect(iD.actionCircularize().transitionable).toBe(true);
        });

        it('circularize at t = 0', function() {
            var graph = new iD.coreGraph([
                    new iD.osmNode({id: 'a', loc: [0, 0]}),
                    new iD.osmNode({id: 'b', loc: [2, 0]}),
                    new iD.osmNode({id: 'c', loc: [2, 2]}),
                    new iD.osmNode({id: 'd', loc: [0, 2]}),
                    new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd', 'a']})
                ]);
            graph = iD.actionCircularize('-', projection)(graph, 0);
            expect(isCircular('-', graph)).toBeFalsy();
            expect(graph.entity('-').nodes).toHaveLength(MAX_VERTICES + 1);
            expect(area('-', graph)).toBeCloseTo(-4, 2);
        });

        it('circularize at t = 0.5', function() {
            var graph = new iD.coreGraph([
                    new iD.osmNode({id: 'a', loc: [0, 0]}),
                    new iD.osmNode({id: 'b', loc: [2, 0]}),
                    new iD.osmNode({id: 'c', loc: [2, 2]}),
                    new iD.osmNode({id: 'd', loc: [0, 2]}),
                    new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd', 'a']})
                ]);
            graph = iD.actionCircularize('-', projection)(graph, 0.5);
            expect(isCircular('-', graph)).toBeFalsy();
            expect(graph.entity('-').nodes).toHaveLength(MAX_VERTICES + 1);
            expect(area('-', graph)).toBeCloseTo(-4.74, 2);
        });

        it('circularize at t = 1', function() {
            var graph = new iD.coreGraph([
                    new iD.osmNode({id: 'a', loc: [0, 0]}),
                    new iD.osmNode({id: 'b', loc: [2, 0]}),
                    new iD.osmNode({id: 'c', loc: [2, 2]}),
                    new iD.osmNode({id: 'd', loc: [0, 2]}),
                    new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd', 'a']})
                ]);
            graph = iD.actionCircularize('-', projection)(graph, 1);
            expect(isCircular('-', graph)).toBeTruthy();
            expect(graph.entity('-').nodes).toHaveLength(MAX_VERTICES + 1);
            expect(area('-', graph)).toBeCloseTo(-6.24, 2);
        });
    });

});
