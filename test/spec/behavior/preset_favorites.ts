import { select as d3_select } from 'd3-selection';
import { behaviorPresetFavorites } from '../../../modules/behavior/preset_favorites';
import { presetFavorites } from '../../../modules/core/preset_favorites';
import { presetManager } from '../../../modules/presets';

describe('behaviorPresetFavorites', () => {
    const PRESETS = {
        bench: iD.presetPreset('amenity/bench', { geometry: ['point', 'vertex', 'line'], tags: { amenity: 'bench' } } as any, true),
        cafe: iD.presetPreset('amenity/cafe', { geometry: ['point', 'area'], tags: { amenity: 'cafe' } } as any, true),
        fence: iD.presetPreset('barrier/fence', { geometry: ['line'], tags: { barrier: 'fence' } } as any, true)
    };

    let modeID: string;
    let editable: boolean;
    let graph: iD.Graph;
    let selectedIDs: string[];
    let context: any;
    let behavior: ReturnType<typeof behaviorPresetFavorites>;

    function press(key: string, options: KeyboardEventInit = {}, target: Element = document.body) {
        const event = new KeyboardEvent('keydown', { key: key, bubbles: true, cancelable: true, ...options });
        target.dispatchEvent(event);
        return event;
    }

    function enteredModeIDs() {
        return context.enter.mock.calls.map(([mode]: [{ id: string }]) => mode.id);
    }

    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        vi.spyOn(presetManager, 'item').mockImplementation((id: string) =>
            Object.values(PRESETS).find(preset => preset.id === id) as any
        );
        vi.spyOn(presetManager, 'match').mockReturnValue(iD.presetPreset('point', { geometry: ['point'], tags: {} } as any) as any);

        modeID = 'browse';
        editable = true;
        graph = new iD.coreGraph([
            new iD.osmNode({ id: 'n1', loc: [0, 0] }),
            new iD.osmNode({ id: 'n2', loc: [0, 1] }),
            new iD.osmWay({ id: 'w1', nodes: ['n1', 'n2'] })
        ]);
        selectedIDs = [];
        const flash: any = Object.assign(() => undefined, {});
        for (const method of ['duration', 'iconName', 'iconClass', 'label']) flash[method] = () => flash;
        // a real context builds the drawing modes; the methods read by the behavior are replaced
        context = Object.assign(iD.coreContext().assetPath('../dist/').init(), {
            editable: () => editable,
            mode: () => ({ id: modeID }),
            enter: vi.fn(),
            graph: () => graph,
            selectedIDs: () => selectedIDs,
            perform: vi.fn((action: any) => { graph = action(graph); }),
            ui: () => ({ flash: flash, sidebar: { hover: () => undefined } })
        });

        behavior = behaviorPresetFavorites(context);
        d3_select(document.body).call(behavior as any);
    });

    afterEach(() => {
        d3_select(document.body).on('keydown.preset-favorites', null as any, true);
        for (const presetId of presetFavorites.getFavoritesInOrder()) {
            presetFavorites.removeShortcut(presetId);
        }
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('draws the preset of a shortcut that starts no longer one, at once', () => {
        presetFavorites.setShortcut('barrier/fence', '8');
        const event = press('8');
        expect(event.defaultPrevented).toBe(true);
        expect(enteredModeIDs()).toEqual(['add-line']);
    });

    it('draws with the first drawable geometry of the preset', () => {
        presetFavorites.setShortcut('amenity/cafe', '8');
        press('8');
        expect(enteredModeIDs()).toEqual(['add-point']);
    });

    it('runs only the longer shortcut when the next digit comes in time', () => {
        presetFavorites.setShortcut('amenity/cafe', '8');
        presetFavorites.setShortcut('barrier/fence', '89');
        press('8');
        vi.advanceTimersByTime(400);
        press('9');
        vi.runAllTimers();
        expect(enteredModeIDs()).toEqual(['add-line']);
    });

    it('runs a shortcut that starts a longer one after the delay', () => {
        presetFavorites.setShortcut('amenity/cafe', '8');
        presetFavorites.setShortcut('barrier/fence', '89');
        press('8');
        expect(enteredModeIDs()).toEqual([]);
        vi.advanceTimersByTime(500);
        expect(enteredModeIDs()).toEqual(['add-point']);
    });

    it('ends the sequence on another key', () => {
        presetFavorites.setShortcut('barrier/fence', '89');
        press('8');
        press('a');
        press('9');
        vi.runAllTimers();
        expect(enteredModeIDs()).toEqual([]);
    });

    it('starts a new sequence with the key that broke the previous one', () => {
        presetFavorites.setShortcut('barrier/fence', '85');
        presetFavorites.setShortcut('amenity/cafe', '9');
        press('8');
        press('9');
        expect(enteredModeIDs()).toEqual(['add-point']);
    });

    it('leaves a first digit that is not a shortcut to the other shortcuts, and leaves its drawing mode', () => {
        presetFavorites.setShortcut('barrier/fence', '12');
        expect(press('1').defaultPrevented).toBe(false);
        modeID = 'add-point';
        expect(press('2').defaultPrevented).toBe(true);
        expect(enteredModeIDs()).toEqual(['browse', 'add-line']);
    });

    it('runs a shortcut that ends with letters, typed in any case', () => {
        presetFavorites.setShortcut('amenity/cafe', '8a');
        press('8');
        expect(press('A').defaultPrevented).toBe(true);
        expect(enteredModeIDs()).toEqual(['add-point']);
    });

    it('leaves a letter that continues no shortcut to the other shortcuts', () => {
        presetFavorites.setShortcut('amenity/cafe', '8a');
        presetFavorites.setShortcut('barrier/fence', '89');
        press('8');
        expect(press('m').defaultPrevented).toBe(false);
        vi.runAllTimers();
        expect(enteredModeIDs()).toEqual([]);
    });

    it('does not start a sequence with a letter', () => {
        presetFavorites.setShortcut('amenity/cafe', '8a');
        expect(press('a').defaultPrevented).toBe(false);
        press('8');
        press('a');
        expect(enteredModeIDs()).toEqual(['add-point']);
    });

    it.each([
        { description: 'typed in a text input', target: () => document.body.appendChild(document.createElement('input')), options: {} },
        { description: 'pressed with a modifier', target: () => document.body, options: { ctrlKey: true } }
    ])('ignores a key $description', ({ target, options }) => {
        presetFavorites.setShortcut('barrier/fence', '8');
        const element = target();
        press('8', options, element);
        expect(enteredModeIDs()).toEqual([]);
        if (element !== document.body) element.remove();
    });

    it('does nothing when the map is not editable', () => {
        editable = false;
        presetFavorites.setShortcut('barrier/fence', '8');
        press('8');
        expect(enteredModeIDs()).toEqual([]);
    });

    it('applies the preset to the selected features with a compatible geometry only', () => {
        modeID = 'select';
        selectedIDs = ['n1', 'w1'];
        graph = graph.replace(graph.entity('n1').update({ tags: {} }));
        presetFavorites.setShortcut('barrier/fence', '8');
        press('8');

        expect(context.perform).toHaveBeenCalledTimes(1);
        expect(graph.entity('w1').tags).toEqual({ barrier: 'fence' });
        expect(graph.entity('n1').tags).toEqual({});
        expect(enteredModeIDs()).toEqual([]);
    });

    it('applies a point preset to a vertex', () => {
        modeID = 'select';
        selectedIDs = ['n1'];
        graph = graph.replace(new iD.osmWay({ id: 'w1', nodes: ['n1', 'n2'] }));
        presetFavorites.setShortcut('amenity/cafe', '8');
        press('8');
        expect(graph.entity('n1').tags).toEqual({ amenity: 'cafe' });
    });
});
