import { select as d3_select } from 'd3-selection';

describe('iD.uiConflicts', () => {
    const way = new iD.osmWay({ id: 'w3711', version: 1 });
    let container, createObjectURL;

    beforeEach(() => {
        // uiConflicts modifies a changeset, which is frozen in debug mode
        iD.setDebug(false);
        container = d3_select('body').append('div');
        // not implemented by jsdom
        createObjectURL = window.URL.createObjectURL;
        window.URL.createObjectURL = () => 'blob:';
    });

    afterEach(() => {
        iD.setDebug(true);
        container.remove();
        window.URL.createObjectURL = createObjectURL;
    });

    function render(currentGraph) {
        const context = {
            connection: () => iD.serviceOsm,
            graph: () => currentGraph,
            history: () => ({ base: () => new iD.coreGraph([way]) })
        };
        const conflicts = iD.uiConflicts(context)
            .conflictList([{ id: way.id, name: 'way 3711', details: [], choices: [] }])
            .origChanges({ created: [], modified: [], deleted: [] });
        container.call(conflicts);
        return container.select('.conflict-description');
    }

    it('links to the affected object on osm.org', () => {
        const link = render(new iD.coreGraph([way]));
        expect(link.text()).toBe('way 3711');
        expect(link.attr('href')).toBe(iD.serviceOsm.entityURL(way));
        expect(link.attr('href')).toMatch(/\/way\/3711$/);
        expect(link.attr('target')).toBe('_blank');
    });

    it('links to the affected object if it is deleted in the current graph', () => {
        const link = render(new iD.coreGraph([way]).remove(way));
        expect(link.attr('href')).toMatch(/\/way\/3711$/);
    });
});
