import { select as d3_select } from 'd3-selection';
import addressFormats from '../../../../data/address_formats.json';

describe('iD.uiFieldAddress', () => {
    let context, selection, address, input;
    let savedFormats;

    beforeEach(async () => {
        savedFormats = iD.fileFetcher.cache().address_formats;
        iD.fileFetcher.cache().address_formats = addressFormats;
        const field = iD.presetField('address', { key: 'addr', type: 'address' });
        vi.spyOn(iD.presetManager, 'field').mockReturnValue(field);
        vi.spyOn(field, 't').mockImplementation(key => key.split('.').pop());
        vi.spyOn(field, 'hasTextForStringId').mockReturnValue(false);

        selection = d3_select(document.createElement('div'));
        context = iD.coreContext().assetPath('../dist/').init().container(selection);
        context.history().merge([
            new iD.osmNode({ id: 'n1', loc: [23.36, 42.65] })
        ]);

        address = iD.uiFieldAddress(field, context).entityIDs(['n1']);
        address.tags({});
        selection.call(address);
        await iD.fileFetcher.get('address_formats');
        input = selection.select('.addr-street\\+place');
    });

    afterEach(() => {
        vi.restoreAllMocks();
        iD.fileFetcher.cache().address_formats = savedFormats;
    });

    it.each(['street', 'place'])('shows the current addr:%s tag for the same displayed value', type => {
        address.tags({ ['addr:' + type]: 'Example' });
        expect(input.property('value')).toBe('Example');
        expect(selection.select('.addr-tag').text()).toBe('addr:' + type);
        expect(input.attr('aria-label')).toBe(type);
        expect(input.node().parentNode.nextElementSibling.textContent).toBe('addr:' + type);
    });

    it('updates the indicator when the tags change and clears it when empty', () => {
        address.tags({ 'addr:place': 'Example' });
        expect(selection.select('.addr-tag').text()).toBe('addr:place');
        address.tags({ 'addr:street': 'Example' });
        expect(selection.select('.addr-tag').text()).toBe('addr:street');
        address.tags({});
        expect(selection.selectAll('.addr-tag').size()).toBe(0);
        expect(input.attr('aria-label')).toBe('street / place');
    });

    it('shows the tag used by a typed value without changing the tagging logic', () => {
        const onChange = vi.fn();
        address.on('change', onChange);
        input.property('value', 'Example').dispatch('input');
        expect(selection.select('.addr-tag').text()).toBe('addr:street');
        expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ 'addr:street': 'Example', 'addr:place': undefined }), true);
        input.property('value', '').dispatch('input');
        expect(selection.selectAll('.addr-tag').size()).toBe(0);
    });

    it('does not add an indicator to a country format with a dedicated street field', () => {
        context.history().merge([new iD.osmNode({ id: 'n2', loc: [151.21, -33.87] })]);
        address.entityIDs(['n2']).tags({ 'addr:street': 'Example' });
        selection.call(address);
        expect(selection.select('.addr-street').property('value')).toBe('Example');
        expect(selection.selectAll('.addr-tag').size()).toBe(0);
    });

    it('does not show a specific tag for mixed values', () => {
        address.tags({ 'addr:street': ['A', 'B'] });
        expect(selection.selectAll('.addr-tag').size()).toBe(0);
        expect(input.attr('aria-label')).toBe('street / place');
    });
});
