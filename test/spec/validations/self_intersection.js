describe('iD.validations.self_intersection', function () {
    var context;

    beforeEach(function() {
        context = iD.coreContext().assetPath('../dist/').init();
    });

    function createWay(nodesData, tags) {
        var actions = [];
        var nodeIds = [];
        nodesData.forEach(function(n) {
            nodeIds.push(n.id);
            if (!context.hasEntity(n.id)) {
                actions.push(iD.actionAddEntity(new iD.osmNode({ id: n.id, loc: n.loc })));
            }
        });
        actions.push(iD.actionAddEntity(new iD.osmWay({ id: 'w-1', nodes: nodeIds, tags: tags })));
        context.perform.apply(context, actions);
    }

    function validate() {
        var validator = iD.validationSelfIntersection(context);
        var changes = context.history().changes();
        var entities = changes.modified.concat(changes.created);
        var issues = [];
        entities.forEach(function(entity) {
            issues = issues.concat(validator(entity, context.graph()));
        });
        return issues;
    }

    it('has no errors on init', function() {
        var issues = validate();
        expect(issues).toHaveLength(0);
    });

    it('ignores non-self-intersecting closed area', function() {
        createWay([
            { id: 'n-1', loc: [0, 0] },
            { id: 'n-2', loc: [2, 0] },
            { id: 'n-3', loc: [2, 2] },
            { id: 'n-4', loc: [0, 2] },
            { id: 'n-1', loc: [0, 0] }
        ], { area: 'yes' });

        var issues = validate();
        expect(issues).toHaveLength(0);
    });

    it('flags self-intersecting closed area', function() {
        createWay([
            { id: 'n-1', loc: [0, 0] },
            { id: 'n-2', loc: [2, 2] },
            { id: 'n-3', loc: [2, 0] },
            { id: 'n-4', loc: [0, 2] },
            { id: 'n-1', loc: [0, 0] }
        ], { area: 'yes' });

        var issues = validate();
        expect(issues).toHaveLength(1);
        expect(issues[0].type).toEqual('self_intersection');
        expect(issues[0].subtype).toEqual('area');
        expect(issues[0].severity).toEqual('warning');
        expect(issues[0].entityIds).toEqual(['w-1']);
        expect(issues[0].loc).toEqual([1, 1]);
        expect(issues[0].fixes(context).map(function(f) { return f.id; })).toContain('issues.fix.reposition_feature.title');
        expect(iD.t('issues.self_intersection.title')).toEqual('Self-Intersecting Features');
    });

    it('flags closed area that becomes self-intersecting after deleting a node', function() {
        createWay([
            { id: 'n-1', loc: [0, 0] },
            { id: 'n-2', loc: [1, 2] },
            { id: 'n-3', loc: [0.5, 0.5] },
            { id: 'n-4', loc: [2, 0] },
            { id: 'n-5', loc: [2, 2] },
            { id: 'n-1', loc: [0, 0] }
        ], { area: 'yes' });

        expect(validate()).toHaveLength(0);

        context.perform(iD.actionDeleteNode('n-3'));
        var issues = validate();
        expect(issues).toHaveLength(1);
        expect(issues[0].type).toEqual('self_intersection');
        expect(issues[0].subtype).toEqual('area');
    });

    it('flags self-intersecting open line without a junction', function() {
        createWay([
            { id: 'n-1', loc: [0, 0] },
            { id: 'n-2', loc: [2, 2] },
            { id: 'n-3', loc: [2, 0] },
            { id: 'n-4', loc: [0, 2] }
        ], { highway: 'residential' });

        var issues = validate();
        expect(issues).toHaveLength(1);
        expect(issues[0].type).toEqual('self_intersection');
        expect(issues[0].subtype).toEqual('line');
        expect(issues[0].loc).toEqual([1, 1]);
    });

    it('ignores self-touching way with an explicit shared junction node', function() {
        createWay([
            { id: 'n-1', loc: [0, 0] },
            { id: 'n-x', loc: [1, 1] },
            { id: 'n-2', loc: [2, 2] },
            { id: 'n-3', loc: [2, 0] },
            { id: 'n-x', loc: [1, 1] },
            { id: 'n-4', loc: [0, 2] }
        ], { highway: 'residential' });

        var issues = validate();
        expect(issues).toHaveLength(0);
    });
});
