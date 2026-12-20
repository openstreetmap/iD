import { geoMercator as d3_geoMercator } from 'd3-geo';

describe('iD.actionOrthogonalize', function () {
    var projection = function (l) { return l; };
    projection.invert = projection;

    describe('closed paths', function () {
        it('orthogonalizes a perfect quad', function () {
            //    d --- c
            //    |     |
            //    a --- b
            var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [0, 0]}),
                new iD.osmNode({id: 'b', loc: [2, 0]}),
                new iD.osmNode({id: 'c', loc: [2, 2]}),
                new iD.osmNode({id: 'd', loc: [0, 2]}),
                new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd', 'a']})
            ]);

            graph = iD.actionOrthogonalize('-', projection)(graph);
            expect(graph.entity('-').nodes).toHaveLength(5);
        });

        it('orthogonalizes a quad', function () {
            //    d --- c
            //    |     |
            //    a ---  b
            var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [0, 0]}),
                new iD.osmNode({id: 'b', loc: [2.1, 0]}),
                new iD.osmNode({id: 'c', loc: [2, 2]}),
                new iD.osmNode({id: 'd', loc: [0, 2]}),
                new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd', 'a']})
            ]);

            graph = iD.actionOrthogonalize('-', projection)(graph);
            expect(graph.entity('-').nodes).toHaveLength(5);
        });

        it('orthogonalizes a triangle', function () {
            //    a
            //    | \
            //    |   \
            //     b - c
            var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [0, 3]}),
                new iD.osmNode({id: 'b', loc: [0.1, 0]}),
                new iD.osmNode({id: 'c', loc: [3, 0]}),
                new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'a']})
            ]);

            graph = iD.actionOrthogonalize('-', projection)(graph);
            expect(graph.entity('-').nodes).toHaveLength(4);
        });

        it('deletes empty redundant nodes', function() {
            //    e - d - c
            //    |       |
            //    a ----- b
            var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [0, 0]}),
                new iD.osmNode({id: 'b', loc: [2, 0]}),
                new iD.osmNode({id: 'c', loc: [2, 2]}),
                new iD.osmNode({id: 'd', loc: [1, 2]}),
                new iD.osmNode({id: 'e', loc: [0, 2]}),
                new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd', 'e', 'a']})
            ]);

            graph = iD.actionOrthogonalize('-', projection)(graph);
            expect(graph.hasEntity('d')).to.eq(undefined);
        });

        it('preserves non empty redundant nodes', function() {
            //    e - d - c
            //    |       |
            //    a ----- b
            var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [0, 0]}),
                new iD.osmNode({id: 'b', loc: [2, 0]}),
                new iD.osmNode({id: 'c', loc: [2, 2]}),
                new iD.osmNode({id: 'd', loc: [1, 2], tags: {foo: 'bar'}}),
                new iD.osmNode({id: 'e', loc: [0, 2]}),
                new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd', 'e', 'a']})
            ]);

            graph = iD.actionOrthogonalize('-', projection)(graph);
            expect(graph.entity('-').nodes).toHaveLength(6);
            expect(graph.hasEntity('d')).to.not.eq(undefined);
        });

        it('only moves nodes which are near right or near straight', function() {
            //    f - e
            //    |    \
            //    |     d - c
            //    |         |
            //    a -------- b
            var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [0, 0]}),
                new iD.osmNode({id: 'b', loc: [3.1, 0]}),
                new iD.osmNode({id: 'c', loc: [3, 1]}),
                new iD.osmNode({id: 'd', loc: [2, 1]}),
                new iD.osmNode({id: 'e', loc: [1, 2]}),
                new iD.osmNode({id: 'f', loc: [0, 2]}),
                new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd', 'e', 'f', 'a']})
            ]);

            var diff = iD.coreDifference(graph, iD.actionOrthogonalize('-', projection)(graph));
            expect(Object.keys(diff.changes()).sort()).toEqual(['a', 'b', 'c', 'f']);
        });

        it('does not move or remove self-intersecting nodes', function() {
            //   f -- g
            //   |    |
            //   e --- d - c
            //        |    |
            //        a -- b
            var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [ 0, -1]}),
                new iD.osmNode({id: 'b', loc: [ 1, -1]}),
                new iD.osmNode({id: 'c', loc: [ 0,  1]}),
                new iD.osmNode({id: 'd', loc: [ 0.1,  0]}),
                new iD.osmNode({id: 'e', loc: [-1,  0]}),
                new iD.osmNode({id: 'f', loc: [-1,  1]}),
                new iD.osmNode({id: 'g', loc: [ 0,  1]}),
                new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'd', 'a']})
            ]);

            var diff = iD.coreDifference(graph, iD.actionOrthogonalize('-', projection)(graph));
            expect(diff.changes().d).toBeUndefined();
            expect(graph.hasEntity('d')).toBeTruthy();
        });

        it('preserves the shape of skinny quads', function () {
            var projection = d3_geoMercator();
            var tests = [[
                [-77.0339864831478, 38.8616391227204],
                [-77.0209775298677, 38.8613609264884],
                [-77.0210405781065, 38.8607390721519],
                [-77.0339024188294, 38.8610663645859]
            ], [
                [-89.4706683, 40.6261177],
                [-89.4706664, 40.6260574],
                [-89.4693973, 40.6260830],
                [-89.4694012, 40.6261355]
            ]];

            for (var i = 0; i < tests.length; i++) {
                var graph = new iD.coreGraph([
                    new iD.osmNode({id: 'a', loc: tests[i][0]}),
                    new iD.osmNode({id: 'b', loc: tests[i][1]}),
                    new iD.osmNode({id: 'c', loc: tests[i][2]}),
                    new iD.osmNode({id: 'd', loc: tests[i][3]}),
                    new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd', 'a']})
                ]);
                var initialWidth = iD.geoSphericalDistance(graph.entity('a').loc, graph.entity('b').loc);
                graph = iD.actionOrthogonalize('-', projection)(graph);
                var finalWidth = iD.geoSphericalDistance(graph.entity('a').loc, graph.entity('b').loc);
                expect(finalWidth / initialWidth).within(0.90, 1.10);
            }
        });

        it('preserves a way\'s duplicate vertices', function () {
            // #9155
            let graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [0, 0]}),
                new iD.osmNode({id: 'b', loc: [2.1, 0]}),
                new iD.osmNode({id: 'c', loc: [2.1, 0]}),
                new iD.osmNode({id: 'd', loc: [2, 2]}),
                new iD.osmNode({id: 'e', loc: [0, 2]}),
                new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd', 'e', 'a']})
            ]);

            graph = iD.actionOrthogonalize('-', projection)(graph);
            expect(graph.entity('-').nodes.length).toEqual(6);
        });

        it('does not delete a very circular closed way (#10641)', function () {
            const count = 30;
            const entities = [];
            const nodeIds = [];
            for (let i = 0; i < count; i++) {
                const angle = (2 * Math.PI * i) / count;
                const id = 'n' + i;
                nodeIds.push(id);
                entities.push(new iD.osmNode({ id: id, loc: [Math.cos(angle), Math.sin(angle)] }));
            }
            nodeIds.push('n0');
            entities.push(new iD.osmWay({ id: '-', nodes: nodeIds }));

            const origGraph = new iD.coreGraph(entities);
            const resultGraph = iD.actionOrthogonalize('-', projection)(origGraph);
            expect(resultGraph.hasEntity('-')).toBeDefined();
            expect(resultGraph.entity('-').nodes).toEqual(nodeIds);
        });

        it('does not delete a very spiky closed way (#10641)', function () {
            const origGraph = new iD.coreGraph([
                new iD.osmNode({ id: 'a', loc: [0, 0] }),
                new iD.osmNode({ id: 'b', loc: [10, 0.2] }),
                new iD.osmNode({ id: 'c', loc: [20, 0] }),
                new iD.osmNode({ id: 'd', loc: [10, -0.2] }),
                new iD.osmWay({ id: '-', nodes: ['a', 'b', 'c', 'd', 'a'] })
            ]);

            const resultGraph = iD.actionOrthogonalize('-', projection)(origGraph);
            expect(resultGraph.hasEntity('-')).toBeDefined();
            expect(resultGraph.entity('-').nodes).toEqual(['a', 'b', 'c', 'd', 'a']);
        });
    });


    describe('open paths', function () {
        it('orthogonalizes a perfect quad path', function () {
            //    d --- c
            //          |
            //    a --- b
            var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [0, 0]}),
                new iD.osmNode({id: 'b', loc: [2, 0]}),
                new iD.osmNode({id: 'c', loc: [2, 2]}),
                new iD.osmNode({id: 'd', loc: [0, 2]}),
                new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd']})
            ]);

            graph = iD.actionOrthogonalize('-', projection)(graph);
            expect(graph.entity('-').nodes).toHaveLength(4);
        });

        it('orthogonalizes a quad path', function () {
            //    d --- c
            //          |
            //    a ---  b
            var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [0, 0]}),
                new iD.osmNode({id: 'b', loc: [2.1, 0]}),
                new iD.osmNode({id: 'c', loc: [2, 2]}),
                new iD.osmNode({id: 'd', loc: [0, 2]}),
                new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd']})
            ]);

            graph = iD.actionOrthogonalize('-', projection)(graph);
            expect(graph.entity('-').nodes).toHaveLength(4);
        });

        it('orthogonalizes a 3-point path', function () {
            //    a
            //    |
            //    |
            //     b - c
            var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [0, 3]}),
                new iD.osmNode({id: 'b', loc: [0.1, 0]}),
                new iD.osmNode({id: 'c', loc: [3, 0]}),
                new iD.osmWay({id: '-', nodes: ['a', 'b', 'c']})
            ]);

            graph = iD.actionOrthogonalize('-', projection)(graph);
            expect(graph.entity('-').nodes).toHaveLength(3);
        });

        it('deletes empty redundant nodes', function() {
            //    e - d - c
            //            |
            //    a ----- b
            var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [0, 0]}),
                new iD.osmNode({id: 'b', loc: [2, 0]}),
                new iD.osmNode({id: 'c', loc: [2, 2]}),
                new iD.osmNode({id: 'd', loc: [1, 2]}),
                new iD.osmNode({id: 'e', loc: [0, 2]}),
                new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd', 'e']})
            ]);

            graph = iD.actionOrthogonalize('-', projection)(graph);
            expect(graph.hasEntity('d')).toBeUndefined();
        });

        it('preserves non empty redundant nodes', function() {
            //    e - d - c
            //            |
            //    a ----- b
            var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [0, 0]}),
                new iD.osmNode({id: 'b', loc: [2, 0]}),
                new iD.osmNode({id: 'c', loc: [2, 2]}),
                new iD.osmNode({id: 'd', loc: [1, 2], tags: {foo: 'bar'}}),
                new iD.osmNode({id: 'e', loc: [0, 2]}),
                new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd', 'e']})
            ]);

            graph = iD.actionOrthogonalize('-', projection)(graph);
            expect(graph.entity('-').nodes).toHaveLength(5);
            expect(graph.hasEntity('d')).toBeTruthy();
        });

        it('only moves non-endpoint nodes which are near right or near straight', function() {
            //    f - e
            //         \
            //          d - c
            //              |
            //    a -------- b
            var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [0, 0]}),
                new iD.osmNode({id: 'b', loc: [3.1, 0]}),
                new iD.osmNode({id: 'c', loc: [3, 1]}),
                new iD.osmNode({id: 'd', loc: [2, 1]}),
                new iD.osmNode({id: 'e', loc: [1, 2]}),
                new iD.osmNode({id: 'f', loc: [0, 2]}),
                new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd', 'e', 'f']})
            ]);

            var diff = iD.coreDifference(graph, iD.actionOrthogonalize('-', projection)(graph));
            expect(Object.keys(diff.changes()).sort()).toEqual(['b', 'c']);
        });

        it('does not move or remove self-intersecting nodes', function() {
            //   f -- g
            //   |    |
            //   e --- d - c
            var graph = new iD.coreGraph([
                new iD.osmNode({id: 'c', loc: [ 0,  1]}),
                new iD.osmNode({id: 'd', loc: [ 0.1,  0]}),
                new iD.osmNode({id: 'e', loc: [-1,  0]}),
                new iD.osmNode({id: 'f', loc: [-1,  1]}),
                new iD.osmNode({id: 'g', loc: [ 0,  1]}),
                new iD.osmWay({id: '-', nodes: ['c', 'd', 'e', 'f', 'g', 'd']})
            ]);

            var diff = iD.coreDifference(graph, iD.actionOrthogonalize('-', projection)(graph));
            expect(diff.changes().d).toBeUndefined();
            expect(graph.hasEntity('d')).toBeTruthy();
        });
    });


    describe('vertices', function () {
        it('orthogonalizes a single vertex in a quad', function () {
            //    d --- c
            //    |     |
            //    a ---  b
            var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [0, 0]}),
                new iD.osmNode({id: 'b', loc: [2.1, 0]}),
                new iD.osmNode({id: 'c', loc: [2, 2]}),
                new iD.osmNode({id: 'd', loc: [0, 2]}),
                new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd', 'a']})
            ]);

            var diff = iD.coreDifference(graph, iD.actionOrthogonalize('-', projection, 'b')(graph));
            expect(diff.changes().a).toBeUndefined();
            expect(diff.changes().b).toBeDefined();
            expect(diff.changes().c).toBeUndefined();
            expect(diff.changes().d).toBeUndefined();
        });

        it('orthogonalizes a single vertex in a triangle', function () {
            //    a
            //    | \
            //    |   \
            //     b - c
            var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [0, 3]}),
                new iD.osmNode({id: 'b', loc: [0.1, 0]}),
                new iD.osmNode({id: 'c', loc: [3, 0]}),
                new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'a']})
            ]);

            var diff = iD.coreDifference(graph, iD.actionOrthogonalize('-', projection, 'b')(graph));
            expect(diff.changes().a).toBeUndefined();
            expect(diff.changes().b).toBeDefined();
            expect(diff.changes().c).toBeUndefined();
        });

        it('orthogonalizes a single vertex in a quad path', function () {
            //    d --- c
            //          |
            //    a ---  b
            var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [0, 0]}),
                new iD.osmNode({id: 'b', loc: [2.1, 0]}),
                new iD.osmNode({id: 'c', loc: [2, 2]}),
                new iD.osmNode({id: 'd', loc: [0, 2]}),
                new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd']})
            ]);

            var diff = iD.coreDifference(graph, iD.actionOrthogonalize('-', projection, 'b')(graph));
            expect(diff.changes().a).toBeUndefined();
            expect(diff.changes().b).toBeDefined();
            expect(diff.changes().c).toBeUndefined();
            expect(diff.changes().d).toBeUndefined();
        });

        it('orthogonalizes a single vertex in a 3-point path', function () {
            //    a
            //    |
            //    |
            //     b - c
            var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [0, 3]}),
                new iD.osmNode({id: 'b', loc: [0.1, 0]}),
                new iD.osmNode({id: 'c', loc: [3, 0]}),
                new iD.osmWay({id: '-', nodes: ['a', 'b', 'c']})
            ]);

            var diff = iD.coreDifference(graph, iD.actionOrthogonalize('-', projection, 'b')(graph));
            expect(diff.changes().a).toBeUndefined();
            expect(diff.changes().b).toBeDefined();
            expect(diff.changes().c).toBeUndefined();
        });
    });


    describe('#disabled', function () {

        describe('closed paths', function () {

            it('returns "square_enough" for a perfect quad', function () {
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

                var result = iD.actionOrthogonalize('-', projection).disabled(graph);
                expect(result).toEqual('square_enough');
            });

            it('returns false for unsquared quad', function () {
                //    d --- c
                //    |     |
                //    a ---- b
                var graph = new iD.coreGraph([
                    new iD.osmNode({id: 'a', loc: [0, 0]}),
                    new iD.osmNode({id: 'b', loc: [2.1, 0]}),
                    new iD.osmNode({id: 'c', loc: [2, 2]}),
                    new iD.osmNode({id: 'd', loc: [0, 2]}),
                    new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd', 'a']})
                ]);

                var result = iD.actionOrthogonalize('-', projection).disabled(graph);
                expect(result).toBe(false);
            });

            it('returns false for unsquared triangle', function () {
                //    a
                //    | \
                //    |   \
                //     b - c
                var graph = new iD.coreGraph([
                    new iD.osmNode({id: 'a', loc: [0, 3]}),
                    new iD.osmNode({id: 'b', loc: [0.1, 0]}),
                    new iD.osmNode({id: 'c', loc: [3, 0]}),
                    new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'a']})
                ]);

                var result = iD.actionOrthogonalize('-', projection).disabled(graph);
                expect(result).toBe(false);
            });

            it('returns false for perfectly square shape with redundant nodes', function () {
                //    e - d - c
                //    |       |
                //    a ----- b
                var graph = new iD.coreGraph([
                    new iD.osmNode({id: 'a', loc: [0, 0]}),
                    new iD.osmNode({id: 'b', loc: [2, 0]}),
                    new iD.osmNode({id: 'c', loc: [2, 2]}),
                    new iD.osmNode({id: 'd', loc: [1, 2]}),
                    new iD.osmNode({id: 'e', loc: [0, 2]}),
                    new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd', 'e', 'a']})
                ]);

                var result = iD.actionOrthogonalize('-', projection).disabled(graph);
                expect(result).toBe(false);
            });

            it('returns "not_squarish" for shape that can not be squared', function () {
                //      e -- d
                //     /      \
                //    f        c
                //     \      /
                //      a -- b
                var graph = new iD.coreGraph([
                    new iD.osmNode({id: 'a', loc: [1, 0]}),
                    new iD.osmNode({id: 'b', loc: [3, 0]}),
                    new iD.osmNode({id: 'c', loc: [4, 2]}),
                    new iD.osmNode({id: 'd', loc: [3, 4]}),
                    new iD.osmNode({id: 'e', loc: [1, 4]}),
                    new iD.osmNode({id: 'f', loc: [0, 2]}),
                    new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd', 'e', 'f', 'a']})
                ]);

                var result = iD.actionOrthogonalize('-', projection).disabled(graph);
                expect(result).toEqual('not_squarish');
            });

            it('returns false for non-square self-intersecting shapes', function() {
                //   f -- g
                //   |    |
                //   e --- d - c
                //        |    |
                //        a -- b
                var graph = new iD.coreGraph([
                    new iD.osmNode({id: 'a', loc: [ 0, -1]}),
                    new iD.osmNode({id: 'b', loc: [ 1, -1]}),
                    new iD.osmNode({id: 'c', loc: [ 0,  1]}),
                    new iD.osmNode({id: 'd', loc: [ 0.1,  0]}),
                    new iD.osmNode({id: 'e', loc: [-1,  0]}),
                    new iD.osmNode({id: 'f', loc: [-1,  1]}),
                    new iD.osmNode({id: 'g', loc: [ 0,  1]}),
                    new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'd', 'a']})
                ]);

                var result = iD.actionOrthogonalize('-', projection).disabled(graph);
                expect(result).toBe(false);
            });

            it('returns "not_squarish" for a very circular closed way (#10641)', function () {
                const count = 30;
                const entities = [];
                const nodeIds = [];
                for (let i = 0; i < count; i++) {
                    const angle = (2 * Math.PI * i) / count;
                    const id = 'n' + i;
                    nodeIds.push(id);
                    entities.push(new iD.osmNode({ id: id, loc: [Math.cos(angle), Math.sin(angle)] }));
                }
                nodeIds.push('n0');
                entities.push(new iD.osmWay({ id: '-', nodes: nodeIds }));

                const graph = new iD.coreGraph(entities);
                const result = iD.actionOrthogonalize('-', projection).disabled(graph);
                expect(result).toEqual('not_squarish');
            });

            it('returns "not_squarish" for a very spiky closed way (#10641)', function () {
                const graph = new iD.coreGraph([
                    new iD.osmNode({ id: 'a', loc: [0, 0] }),
                    new iD.osmNode({ id: 'b', loc: [10, 0.2] }),
                    new iD.osmNode({ id: 'c', loc: [20, 0] }),
                    new iD.osmNode({ id: 'd', loc: [10, -0.2] }),
                    new iD.osmWay({ id: '-', nodes: ['a', 'b', 'c', 'd', 'a'] })
                ]);

                const result = iD.actionOrthogonalize('-', projection).disabled(graph);
                expect(result).toEqual('not_squarish');
            });

        });


        describe('open paths', function () {

            it('returns "square_enough" for a perfect quad', function () {
                //    d ---- c
                //           |
                //    a ---- b
                var graph = new iD.coreGraph([
                    new iD.osmNode({id: 'a', loc: [0, 0]}),
                    new iD.osmNode({id: 'b', loc: [2, 0]}),
                    new iD.osmNode({id: 'c', loc: [2, 2]}),
                    new iD.osmNode({id: 'd', loc: [0, 2]}),
                    new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd']})
                ]);

                var result = iD.actionOrthogonalize('-', projection).disabled(graph);
                expect(result).toEqual('square_enough');
            });

            it('returns false for unsquared quad', function () {
                //    d --- c
                //          |
                //    a ---  b
                var graph = new iD.coreGraph([
                    new iD.osmNode({id: 'a', loc: [0, 0]}),
                    new iD.osmNode({id: 'b', loc: [2.1, 0]}),
                    new iD.osmNode({id: 'c', loc: [2, 2]}),
                    new iD.osmNode({id: 'd', loc: [0, 2]}),
                    new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd']})
                ]);

                var result = iD.actionOrthogonalize('-', projection).disabled(graph);
                expect(result).toBe(false);
            });

            it('returns false for unsquared 3-point path', function () {
                //    a
                //    |
                //    |
                //     b - c
                var graph = new iD.coreGraph([
                    new iD.osmNode({id: 'a', loc: [0, 3]}),
                    new iD.osmNode({id: 'b', loc: [0, 0.1]}),
                    new iD.osmNode({id: 'c', loc: [3, 0]}),
                    new iD.osmWay({id: '-', nodes: ['a', 'b', 'c']})
                ]);

                var result = iD.actionOrthogonalize('-', projection).disabled(graph);
                expect(result).toBe(false);
            });

            it('returns false for perfectly square shape with redundant nodes', function () {
                //    e - d - c
                //            |
                //    a ----- b
                var graph = new iD.coreGraph([
                    new iD.osmNode({id: 'a', loc: [0, 0]}),
                    new iD.osmNode({id: 'b', loc: [2, 0]}),
                    new iD.osmNode({id: 'c', loc: [2, 2]}),
                    new iD.osmNode({id: 'd', loc: [1, 2]}),
                    new iD.osmNode({id: 'e', loc: [0, 2]}),
                    new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd', 'e']})
                ]);

                var result = iD.actionOrthogonalize('-', projection).disabled(graph);
                expect(result).toBe(false);
            });

            it('returns "not_squarish" for path that can not be squared', function () {
                //      e -- d
                //     /      \
                //    f        c
                //            /
                //      a -- b
                var graph = new iD.coreGraph([
                    new iD.osmNode({id: 'a', loc: [1, 0]}),
                    new iD.osmNode({id: 'b', loc: [3, 0]}),
                    new iD.osmNode({id: 'c', loc: [4, 2]}),
                    new iD.osmNode({id: 'd', loc: [3, 4]}),
                    new iD.osmNode({id: 'e', loc: [1, 4]}),
                    new iD.osmNode({id: 'f', loc: [0, 2]}),
                    new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd', 'e', 'f']})
                ]);

                var result = iD.actionOrthogonalize('-', projection).disabled(graph);
                expect(result).toEqual('not_squarish');
            });

            it('returns false for non-square self-intersecting paths', function() {
                //   f -- g
                //   |    |
                //   e --- d - c
                var graph = new iD.coreGraph([
                    new iD.osmNode({id: 'c', loc: [ 0,  1]}),
                    new iD.osmNode({id: 'd', loc: [ 0.1,  0]}),
                    new iD.osmNode({id: 'e', loc: [-1,  0]}),
                    new iD.osmNode({id: 'f', loc: [-1,  1]}),
                    new iD.osmNode({id: 'g', loc: [ 0,  1]}),
                    new iD.osmWay({id: '-', nodes: ['c', 'd', 'e', 'f', 'g', 'd']})
                ]);

                var result = iD.actionOrthogonalize('-', projection).disabled(graph);
                expect(result).toBe(false);
            });
        });

        describe('vertex-only', function () {

            it('returns "square_enough" for a vertex in a perfect quad', function () {
                //    d ---- c
                //           |
                //    a ---- b
                var graph = new iD.coreGraph([
                    new iD.osmNode({id: 'a', loc: [0, 0]}),
                    new iD.osmNode({id: 'b', loc: [2, 0]}),
                    new iD.osmNode({id: 'c', loc: [2, 2]}),
                    new iD.osmNode({id: 'd', loc: [0, 2]}),
                    new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd']})
                ]);

                var result = iD.actionOrthogonalize('-', projection, 'b').disabled(graph);
                expect(result).toEqual('square_enough');
            });

            it('returns false for a vertex in an unsquared quad', function () {
                //    d --- c
                //          |
                //    a ---  b
                var graph = new iD.coreGraph([
                    new iD.osmNode({id: 'a', loc: [0, 0]}),
                    new iD.osmNode({id: 'b', loc: [2.1, 0]}),
                    new iD.osmNode({id: 'c', loc: [2, 2]}),
                    new iD.osmNode({id: 'd', loc: [0, 2]}),
                    new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd']})
                ]);

                var result = iD.actionOrthogonalize('-', projection, 'b').disabled(graph);
                expect(result).toBe(false);
            });

            it('returns false for a vertex in an unsquared 3-point path', function () {
                //    a
                //    |
                //    |
                //     b - c
                var graph = new iD.coreGraph([
                    new iD.osmNode({id: 'a', loc: [0, 3]}),
                    new iD.osmNode({id: 'b', loc: [0, 0.1]}),
                    new iD.osmNode({id: 'c', loc: [3, 0]}),
                    new iD.osmWay({id: '-', nodes: ['a', 'b', 'c']})
                ]);

                var result = iD.actionOrthogonalize('-', projection, 'b').disabled(graph);
                expect(result).toBe(false);
            });

            it('returns "not_squarish" for vertex that can not be squared', function () {
                //      e -- d
                //     /      \
                //    f        c
                //            /
                //      a -- b
                var graph = new iD.coreGraph([
                    new iD.osmNode({id: 'a', loc: [1, 0]}),
                    new iD.osmNode({id: 'b', loc: [3, 0]}),
                    new iD.osmNode({id: 'c', loc: [4, 2]}),
                    new iD.osmNode({id: 'd', loc: [3, 4]}),
                    new iD.osmNode({id: 'e', loc: [1, 4]}),
                    new iD.osmNode({id: 'f', loc: [0, 2]}),
                    new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd', 'e', 'f']})
                ]);

                var result = iD.actionOrthogonalize('-', projection, 'b').disabled(graph);
                expect(result).toEqual('not_squarish');
            });

            it('returns "not_squarish" for a nearly straight vertex on a circle (#10641)', function () {
                const count = 30;
                const entities = [];
                const nodeIds = [];
                for (let i = 0; i < count; i++) {
                    const angle = (2 * Math.PI * i) / count;
                    const id = 'n' + i;
                    nodeIds.push(id);
                    entities.push(new iD.osmNode({ id: id, loc: [Math.cos(angle), Math.sin(angle)] }));
                }
                nodeIds.push('n0');
                entities.push(new iD.osmWay({ id: '-', nodes: nodeIds }));

                const graph = new iD.coreGraph(entities);
                const result = iD.actionOrthogonalize('-', projection, 'n1').disabled(graph);
                expect(result).toEqual('not_squarish');
            });

        });
    });

    describe('transitions', function () {
        it('is transitionable', function() {
            expect(iD.actionOrthogonalize().transitionable).toBe(true);
        });

        //  for all of these:
        //
        //     f ------------ e
        //     |              |
        //     a -- b -- c -- d

        it('orthogonalize at t = 0', function() {
           var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [0, 0]}),
                new iD.osmNode({id: 'b', loc: [1, 0.01], tags: {foo: 'bar'}}),
                new iD.osmNode({id: 'c', loc: [2, -0.01]}),
                new iD.osmNode({id: 'd', loc: [3, 0]}),
                new iD.osmNode({id: 'e', loc: [3, 1]}),
                new iD.osmNode({id: 'f', loc: [0, 1]}),
                new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd', 'e', 'f', 'a']})
            ]);

            graph = iD.actionOrthogonalize('-', projection)(graph, 0);
            expect(graph.entity('-').nodes).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'a']);
            expect(graph.entity('b').loc[0]).toBeCloseTo(1, 6);
            expect(graph.entity('b').loc[1]).toBeCloseTo(0.01, 6);
            expect(graph.entity('c').loc[0]).toBeCloseTo(2, 6);
            expect(graph.entity('c').loc[1]).toBeCloseTo(-0.01, 6);

        });

        it('orthogonalize at t = 0.5', function() {
           var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [0, 0]}),
                new iD.osmNode({id: 'b', loc: [1, 0.01], tags: {foo: 'bar'}}),
                new iD.osmNode({id: 'c', loc: [2, -0.01]}),
                new iD.osmNode({id: 'd', loc: [3, 0]}),
                new iD.osmNode({id: 'e', loc: [3, 1]}),
                new iD.osmNode({id: 'f', loc: [0, 1]}),
                new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd', 'e', 'f', 'a']})
            ]);

            graph = iD.actionOrthogonalize('-', projection)(graph, 0.5);
            expect(graph.entity('-').nodes).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'a']);
            expect(graph.entity('b').loc[0]).toBeCloseTo(1, 3);
            expect(graph.entity('b').loc[1]).toBeCloseTo(0.005, 3);
            expect(graph.entity('c').loc[0]).toBeCloseTo(2, 3);
            expect(graph.entity('c').loc[1]).toBeCloseTo(-0.005, 3);
        });

        it('orthogonalize at t = 1', function() {
           var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [0, 0]}),
                new iD.osmNode({id: 'b', loc: [1, 0.01], tags: {foo: 'bar'}}),
                new iD.osmNode({id: 'c', loc: [2, -0.01]}),
                new iD.osmNode({id: 'd', loc: [3, 0]}),
                new iD.osmNode({id: 'e', loc: [3, 1]}),
                new iD.osmNode({id: 'f', loc: [0, 1]}),
                new iD.osmWay({id: '-', nodes: ['a', 'b', 'c', 'd', 'e', 'f', 'a']})
            ]);

            graph = iD.actionOrthogonalize('-', projection)(graph, 1);
            expect(graph.entity('-').nodes).toEqual(['a', 'b', 'd', 'e', 'f', 'a']);
            expect(graph.entity('b').loc[0]).toBeCloseTo(1, 3);
            expect(graph.entity('b').loc[1]).toBeCloseTo(0, 3);
            expect(graph.hasEntity('c')).to.eq(undefined);
        });
    });

});
