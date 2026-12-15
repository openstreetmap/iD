import { select as d3_select } from 'd3-selection';
import { setTimeout } from 'node:timers/promises';

describe('iD.validations.outdated_tags', function () {
    var context, _savedAreaKeys;

    beforeEach(() => {
        _savedAreaKeys = iD.osmAreaKeys;
        iD.osmSetAreaKeys({ landuse: {}, building: {} });
        iD.fileFetcher.cache().deprecated = [
          { old: { building: 'roof' }, replace: { building: 'roof', layer: '1' } },
          { old: { highway: 'no' } },
          { old: { highway: 'ford' }, replace: { ford: '*' } },
          { old: { amenity: 'bench', capacity: '*' }, replace: { amenity: 'bench', seats: '$1' } },
          { old: { oldKey1: '*', oldKey2: '*' }, replace: { newKey1: '$1', newKey2: '$2' } }
        ];
        iD.services.nsi = {
            status: () => 'ok',
            upgradeTags: (tags) => {
                // mock implementation of NSI: All it does it suggest
                // adding `brand:wikidata` if there's a matching `brand`.
                const NSI = { 'Fish Bowl': 'Q110785465' };
                if (tags.brand && NSI[tags.brand] && tags['brand:wikidata'] !== NSI[tags.brand]) {
                    return {
                        matched: {
                            mainTag: 'brand:wikidata',
                            tags: { 'brand:wikidata': NSI[tags.brand] },
                        },
                        newTags: { ...tags, 'brand:wikidata': NSI[tags.brand] }
                    };
                }
            },
        };
    });

    afterEach(() => {
        iD.osmSetAreaKeys(_savedAreaKeys);
        iD.fileFetcher.cache().deprecated = [];
        delete iD.services.nsi;
    });

    beforeEach(function() {
        context = iD.coreContext().init();
    });


    function createWay(tags) {
        var n1 = new iD.osmNode({id: 'n-1', loc: [4,4]});
        var n2 = new iD.osmNode({id: 'n-2', loc: [4,5]});
        var w = new iD.osmWay({id: 'w-1', nodes: ['n-1', 'n-2'], tags: tags});

        context.perform(
            iD.actionAddEntity(n1),
            iD.actionAddEntity(n2),
            iD.actionAddEntity(w)
        );
    }

    function createClosedWay(tags) {
        var n1 = new iD.osmNode({id: 'n-1', loc: [4,4]});
        var n2 = new iD.osmNode({id: 'n-2', loc: [4,5]});
        var n3 = new iD.osmNode({id: 'n-3', loc: [5,5]});
        var w = new iD.osmWay({id: 'w-1', nodes: ['n-1', 'n-2', 'n-3', 'n-1'], tags: tags});

        context.perform(
            iD.actionAddEntity(n1),
            iD.actionAddEntity(n2),
            iD.actionAddEntity(n3),
            iD.actionAddEntity(w)
        );
    }

    function createRelation(wayTags, relationTags) {
        var n1 = new iD.osmNode({id: 'n-1', loc: [4,4]});
        var n2 = new iD.osmNode({id: 'n-2', loc: [4,5]});
        var n3 = new iD.osmNode({id: 'n-3', loc: [5,5]});
        var w = new iD.osmWay({id: 'w-1', nodes: ['n-1', 'n-2', 'n-3', 'n-1'], tags: wayTags});
        var r = new iD.osmRelation({id: 'r-1', members: [{id: 'w-1'}], tags: relationTags});

        context.perform(
            iD.actionAddEntity(n1),
            iD.actionAddEntity(n2),
            iD.actionAddEntity(n3),
            iD.actionAddEntity(w),
            iD.actionAddEntity(r)
        );
    }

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
        var validator = iD.validationOutdatedTags(context);
        await setTimeout(20);
        var issues = validate(validator);
        expect(issues).toHaveLength(0);
    });

    it('has no errors on good tags', async () => {
        createWay({'highway': 'unclassified'});
        var validator = iD.validationOutdatedTags(context);
        await setTimeout(20);
        var issues = validate(validator);
        expect(issues).toHaveLength(0);
    });

    it('flags deprecated tag with replacement', async () => {
        createWay({'highway': 'ford'});
        var validator = iD.validationOutdatedTags(context);
        await setTimeout(20);
        var issues = validate(validator);
        expect(issues).toHaveLength(1);
        var issue = issues[0];
        expect(issue.type).toEqual('outdated_tags');
        expect(issue.subtype).toEqual('deprecated_tags');
        expect(issue.severity).toEqual('warning');
        expect(issue.entityIds).toHaveLength(1);
        expect(issue.entityIds[0]).toEqual('w-1');
    });

    it('flags deprecated tag with no replacement', async () => {
        createWay({'highway': 'no'});
        var validator = iD.validationOutdatedTags(context);
        await setTimeout(20);
        var issues = validate(validator);
        expect(issues).toHaveLength(1);
        var issue = issues[0];
        expect(issue.type).toEqual('outdated_tags');
        expect(issue.subtype).toEqual('deprecated_tags');
        expect(issue.severity).toEqual('warning');
        expect(issue.entityIds).toHaveLength(1);
        expect(issue.entityIds[0]).toEqual('w-1');
    });

    it('flags deprecated tag with transfer replacement', async () => {
        createWay({'amenity': 'bench', 'capacity': '4'});
        var validator = iD.validationOutdatedTags(context);
        await setTimeout(20);
        var issues = validate(validator);
        expect(issues).toHaveLength(1);
        var issue = issues[0];
        expect(issue.type).toEqual('outdated_tags');
        expect(issue.subtype).toEqual('deprecated_tags');
        expect(issue.severity).toEqual('warning');
        expect(issue.entityIds).toHaveLength(1);
        expect(issue.entityIds[0]).toEqual('w-1');
        issues[0].dynamicFixes()[0].onClick(context);
        expect(context.graph().entity('w-1').tags).toStrictEqual({
            amenity: 'bench',
            seats: '4'
        });
    });

    it('flags deprecated tag with multiple transfer tags', async () => {
        createWay({'oldKey1': 'foo', 'oldKey2': 'bar'});
        var validator = iD.validationOutdatedTags(context);
        await setTimeout(20);
        var issues = validate(validator);
        expect(issues).toHaveLength(1);
        var issue = issues[0];
        expect(issue.type).toEqual('outdated_tags');
        expect(issue.subtype).toEqual('deprecated_tags');
        expect(issue.severity).toEqual('warning');
        expect(issue.entityIds).toHaveLength(1);
        expect(issue.entityIds[0]).toEqual('w-1');
        issues[0].dynamicFixes()[0].onClick(context);
        expect(context.graph().entity('w-1').tags).toStrictEqual({
            newKey1: 'foo',
            newKey2: 'bar'
        });
    });

    it('ignores way with no relations', async () => {
        createWay({});
        var validator = iD.validationOutdatedTags(context);
        await setTimeout(20);
        var issues = validate(validator);
        expect(issues).toHaveLength(0);
    });

    it('ignores multipolygon tagged on the relation', async () => {
        createRelation({}, { type: 'multipolygon', building: 'yes' });
        var validator = iD.validationOutdatedTags(context);
        await setTimeout(20);
        var issues = validate(validator);
        expect(issues).toHaveLength(0);
    });

    it('flags suggestions from NSI', async () => {
        createWay({ amenity: 'fast_food', brand: 'Fish Bowl' });
        const validator = iD.validationOutdatedTags(context);
        await setTimeout(20);
        const issues = validate(validator);

        expect(issues).toHaveLength(1);
        expect(issues[0]).toMatchObject({
            type: 'outdated_tags',
            subtype: 'noncanonical_brand',
            severity: 'warning',
            entityIds: ['w-1'],
        });

        // click on "Upgrade Tags"
        issues[0].dynamicFixes()[0].onClick(context);
        expect(context.graph().entity('w-1').tags).toStrictEqual({
            amenity: 'fast_food',
            brand: 'Fish Bowl',
            'brand:wikidata': 'Q110785465', // added
        });
    });

    it('adds a not:brand:wikidata tag if an NSI suggestion is rejected', async () => {
        createWay({ amenity: 'fast_food', brand: 'Fish Bowl' });
        const validator = iD.validationOutdatedTags(context);
        await setTimeout(20);
        const issues = validate(validator);

        expect(issues).toHaveLength(1);

        // click on "Tag as not the same as 'Fish Bowl'"
        issues[0].dynamicFixes()[1].onClick(context);
        expect(context.graph().entity('w-1').tags).toStrictEqual({
            amenity: 'fast_food',
            brand: 'Fish Bowl',
            'not:brand:wikidata': 'Q110785465', // added
        });
    });

    it('preserves existing values in the not:brand:wikidata tag if an NSI suggestion is rejected', async () => {
        createWay({
            amenity: 'fast_food',
            brand: 'Fish Bowl',
            'not:brand:wikidata': 'existing_value',
        });
        const validator = iD.validationOutdatedTags(context);
        await setTimeout(20);
        const issues = validate(validator);

        expect(issues).toHaveLength(1);

        // click on "Tag as not the same as 'Fish Bowl'"
        issues[0].dynamicFixes()[1].onClick(context);
        expect(context.graph().entity('w-1').tags).toStrictEqual({
            amenity: 'fast_food',
            brand: 'Fish Bowl',
            'not:brand:wikidata': 'existing_value;Q110785465', // modified
        });
    });

    it('generates 2 separate issues for deprecated tags and NSI suggestions', async () => {
        createWay({ highway: 'ford', amenity: 'fast_food', brand: 'Fish Bowl' });
        const validator = iD.validationOutdatedTags(context);
        await setTimeout(20);
        const issues = validate(validator);

        expect(issues).toHaveLength(2);
        expect(issues[0]).toMatchObject({
            type: 'outdated_tags',
            subtype: 'deprecated_tags',
            severity: 'warning',
            entityIds: ['w-1'],
        });
        expect(issues[1]).toMatchObject({
            type: 'outdated_tags',
            subtype: 'noncanonical_brand',
            severity: 'warning',
            entityIds: ['w-1'],
        });

        // click on "Upgrade Tags" (to fix the deprecated issue)
        issues[0].dynamicFixes()[0].onClick(context);
        expect(context.graph().entity('w-1').tags).toStrictEqual({
            amenity: 'fast_food',
            brand: 'Fish Bowl',
            // brand:wikidata not added yet
            ford: 'yes' // tag upgraded
        });

        // click on "Upgrade Tags" (to fix the NSI suggestion)
        issues[1].dynamicFixes()[0].onClick(context);
        expect(context.graph().entity('w-1').tags).toStrictEqual({
            amenity: 'fast_food',
            brand: 'Fish Bowl',
            'brand:wikidata': 'Q110785465', // added
            ford: 'yes' // tag already added
        });
    });

    it('includes unchanged context tags of deprecation rule in tag reference', async () => {
        createWay({ building: 'roof' });
        const validator = iD.validationOutdatedTags(context);
        await setTimeout(20);
        const issues = validate(validator);
        expect(issues).toHaveLength(1);
        const selection = d3_select(document.createElement('div'));
        issues[0].reference(selection);
        const tagReference = selection.selectAll('table .tagDiff-row').data();
        expect(tagReference).toHaveLength(2);
        expect(tagReference.some(ref => ref.type === '+' && ref.key === 'layer')).toBeTruthy();
        expect(tagReference.some(ref => ref.type === '~' && ref.key === 'building')).toBeTruthy();
    });

    it('does not raise an error in valid situations', async () => {
        createWay({ building: 'roof', layer: '1' });
        const validator = iD.validationOutdatedTags(context);
        await setTimeout(20);
        expect(validate(validator)).toHaveLength(0);
    });

    it('generates 2 separate issues for incomplete tags and NSI suggestions', async () => {
        createWay({ building: 'roof', amenity: 'fast_food', brand: 'Fish Bowl' });
        const validator = iD.validationOutdatedTags(context);
        await setTimeout(20);
        const issues = validate(validator);

        expect(issues).toHaveLength(2);
        expect(issues[0]).toMatchObject({
            type: 'outdated_tags',
            subtype: 'incomplete_tags',
            severity: 'warning',
            entityIds: ['w-1'],
        });
        expect(issues[1]).toMatchObject({
            type: 'outdated_tags',
            subtype: 'noncanonical_brand',
            severity: 'warning',
            entityIds: ['w-1'],
        });

        // click on "Upgrade Tags" (to fix the incomplete_tags issue)
        issues[0].dynamicFixes()[0].onClick(context);
        expect(context.graph().entity('w-1').tags).toStrictEqual({
            amenity: 'fast_food',
            brand: 'Fish Bowl',
            // brand:wikidata not added yet
            building: 'roof',
            layer: '1', // tag added
        });

        // click on "Upgrade Tags" (to fix the NSI suggestion)
        issues[1].dynamicFixes()[0].onClick(context);
        expect(context.graph().entity('w-1').tags).toStrictEqual({
            amenity: 'fast_food',
            brand: 'Fish Bowl',
            'brand:wikidata': 'Q110785465', // added
            building: 'roof',
            layer: '1', // tag already added
        });
    });

    it('flags redundant area=yes on a closed way with an area-implying tag and removes it on fix', async () => {
        createClosedWay({ landuse: 'farmland', area: 'yes' });
        const validator = iD.validationOutdatedTags(context);
        await setTimeout(20);
        const issues = validate(validator);

        expect(issues).toHaveLength(1);
        expect(issues[0]).toMatchObject({
            type: 'outdated_tags',
            subtype: 'redundant_area_tag',
            severity: 'warning',
            entityIds: ['w-1'],
        });

        issues[0].dynamicFixes()[0].onClick(context);
        expect(context.graph().entity('w-1').tags).toStrictEqual({
            landuse: 'farmland',
        });
    });

    it('flags redundant area=yes on a closed way with highway=services', async () => {
        createClosedWay({ highway: 'services', area: 'yes' });
        const validator = iD.validationOutdatedTags(context);
        await setTimeout(20);
        const issues = validate(validator);

        expect(issues).toHaveLength(1);
        expect(issues[0].subtype).toBe('redundant_area_tag');
    });

    it('flags redundant area=yes on a multipolygon relation with an area-implying tag', async () => {
        createRelation({}, { type: 'multipolygon', landuse: 'grass', area: 'yes' });
        const validator = iD.validationOutdatedTags(context);
        await setTimeout(20);
        const issues = validate(validator);

        expect(issues).toHaveLength(1);
        expect(issues[0].subtype).toBe('redundant_area_tag');
        expect(issues[0].entityIds).toEqual(['r-1']);
    });

    it('does not flag area=yes when no other tag implies an area (e.g. highway=pedestrian)', async () => {
        createClosedWay({ highway: 'pedestrian', area: 'yes' });
        const validator = iD.validationOutdatedTags(context);
        await setTimeout(20);
        expect(validate(validator)).toHaveLength(0);
    });

    it('does not flag redundant area=yes on an unclosed way', async () => {
        createWay({ landuse: 'farmland', area: 'yes' });
        const validator = iD.validationOutdatedTags(context);
        await setTimeout(20);
        expect(validate(validator)).toHaveLength(0);
    });
});
