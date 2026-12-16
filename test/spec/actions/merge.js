describe('iD.actionMerge', function () {
    it('merges multiple points to a line', function () {
        var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', tags: {a: 'a'}}),
                new iD.osmNode({id: 'b', tags: {b: 'b'}}),
                new iD.osmWay({id: 'w'}),
                new iD.osmRelation({id: 'r', members: [{id: 'a', role: 'r', type: 'node'}]})
            ]),
            action = iD.actionMerge(['a', 'b', 'w']);

        expect(action.disabled(graph)).toBeFalsy();

        graph = action(graph);

        expect(graph.hasEntity('a')).toBeUndefined();
        expect(graph.hasEntity('b')).toBeUndefined();
        expect(graph.entity('w').tags).toEqual({a: 'a', b: 'b'});
        expect(graph.entity('r').members).toEqual([{id: 'w', role: 'r', type: 'way'}]);
    });

    it('merges multiple points to an area', function () {
        var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', tags: {a: 'a'}}),
                new iD.osmNode({id: 'b', tags: {b: 'b'}}),
                new iD.osmWay({id: 'w', tags: {area: 'yes'}}),
                new iD.osmRelation({id: 'r', members: [{id: 'a', role: 'r', type: 'node'}]})
            ]),
            action = iD.actionMerge(['a', 'b', 'w']);

        expect(action.disabled(graph)).toBeFalsy();

        graph = action(graph);

        expect(graph.hasEntity('a')).toBeUndefined();
        expect(graph.hasEntity('b')).toBeUndefined();
        expect(graph.entity('w').tags).toEqual({a: 'a', b: 'b', area: 'yes'});
        expect(graph.entity('r').members).toEqual([{id: 'w', role: 'r', type: 'way'}]);
    });

    it('merges point with multipolygon area', function () {
        var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', tags: {a: 'a'}}),
                new iD.osmWay({id: 'w'}),
                new iD.osmRelation({id: 'r', tags: {type: 'multipolygon'}, members: [
                    {id: 'w', role: 'outer', type: 'way'}
                ]})
            ]),
            action = iD.actionMerge(['a', 'r']);

        expect(action.disabled(graph)).toBeFalsy();

        graph = action(graph);

        expect(graph.hasEntity('a')).toBeUndefined();
        expect(graph.entity('r').tags).toEqual({a: 'a', type: 'multipolygon'});
    });

    // #7983
    it('does not create self-referencing relation', function () {
        var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', tags: {a: 'a'}}),
                new iD.osmWay({id: 'w'}),
                new iD.osmRelation({id: 'r', tags: {type: 'multipolygon'}, members: [
                    {id: 'w', role: 'outer', type: 'way'},
                    {id: 'a', role: '', type: 'node'}
                ]})
            ]),
            action = iD.actionMerge(['a', 'r']);

        expect(action.disabled(graph)).toBeFalsy();

        graph = action(graph);

        expect(graph.hasEntity('a')).toBeUndefined();
        expect(graph.entity('r').tags).toEqual({a: 'a', type: 'multipolygon'});
        expect(graph.entity('r').members).toEqual([
            {id: 'w', role: 'outer', type: 'way'}
        ]);
    });

    it('preserves existing point id when possible', function () {
        var graph = new iD.coreGraph([
                new iD.osmNode({id: 'n1', loc: [1, 0], tags: {n1: 'n1'}}),
                new iD.osmNode({id: 'a', loc: [0, 0], tags: {a: 'a'}}),
                new iD.osmNode({id: 'b', loc: [0, 1]}),
                new iD.osmWay({id: 'w', nodes: ['a', 'b'], tags: {w: 'w'}})
            ]),
            action = iD.actionMerge(['n1', 'w']);

        graph = action(graph);
        expect(graph.hasEntity('n1')).toBeTruthy();
        expect(graph.hasEntity('a')).toBeUndefined();
        expect(graph.hasEntity('b')).toBeTruthy();
        expect(graph.entity('w').tags).toEqual({n1: 'n1', w: 'w'});
        expect(graph.entity('w').nodes).toEqual(['n1', 'b']);
        expect(graph.entity('n1').loc[0]).toEqual(0);
        expect(graph.entity('n1').loc[1]).toEqual(0);
    });

    it('preserves existing point ids when possible', function () {
        var graph = new iD.coreGraph([
                new iD.osmNode({id: 'n1', loc: [1, 0], tags: {n1: 'n1'}}),
                new iD.osmNode({id: 'n2', loc: [2, 0], tags: {n2: 'n2'}}),
                new iD.osmNode({id: 'a', loc: [0, 1]}),
                new iD.osmNode({id: 'b', loc: [0, 2], tags: {b: 'b'}}),
                new iD.osmNode({id: 'c', loc: [0, 3]}),
                new iD.osmWay({id: 'w', nodes: ['a', 'b', 'c'], tags: {w: 'w'}})
            ]),
            action = iD.actionMerge(['n1', 'n2', 'w']);

        graph = action(graph);
        expect(graph.hasEntity('n1')).toBeTruthy();
        expect(graph.hasEntity('n2')).toBeTruthy();
        expect(graph.hasEntity('a')).toBeUndefined();
        expect(graph.hasEntity('b')).toBeUndefined();
        expect(graph.hasEntity('c')).toBeTruthy();
        expect(graph.entity('n2').tags).toEqual({b: 'b'});
        expect(graph.entity('w').tags).toEqual({n1: 'n1', n2: 'n2', w: 'w'});
        expect(graph.entity('w').nodes).toEqual(['n1', 'n2', 'c']);
        expect(graph.entity('n1').loc[0]).toEqual(0);
        expect(graph.entity('n1').loc[1]).toEqual(1);
        expect(graph.entity('n2').loc[0]).toEqual(0);
        expect(graph.entity('n2').loc[1]).toEqual(2);
    });

    it('preserves existing node ids when possible', function () {
        var graph = new iD.coreGraph([
                new iD.osmNode({id: 'a', loc: [1, 0], tags: {a: 'a'}}),
                new iD.osmNode({id: 'b', loc: [2, 0]}),
                new iD.osmNode({id: 'n1', loc: [0, 1]}),
                new iD.osmNode({id: 'n2', loc: [0, 2], tags: {n2: 'n2'}}),
                new iD.osmWay({id: 'w', nodes: ['n1', 'n2'], tags: {w: 'w'}})
            ]),
            action = iD.actionMerge(['a', 'b', 'w']);

        graph = action(graph);
        expect(graph.hasEntity('a')).toBeUndefined();
        expect(graph.hasEntity('b')).toBeUndefined();
        expect(graph.hasEntity('n1')).toBeTruthy();
        expect(graph.hasEntity('n2')).toBeTruthy();
        expect(graph.entity('w').tags).toEqual({a: 'a', w: 'w'});
        expect(graph.entity('w').nodes).toEqual(['n1', 'n2']);
        expect(graph.entity('n1').loc[0]).toEqual(0);
        expect(graph.entity('n1').loc[1]).toEqual(1);
        expect(graph.entity('n2').loc[0]).toEqual(0);
        expect(graph.entity('n2').loc[1]).toEqual(2);
    });

    it('preserves interesting existing node ids when possible', function () {
        var graph = new iD.coreGraph([
                new iD.osmNode({id: 'n1', loc: [1, 0], tags: {n1: 'n1'}}),
                new iD.osmNode({id: 'n2', loc: [0, 1], tags: {n2: 'n2'}}),
                new iD.osmNode({id: 'n3', loc: [0, 2]}),
                new iD.osmWay({id: 'w', nodes: ['n2', 'n3'], tags: {w: 'w'}})
            ]),
            action = iD.actionMerge(['n1', 'w']);

        graph = action(graph);
        expect(graph.hasEntity('n1')).toBeTruthy();
        expect(graph.hasEntity('n2')).toBeTruthy();
        expect(graph.hasEntity('n3')).toBeUndefined();
        expect(graph.entity('w').tags).toEqual({n1: 'n1', w: 'w'});
        expect(graph.entity('w').nodes).toEqual(['n2', 'n1']);
        expect(graph.entity('n1').loc[0]).toEqual(0);
        expect(graph.entity('n1').loc[1]).toEqual(2);
    });

    it('preserves oldest interesting existing node ids', function () {
        var graph = new iD.coreGraph([
                new iD.osmNode({id: 'n3', loc: [1, 0], tags: {n3: 'n3'}}),
                new iD.osmNode({id: 'n6', loc: [2, 0], tags: {n6: 'n6'}}),
                new iD.osmNode({id: 'n2', loc: [0, 1], tags: {n2: 'n2'}}),
                new iD.osmNode({id: 'n5', loc: [0, 2], tags: {n5: 'n5'}}),
                new iD.osmNode({id: 'n1', loc: [0, 3], tags: {n1: 'n1'}}),
                new iD.osmNode({id: 'n4', loc: [0, 4], tags: {n4: 'n4'}}),
                new iD.osmWay({id: 'w', nodes: ['n2', 'n5', 'n1', 'n4'], tags: {w: 'w'}})
            ]),
            action = iD.actionMerge(['n3', 'n6', 'w']);

        graph = action(graph);
        expect(graph.hasEntity('n1')).toBeTruthy();
        expect(graph.hasEntity('n2')).toBeTruthy();
        expect(graph.hasEntity('n3')).toBeTruthy();
        expect(graph.hasEntity('n4')).toBeTruthy();
        expect(graph.hasEntity('n5')).toBeUndefined();
        expect(graph.hasEntity('n6')).toBeUndefined();
        expect(graph.entity('w').tags).toEqual({n3: 'n3', n6: 'n6', w: 'w'});
        expect(graph.entity('w').nodes).toEqual(['n2', 'n3', 'n1', 'n4']);
        expect(graph.entity('n3').loc[0]).toEqual(0);
        expect(graph.entity('n3').loc[1]).toEqual(2);
    });

    it('preserves node when merging with multipolygon relation', function () {
        var graph = new iD.coreGraph([
                new iD.osmNode({id: 'n0', loc: [0, 0], tags: {n: 'n'}}),
                new iD.osmNode({id: 'n1', loc: [1, 1], tags: {}}),
                new iD.osmNode({id: 'n2', loc: [1, 2], tags: {}}),
                new iD.osmNode({id: 'n3', loc: [2, 1], tags: {}}),
                new iD.osmNode({id: 'n4', loc: [2, 2], tags: {}}),
                new iD.osmWay({id: 'w', nodes: ['n1', 'n2', 'n3', 'n4', 'n1'], tags: {w: 'w'}}),
                new iD.osmRelation({id: 'r', members: [{ type: 'way', id: 'w', role: 'outer' }], tags: {type: 'multipolygon'}})
            ]),
            action = iD.actionMerge(['n0', 'r']);

        graph = action(graph);
        expect(graph.hasEntity('n0')).toBeTruthy();
        expect(graph.entity('r').tags).toEqual({n: 'n', type: 'multipolygon'});
        expect(graph.entity('w').nodes).toContain('n0');
        expect(graph.entity('n0').loc[0]).not.toEqual(0);
        expect(graph.entity('n0').loc[1]).not.toEqual(0);
    });

    it('allows merging point in relation with target in no relations', function () {
        var graph = new iD.coreGraph([
            new iD.osmNode({id: 'a', tags: {a: 'a'}}),
            new iD.osmWay({id: 'w'}),
            new iD.osmRelation({id: 'r', members: [{id: 'a', role: '', type: 'node'}]})
        ]);
        var action = iD.actionMerge(['a', 'w']);
        expect(action.disabled(graph)).toBeFalsy();
    });

    it('allows merging point and target in the same relation', function () {
        var graph = new iD.coreGraph([
            new iD.osmNode({id: 'a', tags: {a: 'a'}}),
            new iD.osmWay({id: 'w'}),
            new iD.osmRelation({id: 'r', members: [
                {id: 'a', role: '', type: 'node'},
                {id: 'w', role: '', type: 'way'}
            ]})
        ]);
        var action = iD.actionMerge(['a', 'w']);
        expect(action.disabled(graph)).toBeFalsy();
    });

    it('ignores multipolygon relations on target when checking relation conflicts', function () {
        var graph = new iD.coreGraph([
            new iD.osmNode({id: 'a', tags: {a: 'a'}}),
            new iD.osmWay({id: 'w'}),
            new iD.osmRelation({id: 'r1', members: [
                {id: 'a', role: '', type: 'node'},
                {id: 'w', role: '', type: 'way'}
            ]}),
            new iD.osmRelation({id: 'r2', tags: {type: 'multipolygon'}, members: [
                {id: 'w', role: 'outer', type: 'way'}
            ]})
        ]);
        var action = iD.actionMerge(['a', 'w']);
        expect(action.disabled(graph)).toBeFalsy();
    });

    it('disables merging when point and target have conflicting relations', function () {
        var graph = new iD.coreGraph([
            new iD.osmNode({id: 'a', tags: {a: 'a'}}),
            new iD.osmWay({id: 'w'}),
            new iD.osmRelation({id: 'r1', members: [{id: 'a', role: '', type: 'node'}]}),
            new iD.osmRelation({id: 'r2', members: [{id: 'w', role: '', type: 'way'}]})
        ]);
        var action = iD.actionMerge(['a', 'w']);
        expect(action.disabled(graph)).toBe('conflicting_relations');
    });
});
