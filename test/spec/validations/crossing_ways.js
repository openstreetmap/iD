import { select as d3_select } from 'd3-selection';

describe('iD.validations.crossing_ways', function () {
    var context;

    beforeEach(function() {
        const container = d3_select('body').append('div');
        context = iD.coreContext().assetPath('../dist/').init().container(container);
        container
            .append('div')
            .attr('class', 'main-map')
            .call(context.map());
    });

    function createWaysWithOneCrossingPoint(tags1, tags2) {
        var n1 = new iD.osmNode({id: 'n-1', loc: [1,1]});
        var n2 = new iD.osmNode({id: 'n-2', loc: [2,2]});
        var w1 = new iD.osmWay({id: 'w-1', nodes: ['n-1', 'n-2'], tags: tags1});

        context.perform(
            iD.actionAddEntity(n1),
            iD.actionAddEntity(n2),
            iD.actionAddEntity(w1)
        );

        var n3 = new iD.osmNode({id: 'n-3', loc: [1,2]});
        var n4 = new iD.osmNode({id: 'n-4', loc: [2,1]});
        var w2 = new iD.osmWay({id: 'w-2', nodes: ['n-3', 'n-4'], tags: tags2});

        context.perform(
            iD.actionAddEntity(n3),
            iD.actionAddEntity(n4),
            iD.actionAddEntity(w2)
        );
    }

    function createWaysWithTwoCrossingPoint() {
      var n1 = new iD.osmNode({id: 'n-1', loc: [1,1]});
      var n2 = new iD.osmNode({id: 'n-2', loc: [3,3]});
      var w1 = new iD.osmWay({id: 'w-1', nodes: ['n-1', 'n-2'], tags: { highway: 'residential' }});

      context.perform(
          iD.actionAddEntity(n1),
          iD.actionAddEntity(n2),
          iD.actionAddEntity(w1)
      );

      var n3 = new iD.osmNode({id: 'n-3', loc: [1,2]});
      var n4 = new iD.osmNode({id: 'n-4', loc: [2,1]});
      var n5 = new iD.osmNode({id: 'n-5', loc: [3,2]});
      var n6 = new iD.osmNode({id: 'n-6', loc: [2,3]});
      var w2 = new iD.osmWay({id: 'w-2', nodes: ['n-3', 'n-4', 'n-5', 'n-6'], tags: { highway: 'residential' }});

      context.perform(
          iD.actionAddEntity(n3),
          iD.actionAddEntity(n4),
          iD.actionAddEntity(n5),
          iD.actionAddEntity(n6),
          iD.actionAddEntity(w2)
      );
    }

    function validate() {
        var validator = iD.validationCrossingWays(context);
        var changes = context.history().changes();
        var entities = changes.modified.concat(changes.created);
        var issues = [];
        entities.forEach(function(entity) {
            issues = issues.concat(validator(entity, context.graph()));
        });
        return issues;
    }

    function verifySingleCrossingIssue(issues, connectionTags) {
        // each entity must produce an identical issue
        expect(issues).toHaveLength(2);
        expect(issues[0].id).toEqual(issues[1].id);

        for (var i in issues) {
            var issue = issues[i];
            expect(issue.type).toEqual('crossing_ways');
            expect(issue.severity).toEqual('warning');
            expect(issue.entityIds).toHaveLength(2);

            expect(issue.loc).toHaveLength(2);
            expect(issue.loc[0]).toEqual(1.5);
            expect(issue.loc[1]).toEqual(1.5);

            expect(issue.data.connectionTags).toEqual(connectionTags);
        }
    }

    it('has no errors on init', function() {
        var issues = validate();
        expect(issues).toHaveLength(0);
    });

    it('ignores untagged line crossing untagged line', function() {
        createWaysWithOneCrossingPoint({}, {});
        var issues = validate();
        expect(issues).toHaveLength(0);
    });

    it('ignores road crossing abandoned railway', function() {
        createWaysWithOneCrossingPoint({ highway: 'residential' }, { railway: 'abandoned' });
        var issues = validate();
        expect(issues).toHaveLength(0);
    });

    it('ignores road crossing non-rail railway', function() {
        createWaysWithOneCrossingPoint({ highway: 'residential' }, { railway: 'yard' });
        var issues = validate();
        expect(issues).toHaveLength(0);
    });

    it('ignores road crossing non-water waterway', function() {
        createWaysWithOneCrossingPoint({ highway: 'residential' }, { waterway: 'fuel' });
        var issues = validate();
        expect(issues).toHaveLength(0);
    });

    it('ignores road crossing non-building building', function() {
        createWaysWithOneCrossingPoint({ highway: 'residential' }, { building: 'no' });
        var issues = validate();
        expect(issues).toHaveLength(0);
    });

    it('ignores road crossing non-routable highway', function() {
        createWaysWithOneCrossingPoint({ highway: 'services' }, { highway: 'residential' });
        var issues = validate();
        expect(issues).toHaveLength(0);
    });

    // legit crossing cases
    it('ignores road tunnel crossing road', function() {
        createWaysWithOneCrossingPoint({ highway: 'residential', tunnel: 'yes', layer: '-1' }, { highway: 'residential' });
        var issues = validate();
        expect(issues).toHaveLength(0);
    });

    it('ignores road crossing railway bridge', function() {
        createWaysWithOneCrossingPoint({ highway: 'residential' }, { railway: 'rail', bridge: 'yes' });
        var issues = validate();
        expect(issues).toHaveLength(0);
    });

    it('ignores road bridge crossing waterway', function() {
        createWaysWithOneCrossingPoint({ highway: 'residential', bridge: 'yes' }, { waterway: 'river' });
        var issues = validate();
        expect(issues).toHaveLength(0);
    });

    it('ignores road crossing road on different layers', function() {
        createWaysWithOneCrossingPoint({ highway: 'path', layer: '-5' }, { highway: 'path', layer: '-4' });
        var issues = validate();
        expect(issues).toHaveLength(0);
    });

    it('ignores road crossing road on different levels', function() {
        createWaysWithOneCrossingPoint({ highway: 'path', level: '-5' }, { highway: 'path', level: '-4' });
        var issues = validate();
        expect(issues).toHaveLength(0);
    });

    it('ignores indoor highways crossing each other on different levels', function() {
        createWaysWithOneCrossingPoint({ highway: 'path', indoor: 'yes', level: '-5' }, { highway: 'path', indoor: 'yes', level: '-4' });
        var issues = validate();
        expect(issues).toHaveLength(0);
    });

    it('ignores road crossing building on different layers', function() {
        createWaysWithOneCrossingPoint({ highway: 'residential', layer: '-1' }, { building: 'yes' });
        var issues = validate();
        expect(issues).toHaveLength(0);
    });

    it('ignores railway crossing railway bridge', function() {
        createWaysWithOneCrossingPoint({ railway: 'rail', bridge: 'yes' }, { railway: 'rail' });
        var issues = validate();
        expect(issues).toHaveLength(0);
    });

    it('ignores railway bridge crossing railway bridge on different layers', function() {
        createWaysWithOneCrossingPoint({ railway: 'rail', bridge: 'yes', layer: '2' }, { railway: 'rail', bridge: 'yes' });
        var issues = validate();
        expect(issues).toHaveLength(0);
    });

    it('ignores railway crossing waterway tunnel', function() {
        createWaysWithOneCrossingPoint({ railway: 'rail' }, { waterway: 'river', tunnel: 'yes' });
        var issues = validate();
        expect(issues).toHaveLength(0);
    });

    it('ignores railway crossing building on different layers', function() {
        createWaysWithOneCrossingPoint({ railway: 'rail', layer: '-1' }, { building: 'yes' });
        var issues = validate();
        expect(issues).toHaveLength(0);
    });

    it('ignores waterway crossing waterway tunnel', function() {
        createWaysWithOneCrossingPoint({ waterway: 'canal', tunnel: 'yes' }, { waterway: 'river' });
        var issues = validate();
        expect(issues).toHaveLength(0);
    });

    it('ignores waterway crossing building on different layers', function() {
        createWaysWithOneCrossingPoint({ waterway: 'river', layer: '-1' }, { building: 'yes' });
        var issues = validate();
        expect(issues).toHaveLength(0);
    });

    it('ignores building crossing building on different layers', function() {
        createWaysWithOneCrossingPoint({ building: 'yes' }, { building: 'yes', layer: '1' });
        var issues = validate();
        expect(issues).toHaveLength(0);
    });

    it('ignores corridor crossing corridor on different levels', function() {
        createWaysWithOneCrossingPoint({ highway: 'corridor', level: '0' }, { highway: 'corridor', level: '1' });
        var issues = validate();
        expect(issues).toHaveLength(0);
    });

    it('ignores a routable aeroway crossing a non-routable aeroway', function() {
        createWaysWithOneCrossingPoint({ aeroway: 'taxiway' }, { aeroway: 'aerodrome' });
        const issues = validate();
        expect(issues).toHaveLength(0);
    });

    it('ignores an aeroway crossing a road tunnel', function() {
        createWaysWithOneCrossingPoint({ aeroway: 'runway' }, { highway: 'trunk', tunnel: 'yes', layer: '-1' });
        const issues = validate();
        expect(issues).toHaveLength(0);
    });

    it('ignores an aeroway crossing a road bridge', function() {
        createWaysWithOneCrossingPoint({ aeroway: 'runway' }, { highway: 'trunk', bridge: 'yes', layer: '1' });
        const issues = validate();
        expect(issues).toHaveLength(0);
    });

    it('ignores an aeroway crossing a rail tunnel', function() {
        createWaysWithOneCrossingPoint({ aeroway: 'runway' }, { railway: 'track', tunnel: 'yes', layer: '-1' });
        const issues = validate();
        expect(issues).toHaveLength(0);
    });

    it('ignores an aeroway crossing a rail bridge', function() {
        createWaysWithOneCrossingPoint({ aeroway: 'runway' }, { railway: 'track', bridge: 'yes', layer: '1' });
        const issues = validate();
        expect(issues).toHaveLength(0);
    });

    it('ignores an aeroway bridge crossing a road', function() {
        createWaysWithOneCrossingPoint({ aeroway: 'runway', bridge: 'yes', layer: '2' }, { highway: 'trunk', layer: '1' });
        const issues = validate();
        expect(issues).toHaveLength(0);
    });

    it('ignores an aeroway bridge crossing a railway', function() {
        createWaysWithOneCrossingPoint({ aeroway: 'runway', bridge: 'yes', layer: '1' }, { railway: 'track' });
        const issues = validate();
        expect(issues).toHaveLength(0);
    });

    it('ignores an aeroway crossing a culvert', function() {
        createWaysWithOneCrossingPoint({ aeroway: 'taxiway' }, { waterway: 'ditch', tunnel: 'culvert', layer: -1 });
        const issues = validate();
        expect(issues).toHaveLength(0);
    });

    it('ignores an aeroway crossing a building on a different layer', function() {
        createWaysWithOneCrossingPoint({ aeroway: 'runway' }, { building: 'yes', layer: '0.5' });
        const issues = validate();
        expect(issues).toHaveLength(0);
    });

    // warning crossing cases between ways
    it('flags road crossing road', function() {
        createWaysWithOneCrossingPoint({ highway: 'residential' }, { highway: 'residential' });
        verifySingleCrossingIssue(validate(), {});
    });

    it('flags road crossing footway', function() {
        createWaysWithOneCrossingPoint({ highway: 'residential' }, { highway: 'footway' });
        verifySingleCrossingIssue(validate(), { highway: 'crossing' });
    });

    it('flags road crossing cycleway', function() {
        createWaysWithOneCrossingPoint({ highway: 'residential' }, { highway: 'cycleway' });
        verifySingleCrossingIssue(validate(), { highway: 'crossing' });
    });

    it('flags road crossing marked crosswalk', function() {
        createWaysWithOneCrossingPoint({ highway: 'residential' }, { highway: 'footway', crossing: 'uncontrolled' });
        verifySingleCrossingIssue(validate(), { highway: 'crossing', crossing: 'uncontrolled' });
    });

    it('flags road crossing marked crosswalk (alternative tagging)', function() {
        createWaysWithOneCrossingPoint({ highway: 'residential' }, { highway: 'footway', crossing: 'marked' });
        verifySingleCrossingIssue(validate(), { highway: 'crossing', crossing: 'marked' });
    });

    it('flags road crossing crosswalk with traffic_signals', function() {
        createWaysWithOneCrossingPoint({ highway: 'residential' }, { highway: 'footway', crossing: 'traffic_signals' });
        verifySingleCrossingIssue(validate(), { highway: 'crossing', crossing: 'traffic_signals' });
    });

    it('flags road crossing unmarked crosswalk', function() {
        createWaysWithOneCrossingPoint({ highway: 'residential' }, { highway: 'footway', crossing: 'unmarked' });
        verifySingleCrossingIssue(validate(), { highway: 'crossing', crossing: 'unmarked' });
    });

    it('copies over `crossing:markings`', function() {
        createWaysWithOneCrossingPoint({ highway: 'residential' }, { highway: 'footway', crossing: 'marked', 'crossing:markings': 'zebra' });
        verifySingleCrossingIssue(validate(), { highway: 'crossing', crossing: 'marked', 'crossing:markings': 'zebra' });
    });

    it('does not copy `crossing` and `crossing:markings` if the `crossing` tag has an unknown value', function() {
        createWaysWithOneCrossingPoint({ highway: 'residential' }, { highway: 'footway', crossing: 'zebra', 'crossing:markings': 'zebra' });
        verifySingleCrossingIssue(validate(), { highway: 'crossing' });
    });

    it('flags road=track crossing footway', function() {
        createWaysWithOneCrossingPoint({ highway: 'track' }, { highway: 'footway' });
        verifySingleCrossingIssue(validate(), {});
    });

    it('flags cycleway crossing cycleway', function() {
        createWaysWithOneCrossingPoint({ highway: 'cycleway' }, { highway: 'cycleway' });
        verifySingleCrossingIssue(validate(), {});
    });

    it('flags cycleway crossing footway', function() {
        createWaysWithOneCrossingPoint({ highway: 'cycleway' }, { highway: 'footway' });
        verifySingleCrossingIssue(validate(), {});
    });

    it('flags footway crossing footway', function() {
        createWaysWithOneCrossingPoint({ highway: 'footway' }, { highway: 'footway' });
        verifySingleCrossingIssue(validate(), {});
    });

    it('flags sidewalk crossing service road', function() {
        createWaysWithOneCrossingPoint({ highway: 'service' }, { highway: 'footway', footway: 'sidewalk' });
        const issues = validate();
        verifySingleCrossingIssue(issues, {});
        context.enter(iD.modeSelect(context, ['w-1']));
        const dynamicFixes = issues[0].dynamicFixes(context);
        expect(dynamicFixes).toHaveLength(5);
        expect(dynamicFixes[0]._connectionTags).toEqual({});
        expect(dynamicFixes[1]._connectionTags).toEqual({ highway: 'crossing' });
    });

    it('flags road crossing railway', function() {
        createWaysWithOneCrossingPoint({ highway: 'residential' }, { railway: 'rail' });
        verifySingleCrossingIssue(validate(), { railway: 'level_crossing' });
    });

    it('flags footway crossing railway', function() {
        createWaysWithOneCrossingPoint({ highway: 'footway' }, { railway: 'rail' });
        verifySingleCrossingIssue(validate(), { railway: 'crossing' });
    });

    it('flags cycleway crossing railway', function() {
        createWaysWithOneCrossingPoint({ highway: 'cycleway' }, { railway: 'rail' });
        verifySingleCrossingIssue(validate(), { railway: 'crossing' });
    });

    it('flags minor road crossing waterway', function() {
        createWaysWithOneCrossingPoint({ highway: 'residential' }, { waterway: 'river' });
        const issues = validate();
        verifySingleCrossingIssue(issues, { ford: 'yes' });
        expect(issues[0].data.featureTypes).toEqual(['highway', 'waterway']);
    });

    it('flags major road crossing waterway', function() {
        createWaysWithOneCrossingPoint({ highway: 'motorway' }, { waterway: 'river' });
        verifySingleCrossingIssue(validate(), null);
    });

    it('flags road crossing building', function() {
        createWaysWithOneCrossingPoint({ highway: 'residential' }, { building: 'yes' });
        verifySingleCrossingIssue(validate(), null);
    });

    it('flags railway crossing railway', function() {
        createWaysWithOneCrossingPoint({ railway: 'rail' }, { railway: 'rail' });
        verifySingleCrossingIssue(validate(), { railway: 'railway_crossing' });
    });

    it('flags railway crossing waterway', function() {
        createWaysWithOneCrossingPoint({ railway: 'rail' }, { waterway: 'river' });
        verifySingleCrossingIssue(validate(), null);
    });

    it('flags road bridge crossing road on the same layer', function() {
        createWaysWithOneCrossingPoint({ highway: 'residential', bridge: 'yes', layer: '1' }, { highway: 'tertiary', layer: '1' });
        verifySingleCrossingIssue(validate(), {});
    });

    it('flags road bridge crossing road bridge on the same layer', function() {
        createWaysWithOneCrossingPoint({ highway: 'residential', bridge: 'yes' }, { highway: 'tertiary', bridge: 'yes' });
        verifySingleCrossingIssue(validate(), {});
    });

    it('flags road bridge crossing aqueduct on the same layer', function() {
        createWaysWithOneCrossingPoint({ highway: 'residential', bridge: 'yes' }, { waterway: 'canal', bridge: 'aqueduct' });
        verifySingleCrossingIssue(validate(), null);
    });

    it('flags road tunnel crossing road on the same layer', function() {
        createWaysWithOneCrossingPoint({ highway: 'residential', tunnel: 'yes', layer: '-1' }, { highway: 'tertiary', layer: '-1' });
        verifySingleCrossingIssue(validate(), {});
    });

    it('flags a crossing where only one feature is indoor', () => {
        createWaysWithOneCrossingPoint({ highway: 'path' }, { highway: 'path', level: '1' });
        verifySingleCrossingIssue(validate(), {});
    });

    it('flags road tunnel crossing waterway tunnel on the same layer', function() {
        createWaysWithOneCrossingPoint({ highway: 'residential', tunnel: 'yes' }, { waterway: 'canal', tunnel: 'yes' });
        verifySingleCrossingIssue(validate(), null);
    });

    it('flags railway bridge crossing road bridge on the same layer', function() {
        createWaysWithOneCrossingPoint({ highway: 'residential', bridge: 'yes' }, { railway: 'rail', bridge: 'yes' });
        verifySingleCrossingIssue(validate(), { railway: 'level_crossing' });
    });

    it('flags railway crossing building', function() {
        createWaysWithOneCrossingPoint({ railway: 'rail' }, { building: 'yes' });
        verifySingleCrossingIssue(validate(), null);
    });

    it('flags waterway crossing waterway', function() {
        createWaysWithOneCrossingPoint({ waterway: 'canal' }, { waterway: 'canal' });
        verifySingleCrossingIssue(validate(), {});
    });

    it('flags waterway tunnel crossing waterway tunnel on the same layer', function() {
        createWaysWithOneCrossingPoint({ waterway: 'canal', tunnel: 'yes' }, { waterway: 'canal', tunnel: 'yes' });
        verifySingleCrossingIssue(validate(), {});
    });

    it('flags waterway crossing building', function() {
        createWaysWithOneCrossingPoint({ waterway: 'river' }, { building: 'yes' });
        verifySingleCrossingIssue(validate(), null);
    });

    it('flags building crossing building', function() {
        createWaysWithOneCrossingPoint({ building: 'yes' }, { building: 'yes' });
        verifySingleCrossingIssue(validate(), null);
    });

    it('flags corridor crossing corridor on the same level', function() {
        createWaysWithOneCrossingPoint({ highway: 'corridor', level: '0' }, { highway: 'corridor', level: '0' });
        verifySingleCrossingIssue(validate(), {});
    });

    it('flags road crossing road twice', function() {
        createWaysWithTwoCrossingPoint();
        var issues = validate();
        expect(issues).toHaveLength(4);
        var issue = issues[0];
        expect(issue.type).toEqual('crossing_ways');
        expect(issue.entityIds).toHaveLength(2);

        expect(issue.loc).toHaveLength(2);
        expect(issue.loc[0]).toEqual(1.5);
        expect(issue.loc[1]).toEqual(1.5);

        issue = issues[1];
        expect(issue.type).toEqual('crossing_ways');
        expect(issue.entityIds).toHaveLength(2);

        expect(issue.loc).toHaveLength(2);
        expect(issue.loc[0]).toEqual(2.5);
        expect(issue.loc[1]).toEqual(2.5);
    });

    function createWayAndRelationWithOneCrossingPoint(wayTags, relTags) {
        var n1 = new iD.osmNode({id: 'n-1', loc: [1,1]});
        var n2 = new iD.osmNode({id: 'n-2', loc: [2,2]});
        var w1 = new iD.osmWay({id: 'w-1', nodes: ['n-1', 'n-2'], tags: wayTags});

        context.perform(
            iD.actionAddEntity(n1),
            iD.actionAddEntity(n2),
            iD.actionAddEntity(w1)
        );

        var n3 = new iD.osmNode({id: 'n-3', loc: [1,2]});
        var n4 = new iD.osmNode({id: 'n-4', loc: [2,1]});
        var n5 = new iD.osmNode({id: 'n-5', loc: [3,2]});
        var n6 = new iD.osmNode({id: 'n-6', loc: [2,3]});
        var w2 = new iD.osmWay({id: 'w-2', nodes: ['n-3', 'n-4', 'n-5'], tags: {}});
        var w3 = new iD.osmWay({id: 'w-3', nodes: ['n-5', 'n-6', 'n-3'], tags: {}});
        var r1 = new iD.osmRelation({id: 'r-1', members: [{id: 'w-2', type: 'way'}, {id: 'w-3', type: 'way'}], tags: relTags});

        context.perform(
            iD.actionAddEntity(n3),
            iD.actionAddEntity(n4),
            iD.actionAddEntity(n5),
            iD.actionAddEntity(n6),
            iD.actionAddEntity(w2),
            iD.actionAddEntity(w3),
            iD.actionAddEntity(r1)
        );
    }

    it('ignores road line crossing relation with building=yes without a type', function() {
        createWayAndRelationWithOneCrossingPoint({ highway: 'residential' }, { building: 'yes' });
        var issues = validate();
        expect(issues).toHaveLength(0);
    });

    it('ignores road line crossing type=building relation', function() {
        createWayAndRelationWithOneCrossingPoint({ highway: 'residential' }, { building: 'yes', type: 'building' });
        var issues = validate();
        expect(issues).toHaveLength(0);
    });

    it('ignores road line crossing waterway multipolygon relation', function() {
        createWayAndRelationWithOneCrossingPoint({ highway: 'residential' }, { waterway: 'river', type: 'multipolygon' });
        var issues = validate();
        expect(issues).toHaveLength(0);
    });

    it('flags road line crossing building multipolygon relation', function() {
        createWayAndRelationWithOneCrossingPoint({ highway: 'residential' }, { building: 'yes', type: 'multipolygon' });
        verifySingleCrossingIssue(validate(), null);
    });

    it('flags footway line crossing footway multipolygon relation', function() {
        createWayAndRelationWithOneCrossingPoint({ highway: 'footway' }, { highway: 'footway', type: 'multipolygon' });
        verifySingleCrossingIssue(validate(), {});
    });

    it('flags road line crossing footway multipolygon relation', function() {
        createWayAndRelationWithOneCrossingPoint({ highway: 'residential' }, { highway: 'footway', type: 'multipolygon' });
        verifySingleCrossingIssue(validate(), {});
    });

    it('flags railway line crossing footway multipolygon relation', function() {
        createWayAndRelationWithOneCrossingPoint({ railway: 'tram' }, { highway: 'footway', type: 'multipolygon' });
        verifySingleCrossingIssue(validate(), {});
    });

    it('flags waterway line crossing footway multipolygon relation', function() {
        createWayAndRelationWithOneCrossingPoint({ waterway: 'stream' }, { highway: 'footway', type: 'multipolygon' });
        verifySingleCrossingIssue(validate(), {});
    });

    it('flags an aeroway crosing another aeroway', function() {
        createWaysWithOneCrossingPoint({ aeroway: 'runway' }, { aeroway: 'taxiway' });
        verifySingleCrossingIssue(validate(), {});
    });

    it('flags an aeroway crosing a major road', function() {
        createWaysWithOneCrossingPoint({ aeroway: 'runway' }, { highway: 'motorway' });
        verifySingleCrossingIssue(validate(), { aeroway: 'aircraft_crossing' });
    });

    it('flags an aeroway crosing a service road', function() {
        createWaysWithOneCrossingPoint({ aeroway: 'runway' }, { highway: 'service' });
        verifySingleCrossingIssue(validate(), {});
    });

    it('flags an aeroway crosing a path', function() {
        createWaysWithOneCrossingPoint({ aeroway: 'runway' }, { highway: 'corridor' });
        verifySingleCrossingIssue(validate(), {});
    });

    it('flags an aeroway crosing a railway', function() {
        createWaysWithOneCrossingPoint({ aeroway: 'taxiway' }, { railway: 'disused' });
        verifySingleCrossingIssue(validate(), { aeroway: 'aircraft_crossing', railway: 'level_crossing' });
    });

    it('flags an aeroway crosing a waterway', function() {
        createWaysWithOneCrossingPoint({ aeroway: 'runway' }, { waterway: 'canal' });
        verifySingleCrossingIssue(validate(), null);
    });

    it('flags an aeroway crosing a building', function() {
        createWaysWithOneCrossingPoint({ aeroway: 'runway' }, { building: 'hangar' });
        verifySingleCrossingIssue(validate(), null);
    });

    describe('overlapping buildings without edge crossings (#10137)', function() {
        function addPolygonWay(id, coords, tags) {
            const nodeIds = coords.map((loc, idx) => {
                const nid = `${id}-n${idx}`;
                context.perform(iD.actionAddEntity(new iD.osmNode({ id: nid, loc })));
                return nid;
            });
            nodeIds.push(nodeIds[0]);
            context.perform(iD.actionAddEntity(new iD.osmWay({ id, nodes: nodeIds, tags })));
        }

        function assertBuildingOverlapIssue(issues, expectedLoc) {
            expect(issues[0].id).toEqual(issues[1].id);
            for (const issue of issues) {
                expect(issue.type).toEqual('crossing_ways');
                expect(issue.subtype).toEqual('building-building');
                expect(issue.entityIds).toHaveLength(2);
                expect(issue.loc).toEqual(expectedLoc);
                expect(issue.data.connectionTags).toBeNull();
            }
        }

        it('flags overlapping buildings sharing nodes without edge crossings', function() {
            // Building 1: square [0,0]-[4,0]-[4,4]-[0,4]
            // Building 2: shares [0,0] and [4,0], third vertex [2,2] is inside Building 1
            context.perform(
                iD.actionAddEntity(new iD.osmNode({ id: 'n1', loc: [0, 0] })),
                iD.actionAddEntity(new iD.osmNode({ id: 'n2', loc: [4, 0] })),
                iD.actionAddEntity(new iD.osmNode({ id: 'n3', loc: [4, 4] })),
                iD.actionAddEntity(new iD.osmNode({ id: 'n4', loc: [0, 4] })),
                iD.actionAddEntity(new iD.osmNode({ id: 'n5', loc: [2, 2] })),
                iD.actionAddEntity(new iD.osmWay({ id: 'w-1', nodes: ['n1', 'n2', 'n3', 'n4', 'n1'], tags: { building: 'yes' } })),
                iD.actionAddEntity(new iD.osmWay({ id: 'w-2', nodes: ['n1', 'n2', 'n5', 'n1'], tags: { building: 'yes' } }))
            );

            const issues = validate();
            expect(issues).toHaveLength(2);
            assertBuildingOverlapIssue(issues, [2, 2]);
        });

        it('flags building completely inside another building', function() {
            addPolygonWay('w-1', [[0, 0], [4, 0], [4, 4], [0, 4]], { building: 'yes' });
            addPolygonWay('w-2', [[1, 1], [3, 1], [3, 3], [1, 3]], { building: 'yes' });

            const issues = validate();
            expect(issues).toHaveLength(2);
            assertBuildingOverlapIssue(issues, [1, 1]);
        });

        it('flags overlapping building sharing all vertices via interior diagonal', function() {
            context.perform(
                iD.actionAddEntity(new iD.osmNode({ id: 'n1', loc: [0, 0] })),
                iD.actionAddEntity(new iD.osmNode({ id: 'n2', loc: [4, 0] })),
                iD.actionAddEntity(new iD.osmNode({ id: 'n3', loc: [4, 4] })),
                iD.actionAddEntity(new iD.osmNode({ id: 'n4', loc: [0, 4] })),
                iD.actionAddEntity(new iD.osmWay({ id: 'w-1', nodes: ['n1', 'n2', 'n3', 'n4', 'n1'], tags: { building: 'yes' } })),
                iD.actionAddEntity(new iD.osmWay({ id: 'w-2', nodes: ['n1', 'n2', 'n3', 'n1'], tags: { building: 'yes' } }))
            );

            const issues = validate();
            expect(issues).toHaveLength(2);
            assertBuildingOverlapIssue(issues, [2, 2]);
        });

        it('ignores adjacent buildings sharing a wall', function() {
            context.perform(
                iD.actionAddEntity(new iD.osmNode({ id: 'n1', loc: [0, 0] })),
                iD.actionAddEntity(new iD.osmNode({ id: 'n2', loc: [2, 0] })),
                iD.actionAddEntity(new iD.osmNode({ id: 'n3', loc: [2, 2] })),
                iD.actionAddEntity(new iD.osmNode({ id: 'n4', loc: [0, 2] })),
                iD.actionAddEntity(new iD.osmNode({ id: 'n5', loc: [4, 0] })),
                iD.actionAddEntity(new iD.osmNode({ id: 'n6', loc: [4, 2] })),
                iD.actionAddEntity(new iD.osmWay({ id: 'w-1', nodes: ['n1', 'n2', 'n3', 'n4', 'n1'], tags: { building: 'yes' } })),
                iD.actionAddEntity(new iD.osmWay({ id: 'w-2', nodes: ['n2', 'n5', 'n6', 'n3', 'n2'], tags: { building: 'yes' } }))
            );

            expect(validate()).toHaveLength(0);
        });

        it('ignores adjacent concave L-shaped building touching another in its notch', function() {
            context.perform(
                iD.actionAddEntity(new iD.osmNode({ id: 'n1', loc: [0, 0] })),
                iD.actionAddEntity(new iD.osmNode({ id: 'n2', loc: [4, 0] })),
                iD.actionAddEntity(new iD.osmNode({ id: 'n3', loc: [4, 2] })),
                iD.actionAddEntity(new iD.osmNode({ id: 'n4', loc: [2, 2] })),
                iD.actionAddEntity(new iD.osmNode({ id: 'n5', loc: [2, 4] })),
                iD.actionAddEntity(new iD.osmNode({ id: 'n6', loc: [0, 4] })),
                iD.actionAddEntity(new iD.osmNode({ id: 'n7', loc: [4, 4] })),
                iD.actionAddEntity(new iD.osmWay({ id: 'w-1', nodes: ['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n1'], tags: { building: 'yes' } })),
                iD.actionAddEntity(new iD.osmWay({ id: 'w-2', nodes: ['n4', 'n3', 'n7', 'n5', 'n4'], tags: { building: 'yes' } }))
            );

            expect(validate()).toHaveLength(0);
        });

        it('ignores a building inside the inner courtyard of a building multipolygon', function() {
            addPolygonWay('w-outer', [[0, 0], [10, 0], [10, 10], [0, 10]], {});
            addPolygonWay('w-inner', [[2, 2], [8, 2], [8, 8], [2, 8]], {});
            context.perform(iD.actionAddEntity(new iD.osmRelation({
                id: 'r-1',
                members: [
                    { id: 'w-outer', type: 'way', role: 'outer' },
                    { id: 'w-inner', type: 'way', role: 'inner' }
                ],
                tags: { type: 'multipolygon', building: 'yes' }
            })));
            addPolygonWay('w-courtyard-building', [[3, 3], [7, 3], [7, 7], [3, 7]], { building: 'yes' });

            expect(validate()).toHaveLength(0);
        });

        it('ignores enclosed building on a different layer', function() {
            addPolygonWay('w-1', [[0, 0], [4, 0], [4, 4], [0, 4]], { building: 'yes' });
            addPolygonWay('w-2', [[1, 1], [3, 1], [3, 3], [1, 3]], { building: 'yes', layer: '1' });

            expect(validate()).toHaveLength(0);
        });
    });
});
