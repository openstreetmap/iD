describe('iD.actionMergePolygon', function () {

    function node(id, x, y) {
        e.push(new iD.osmNode({ id: id, loc: [x, y] }));
    }

    function way(id, nodes) {
        e.push(new iD.osmWay({ id: id, nodes: nodes.map(function(n) { return 'n' + n; }) }));
    }

    var e = [];

    node('n0', 0, 0);
    node('n1', 5, 0);
    node('n2', 5, 5);
    node('n3', 0, 5);

    node('n4', 1, 1);
    node('n5', 4, 1);
    node('n6', 4, 4);
    node('n7', 1, 4);

    node('n8', 2, 2);
    node('n9', 3, 2);
    node('n10', 3, 3);
    node('n11', 2, 3);

    node('n13', 8, 8);
    node('n14', 8, 9);
    node('n15', 9, 9);

    way('w0', [0, 1, 2, 3, 0]);
    way('w1', [4, 5, 6, 7, 4]);
    way('w2', [8, 9, 10, 11, 8]);

    way('w3', [4, 5, 6]);
    way('w4', [6, 7, 4]);

    way('w5', [13, 14, 15, 13]);

    var graph;

    beforeEach(function() {
        graph = new iD.coreGraph(e);
    });

    function find(relation, id) {
        return relation.members.find(function (m) { return m.id === id; });
    }

    it('creates a multipolygon from two closed ways', function() {
        graph = iD.actionMergePolygon(['w0', 'w1'], 'r')(graph);
        var r = graph.entity('r');
        expect(!!r).toEqual(true);
        expect(r.geometry(graph)).toEqual('area');
        expect(r.isMultipolygon()).toEqual(true);
        expect(r.members.length).toEqual(2);
        expect(find(r, 'w0').role).toEqual('outer');
        expect(find(r, 'w0').type).toEqual('way');
        expect(find(r, 'w1').role).toEqual('inner');
        expect(find(r, 'w1').type).toEqual('way');
    });

    it('creates a multipolygon from a closed way and a multipolygon relation', function() {
        graph = iD.actionMergePolygon(['w0', 'w1'], 'r')(graph);
        graph = iD.actionMergePolygon(['r', 'w2'])(graph);
        var r = graph.entity('r');
        expect(r.members.length).toEqual(3);
    });

    it('creates a multipolygon from two multipolygon relations and keeps the oldest alive', function() {
        graph = iD.actionMergePolygon(['w0', 'w1'], 'r2')(graph);
        graph = iD.actionMergePolygon(['w2', 'w5'], 'r1')(graph);
        graph = iD.actionMergePolygon(['r2', 'r1'])(graph);

        // Delete other relation
        expect(graph.hasEntity('r2')).toEqual(undefined);

        var r = graph.entity('r1');
        expect(find(r, 'w0').role).toEqual('outer');
        expect(find(r, 'w1').role).toEqual('inner');
        expect(find(r, 'w2').role).toEqual('outer');
        expect(find(r, 'w5').role).toEqual('outer');
    });

    it('merges multipolygon tags', function() {
        var graph = new iD.coreGraph([
            new iD.osmRelation({id: 'r1', tags: {type: 'multipolygon', a: 'a'}}),
            new iD.osmRelation({id: 'r2', tags: {type: 'multipolygon', b: 'b'}})
        ]);

        graph = iD.actionMergePolygon(['r1', 'r2'])(graph);

        expect(graph.entity('r1').tags.a).toEqual('a');
        expect(graph.entity('r1').tags.b).toEqual('b');
    });

    it('merges tags from closed outer ways', function() {
        graph = graph.replace(graph.entity('w0').update({ tags: { 'building': 'yes' }}));
        graph = iD.actionMergePolygon(['w0', 'w5'], 'r')(graph);
        expect(graph.entity('w0').tags.building).toEqual(undefined);
        expect(graph.entity('r').tags.building).toEqual('yes');
    });

    it('merges no tags from unclosed outer ways', function() {
        graph = graph.replace(graph.entity('w3').update({ tags: { 'natural': 'water' }}));

        var r1 = new iD.osmRelation({id: 'r1', tags: {type: 'multipolygon'}});
        var r2 = new iD.osmRelation({id: 'r2', tags: {type: 'multipolygon'},
            members: [
                { type: 'way', role: 'outer', id: 'w3' },
                { type: 'way', role: 'outer', id: 'w4' }
            ]});

        graph = graph.replace(r1).replace(r2);
        graph = iD.actionMergePolygon(['r1', 'r2'])(graph);
        expect(graph.entity('w3').tags.natural).toEqual('water');
        expect(graph.entity('r1').tags.natural).toEqual(undefined);
    });

    it('merges no tags from inner ways', function() {
        graph = graph.replace(graph.entity('w1').update({ tags: { 'natural': 'water' }}));
        graph = iD.actionMergePolygon(['w0', 'w1'], 'r')(graph);
        expect(graph.entity('w1').tags.natural).toEqual('water');
        expect(graph.entity('r').tags.natural).toEqual(undefined);
    });

    it('doesn\'t copy area tags from ways', function() {
        graph = graph.replace(graph.entity('w0').update({ tags: { 'area': 'yes' }}));
        graph = iD.actionMergePolygon(['w0', 'w1'], 'r')(graph);
        var r = graph.entity('r');
        expect(r.tags.area).toEqual(undefined);
    });

    it('creates a multipolygon with two disjunct outer rings', function() {
        graph = iD.actionMergePolygon(['w0', 'w5'], 'r')(graph);
        var r = graph.entity('r');
        expect(find(r, 'w0').role).toEqual('outer');
        expect(find(r, 'w5').role).toEqual('outer');
    });

    it('creates a multipolygon with an island in a hole', function() {
        graph = iD.actionMergePolygon(['w0', 'w1'], 'r')(graph);
        graph = iD.actionMergePolygon(['r', 'w2'])(graph);
        var r = graph.entity('r');
        expect(find(r, 'w0').role).toEqual('outer');
        expect(find(r, 'w1').role).toEqual('inner');
        expect(find(r, 'w2').role).toEqual('outer');
    });

    it('extends a multipolygon with multi-way rings', function() {
        var r = new iD.osmRelation({ id: 'r', tags: { type: 'multipolygon' }, members: [
            { type: 'way', role: 'outer', id: 'w0' },
            { type: 'way', role: 'inner', id: 'w3' },
            { type: 'way', role: 'inner', id: 'w4' }
        ]});
        graph = graph.replace(r);
        graph = iD.actionMergePolygon(['r', 'w2'])(graph);
        r = graph.entity('r');
        expect(find(r, 'w0').role).toEqual('outer');
        expect(find(r, 'w2').role).toEqual('outer');
        expect(find(r, 'w3').role).toEqual('inner');
        expect(find(r, 'w4').role).toEqual('inner');
    });

    it('preserves coastline tag on the outer ways when creating a multipolygon', function() {
        graph = graph.replace(graph.entity('w0').update({ tags: { 'natural': 'coastline', 'leisure': 'nature_reserve' }}));
        graph = iD.actionMergePolygon(['w0', 'w1'], 'r')(graph);

        //coastline should stay on the way
        expect(graph.entity('w0').tags).toEqual({ natural: 'coastline' });

        //other tags should move to the relation
        var r = graph.entity('r');
        expect(r.tags).toEqual({ type: 'multipolygon', leisure: 'nature_reserve' });
    });

    describe('#disabled', function() {
        it('disables merging closed ways that share an edge', function() {
            var a = new iD.osmNode({ id: 'a', loc: [0, 0] });
            var b = new iD.osmNode({ id: 'b', loc: [1, 0] });
            var c = new iD.osmNode({ id: 'c', loc: [1, 1] });
            var d = new iD.osmNode({ id: 'd', loc: [0, 1] });
            var p = new iD.osmNode({ id: 'p', loc: [2, 0] });
            var f = new iD.osmNode({ id: 'f', loc: [2, 1] });
            var left = new iD.osmWay({ id: 'left', nodes: ['a', 'b', 'c', 'd', 'a'] });
            var rightSameOrder = new iD.osmWay({ id: 'rightSameOrder', nodes: ['b', 'c', 'f', 'p', 'b'] });
            var rightOppositeOrder = new iD.osmWay({ id: 'rightOppositeOrder', nodes: ['b', 'p', 'f', 'c', 'b'] });
            var g = new iD.coreGraph([a, b, c, d, p, f, left, rightSameOrder, rightOppositeOrder]);

            expect(iD.actionMergePolygon(['left', 'rightSameOrder']).disabled(g)).toEqual('not_eligible');
            expect(iD.actionMergePolygon(['left', 'rightOppositeOrder']).disabled(g)).toEqual('not_eligible');
        });

        it('disables merging a closed way that shares an edge with a multipolygon member', function() {
            var a = new iD.osmNode({ id: 'a', loc: [0, 0] });
            var b = new iD.osmNode({ id: 'b', loc: [1, 0] });
            var c = new iD.osmNode({ id: 'c', loc: [1, 1] });
            var d = new iD.osmNode({ id: 'd', loc: [0, 1] });
            var p = new iD.osmNode({ id: 'p', loc: [2, 0] });
            var f = new iD.osmNode({ id: 'f', loc: [2, 1] });
            var outer = new iD.osmWay({ id: 'outer', nodes: ['a', 'b', 'c', 'd', 'a'] });
            var adjacent = new iD.osmWay({ id: 'adjacent', nodes: ['b', 'p', 'f', 'c', 'b'] });
            var rel = new iD.osmRelation({ id: 'rel', tags: { type: 'multipolygon' }, members: [{ type: 'way', role: 'outer', id: 'outer' }] });
            var g = new iD.coreGraph([a, b, c, d, p, f, outer, adjacent, rel]);

            expect(iD.actionMergePolygon(['rel', 'adjacent']).disabled(g)).toEqual('not_eligible');
        });

        it('allows merging closed ways that touch only at a single vertex', function() {
            var a = new iD.osmNode({ id: 'a', loc: [0, 0] });
            var b = new iD.osmNode({ id: 'b', loc: [1, 0] });
            var c = new iD.osmNode({ id: 'c', loc: [1, 1] });
            var d = new iD.osmNode({ id: 'd', loc: [0, 1] });
            var p = new iD.osmNode({ id: 'p', loc: [2, 1] });
            var f = new iD.osmNode({ id: 'f', loc: [2, 2] });
            var q = new iD.osmNode({ id: 'q', loc: [1, 2] });
            var wA = new iD.osmWay({ id: 'wA', nodes: ['a', 'b', 'c', 'd', 'a'] });
            var wB = new iD.osmWay({ id: 'wB', nodes: ['c', 'p', 'f', 'q', 'c'] });
            var g = new iD.coreGraph([a, b, c, d, p, f, q, wA, wB]);

            expect(iD.actionMergePolygon(['wA', 'wB']).disabled(g)).toBeFalsy();
        });

        it('allows merging disjoint and nested polygons', function() {
            expect(iD.actionMergePolygon(['w0', 'w5']).disabled(graph)).toBeFalsy();
            expect(iD.actionMergePolygon(['w0', 'w1']).disabled(graph)).toBeFalsy();
        });
    });
});
