describe('iD.actionAddMember', function() {
    it('adds an member to a relation at the specified index', function() {
        var r = new iD.osmRelation({members: [{id: '1'}, {id: '3'}]});
        var g = iD.actionAddMember(r.id, {id: '2'}, 1)(new iD.coreGraph([r]));
        expect(g.entity(r.id).members).toEqual([{id: '1'}, {id: '2'}, {id: '3'}]);
    });

    describe('inserts way members at a sensible index', function() {
        function members(graph) {
            return graph.entity('r').members.map(function (m) { return m.id; });
        }

        it.each([
            ['complete', true],
            ['partially loaded', false]
        ])('preserves a %s bus loop when adding its first way again', function(_, complete) {
            // The last road returns to the start, where the bus takes w1 a second time.
            const entities = ['n1', 'n2', 'n3', 'n4'].map(id => new iD.osmNode({ id, loc: [0, 0] }));
            entities.push(
                new iD.osmWay({ id: 'w1', nodes: ['n1', 'n2'] }),
                new iD.osmWay({ id: 'w2', nodes: ['n2', 'n3'] }),
                new iD.osmWay({ id: 'w4', nodes: ['n4', 'n1'] })
            );
            if (complete) entities.push(new iD.osmWay({ id: 'w3', nodes: ['n3', 'n4'] }));

            const route = new iD.osmRelation({
                id: 'r', tags: { type: 'route', route: 'bus' },
                members: ['w1', 'w2', 'w3', 'w4'].map(id => ({ id, type: 'way', role: '' }))
            });
            const graph = new iD.coreGraph([...entities, route]);
            const result = iD.actionAddMember('r', { id: 'w1', type: 'way', role: '' })(graph);
            expect(members(result)).toEqual(['w1', 'w2', 'w3', 'w4', 'w1']);
        });

        it('fills a gap in a route and keeps the surrounding stops and member roles', function() {
            const entities = ['n1', 'n2', 'n3', 'n4'].map(id => new iD.osmNode({ id, loc: [0, 0] }));
            const stop = { id: 'n1', type: 'node', role: 'stop' };
            const platform = { id: 'w10', type: 'way', role: 'platform' };
            const first = { id: 'w1', type: 'way', role: 'forward' };
            const last = { id: 'w3', type: 'way', role: 'backward' };
            const gap = { id: 'w2', type: 'way', role: '' };
            const graph = new iD.coreGraph([...entities,
                new iD.osmWay({ id: 'w1', nodes: ['n1', 'n2'] }),
                new iD.osmWay({ id: 'w2', nodes: ['n2', 'n3'] }),
                new iD.osmWay({ id: 'w3', nodes: ['n4', 'n3'] }),
                new iD.osmRelation({
                    id: 'r', tags: { type: 'route', route: 'bus' },
                    members: [stop, platform, first, last]
                })
            ]);

            const result = iD.actionAddMember('r', gap)(graph);
            expect(result.entity('r').members).toEqual([stop, platform, first, gap, last]);
        });

        it('keeps both visits to the same road in order when adding a disconnected way', function() {
            const outbound = { id: 'w1', type: 'way', role: 'forward' };
            const missing = { id: 'w2', type: 'way', role: '' };
            const inbound = { id: 'w1', type: 'way', role: 'backward' };
            const added = { id: 'w3', type: 'way', role: '' };
            const graph = new iD.coreGraph([
                ...['n1', 'n2', 'n3', 'n4'].map(id => new iD.osmNode({ id, loc: [0, 0] })),
                new iD.osmWay({ id: 'w1', nodes: ['n1', 'n2'] }),
                new iD.osmWay({ id: 'w3', nodes: ['n3', 'n4'] }),
                new iD.osmRelation({
                    id: 'r', tags: { type: 'route', route: 'bus' }, members: [outbound, missing, inbound]
                })
            ]);

            const result = iD.actionAddMember('r', added)(graph);
            expect(result.entity('r').members).toEqual([outbound, missing, inbound, added]);
        });

        it('handles incomplete relations', function () {
            var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [0, 0]}),
                new iD.osmNode({id: 'b', loc: [0, 0]}),
                new iD.osmNode({id: 'c', loc: [0, 0]}),
                new iD.osmNode({id: 'd', loc: [0, 0]}),
                new iD.osmWay({id: '-', nodes: ['a', 'b', 'c']}),
                new iD.osmWay({id: '=', nodes: ['c','d']}),
                new iD.osmRelation({id: 'r', members: [
                    {id: '~', type: 'way'},
                    {id: '-', type: 'way'}
                ]})
            ]);

            graph = iD.actionAddMember('r', {id: '=', type: 'way'})(graph);
            expect(members(graph)).toEqual(['~', '-', '=']);
        });

        it('adds the member to a relation with no members', function() {
            var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [0, 0]}),
                new iD.osmNode({id: 'b', loc: [0, 0]}),
                new iD.osmWay({id: '-', nodes: ['a', 'b']}),
                new iD.osmRelation({id: 'r'})
            ]);

            graph = iD.actionAddMember('r', {id: '-', type: 'way'})(graph);
            expect(members(graph)).toEqual(['-']);
        });

        it('appends the member if the ways are not connecting', function() {
            // Before:  a ---> b
            // After:   a ---> b .. c ===> d
            var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [0, 0]}),
                new iD.osmNode({id: 'b', loc: [0, 0]}),
                new iD.osmNode({id: 'c', loc: [0, 0]}),
                new iD.osmNode({id: 'd', loc: [0, 0]}),
                new iD.osmWay({id: '-', nodes: ['a', 'b']}),
                new iD.osmWay({id: '=', nodes: ['c', 'd']}),
                new iD.osmRelation({id: 'r', members: [
                    {id: '-', type: 'way'}
                ]})
            ]);

            graph = iD.actionAddMember('r', {id: '=', type: 'way'})(graph);
            expect(members(graph)).toEqual(['-', '=']);
        });

        it('appends the member if the way connects at end', function() {
            // Before:   a ---> b
            // After:    a ---> b ===> c
            var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [0, 0]}),
                new iD.osmNode({id: 'b', loc: [0, 0]}),
                new iD.osmNode({id: 'c', loc: [0, 0]}),
                new iD.osmWay({id: '-', nodes: ['a', 'b']}),
                new iD.osmWay({id: '=', nodes: ['b', 'c']}),
                new iD.osmRelation({id: 'r', members: [
                    {id: '-', type: 'way'}
                ]})
            ]);

            graph = iD.actionAddMember('r', {id: '=', type: 'way'})(graph);
            expect(members(graph)).toEqual(['-', '=']);
        });

        it('inserts the member if the way connects at beginning', function() {
            // Before:          b ---> c ~~~> d
            // After:    a ===> b ---> c ~~~> d
            var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [0, 0]}),
                new iD.osmNode({id: 'b', loc: [0, 0]}),
                new iD.osmNode({id: 'c', loc: [0, 0]}),
                new iD.osmNode({id: 'd', loc: [0, 0]}),
                new iD.osmWay({id: '=', nodes: ['a', 'b']}),
                new iD.osmWay({id: '-', nodes: ['b', 'c']}),
                new iD.osmWay({id: '~', nodes: ['c', 'd']}),
                new iD.osmRelation({id: 'r', members: [
                    {id: '-', type: 'way'},
                    {id: '~', type: 'way'}
                ]})
            ]);

            graph = iD.actionAddMember('r', {id: '=', type: 'way'})(graph);
            expect(members(graph)).toEqual(['=', '-', '~']);
        });

        it('inserts the member if the way connects in middle', function() {
            // Before:  a ---> b  ..  c ~~~> d
            // After:   a ---> b ===> c ~~~> d
            var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [0, 0]}),
                new iD.osmNode({id: 'b', loc: [0, 0]}),
                new iD.osmNode({id: 'c', loc: [0, 0]}),
                new iD.osmNode({id: 'd', loc: [0, 0]}),
                new iD.osmWay({id: '-', nodes: ['a', 'b']}),
                new iD.osmWay({id: '=', nodes: ['b', 'c']}),
                new iD.osmWay({id: '~', nodes: ['c', 'd']}),
                new iD.osmRelation({id: 'r', members: [
                    {id: '-', type: 'way'},
                    {id: '~', type: 'way'}
                ]})
            ]);

            graph = iD.actionAddMember('r', {id: '=', type: 'way'})(graph);
            expect(members(graph)).toEqual(['-', '=', '~']);
        });

        it('keeps stops and platforms ordered before node, way, relation (for PTv2 routes)', function() {
            var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [0, 0]}),
                new iD.osmNode({id: 'b', loc: [0, 0]}),
                new iD.osmNode({id: 'c', loc: [0, 0]}),
                new iD.osmWay({id: '-', nodes: ['a', 'b']}),
                new iD.osmWay({id: '=', nodes: ['b', 'c']}),
                new iD.osmRelation({id: 'r', members: [
                    { id: 'n1', type: 'node', role: 'stop' },
                    { id: 'w1', type: 'way', role: 'platform' },
                    { id: 'n2', type: 'node', role: 'stop_entry_only' },
                    { id: 'w2', type: 'way', role: 'platform_entry_only' },
                    { id: 'n3', type: 'node', role: 'stop_exit_only' },
                    { id: 'w3', type: 'way', role: 'platform_exit_only' },
                    { id: 'n10', type: 'node', role: 'forward' },
                    { id: 'n11', type: 'node', role: 'forward' },
                    { id: '-', type: 'way', role: 'forward' },
                    { id: 'r1', type: 'relation', role: 'forward' },
                    { id: 'n12', type: 'node', role: 'forward' }
                ]})
            ]);

            graph = iD.actionAddMember('r', { id: '=', type: 'way', role: 'forward' })(graph);
            expect(graph.entity('r').members).toEqual([
                { id: 'n1', type: 'node', role: 'stop' },
                { id: 'w1', type: 'way', role: 'platform' },
                { id: 'n2', type: 'node', role: 'stop_entry_only' },
                { id: 'w2', type: 'way', role: 'platform_entry_only' },
                { id: 'n3', type: 'node', role: 'stop_exit_only' },
                { id: 'w3', type: 'way', role: 'platform_exit_only' },
                { id: 'n10', type: 'node', role: 'forward' },
                { id: 'n11', type: 'node', role: 'forward' },
                { id: 'n12', type: 'node', role: 'forward' },
                { id: '-', type: 'way', role: 'forward' },
                { id: '=', type: 'way', role: 'forward' },
                { id: 'r1', type: 'relation', role: 'forward' }
            ]);
        });

    });
});
