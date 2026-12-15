import { select as d3_select, selectAll as d3_selectAll } from 'd3-selection';

describe('iD.uiSectionRawTagEditor', function() {
    let taglist;
    /** @type {d3.Selection} */
    let element;
    let entity;
    let context;

    function render(tags) {
        taglist = iD.uiSectionRawTagEditor('raw-tag-editor', context)
            .entityIDs([entity.id])
            .presets([{isFallback: function() { return false; }}])
            .tags(tags)
            .expandedByDefault(true);

        element = d3_select('body')
            .append('div')
            .attr('class', 'ui-wrap')
            .call(taglist.render);
    }

    beforeEach(function () {
        entity = new iD.osmNode({id: 'n12345'});
        context = iD.coreContext().assetPath('../dist/').init();
        context.history().merge([entity]);
        render({highway: 'residential'});
    });

    afterEach(function () {
        d3_selectAll('.ui-wrap')
            .remove();
    });


    it('creates input elements for each key-value pair', function () {
        expect(element.selectAll('input[title=highway]').size()).toBeGreaterThan(0);
        expect(element.selectAll('input[title=residential]').size()).toBeGreaterThan(0);
    });

    it('creates a pair of empty input elements if the entity has no tags', function () {
        element.remove();
        render({});
        expect(element.selectAll('.tag-list li').nodes().length).toEqual(1);
        expect(element.select('.tag-list').selectAll('input.value').property('value')).toBe('');
        expect(element.select('.tag-list').selectAll('input.key').property('value')).toBe('');
    });

    it('adds pair of empty input elements at end of list', () => {
        expect(element.selectAll('.tag-list li').nodes().length).toEqual(2);
        expect(element.select('.tag-list').selectAll('input').nodes()[2].value).toBe('');
        expect(element.select('.tag-list').selectAll('input').nodes()[3].value).toBe('');
    });

    it('moves focus to the value input when pressing equals in the key input', function() {
        element.remove();
        render({});
        var key = element.select('.tag-list input.key');
        var value = element.select('.tag-list input.value');
        iD.utilTriggerEvent(key,'keydown', { key: '=' });
        expect(document.activeElement).toBe(value.node());
    });

    it('removes tags when clicking the remove button', async () => {
        const tags = new Promise(cb => {
            taglist.on('change', (_, tags) => cb(tags));
        });
        iD.utilTriggerEvent(element.selectAll('button.remove'), 'mousedown', { button: 0 });
        expect(await tags).toEqual({highway: undefined});
    });

    it('converts line breaks to the pictorial representation when rendering', async () => {
        element.remove();
        render({ inscription: 'ON THIS SITE\nIN 1897' }); // n8001552365
        const input = element.selectAll('.tag-list input.value');

        expect(input.property('value')).toBe('ON THIS SITE\u240aIN 1897');

        const tags = new Promise(cb => {
            taglist.on('change', (_, tags) => cb(tags));
        });

        // modify the value value
        input.property('value', 'ON THIS SITE\u240aIN 1897 NOTHING\u240aHAPPENED\u240a');
        iD.utilTriggerEvent(input, 'change');
        expect(await tags).toEqual({ inscription: 'ON THIS SITE\nIN 1897 NOTHING\nHAPPENED' });
        // the trailing \n is intentionally trimmed
    });

    describe('text view', function() {
        it('keeps an incomplete line when the window loses focus', function() {
            var textarea = element.select('textarea.tag-text').node();
            textarea.focus();
            textarea.value = 'highway=residential\nname';

            // switching to another browser tab blurs the textarea, but it stays the active element
            textarea.dispatchEvent(new FocusEvent('blur'));

            expect(document.activeElement).toBe(textarea);
            expect(element.select('textarea.tag-text').property('value')).toBe('highway=residential\nname');
        });

        it('applies changes when focus moves elsewhere', async () => {
            const tags = new Promise(cb => {
                taglist.on('change', (_, tags) => cb(tags));
            });
            var textarea = element.select('textarea.tag-text').node();
            textarea.focus();
            textarea.value = 'highway=residential\nname=Main Street';
            textarea.blur();

            expect(await tags).toEqual({name: 'Main Street'});
        });
    });

    describe('multiple selection display', function() {
        it('shows value and unset counts in placeholder and dropdown', function() {
            var n1 = new iD.osmNode({ id: 'n1', tags: { lit: 'yes', surface: 'paved' } });
            var n2 = new iD.osmNode({ id: 'n2', tags: { lit: 'yes', surface: 'asphalt' } });
            var n3 = new iD.osmNode({ id: 'n3', tags: { lit: 'no' } });
            var n4 = new iD.osmNode({ id: 'n4', tags: {} });
            context.history().merge([n1, n2, n3, n4]);
            var combinedTags = iD.utilCombinedTags(['n1', 'n2', 'n3', 'n4'], context.graph());

            element.remove();
            taglist = iD.uiSectionRawTagEditor('raw-tag-editor', context)
                .entityIDs(['n1', 'n2', 'n3', 'n4'])
                .presets([{isFallback: function() { return false; }}])
                .tags(combinedTags)
                .expandedByDefault(true);

            element = d3_select('body')
                .append('div')
                .attr('class', 'ui-wrap');
            context.container(element);
            element.call(taglist.render);

            var litInput = element.selectAll('.tag-row')
                .filter(d => d.key === 'lit')
                .select('input.value');
            expect(litInput.attr('placeholder')).toBe('2 values, 1 unset');

            var surfaceInput = element.selectAll('.tag-row')
                .filter(d => d.key === 'surface')
                .select('input.value');
            expect(surfaceInput.attr('placeholder')).toBe('2 values, 2 unset');

            // Open the combobox dropdown for lit via focus + ArrowDown
            expect(litInput.classed('combobox-input')).toBe(true);
            litInput.node().focus();
            expect(document.activeElement).toBe(litInput.node());
            litInput.node().dispatchEvent(new FocusEvent('focus'));
            litInput.node().dispatchEvent(new KeyboardEvent('keydown', { keyCode: 40 }));
            litInput.node().dispatchEvent(new KeyboardEvent('keyup', { keyCode: 40 }));

            var options = element.selectAll('.combobox-option').nodes().map(n => n.textContent.trim());
            expect(options).toContain('yes (2)');
            expect(options).toContain('no (1)');
            expect(options).toContain('unset (1)');
        });
    });
});
