describe('iD.coreTree', function() {
    describe('#rebase', function() {
        it('adds entities to the tree', function() {
            var graph = new iD.coreGraph(),
                tree = iD.coreTree(graph),
                node = new iD.osmNode({id: 'n', loc: [1, 1]});

            graph.rebase([node], [graph]);
            tree.rebase([node]);

            expect(tree.intersects(iD.geoExtent([0, 0], [2, 2]), graph)).toEqual([node]);
        });

        it('is idempotent', function() {
            var graph = new iD.coreGraph(),
                tree = iD.coreTree(graph),
                node = new iD.osmNode({id: 'n', loc: [1, 1]}),
                extent = iD.geoExtent([0, 0], [2, 2]);

            graph.rebase([node], [graph]);
            tree.rebase([node]);
            expect(tree.intersects(extent, graph)).toEqual([node]);

            graph.rebase([node], [graph]);
            tree.rebase([node]);
            expect(tree.intersects(extent, graph)).toEqual([node]);
        });

        it('does not insert if entity has a modified version', function() {
            var graph = new iD.coreGraph(),
                tree = iD.coreTree(graph),
                node = new iD.osmNode({id: 'n', loc: [1, 1]}),
                node_ = node.update({loc: [10, 10]}),
                g = graph.replace(node_);

            expect(tree.intersects(iD.geoExtent([9, 9], [11, 11]), g)).toEqual([node_]);

            graph.rebase([node], [graph]);
            tree.rebase([node]);

            expect(tree.intersects(iD.geoExtent([0, 0], [2, 2]), g)).toEqual([]);
            expect(tree.intersects(iD.geoExtent([0, 0], [11, 11]), g)).toEqual([node_]);
        });

        it('does not error on self-referencing relations', function() {
            var graph = new iD.coreGraph(),
                tree = iD.coreTree(graph),
                node = new iD.osmNode({id: 'n', loc: [1, 1]}),
                relation = new iD.osmRelation();

            relation = relation.addMember({id: node.id});
            relation = relation.addMember({id: relation.id});

            graph.rebase([node, relation], [graph]);
            tree.rebase([relation]);

            expect(tree.intersects(iD.geoExtent([0, 0], [2, 2]), graph)).toEqual([relation]);
        });

        it('adjusts entities that are force-rebased', function() {
            var graph = new iD.coreGraph(),
                tree = iD.coreTree(graph),
                node = new iD.osmNode({id: 'n', loc: [1, 1]});

            graph.rebase([node], [graph]);
            tree.rebase([node]);

            node = node.move([-1, -1]);
            graph.rebase([node], [graph], true);
            tree.rebase([node], true);

            expect(tree.intersects(iD.geoExtent([0, 0], [2, 2]), graph)).toEqual([]);
        });
    });

    describe('#intersects', function() {
        it('includes entities within extent, excludes those without', function() {
            var graph = new iD.coreGraph(),
                tree = iD.coreTree(graph),
                n1 = new iD.osmNode({loc: [1, 1]}),
                n2 = new iD.osmNode({loc: [3, 3]}),
                extent = iD.geoExtent([0, 0], [2, 2]);

            graph = graph.replace(n1).replace(n2);
            expect(tree.intersects(extent, graph)).toEqual([n1]);
        });

        it('includes intersecting relations after incomplete members are loaded', function() {
            var graph = new iD.coreGraph(),
                tree = iD.coreTree(graph),
                n1 = new iD.osmNode({id: 'n1', loc: [0, 0]}),
                n2 = new iD.osmNode({id: 'n2', loc: [1, 1]}),
                relation = new iD.osmRelation({id: 'r', members: [{id: 'n1'}, {id: 'n2'}]}),
                extent = iD.geoExtent([0.5, 0.5], [1.5, 1.5]);

            graph.rebase([relation, n1], [graph]);
            tree.rebase([relation, n1]);
            expect(tree.intersects(extent, graph)).toEqual([]);

            graph.rebase([n2], [graph]);
            tree.rebase([n2]);
            expect(tree.intersects(extent, graph)).toEqual([n2, relation]);
        });

        // This happens when local storage includes a changed way but not its nodes.
        it('includes intersecting ways after missing nodes are loaded', function() {
            var base = new iD.coreGraph(),
                tree = iD.coreTree(base),
                node = new iD.osmNode({id: 'n', loc: [0.5, 0.5]}),
                way = new iD.osmWay({nodes: ['n']}),
                graph = base.replace(way),
                extent = iD.geoExtent([0, 0], [1, 1]);

            expect(tree.intersects(extent, graph)).toEqual([]);

            base.rebase([node], [base, graph]);
            tree.rebase([node]);
            expect(tree.intersects(extent, graph)).toEqual([node, way]);
        });

        it('adjusts parent ways when a member node is moved', function() {
            var graph = new iD.coreGraph(),
                tree = iD.coreTree(graph),
                node = new iD.osmNode({id: 'n', loc: [1, 1]}),
                way = new iD.osmWay({nodes: ['n']}),
                extent = iD.geoExtent([0, 0], [2, 2]);

            graph = graph.replace(node).replace(way);
            expect(tree.intersects(extent, graph)).toEqual([node, way]);

            graph = graph.replace(node.move([3, 3]));
            expect(tree.intersects(extent, graph)).toEqual([]);
        });

        it('adjusts parent relations when a member node is moved', function() {
            var graph = new iD.coreGraph(),
                tree = iD.coreTree(graph),
                node = new iD.osmNode({id: 'n', loc: [1, 1]}),
                relation = new iD.osmRelation({members: [{type: 'node', id: 'n'}]}),
                extent = iD.geoExtent([0, 0], [2, 2]);

            graph = graph.replace(node).replace(relation);
            expect(tree.intersects(extent, graph)).toEqual([node, relation]);

            graph = graph.replace(node.move([3, 3]));
            expect(tree.intersects(extent, graph)).toEqual([]);
        });

        it('adjusts all parent relations when a member node is moved', function() {
            var graph = new iD.coreGraph(),
                tree = iD.coreTree(graph),
                node = new iD.osmNode({id: 'n', loc: [1, 1]}),
                relation1 = new iD.osmRelation({members: [{type: 'node', id: 'n'}]}),
                relation2 = new iD.osmRelation({members: [{type: 'node', id: 'n'}]}),
                extent = iD.geoExtent([0, 0], [2, 2]);

            graph = graph.replace(node).replace(relation1).replace(relation2);
            expect(tree.intersects(extent, graph)).toEqual([node, relation1, relation2]);

            graph = graph.replace(node.move([3, 3]));
            expect(tree.intersects(extent, graph)).toEqual([]);
        });

        it('adjusts parent relations of parent ways when a member node is moved', function() {
            var graph = new iD.coreGraph(),
                tree = iD.coreTree(graph),
                node = new iD.osmNode({id: 'n', loc: [1, 1]}),
                way = new iD.osmWay({id: 'w', nodes: ['n']}),
                relation = new iD.osmRelation({members: [{type: 'multipolygon', id: 'w'}]}),
                extent = iD.geoExtent([0, 0], [2, 2]);

            graph = graph.replace(node).replace(way).replace(relation);
            expect(tree.intersects(extent, graph)).toEqual([node, way, relation]);

            graph = graph.replace(node.move([3, 3]));
            expect(tree.intersects(extent, graph)).toEqual([]);
        });

        it('adjusts parent ways when a member node is removed', function() {
            var graph = new iD.coreGraph(),
                tree = iD.coreTree(graph),
                n1 = new iD.osmNode({id: 'n1', loc: [1, 1]}),
                n2 = new iD.osmNode({id: 'n2', loc: [3, 3]}),
                way = new iD.osmWay({nodes: ['n1', 'n2']}),
                extent = iD.geoExtent([0, 0], [2, 2]);

            graph = graph.replace(n1).replace(n2).replace(way);
            expect(tree.intersects(extent, graph)).toEqual([n1, way]);

            graph = graph.replace(way.removeNode('n1'));
            expect(tree.intersects(extent, graph)).toEqual([n1]);
        });

        it('don\'t include parent way multiple times when multiple child nodes are moved', function() {
            // checks against the following regression: https://github.com/openstreetmap/iD/issues/1978
            var graph = new iD.coreGraph(),
                tree = iD.coreTree(graph),
                n1 = new iD.osmNode({id: 'n1', loc: [1, 1]}),
                n2 = new iD.osmNode({id: 'n2', loc: [3, 3]}),
                way = new iD.osmWay({id: 'w1', nodes: ['n1', 'n2']}),
                extent = iD.geoExtent([0, 0], [4, 4]);

            graph = graph.replace(n1).replace(n2).replace(way);
            expect(tree.intersects(extent, graph)).toEqual([n1, n2, way]);

            graph = graph.replace(n1.move([1.1,1.1])).replace(n2.move([2.1,2.1]));
            var intersects = tree.intersects(extent, graph).map(function(e) { return e.id; });
            expect(intersects.sort()).toEqual(['n1','n2','w1']);
        });

        it('doesn\'t include removed entities', function() {
            var graph = new iD.coreGraph(),
                tree = iD.coreTree(graph),
                node = new iD.osmNode({loc: [1, 1]}),
                extent = iD.geoExtent([0, 0], [2, 2]);

            graph = graph.replace(node);
            expect(tree.intersects(extent, graph)).toEqual([node]);

            graph = graph.remove(node);
            expect(tree.intersects(extent, graph)).toEqual([]);
        });

        it('doesn\'t include removed entities after rebase', function() {
            var base = new iD.coreGraph(),
                tree = iD.coreTree(base),
                node = new iD.osmNode({id: 'n', loc: [1, 1]}),
                extent = iD.geoExtent([0, 0], [2, 2]);

            var graph = base.replace(node).remove(node);
            expect(tree.intersects(extent, graph)).toEqual([]);

            base.rebase([node], [base]);
            tree.rebase([node]);
            expect(tree.intersects(extent, graph)).toEqual([]);
        });

        it('doesn\'t include removed entities after force rebase', function() {
            var base = new iD.coreGraph(),
                tree = iD.coreTree(base),
                node = new iD.osmNode({id: 'n', loc: [1, 1]}),
                extent = iD.geoExtent([0, 0], [2, 2]);

            base.rebase([node], [base]);
            tree.rebase([node]);

            var graph = base.remove(node);
            expect(tree.intersects(extent, graph)).toEqual([]);

            base.rebase([node], [base, graph], true);
            tree.rebase([node], true);
            expect(tree.intersects(extent, graph)).toEqual([]);
            expect(tree.intersects(extent, base)).toEqual([node]);
        });

        it('keeps head modification bbox after force rebase and uses updated base on revert', function() {
            var base = new iD.coreGraph(),
                tree = iD.coreTree(base),
                node = new iD.osmNode({id: 'n', loc: [1, 1]}),
                moved = node.move([10, 10]),
                rebased = node.move([5, 5]);

            base.rebase([node], [base]);
            tree.rebase([node]);

            var graph = base.replace(moved);
            expect(tree.intersects(iD.geoExtent([9, 9], [11, 11]), graph)).toEqual([moved]);

            base.rebase([rebased], [base, graph], true);
            tree.rebase([rebased], true);
            expect(tree.intersects(iD.geoExtent([0, 0], [2, 2]), graph)).toEqual([]);
            expect(tree.intersects(iD.geoExtent([4, 4], [6, 6]), graph)).toEqual([]);
            expect(tree.intersects(iD.geoExtent([9, 9], [11, 11]), graph)).toEqual([moved]);
            expect(tree.intersects(iD.geoExtent([4, 4], [6, 6]), base)).toEqual([rebased]);
        });

        it('keeps waySegments synced across force rebase for deleted and modified ways', function() {
            var base = new iD.coreGraph(),
                tree = iD.coreTree(base),
                n1 = new iD.osmNode({id: 'n1', loc: [0, 0]}),
                n2 = new iD.osmNode({id: 'n2', loc: [2, 2]}),
                n3 = new iD.osmNode({id: 'n3', loc: [10, 10]}),
                way = new iD.osmWay({id: 'w1', nodes: ['n1', 'n2']}),
                modifiedWay = way.update({nodes: ['n1', 'n3']}),
                rebasedWay = way.update({nodes: ['n2', 'n3']});

            base.rebase([n1, n2, n3, way], [base]);
            tree.rebase([n1, n2, n3, way]);

            var deletedGraph = base.remove(way);
            expect(tree.waySegments(iD.geoExtent([-1, -1], [3, 3]), deletedGraph)).toEqual([]);
            base.rebase([way], [base, deletedGraph], true);
            tree.rebase([way], true);
            expect(tree.waySegments(iD.geoExtent([-1, -1], [3, 3]), deletedGraph)).toEqual([]);

            var modifiedGraph = base.replace(modifiedWay);
            expect(tree.waySegments(iD.geoExtent([-1, -1], [11, 11]), modifiedGraph).map(function(s) { return s.id; })).toEqual(['w1-0']);
            base.rebase([rebasedWay], [base, modifiedGraph], true);
            tree.rebase([rebasedWay], true);
            expect(tree.waySegments(iD.geoExtent([-1, -1], [1, 1]), modifiedGraph).map(function(s) { return s.id; })).toEqual(['w1-0']);
            expect(tree.waySegments(iD.geoExtent([-1, -1], [1, 1]), base)).toEqual([]);
            expect(tree.waySegments(iD.geoExtent([9, 9], [11, 11]), base).map(function(s) { return s.id; })).toEqual(['w1-0']);
        });

        it('handles recursive relations', function() {
            var base = new iD.coreGraph(),
                tree = iD.coreTree(base),
                node = new iD.osmNode({id: 'n', loc: [1, 1]}),
                r1   = new iD.osmRelation({id: 'r1', members: [{id: 'n'}]}),
                r2   = new iD.osmRelation({id: 'r2', members: [{id: 'r1'}]}),
                extent = iD.geoExtent([0, 0], [2, 2]);

            var graph = base.replace(r1).replace(r2);
            expect(tree.intersects(extent, graph)).toEqual([]);

            base.rebase([node], [base, graph]);
            tree.rebase([node]);
            expect(tree.intersects(extent, graph)).toEqual([node, r1, r2]);
        });
    });
});
