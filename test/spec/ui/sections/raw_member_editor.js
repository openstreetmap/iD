import { select as d3_select, selectAll as d3_selectAll } from 'd3-selection';

describe('iD.uiSectionRawMemberEditor', function() {
    let context;
    let editor;
    let element;
    let relation;

    beforeEach(function() {
        const w1 = new iD.osmWay({ id: 'w1', nodes: [] });
        const w2 = new iD.osmWay({ id: 'w2', nodes: [] });
        relation = new iD.osmRelation({
            id: 'r1',
            tags: { type: 'multipolygon' },
            members: [
                { id: 'w1', type: 'way', role: '' },
                { id: 'w2', type: 'way', role: '' }
            ]
        });

        context = iD.coreContext().assetPath('../dist/').init();
        context.history().merge([w1, w2, relation]);

        editor = iD.uiSectionRawMemberEditor(context)
            .entityIDs([relation.id]);

        element = d3_select('body')
            .append('div')
            .attr('class', 'ui-wrap')
            .call(editor.render);

        context.history().on('change.test-raw-member-editor', function() {
            editor.reRender();
        });
    });

    afterEach(function() {
        context.history().on('change.test-raw-member-editor', null);
        d3_selectAll('.ui-wrap').remove();
    });

    it('keeps the second role input focused when committing the first role on blur (#9517)', function() {
        const inputs = element.selectAll('input.member-role').nodes();
        expect(inputs).toHaveLength(2);

        const firstInput = inputs[0];
        const secondInput = inputs[1];

        firstInput.focus();
        firstInput.value = 'outer';

        // Moving focus to the second role input blurs the first input,
        // which updates the relation and triggers a re-render.
        secondInput.focus();

        expect(context.entity('r1').members[0].role).toBe('outer');
        expect(secondInput.isConnected).toBe(true);
        expect(document.activeElement).toBe(secondInput);
        expect(element.selectAll('input.member-role').nodes()[1]).toBe(secondInput);

        // Editing the second role immediately works without refocusing
        secondInput.value = 'inner';
        secondInput.blur();

        expect(context.entity('r1').members[1].role).toBe('inner');
    });

    it('re-renders when a member is removed', function() {
        expect(element.selectAll('input.member-role').nodes()).toHaveLength(2);

        context.perform(iD.actionDeleteMember('r1', 0));

        expect(context.entity('r1').members).toHaveLength(1);
        expect(element.selectAll('input.member-role').nodes()).toHaveLength(1);
    });

    it('updates role inputs when undo reverts a role change', function() {
        const inputs = element.selectAll('input.member-role').nodes();
        inputs[0].focus();
        inputs[0].value = 'outer';
        inputs[0].blur();

        expect(context.entity('r1').members[0].role).toBe('outer');
        expect(element.selectAll('input.member-role').nodes()[0].value).toBe('outer');

        context.undo();

        expect(context.entity('r1').members[0].role).toBe('');
        expect(element.selectAll('input.member-role').nodes()[0].value).toBe('');
    });
});
