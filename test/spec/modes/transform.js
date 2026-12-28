import { select as d3_select } from 'd3-selection';
import { vi } from 'vitest';

describe('Move and Rotate pointer gestures', function() {
    let container, context;

    beforeEach(function() {
        vi.stubGlobal('PointerEvent', MouseEvent);
        container = d3_select('body').append('div');
        context = iD.coreContext().assetPath('../dist/').init().container(container);
        container.append('div').attr('class', 'main-map').call(context.map())
            .append('div').attr('class', 'inspector-wrap');
        context.enter(iD.modeBrowse(context));
        context.perform(
            iD.actionAddEntity(new iD.osmNode({ id: 'n1', loc: context.projection.invert([90, 100]) })),
            iD.actionAddEntity(new iD.osmNode({ id: 'n2', loc: context.projection.invert([110, 100]) })),
            iD.actionAddEntity(new iD.osmWay({ id: 'w1', nodes: ['n1', 'n2'] })),
            'Add way'
        );
    });

    afterEach(function() {
        context.mode().exit();
        container.remove();
        vi.unstubAllGlobals();
    });

    function pointer(type, clientX, clientY, pointerId = 1, pointerType = 'touch') {
        const event = new MouseEvent('pointer' + type, { bubbles: true, clientX, clientY });
        context.surface().node().dispatchEvent(Object.assign(event, { pointerId, pointerType }));
    }

    function position() {
        return context.projection(context.entity('n2').loc);
    }

    it('moves from first contact and commits a single undoable drag', function() {
        context.enter(iD.modeMove(context, ['w1']));
        pointer('down', 100, 100);
        pointer('move', 110, 100);
        pointer('move', 130, 100);
        pointer('up', 130, 100);
        expect(context.mode().id).toBe('select');
        expect(position()[0]).toBeCloseTo(140);
        context.history().undo();
        expect(position()[0]).toBeCloseTo(110);
    });

    it('rotates around the selection center and ignores other fingers', function() {
        context.enter(iD.modeRotate(context, ['w1']));
        pointer('down', 120, 100);
        pointer('move', 100, 120);
        pointer('down', 80, 100, 2);
        pointer('move', 100, 80, 2);
        pointer('up', 100, 80, 2);
        expect(context.mode().id).toBe('rotate');
        pointer('up', 100, 120);
        expect(context.mode().id).toBe('select');
        expect(position()[0]).toBeCloseTo(100);
        expect(position()[1]).toBeCloseTo(110);
    });

    it('rolls back a cancelled drag', function() {
        const graph = context.graph();
        context.enter(iD.modeMove(context, ['w1']));
        pointer('down', 100, 100);
        pointer('move', 125, 100);
        pointer('cancel', 125, 100);
        expect(context.graph()).toBe(graph);
        expect(context.mode().id).toBe('select');
    });

    it('leaves the graph unchanged on a tap', function() {
        const graph = context.graph();
        context.enter(iD.modeRotate(context, ['w1']));
        pointer('down', 120, 100);
        pointer('move', 121, 101);
        pointer('up', 121, 101);
        expect(context.graph()).toBe(graph);
    });

    it('blocks map panning only while transforming', function() {
        const onTouch = vi.fn();
        context.surface().node().parentNode.addEventListener('pointerdown', onTouch);
        context.enter(iD.modeMove(context, ['w1']));
        pointer('down', 100, 100);
        expect(onTouch).not.toHaveBeenCalled();
        context.enter(iD.modeBrowse(context));
        pointer('down', 100, 100);
        expect(onTouch).toHaveBeenCalledOnce();
    });

    it('keeps mouse hover and click to finish', function() {
        context.enter(iD.modeMove(context, ['w1']));
        pointer('move', 100, 100, 1, 'mouse');
        pointer('move', 120, 100, 1, 'mouse');
        pointer('down', 120, 100, 1, 'mouse');
        pointer('up', 120, 100, 1, 'mouse');
        expect(position()[0]).toBeCloseTo(130);
        expect(context.mode().id).toBe('select');
    });
});
