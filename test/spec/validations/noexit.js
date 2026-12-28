import { setTimeout } from 'node:timers/promises';

describe('iD.validations.noexit', function () {
    var context;

    beforeEach(function() {
        context = iD.coreContext().init();
    });

    function validate(validator) {
        var changes = context.history().changes();
        var entities = changes.modified.concat(changes.created);
        var issues = [];
        entities.forEach(function(entity) {
            issues = issues.concat(validator(entity, context.graph()));
        });
        return issues;
    }

    it('has no errors on init', async () => {
        var validator = iD.validationNoexit(context);
        await setTimeout(20);
        var issues = validate(validator);
        expect(issues).toHaveLength(0);
    });

    it('ignores node with noexit=yes at the end of a single highway', async () => {
        var n1 = new iD.osmNode({ id: 'n-1', loc: [0, 0] });
        var n2 = new iD.osmNode({ id: 'n-2', loc: [0, 1], tags: { noexit: 'yes' } });
        var w1 = new iD.osmWay({ id: 'w-1', nodes: ['n-1', 'n-2'], tags: { highway: 'residential' } });

        context.perform(iD.actionAddEntity(n1), iD.actionAddEntity(n2), iD.actionAddEntity(w1));

        var validator = iD.validationNoexit(context);
        await setTimeout(20);
        var issues = validate(validator);
        expect(issues).toHaveLength(0);
    });

    it('ignores node with noexit=yes at the end of a highway shared with a non-highway way', async () => {
        var n1 = new iD.osmNode({ id: 'n-1', loc: [0, 0] });
        var n2 = new iD.osmNode({ id: 'n-2', loc: [0, 1], tags: { noexit: 'yes' } });
        var n3 = new iD.osmNode({ id: 'n-3', loc: [1, 1] });
        var w1 = new iD.osmWay({ id: 'w-1', nodes: ['n-1', 'n-2'], tags: { highway: 'residential' } });
        var w2 = new iD.osmWay({ id: 'w-2', nodes: ['n-2', 'n-3'], tags: { waterway: 'stream' } });

        context.perform(
            iD.actionAddEntity(n1),
            iD.actionAddEntity(n2),
            iD.actionAddEntity(n3),
            iD.actionAddEntity(w1),
            iD.actionAddEntity(w2)
        );

        var validator = iD.validationNoexit(context);
        await setTimeout(20);
        var issues = validate(validator);
        expect(issues).toHaveLength(0);
    });

    it('flags node with noexit=yes connecting two highway ways and provides a quick fix', async () => {
        var n1 = new iD.osmNode({ id: 'n-1', loc: [0, 0] });
        var n2 = new iD.osmNode({ id: 'n-2', loc: [0, 1], tags: { noexit: 'yes' } });
        var n3 = new iD.osmNode({ id: 'n-3', loc: [0, 2] });
        var w1 = new iD.osmWay({ id: 'w-1', nodes: ['n-1', 'n-2'], tags: { highway: 'residential' } });
        var w2 = new iD.osmWay({ id: 'w-2', nodes: ['n-2', 'n-3'], tags: { highway: 'footway' } });

        context.perform(
            iD.actionAddEntity(n1),
            iD.actionAddEntity(n2),
            iD.actionAddEntity(n3),
            iD.actionAddEntity(w1),
            iD.actionAddEntity(w2)
        );

        var validator = iD.validationNoexit(context);
        await setTimeout(20);
        var issues = validate(validator);
        expect(issues).toHaveLength(1);
        var issue = issues[0];
        expect(issue.type).toEqual('noexit');
        expect(issue.subtype).toEqual('default');
        expect(issue.severity).toEqual('warning');
        expect(issue.entityIds).toEqual(['n-2']);

        var fixes = issue.fixes(context);
        expect(fixes.length).toBeGreaterThanOrEqual(1);
        fixes[0].onClick(context);
        expect(context.entity('n-2').tags.noexit).toBeUndefined();
    });

    it('flags interior node of a single highway with noexit=yes', async () => {
        var n1 = new iD.osmNode({ id: 'n-1', loc: [0, 0] });
        var n2 = new iD.osmNode({ id: 'n-2', loc: [0, 1], tags: { noexit: 'yes' } });
        var n3 = new iD.osmNode({ id: 'n-3', loc: [0, 2] });
        var w1 = new iD.osmWay({ id: 'w-1', nodes: ['n-1', 'n-2', 'n-3'], tags: { highway: 'residential' } });

        context.perform(
            iD.actionAddEntity(n1),
            iD.actionAddEntity(n2),
            iD.actionAddEntity(n3),
            iD.actionAddEntity(w1)
        );

        var validator = iD.validationNoexit(context);
        await setTimeout(20);
        var issues = validate(validator);
        expect(issues).toHaveLength(1);
        expect(issues[0].entityIds).toEqual(['n-2']);
    });

    it('flags closed highway loop node with noexit=yes', async () => {
        var n1 = new iD.osmNode({ id: 'n-1', loc: [0, 0], tags: { noexit: 'yes' } });
        var n2 = new iD.osmNode({ id: 'n-2', loc: [0, 1] });
        var n3 = new iD.osmNode({ id: 'n-3', loc: [1, 0] });
        var w1 = new iD.osmWay({ id: 'w-1', nodes: ['n-1', 'n-2', 'n-3', 'n-1'], tags: { highway: 'residential' } });

        context.perform(
            iD.actionAddEntity(n1),
            iD.actionAddEntity(n2),
            iD.actionAddEntity(n3),
            iD.actionAddEntity(w1)
        );

        var validator = iD.validationNoexit(context);
        await setTimeout(20);
        var issues = validate(validator);
        expect(issues).toHaveLength(1);
        expect(issues[0].entityIds).toEqual(['n-1']);
    });
});
