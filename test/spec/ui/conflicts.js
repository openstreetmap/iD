import { select as d3_select } from 'd3-selection';

describe('iD.uiConflicts', () => {
    const n1 = new iD.osmNode({ id: 'n1', version: 1, loc: [1, 2] });
    const n2 = new iD.osmNode({ id: 'n2', version: 1, loc: [3, 4] });
    const way = new iD.osmWay({ id: 'w3711', version: 1, nodes: ['n1', 'n2'] });
    const base = new iD.coreGraph([n1, n2, way]);
    const deleted = base.remove(way).remove(n1).remove(n2);

    let container, createObjectURL, map;

    beforeEach(() => {
        // uiConflicts modifies a changeset, which is frozen in debug mode
        iD.setDebug(false);
        container = d3_select('body').append('div');
        map = { zoomToEase: vi.fn(), trimmedExtent: vi.fn() };
        // not implemented by jsdom
        createObjectURL = window.URL.createObjectURL;
        window.URL.createObjectURL = () => 'blob:';
    });

    afterEach(() => {
        iD.setDebug(true);
        container.remove();
        window.URL.createObjectURL = createObjectURL;
    });

    function render(graph) {
        const choices = ['Keep mine', 'Use theirs'].map(text => ({ id: way.id, text, action: () => {} }));
        container.call(iD.uiConflicts({
            graph: () => graph,
            history: () => ({ base: () => base }),
            map: () => map,
            surface: () => container
        })
            .conflictList([{ id: way.id, name: 'way 3711', details: [], chosen: 1, choices }])
            .origChanges({ created: [], modified: [], deleted: [] }));
    }

    function click(selector) {
        container.select(selector).node().dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    }

    it.each([
        ['an existing object', base],
        ['a locally deleted object', deleted]
    ])('zooms to %s when clicking its name', (_, graph) => {
        render(graph);
        click('.conflict-description');
        expect(map.zoomToEase).toHaveBeenCalledOnce();
        expect(map.zoomToEase.mock.calls[0][0].equals([[1, 2], [3, 4]])).toBe(true);
    });

    it('zooms to an existing object when selecting a choice', () => {
        render(base);
        click('.conflict-choices input');
        expect(map.trimmedExtent).toHaveBeenCalledOnce();
        expect(map.trimmedExtent.mock.calls[0][0].equals([[1, 2], [3, 4]])).toBe(true);
    });

    it('does not zoom to an empty extent when selecting a choice for a locally deleted object', () => {
        render(deleted);
        click('.conflict-choices input');
        expect(map.trimmedExtent).not.toHaveBeenCalled();
        expect(map.zoomToEase).toHaveBeenCalledOnce();
        expect(map.zoomToEase.mock.calls[0][0].equals([[1, 2], [3, 4]])).toBe(true);
    });
});
