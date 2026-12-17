import type { Field } from '@openstreetmap/id-tagging-schema';
import { select as d3_select } from 'd3-selection';

describe('iD.uiFieldCombo', () => {
    describe('semiCombo', () => {
        let context: iD.Context;
        let selection: d3.Selection<HTMLDivElement>;

        beforeEach(() => {
            context = iD.coreContext().assetPath('../dist/').init();
            selection = d3_select(document.createElement('div'));
        });

        it('filters out duplicates by default', () => {
            const field = iD.presetField('a', { key: 'destination:symbol', type: 'semiCombo' } as Field);
            const instance = iD.uiFieldCombo(field, context);
            selection.call(instance);
            instance.tags({ 'destination:symbol': 'none;none;Jurong East;none;Māngere' });

            expect(selection.selectAll('li.raw-value').nodes()).toHaveLength(3); // not 5
        });

        it('supports duplicates when allowDuplicates is true', () => {
            const field = iD.presetField('a', {
                key: 'destination:symbol',
                type: 'semiCombo',
                allowDuplicates: true
            } as Field);

            const onChange = vi.fn();

            const instance = iD.uiFieldCombo(field, context);
            selection.call(instance);

            let tags = { 'destination:symbol': 'none;none;Jurong East;none;Māngere' };
            instance.tags(tags);
            instance.on('change', onChange);

            expect(selection.selectAll('li.raw-value').nodes()).toHaveLength(5);

            // click the remove button from the 4th value
            selection.select('li.raw-value:nth-child(4) a.remove').dispatch('click');

            expect(onChange).toHaveBeenCalledTimes(1);
            expect(onChange).toHaveBeenCalledWith({
                // the `none` value at the correct index was deleted
                'destination:symbol': 'none;none;Jurong East;Māngere'
            });
        });

        it('does not add duplicates if the only difference is whitespace', () => {
            const field = iD.presetField('a', { key: 'destination', type: 'semiCombo' } as Field);

            const onChange = vi.fn();

            const instance = iD.uiFieldCombo(field, context);
            selection.call(instance);
            instance.tags({ destination: 'none; kirribilli' }); // space before value
            instance.on('change', onChange);

            const input = selection.selectAll('.form-field-input-wrap input');
            iD.utilGetSetValue(input, 'kirribilli'); // add the same value again
            input.dispatch('change');

            expect(onChange).toHaveBeenCalledTimes(1);
            expect(onChange).toHaveBeenCalledWith({
                destination: 'none;kirribilli' // whitespace was trimmed, no duplicate
            });
        });
    });

    describe('fields without taginfo suggestions', () => {
        let body: d3.Selection<HTMLElement>;
        let container: d3.Selection<HTMLElement>;
        let context: iD.Context;
        let values: ReturnType<typeof vi.fn>;

        beforeEach(() => {
            body = d3_select(document.body);
            container = body.append<HTMLElement>('div').attr('class', 'ideditor');
            context = iD.coreContext().assetPath('../dist/').init().container(container);
            values = vi.fn((_params, callback) => callback(null, [
                { value: 'roundabout', title: 'A roundabout (from the wiki)' },
                { value: 'jughandle', title: 'A jughandle (from the wiki)' },
                { value: 'yes', title: 'yes' }
            ]));
            iD.services.taginfo = { values } as unknown as typeof iD.services.taginfo;
        });

        afterEach(() => {
            // @ts-expect-error -- deleting a required prop
            delete iD.services.taginfo;
            body.selectAll('.combobox').remove();
            container.remove();
        });

        async function openDropdown(fieldDef: Partial<Field>) {
            const field = iD.presetField('junction_line', { key: 'junction', type: 'combo', ...fieldDef } as Field);
            const instance = iD.uiFieldCombo(field, context);
            container.append('div').call(instance);
            instance.tags({});
            await new Promise(resolve => { setTimeout(resolve, 0); });

            const input = container.select<HTMLInputElement>('input');
            input.node()!.focus();
            input.node()!.dispatchEvent(new KeyboardEvent('keydown', { keyCode: iD.utilKeybinding.keyCodes['↓'] }));
            input.node()!.dispatchEvent(new KeyboardEvent('keyup', { keyCode: iD.utilKeybinding.keyCodes['↓'] }));

            const options = body.selectAll<HTMLAnchorElement, unknown>('.combobox-option').nodes();
            return Object.fromEntries(options.map(node => [node.textContent, node.title]));
        }

        it('shows taginfo descriptions of the static options as hover text (#13003)', async () => {
            const titles = await openDropdown({ options: ['roundabout', 'circular', 'jughandle'], autoSuggestions: false });

            expect(values).toHaveBeenCalledTimes(1);
            expect(values.mock.calls[0][0]).toMatchObject({ key: 'junction', query: '' });
            expect(titles).toStrictEqual({
                roundabout: 'A roundabout (from the wiki)\nTag: junction=roundabout',
                circular: 'Tag: junction=circular',
                jughandle: 'A jughandle (from the wiki)\nTag: junction=jughandle'
            });
        });

        it('does not add taginfo values that are not static options', async () => {
            const titles = await openDropdown({ options: ['roundabout'], autoSuggestions: false });

            expect(Object.keys(titles)).toStrictEqual(['roundabout']);
        });
    });
});
