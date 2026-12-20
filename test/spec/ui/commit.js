import { select as d3_select } from 'd3-selection';
import { fn } from '@vitest/spy';

describe('iD.uiCommit', function() {
    var container, context;

    beforeEach(async function() {
        iD.fileFetcher.cache().preset_fields = {
            comment: { key: 'comment', type: 'textarea', label: 'Comment' },
            source: { key: 'source', type: 'semiCombo', label: 'Source' },
            hashtags: { key: 'hashtags', type: 'semiCombo', label: 'Hashtags' }
        };
        await iD.presetManager.ensureLoaded(true);
        container = d3_select('body').append('div');
        context = iD.coreContext().assetPath('../dist/').init().container(container);
        context.defaultChangesetComment('Test changeset comment');
        iD.prefs('disclosure.changes-list.expanded', 'false');
        var osmStub = {
            userDetails: function(cb) {
                cb(null, { id: 1, display_name: 'tester', changesets_count: 10 });
            },
            userChangesets: function(cb) {
                cb(null, []);
            },
            userURL: function(name) { return 'https://osm.org/user/' + name; },
            maxChangesetElements: function() { return 10000; },
            maxWayNodes: function() { return 2000; },
            maxRelationMembers: function() { return 32000; },
            getClosedIDs: function() { return []; },
            isDataLoaded: function() { return true; }
        };
        context.connection = function() { return osmStub; };
        context.uploader().save = fn();
    });

    afterEach(function() {
        iD.prefs('disclosure.changes-list.expanded', null);
        container.remove();
    });

    it('disables upload while validation is in progress and keeps it disabled for tagless nodes (#9553)', async () => {
        var taglessNode = new iD.osmNode({ id: 'n-1', loc: [0, 0] });
        context.perform(iD.actionAddEntity(taglessNode), 'add tagless node');

        var commit = iD.uiCommit(context);
        container.call(commit);

        // Immediately after rendering (before async validation finishes), upload must be disabled
        expect(container.select('.save-button').classed('disabled')).toBe(true);

        // Wait for async validation to finish
        await context.validator().validate();

        // After validation completes, commit re-renders with error section and keeps upload disabled
        expect(container.select('.error-section').empty()).toBe(false);
        expect(container.select('.save-button').classed('disabled')).toBe(true);
    });

    it('enables upload automatically once validation completes without errors (#9553)', async () => {
        var taggedNode = new iD.osmNode({ id: 'n-1', loc: [0, 0], tags: { amenity: 'bench' } });
        context.perform(iD.actionAddEntity(taggedNode), 'add bench');

        var commit = iD.uiCommit(context);
        container.call(commit);

        // Disabled while validation is still running
        expect(container.select('.save-button').classed('disabled')).toBe(true);

        // Wait for async validation to finish
        await context.validator().validate();

        // Automatically re-rendered and enabled
        expect(container.select('.error-section').empty()).toBe(true);
        expect(container.select('.save-button').classed('disabled')).toBe(false);
    });
});
