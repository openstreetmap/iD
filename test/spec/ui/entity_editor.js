import { select as d3_select } from 'd3-selection';

describe('iD.uiEntityEditor', function () {
    beforeEach(function () {
        iD.fileFetcher.cache().preset_presets = {
            'vertex_only': { tags: { highway: 'crossing' }, geometry: ['vertex'], name: 'Crossing', searchable: false },
        };
    });

    it('refreshes selected entity details when history merge fires', async () => {
        await iD.presetManager.ensureLoaded(true);
        const container = d3_select(document.createElement('div'));
        const selection = container.append('div');
        const context = iD.coreContext().assetPath('../dist/').init().container(container);

        context.history().merge([
            new iD.osmNode({ id: 'n1', loc: [0, 0], tags: { crossing: 'marked', highway: 'crossing' } })
        ]);

        const editor = iD.uiEntityEditor(context)
            .state('select')
            .entityIDs(['n1']);

        editor(selection);

        expect(editor.presets()[0].id).toBe('point');

        context.history().merge([
            new iD.osmWay({ id: 'w1', nodes: ['n1', 'n2'] })
        ]);

        expect(editor.presets()[0].id).toBe('vertex_only');
    });

    it('identifies a non-searchable preset in Feature Type and clears the hint for a searchable preset', async () => {
        await iD.presetManager.ensureLoaded(true);
        const container = d3_select(document.createElement('div'));
        const selection = container.append('div');
        const context = iD.coreContext().assetPath('../dist/').init().container(container);
        context.history().merge([
            new iD.osmNode({ id: 'n1', loc: [0, 0], tags: { highway: 'crossing' } }),
            new iD.osmNode({ id: 'n2', loc: [0, 1] }),
            new iD.osmNode({ id: 'n3', loc: [1, 1] }),
            new iD.osmWay({ id: 'w1', nodes: ['n1', 'n2'] })
        ]);

        const editor = iD.uiEntityEditor(context).state('select').entityIDs(['n1']);
        editor(selection);
        const featureType = selection.select('.section-feature-type');
        const labels = () => featureType.selectAll('.namepart').nodes().map(node => node.textContent);

        expect(labels()).toEqual(['Crossing', 'Not shown in preset search']);

        editor.entityIDs(['n3']);
        editor(selection);

        expect(labels()).toEqual(['Point']);
    });
});
