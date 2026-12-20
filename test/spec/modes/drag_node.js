import { select as d3_select } from 'd3-selection';
import { fn } from '@vitest/spy';

describe('iD.modeDragNode', function() {
    var container, context;

    beforeEach(function() {
        container = d3_select('body').append('div');
        context = iD.coreContext().assetPath('../dist/').init().container(container);
        context.loadTiles = function() {};

        container.append('div')
            .attr('class', 'main-map')
            .call(context.map());

        context.map().dimensions([1000, 1000]);
        context.map().centerZoom([0, 0], 18);
        context.enter(iD.modeBrowse(context));
    });

    afterEach(function() {
        if (context.mode()) {
            context.mode().exit();
        }
        container.remove();
    });

    function dispatchPointer(target, type, x, y) {
        var eventType = 'PointerEvent' in window ? 'pointer' + type : 'mouse' + type;
        var EventCtor = 'PointerEvent' in window ? window.PointerEvent : window.MouseEvent;
        var ev = new EventCtor(eventType, {
            bubbles: true,
            cancelable: true,
            clientX: x,
            clientY: y,
            pointerId: 1
        });
        target.dispatchEvent(ev);
    }

    it('behaviorDrag.cancel() unbinds listeners and allows subsequent drags', function() {
        var onStart = fn();
        var onMove = fn();
        var onEnd = fn();
        var surface = container.append('div').attr('class', 'drag-test');
        var drag = iD.behaviorDrag()
            .surface(surface.node())
            .on('start', onStart)
            .on('move', onMove)
            .on('end', onEnd);

        surface.call(drag);

        dispatchPointer(surface.node(), 'down', 100, 100);
        dispatchPointer(window, 'move', 110, 100);
        expect(onStart).toHaveBeenCalledTimes(1);

        drag.cancel();

        // Subsequent move/up from the cancelled drag should not fire
        dispatchPointer(window, 'move', 120, 100);
        dispatchPointer(window, 'up', 120, 100);
        expect(onMove).not.toHaveBeenCalled();
        expect(onEnd).not.toHaveBeenCalled();

        // A new drag should work after cancel()
        dispatchPointer(surface.node(), 'down', 200, 200);
        dispatchPointer(window, 'move', 210, 200);
        dispatchPointer(window, 'up', 210, 200);
        expect(onStart).toHaveBeenCalledTimes(2);
        expect(onEnd).toHaveBeenCalledTimes(1);

        drag.off(surface);
    });

    it('cancels active drag and reverts uncommitted move when exiting drag-node mid-drag (#10658)', function() {
        var origLoc = [0, 0];
        var node = new iD.osmNode({ id: 'n1', loc: origLoc, tags: { amenity: 'bench' } });
        context.perform(iD.actionAddEntity(node), 'add bench');

        // Create a touch target node for n1
        var target = context.surface().select('.layer-touch.points')
            .append('circle')
            .attr('class', 'node point target target-allowed n1')
            .datum({ properties: { entity: context.entity('n1'), target: true } })
            .node();

        var startPt = context.projection(origLoc);
        dispatchPointer(target, 'down', startPt[0], startPt[1]);
        // First move triggers 'start' and enters modeDragNode
        dispatchPointer(window, 'move', startPt[0] + 10, startPt[1]);
        expect(context.mode().id).toEqual('drag-node');

        // Second move moves the node
        dispatchPointer(window, 'move', startPt[0] + 50, startPt[1]);
        expect(context.entity('n1').loc).not.toEqual(origLoc);

        // Simulate pressing Ctrl+S (switching modes mid-drag without pointerup)
        var saveLikeMode = { id: 'save', enter: function() {}, exit: function() {} };
        context.enter(saveLikeMode);
        expect(context.mode().id).toEqual('save');

        // Uncommitted drag should have been reverted
        expect(context.entity('n1').loc).toEqual(origLoc);

        // Moving pointer near viewport edge or releasing pointer while in save mode
        // must not move the node, pan the map, or leave save mode
        var panSpy = fn();
        context.map().pan = panSpy;
        dispatchPointer(window, 'move', 2, 2);
        dispatchPointer(window, 'up', 2, 2);

        expect(context.mode().id).toEqual('save');
        expect(context.entity('n1').loc).toEqual(origLoc);
        expect(panSpy).not.toHaveBeenCalled();
    });

    it('commits move normally when drag completes with pointerup', function() {
        var origLoc = [0, 0];
        var node = new iD.osmNode({ id: 'n1', loc: origLoc, tags: { amenity: 'bench' } });
        context.perform(iD.actionAddEntity(node), 'add bench');

        var target = context.surface().select('.layer-touch.points')
            .append('circle')
            .attr('class', 'node point target target-allowed n1')
            .datum({ properties: { entity: context.entity('n1'), target: true } })
            .node();

        var startPt = context.projection(origLoc);
        dispatchPointer(target, 'down', startPt[0], startPt[1]);
        dispatchPointer(window, 'move', startPt[0] + 10, startPt[1]);
        dispatchPointer(window, 'move', startPt[0] + 50, startPt[1]);
        var movedLoc = context.entity('n1').loc;
        expect(movedLoc).not.toEqual(origLoc);

        dispatchPointer(window, 'up', startPt[0] + 50, startPt[1]);
        expect(context.mode().id).toEqual('select');
        expect(context.entity('n1').loc).toEqual(movedLoc);
    });

    it('cancels cleanly on undo mid-drag without double-popping history', function() {
        var origLoc = [0, 0];
        var node = new iD.osmNode({ id: 'n1', loc: origLoc, tags: { amenity: 'bench' } });
        context.perform(iD.actionAddEntity(node), 'add bench');

        var target = context.surface().select('.layer-touch.points')
            .append('circle')
            .attr('class', 'node point target target-allowed n1')
            .datum({ properties: { entity: context.entity('n1'), target: true } })
            .node();

        var startPt = context.projection(origLoc);
        dispatchPointer(target, 'down', startPt[0], startPt[1]);
        dispatchPointer(window, 'move', startPt[0] + 10, startPt[1]);
        dispatchPointer(window, 'move', startPt[0] + 50, startPt[1]);
        expect(context.mode().id).toEqual('drag-node');

        context.undo();
        expect(context.mode().id).toEqual('browse');
        expect(context.hasEntity('n1')).toBeTruthy();
        expect(context.entity('n1').loc).toEqual(origLoc);
    });
});
