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

        describe('raw/known values', () => {
            const field = iD.presetField('surface', {
                key: 'surface',
                type: 'combo',
                options: ['concrete', 'fibre_reinforced_polymer_grate']
            } as Field);

            it('renders values from id-tagging-schema with .known-value', () => {
                const instance = iD.uiFieldCombo(field, context);
                selection.call(instance);
                instance.tags({ surface: 'fibre_reinforced_polymer_grate' });

                expect(selection.node()?.querySelector('.raw-value')).toBeFalsy();
                expect(selection.node()?.querySelector('.known-value')).toBeTruthy();
                expect(selection.node()?.querySelector<HTMLInputElement>('.known-value')?.value).toBe('FRP Decking'); // translation shown
            });

            it('renders other unknown values with .raw-value', () => {
                const instance = iD.uiFieldCombo(field, context);
                selection.call(instance);
                instance.tags({ surface: 'tYpo' });

                expect(selection.node()?.querySelector('.known-value')).toBeFalsy();
                expect(selection.node()?.querySelector('.raw-value')).toBeTruthy();
                expect(selection.node()?.querySelector<HTMLInputElement>('.raw-value')?.value).toBe('tYpo'); // raw tag-value shown
            });

            it('renders everything with .raw-value if there is no field.options', () => {
                const field = iD.presetField('incline', {
                    key: 'incline',
                    type: 'combo',
                } as Field);
                const instance = iD.uiFieldCombo(field, context);
                selection.call(instance);
                instance.tags({ incline: '12%' });

                expect(selection.node()?.querySelector('.known-value')).toBeFalsy();
                expect(selection.node()?.querySelector<HTMLInputElement>('.raw-value')?.value).toBe('12%');
            });
        });
    });
});
