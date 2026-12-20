import { select as d3_select } from 'd3-selection';
import { fn } from '@vitest/spy';
import { setTimeout } from 'node:timers/promises';
import { utilZoomPan } from '../../../modules/util/zoom_pan';

describe('utilZoomPan (#10485)', function() {
    var container, mapDiv, marker, zoomPan;

    function dispatchPointer(target, type, x, y, buttons) {
        var ev = new MouseEvent(type, {
            bubbles: true,
            cancelable: true,
            clientX: x,
            clientY: y,
            buttons: buttons
        });
        ev.pointerId = 1;
        target.dispatchEvent(ev);
    }

    beforeEach(function() {
        container = d3_select('body').append('div');
        mapDiv = container.append('div').attr('class', 'main-map');
        marker = mapDiv.append('div').attr('class', 'viewfield-group');

        zoomPan = utilZoomPan();
        mapDiv.call(zoomPan);
    });

    afterEach(function() {
        d3_select(window)
            .on('pointermove.zoompan', null)
            .on('pointerup.zoompan pointercancel.zoompan', null);
        container.remove();
    });

    it('suppresses click on a child marker after dragging the map beyond clickDistance', function() {
        var onClick = fn();
        marker.on('click', onClick);

        dispatchPointer(marker.node(), 'pointerdown', 100, 100, 1);
        dispatchPointer(window, 'pointermove', 130, 100, 1);
        dispatchPointer(window, 'pointerup', 130, 100, 0);

        // Browser synthesizes a click event on the marker if pointerdown & pointerup landed on it
        marker.node().dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

        expect(onClick).not.toHaveBeenCalled();
    });

    it('allows click on a child marker when pointer did not drag beyond clickDistance', function() {
        var onClick = fn();
        marker.on('click', onClick);

        dispatchPointer(marker.node(), 'pointerdown', 100, 100, 1);
        dispatchPointer(window, 'pointermove', 101, 101, 1);
        dispatchPointer(window, 'pointerup', 101, 101, 0);

        marker.node().dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

        expect(onClick).toHaveBeenCalledTimes(1);
    });

    it('does not eat a later genuine click when no click followed a drag', async function() {
        var onClick = fn();
        marker.on('click', onClick);

        dispatchPointer(marker.node(), 'pointerdown', 100, 100, 1);
        dispatchPointer(window, 'pointermove', 140, 100, 1);
        dispatchPointer(window, 'pointerup', 140, 100, 0);

        // No immediate click synthesized; wait a tick and perform a genuine click
        await setTimeout(10);
        marker.node().dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

        expect(onClick).toHaveBeenCalledTimes(1);
    });
});
