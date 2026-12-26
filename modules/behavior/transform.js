import { select as d3_select } from 'd3-selection';

// Move and Rotate follow a hovering mouse, but need a drag on a touchscreen.
export function behaviorTransform(update, finish, cancel) {
    const prefix = 'PointerEvent' in window ? 'pointer' : 'mouse';
    const tolerance = 4;
    let down;
    let dragging;

    function direct(event) {
        return event.pointerType === 'touch' || event.pointerType === 'pen';
    }

    function moved(event) {
        return Math.hypot(event.clientX - down.clientX, event.clientY - down.clientY) > tolerance;
    }

    function behavior(surface) {
        surface.on(prefix + 'down.transform', event => {
            if (direct(event)) {
                event.stopPropagation();  // don't start a map pan
                event.preventDefault();
            }
            if (down && direct(down)) return;
            down = event;
            dragging = false;
        });

        d3_select(window)
            .on(prefix + 'move.transform', event => {
                if (down && event.pointerId !== down.pointerId) return;
                if (direct(event) && !down) return;
                if (direct(event) && !dragging) {
                    if (!moved(event)) return;
                    // Anchor the transform at first contact, not the first move.
                    update(down);
                    dragging = true;
                }
                update(event);
            }, true)
            .on(prefix + 'up.transform', event => {
                if (!down || event.pointerId !== down.pointerId) return;
                if (direct(event)) {
                    if (dragging) finish(event);
                    else cancel();
                } else if (!moved(event)) {
                    finish(event);
                }
                down = null;
            }, true)
            .on('pointercancel.transform', event => {
                if (down && event.pointerId === down.pointerId) cancel();
            }, true);
    }

    behavior.off = function(surface) {
        surface.on('.transform', null);
        d3_select(window).on('.transform', null);
        down = null;
        dragging = false;
    };

    return behavior;
}
